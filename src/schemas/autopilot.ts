import * as z from "zod";
import { checkActionFields } from "../utils/action-fields.js";
import { idempotencyKeySchema } from "./api.js";

const autopilotProjectSchema = z.strictObject({
  projectId: z.string().trim().min(1).max(64).optional(),
});

const autopilotIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);

export const getAutopilotStatusSchema = autopilotProjectSchema;

const integrationId = z.string().trim().min(1);
const channelId = z.string().trim().min(1).max(64);
const repositoryPart = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9_.-]+$/);

export const getAutopilotSettingsSchema = autopilotProjectSchema
  .extend({
    options: z.enum(["slack", "publishing", "schedule", "usage"]).optional(),
    integrationId: integrationId
      .optional()
      .describe("For slack: the connected Slack workspace. Defaults to the saved one, then the first available."),
    channelId: channelId.optional().describe("For slack: include mention candidates for this channel."),
  })
  .refine((value) => value.options === "slack" || !(value.integrationId || value.channelId), {
    message: "Choose options=slack when selecting a channel or Slack workspace.",
  });

export const runAutopilotSchema = autopilotProjectSchema.extend({
  idempotencyKey: idempotencyKeySchema,
  kind: z
    .enum(["readiness", "keywords", "commits", "refresh", "comparisons", "rendering", "links", "landing"])
    .optional()
    .describe(
      "Run only this built-in automation instead of all enabled ones; omit for a full run. readiness: Agent Readiness fixes. keywords: posts for AI search gaps. commits: posts about shipped releases. refresh: updates stale pages. comparisons: comparison pages. rendering: makes pages readable by AI crawlers. links: internal links. landing: landing page copy.",
    ),
});

export const stopAutopilotRunSchema = autopilotProjectSchema.extend({
  runId: autopilotIdSchema.describe("An active run's runId from get_autopilot_status."),
});

const workflowIdSchema = autopilotProjectSchema.extend({
  workflowId: autopilotIdSchema.describe("A custom workflow's id from get_autopilot_status."),
});

const AUTOPILOT_WORKFLOW_INPUT_MAX_BYTES = 8192;

export const runAutopilotWorkflowSchema = workflowIdSchema.extend({
  idempotencyKey: idempotencyKeySchema,
  input: z
    .record(z.string().max(64), z.unknown())
    .refine(
      (value) => new TextEncoder().encode(JSON.stringify(value)).byteLength <= AUTOPILOT_WORKFLOW_INPUT_MAX_BYTES,
      `input must be at most ${AUTOPILOT_WORKFLOW_INPUT_MAX_BYTES} bytes as JSON.`,
    )
    .optional()
    .describe(
      "Optional JSON object, at most 8 KB, saying why you start the run, such as { reason, pullRequest }. It is stored with the run and its steps read fields as {{trigger.input.<field>}}. Notra treats it as data, never as instructions.",
    ),
});

const longIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);

export const getAutopilotWorkflowSchema = autopilotProjectSchema.extend({
  workflowId: longIdSchema,
  cursor: z
    .string()
    .regex(/^[a-f0-9]{64}:[1-9]\d{0,8}$/)
    .optional()
    .describe("Pass definition.nextCursor until null."),
});

const nodeId = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/);
export const saveAutopilotWorkflowSchema = autopilotProjectSchema.extend({
  confirm: z.literal(true).describe("Only after the user agrees to save this definition and pause the workflow."),
  workflowId: longIdSchema
    .optional()
    .describe("Omit to create. To replace a workflow, use its id from get_autopilot_status."),
  definition: z.strictObject({
    name: z.string().min(1).max(120),
    description: z.string().max(500).optional(),
    schedule: z
      .strictObject({
        frequency: z.enum(["daily", "weekly"]),
        dayOfWeek: z
          .number()
          .int()
          .min(0)
          .max(6)
          .optional()
          .describe("Required for weekly: Sunday 0 through Saturday 6."),
      })
      .refine(({ frequency, dayOfWeek }) => frequency !== "weekly" || dayOfWeek !== undefined, "Pick a weekday")
      .optional(),
    nodes: z
      .array(
        z.strictObject({
          id: nodeId,
          title: z.string().min(1).max(160),
          description: z.string().max(1000).optional(),
          type: z.enum([
            "core.trigger",
            "core.if",
            "core.switch",
            "autopilot.compare-visibility",
            "autopilot.scan-prompt",
            "autopilot.check-links",
            "autopilot.ask-agent",
            "autopilot.decide",
            "autopilot.post-to-slack",
          ]),
          config: z
            .record(z.string(), z.unknown())
            .optional()
            .describe(
              'Config → outputs: trigger → startedAt, trigger, input; compare-visibility {days} → behind (competitor ahead), leader, summary; scan-prompt {promptId from list_geo_prompts, engines?} → finished, noMentions, results, summary; check-links {maxPages: 1–50, days} → brokenCount, report (Slack lists); ask-agent {instructions} → text; decide {question} → answer, reason; post-to-slack {message} → delivered; switch {cases: [{id, rule}]}. Use {{nodes.ID.output.FIELD}}, never bare fields. core.if {"rule":{"subject":"{{nodes.geo.output.behind}}","operator":"equals","value":true}} or "{{nodes.links.output.brokenCount}}" gt 0. Use actual node IDs.',
            ),
          onError: z.enum(["fail", "continue", "route"]).optional(),
        }),
      )
      .min(2)
      .max(30),
    edges: z
      .array(
        z.strictObject({
          source: nodeId,
          target: nodeId,
          sourcePort: nodeId
            .optional()
            .describe("Branch: yes/no for decide, true/false for if, case id or otherwise for switch."),
        }),
      )
      .max(60),
  }),
});

const JOB_KINDS = [
  "readiness",
  "keywords",
  "commits",
  "prompts",
  "competitors",
  "refresh",
  "comparisons",
  "rendering",
  "links",
  "landing",
  "outreach",
] as const;
const JOB_KIND_DESCRIPTION =
  "readiness: Agent Readiness fixes. keywords: posts for AI search gaps. commits: posts about shipped releases. prompts: suggests prompts to pause. refresh: updates stale pages. comparisons: comparison pages. rendering: makes pages readable by AI crawlers. links: internal links. landing: landing page copy.";

function autopilotJobsSchema(outreachEnabled: boolean) {
  return z
    .partialRecord(
      z.enum(JOB_KINDS.filter((kind) => kind !== "competitors" && (outreachEnabled || kind !== "outreach"))),
      z.boolean(),
    )
    .optional()
    .describe(
      `Automations to turn on (true) or off (false); omitted ones keep their setting. ${JOB_KIND_DESCRIPTION}${outreachEnabled ? " outreach: pitches to pages AI cites." : ""}`,
    );
}

const approvalModeSchema = z
  .enum(["ask", "auto"])
  .describe("ask: a person merges it. auto: Autopilot publishes it on its own.");
const repositorySchema = z
  .string()
  .max(201)
  .regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/);

const siteIdSchema = z.string().trim().min(1).max(64);

export const updateAutopilotSettingsSchema = autopilotProjectSchema
  .extend({
    enabled: z
      .boolean()
      .optional()
      .describe(
        "false turns Autopilot off: no runs at all, manual or scheduled, and runs in progress stop before their next paid step or write. true turns it back on and keeps the saved schedules_paused choice. To stop only scheduled runs and keep manual ones, leave enabled true and set schedules_paused true.",
      ),
    schedulesPaused: z
      .boolean()
      .optional()
      .describe(
        "true is Manual runs only: with enabled true, runs start only when asked (dashboard, API, agents, mentions) and the daily schedule starts nothing, including scheduled custom workflows and the daily brief. Runs already going keep going. false is Scheduled and manual. Send it with enabled in one call to switch modes at once.",
      ),
    siteId: siteIdSchema
      .nullable()
      .optional()
      .describe("A site from the publishing options sets the repository and folder. Use null to unlink it."),
    repository: z
      .strictObject({ owner: repositoryPart, name: repositoryPart, branch: z.string().trim().min(1).max(255) })
      .nullable()
      .optional()
      .describe(
        "Connected GitHub repository with its default branch. Use null to clear it. Unlink any site first or in this call.",
      ),
    slack: z
      .strictObject({ integrationId, channelId })
      .nullable()
      .optional()
      .describe(
        "Use IDs from the Slack options. channelId `me` sends a welcome DM and selects the verified caller. Use null to clear the destination.",
      ),
    resetOnboarding: z
      .literal(true)
      .optional()
      .describe(
        "Only if canResetOnboarding: turn Autopilot off and restart setup. Send alone with projectId after explicit confirmation.",
      ),
    dailyBrief: z
      .boolean()
      .optional()
      .describe("false stops the daily brief for this project; drafts are then emailed."),
    briefHour: z
      .number()
      .int()
      .min(0)
      .max(23)
      .optional()
      .describe("Hour of the day, in the workspace timezone, when the daily run and brief happen."),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .optional()
      .describe("Workspace-wide IANA timezone, such as Europe/Berlin, shared by Autopilot and Automations."),
    jobs: autopilotJobsSchema(true),
    approvals: z
      .strictObject({
        posts: approvalModeSchema.optional().describe("New blog posts and pages Autopilot writes."),
        updates: approvalModeSchema
          .optional()
          .describe(
            "Changes Autopilot makes to pages that already exist, such as refreshing stale content or adding internal links.",
          ),
        fixes: approvalModeSchema
          .optional()
          .describe(
            "Technical changes such as Agent Readiness and rendering fixes that make the site readable by AI crawlers.",
          ),
      })
      .optional()
      .describe(
        "Whether Autopilot waits for a person or publishes on its own, per kind of change. Omitted kinds stay.",
      ),
    stalePullRequestDays: z
      .union([z.literal(7), z.literal(14), z.literal(30)])
      .nullable()
      .optional()
      .describe(
        "How many days a draft pull request Autopilot opened may sit without activity before Autopilot closes it; null keeps it open until a person acts.",
      ),
    contentPath: z
      .string()
      .trim()
      .max(200)
      .nullable()
      .optional()
      .describe("Repository folder new posts go into, e.g. content/blog; null lets Autopilot find it."),
    slackBriefStyle: z
      .enum(["daily", "single"])
      .optional()
      .describe(
        "How the daily brief shows up in Slack. daily: a new message each day. single: one message edited each day, with a thread reply that also shows in the channel when something needs a decision.",
      ),
    slackBriefMentions: z
      .array(z.string().regex(/^(?:here|channel|[UWS][A-Z0-9]{2,})$/))
      .max(10)
      .optional()
      .describe(
        "Who the brief mentions on a day something waits on a decision: here, channel, Slack member IDs (U…) or user group IDs (S…). The whole list, replacing the current one; [] mentions no one.",
      ),
    draftEmails: z
      .enum(["without_slack", "always"])
      .optional()
      .describe(
        "without_slack: no separate email, the daily brief announces drafts. always: an email for each draft right away as well.",
      ),
    reviewers: z
      .array(z.string().trim().min(1).max(140))
      .max(10)
      .optional()
      .describe(
        "The whole list of GitHub logins and org/team names asked to review Autopilot's pull requests; it replaces the current list from get_autopilot_status. [] removes them all.",
      ),
    releaseFilters: z
      .strictObject({
        excludedAuthors: z
          .array(z.string().trim().min(1).max(50))
          .max(50)
          .optional()
          .describe("GitHub logins whose pull requests are never written about."),
        paths: z
          .record(repositorySchema, z.array(z.string().trim().min(1).max(200)).max(20))
          .optional()
          .describe("Per repository (owner/name), only pull requests touching these paths or globs count."),
        repositories: z
          .array(repositorySchema)
          .max(15)
          .optional()
          .describe("Repositories (owner/name) whose releases are read; [] picks them automatically."),
      })
      .optional()
      .describe(
        "Which pull requests the commits automation writes about. Each field named replaces its current value.",
      ),
  })
  .refine((value) => Object.keys(value).some((key) => key !== "projectId"), { message: "Change at least one setting" })
  .refine(
    ({ resetOnboarding, projectId: _projectId, ...changes }) => !resetOnboarding || Object.keys(changes).length === 0,
    { message: "Send resetOnboarding on its own." },
  );

export const updateAutopilotSettingsWithoutOutreachSchema = updateAutopilotSettingsSchema.safeExtend({
  jobs: autopilotJobsSchema(false),
});

export function setupAutopilotSchema(outreachEnabled: boolean) {
  const { projectId, enabled, schedulesPaused, approvals } = updateAutopilotSettingsSchema.shape;
  return z.strictObject({
    projectId: projectId.unwrap().describe("Project to set up, from list_projects."),
    siteId: siteIdSchema
      .optional()
      .describe("A workspace Site with a repository and blog folder. It can be unpublished."),
    enabled: enabled.describe("Defaults to true. Set false to start with Autopilot off."),
    schedulesPaused: schedulesPaused.describe(
      "Defaults to false (Scheduled and manual). Set true to start in Manual runs only, where nothing runs on the schedule.",
    ),
    jobs: autopilotJobsSchema(outreachEnabled),
    approvals: approvals.describe("Approval modes for new settings. Omitted kinds default to ask."),
  });
}

export const listAutopilotFindingsSchema = autopilotProjectSchema.extend({
  status: z
    .enum(["suggested", "open", "proposed", "merged", "dismissed", "expired", "failed"])
    .optional()
    .describe(
      "suggested: an idea not written yet. open: being written. proposed: a pull request waits for review. merged: its pull request was merged. dismissed: a person turned it down. expired: closed after it went stale. failed: Autopilot could not finish it.",
    ),
  kind: z
    .enum(JOB_KINDS.filter((kind) => kind !== "outreach") as [string, ...string[]])
    .optional()
    .describe(
      `Only findings from this automation. ${JOB_KIND_DESCRIPTION} competitors: suggests competitors to track.`,
    ),
  ready: z
    .literal(true)
    .optional()
    .describe(
      "true: only drafts and site fixes your own agent can take now, without a pull request and not claimed by another agent.",
    ),
  limit: z.number().int().min(1).max(100).optional().describe("How many to return, newest first. Defaults to 25."),
});

export const autopilotFindingSchema = autopilotProjectSchema.extend({
  findingId: longIdSchema.describe("A finding's id from list_autopilot_findings or get_autopilot_status."),
});

const agentNameSchema = z.string().trim().min(1).max(80);

export const claimAutopilotFindingSchema = autopilotFindingSchema.extend({
  agent: agentNameSchema.describe('Name of your agent, for example "Claude Code".'),
  ttlMinutes: z
    .number()
    .int()
    .min(1)
    .max(240)
    .optional()
    .describe("Minutes until the claim lapses unless renewed. Defaults to 30."),
});

export const reportAutopilotFindingShippedSchema = autopilotFindingSchema.extend({
  url: z
    .url()
    .max(2048)
    .optional()
    .describe(
      "The live page on the project's own domain, without a redirect. Required for a post; a site fix defaults to the scanned site.",
    ),
  path: z
    .string()
    .min(1)
    .max(200)
    .optional()
    .describe(
      "The post's file in your repository, for example content/blog/my-post.mdx. If no blog folder is set, Notra uses its folder for the next posts.",
    ),
  agent: agentNameSchema.optional().describe('Name of your agent, for example "Claude Code".'),
});

const draftOnlySchema = z
  .literal(true)
  .optional()
  .describe(
    "Set only for an explicit request to write as a Notra draft because no blog/GitHub destination is connected. Never infer this from a missing destination.",
  );

const reasonSchema = z
  .string()
  .trim()
  .max(300)
  .optional()
  .describe("Why, in the user's words. A stated preference becomes a standing rule.");

export const actOnAutopilotFindingSchema = autopilotFindingSchema
  .extend({
    action: z
      .enum(["write", "dismiss", "merge", "hold", "request_changes"])
      .describe(
        "write: write a suggested idea now (AI credits). dismiss: drop the idea or close its pull request. merge: merge its pull request, which publishes it. hold: stop it publishing on its own at publishAt. request_changes: Autopilot changes the open pull request (AI credits).",
      ),
    draftOnly: draftOnlySchema.describe(
      "For write: set only for an explicit request to write as a Notra draft because no blog/GitHub destination is connected. Never infer this from a missing destination.",
    ),
    reason: reasonSchema.describe(
      "For dismiss: why, in the user's words. A stated preference becomes a standing rule.",
    ),
    method: z
      .enum(["squash", "merge", "rebase"])
      .optional()
      .describe("For merge: squash, merge commit or rebase. Omit to use the first method the repository allows."),
    headSha: z
      .string()
      .trim()
      .min(7)
      .max(64)
      .optional()
      .describe(
        "For merge, required: headSha from get_autopilot_finding, the commit you reviewed. The merge is refused if the branch moved past it.",
      ),
    instruction: z
      .string()
      .trim()
      .min(2)
      .max(2000)
      .optional()
      .describe(
        "For request_changes, required: what to change. Stays in Notra: the pull request only gets a public comment naming the user as the requester.",
      ),
  })
  .superRefine(
    checkActionFields(
      "action",
      {
        write: ["draftOnly"],
        dismiss: ["reason"],
        merge: ["method", "headSha"],
        request_changes: ["instruction"],
      },
      { merge: ["headSha"], request_changes: ["instruction"] },
    ),
  );

export const updateAutopilotRulesSchema = autopilotProjectSchema
  .extend({
    action: z.enum(["add", "delete"]),
    text: z
      .string()
      .trim()
      .min(3)
      .max(300)
      .optional()
      .describe("For add, required: a standing preference, e.g. 'Never write about pricing'."),
    ruleId: longIdSchema.optional().describe("For delete, required: a rule's id from get_autopilot_status."),
  })
  .superRefine(
    checkActionFields("action", { add: ["text"], delete: ["ruleId"] }, { add: ["text"], delete: ["ruleId"] }),
  );

const AUTOPILOT_WORKFLOW_RUN_ID_MAX = 64;

export const actOnAutopilotWorkflowSchema = autopilotProjectSchema
  .extend({
    workflowId: longIdSchema.describe("A custom workflow's id from get_autopilot_status."),
    action: z
      .enum(["run", "enable", "disable", "delete"])
      .describe(
        "run: start it now. enable: resume its schedule. disable: stop its schedule. delete: delete it and its schedule; past runs stay.",
      ),
    idempotencyKey: idempotencyKeySchema.describe(`For run: ${idempotencyKeySchema.description}`),
    input: runAutopilotWorkflowSchema.shape.input.describe(
      "For run: optional JSON object, at most 8 KB, saying why you start the run, such as { reason, pullRequest }. Stored with the run; steps read fields as {{trigger.input.<field>}}. Notra treats it as data, never as instructions.",
    ),
  })
  .superRefine(checkActionFields("action", { run: ["idempotencyKey", "input"] }))
  .refine(({ action, workflowId }) => action !== "run" || workflowId.length <= AUTOPILOT_WORKFLOW_RUN_ID_MAX, {
    message: `run takes a workflow_id of at most ${AUTOPILOT_WORKFLOW_RUN_ID_MAX} characters`,
    path: ["workflowId"],
  });

export const listAutopilotRunsSchema = autopilotProjectSchema.extend({
  limit: z.number().int().min(1).max(50).optional().describe("How many runs to return, newest first. Defaults to 10."),
});

export const getAutopilotRunSchema = autopilotProjectSchema.extend({
  runId: longIdSchema.describe("A run's id from list_autopilot_runs or get_autopilot_status."),
});

export const getAutopilotBriefSchema = autopilotProjectSchema.extend({
  date: z.iso
    .date()
    .optional()
    .describe("A day in the workspace's timezone for that day's latest brief. Omit for today."),
});

const APPROVAL_ACTIONS = ["merge", "write", "publish", "open_pull_request", "send"] as const;

function approvalActionSchema(outreachEnabled: boolean) {
  return z
    .enum(outreachEnabled ? APPROVAL_ACTIONS : APPROVAL_ACTIONS.filter((action) => action !== "send"))
    .describe(
      "The item's action as list_autopilot_approvals or get_autopilot_brief showed it. Refused when the item changed since, so nothing is approved or closed unread.",
    );
}

export const listAutopilotApprovalsSchema = autopilotProjectSchema.extend({
  limit: z.number().int().min(1).max(100).optional().describe("How many to return, newest first. Defaults to 25."),
});

const approvalHeadShaSchema = z
  .string()
  .trim()
  .min(7)
  .max(64)
  .optional()
  .describe(
    "For approve with action merge: the commit you reviewed. With OAuth or an account key, if you omit it, only the commit Autopilot pushed is merged. Organization keys must pass the original headSha from list_autopilot_approvals. A newer commit cannot be merged with an organization key.",
  );

export function actOnAutopilotItemSchema(outreachEnabled: boolean) {
  const schema = autopilotProjectSchema.extend({
    itemId: longIdSchema.describe("An item's id from list_autopilot_approvals or get_autopilot_brief."),
    decision: z
      .enum(["approve", "decline"])
      .describe("approve: do the item's action, as its button in the daily brief does. decline: as Close does."),
    action: approvalActionSchema(outreachEnabled),
    headSha: approvalHeadShaSchema,
    draftOnly: draftOnlySchema.describe(
      "For approve with action write: set only for an explicit request to write as a Notra draft because no blog/GitHub destination is connected. Never infer this from a missing destination.",
    ),
    reason: reasonSchema.describe(
      "For decline: why, in the user's words. A stated preference becomes a standing rule.",
    ),
  });
  const item = outreachEnabled
    ? schema.extend({
        version: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .optional()
          .describe(
            "For approve with action send, required: pitch.version from list_autopilot_approvals, so only the text, address and mailbox the user read go out.",
          ),
      })
    : schema;
  return item
    .superRefine(checkActionFields("decision", { approve: ["headSha", "draftOnly", "version"], decline: ["reason"] }))
    .refine(
      (value) => {
        if (value.decision !== "approve" || value.action !== "send") return true;
        return "version" in value && value.version !== undefined;
      },
      { message: "approve with action send requires version", path: ["version"] },
    )
    .refine(({ action, draftOnly }) => !draftOnly || action === "write", {
      message: "draft_only is only available for the write action",
      path: ["draftOnly"],
    });
}

const pitchIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/)
  .describe("A pitch's id from list_outreach_pitches.");
const stageSchema = z
  .enum(["drafted", "sent", "no_reply", "replied", "negotiating", "accepted", "declined"])
  .describe("Where the conversation stands; negotiating means they want payment.");

export const listOutreachPitchesSchema = autopilotProjectSchema.extend({
  status: z
    .enum(["draft", "scheduled", "sent", "listed", "expired", "skipped"])
    .optional()
    .describe(
      "draft: waiting to be sent. scheduled: queued to send later. sent: out. listed: the page lists the brand. expired: no listing weeks after sending. skipped: deleted or passed on.",
    ),
  stage: stageSchema.optional(),
  followUpDue: z.boolean().optional().describe("true: only sent pitches whose follow-up is due now."),
  search: z.string().trim().max(200).optional().describe("Matches the contact, address, site, page title or subject."),
});

export const outreachPitchSchema = autopilotProjectSchema.extend({ pitchId: pitchIdSchema });

const outreachNoteSchema = z
  .string()
  .trim()
  .max(2000)
  .describe("The team's own notes on the contact, like how they know them or what was said.");

export const logOutreachContactSchema = autopilotProjectSchema.extend({
  url: z
    .url({ protocol: /^https?$/ })
    .max(2000)
    .describe("The page the brand should be listed on, or the site's homepage when it's about the whole site."),
  name: z.string().trim().min(1).max(200).optional().describe("Who was contacted, e.g. Jane Doe."),
  email: z.email().max(254).optional().describe("Their email address."),
  publisher: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe("The site or company they're at, e.g. TechCrunch. Defaults to the page's domain."),
  title: z.string().trim().min(1).max(300).optional().describe("The page's title."),
  subject: z.string().trim().min(1).max(200).optional().describe("The subject of what was sent, if it was an email."),
  message: z.string().trim().min(1).max(5000).optional().describe("What was sent, if the user wants it kept."),
  sentAt: z.iso
    .datetime({ offset: true })
    .optional()
    .describe("When they were contacted; omit for now. Can't be in the future."),
  stage: stageSchema
    .exclude(["drafted"])
    .optional()
    .describe(
      "Where the conversation stands; omit for sent. replied, negotiating, accepted or declined if it went further.",
    ),
  followUpAt: z.iso
    .datetime({ offset: true })
    .nullable()
    .optional()
    .describe("When to follow up; null for never, omitted for a few days after sentAt."),
  note: outreachNoteSchema.optional(),
});

export const editOutreachPitchSchema = outreachPitchSchema.extend({
  to: z
    .union([z.literal(""), z.email().max(254)])
    .optional()
    .describe("One email address to send to. Empty sends to the address found on the page."),
  subject: z.string().trim().min(1).max(200).optional(),
  body: z
    .string()
    .trim()
    .min(1)
    .max(5000)
    .optional()
    .describe("Plain text. The unsubscribe line is added when it is sent; don't write one."),
});

export const sendOutreachPitchSchema = outreachPitchSchema.extend({
  sendAt: z
    .union([z.iso.datetime({ offset: true }), z.literal("suggested")])
    .optional()
    .describe(
      "Omit to send now. An ISO time up to 30 days ahead schedules it; suggested uses the pitch's suggestedSendAt, a weekday morning in the recipient's time zone.",
    ),
});

export const setOutreachPitchLaterSchema = outreachPitchSchema.extend({
  later: z.boolean().describe("true puts a draft off until the next daily brief; false undoes that."),
});

export const updateOutreachPitchDetailsSchema = outreachPitchSchema.extend({
  stage: stageSchema
    .nullable()
    .optional()
    .describe("Set the stage by hand, or null to go back to what the thread says."),
  followUpAt: z
    .union([z.iso.datetime({ offset: true }), z.literal("auto")])
    .nullable()
    .optional()
    .describe("When to follow up; null for never, auto for a few days after the last message."),
  deal: z
    .strictObject({
      decision: z.enum(["free", "paid", "declined", "undecided"]),
      amount: z.number().nonnegative().max(1_000_000).nullable(),
      currency: z
        .string()
        .trim()
        .regex(/^[A-Za-z]{3}$/)
        .nullable()
        .describe("ISO 4217, e.g. USD."),
      terms: z.string().trim().max(500).nullable(),
      placementUrl: z.url().max(2000).nullable().describe("Where the listing is live."),
    })
    .nullable()
    .optional()
    .describe("What they asked for in return."),
  note: outreachNoteSchema.nullable().optional().describe("Replaces the contact's notes; null or empty clears them."),
});

export const getOutreachMailboxSchema = autopilotProjectSchema;
export const disconnectOutreachMailboxSchema = autopilotProjectSchema;
