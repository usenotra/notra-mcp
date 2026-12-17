import { AUTOPILOT_PROJECT } from "../constants/autopilot.js";
import type { NotraClient } from "../notra-client.js";
import {
  addAutopilotRuleSchema,
  approveAutopilotItemSchema,
  autopilotFindingSchema,
  declineAutopilotItemSchema,
  deleteAutopilotRuleSchema,
  deleteAutopilotWorkflowSchema,
  dismissAutopilotFindingSchema,
  getAutopilotBriefSchema,
  getAutopilotRunSchema,
  getAutopilotSettingsSchema,
  getAutopilotStatusSchema,
  listAutopilotApprovalsSchema,
  listAutopilotFindingsSchema,
  listAutopilotRunsSchema,
  mergeAutopilotFindingSchema,
  requestAutopilotChangesSchema,
  runAutopilotSchema,
  runAutopilotWorkflowSchema,
  setAutopilotWorkflowEnabledSchema,
  stopAutopilotRunSchema,
  updateAutopilotSettingsSchema,
  updateAutopilotSettingsWithoutOutreachSchema,
  writeAutopilotFindingSchema,
} from "../schemas/autopilot.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";
import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";
import { chartView } from "../utils/views.js";

const READ = `Requires autopilot.read, through OAuth, an account API key with a selected workspace, or an organization API key; an organization key sees canManage false. ${AUTOPILOT_PROJECT}`;
const WRITE = `Requires a workspace owner or admin, through OAuth or an account API key with a selected workspace, and autopilot.write; organization API keys are refused. ${AUTOPILOT_PROJECT}`;
const DRAFT_ONLY =
  "If the item has a destinationNotice, no blog/GitHub destination is connected: show it and ask the user. Pass draftOnly true only when the user explicitly asks to write a new idea as a Notra draft.";
/** Without the outreach opt-in, pitches stay out of what the approval tools read. */
function withoutPitches(items: unknown) {
  return Array.isArray(items)
    ? items.filter((item) => (item as { kind?: unknown } | null)?.kind !== "outreach")
    : items;
}

const RUN = `Requires autopilot.write: a workspace owner or admin through OAuth or an account API key with a selected workspace, or an organization API key an owner or admin granted autopilot.write. ${AUTOPILOT_PROJECT}`;

export function registerAutopilotTools(server: ToolRegistry, client: NotraClient, outreachEnabled: boolean) {
  server.tool(
    {
      name: "get_autopilot_status",
      description: `Read a snapshot of Autopilot in the current workspace: its settings (automations, approvals, brief time, reviewers, release filters), active runs, recent open findings, the names and IDs of saved custom workflows, standing rules, and whether the authenticated member can manage Autopilot. This only reads stored data and never starts, changes or runs anything. Use it first to find run, workflow and rule IDs and to read current settings before changing them. ${READ}`,
      annotations: {
        title: "Get Autopilot Status",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getAutopilotStatusSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getAutopilotStatus")),
    },
    ({ projectId }) => handleError(() => client.getAutopilotStatus(projectId)),
  );

  server.tool(
    {
      name: "run_autopilot",
      description: `Start a full Autopilot run now, or run only the selected built-in automation. This can spend AI credits and open or merge GitHub pull requests according to the workspace's approval settings. Get explicit user confirmation first. ${RUN} Returns runId and alreadyRunning; if alreadyRunning is true, no new run started. Use get_autopilot_status to check active runs before retrying an uncertain request.`,
      annotations: {
        title: "Run Autopilot",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(runAutopilotSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("startAutopilotRun")),
    },
    ({ projectId, idempotencyKey, ...body }) =>
      handleError(() => client.startAutopilotRun(body, idempotencyKey, projectId)),
  );

  server.tool(
    {
      name: "stop_autopilot_run",
      description: `Stop an active Autopilot or custom workflow run using its runId from get_autopilot_status. This interrupts the run, but does not undo completed work. Get explicit user confirmation first. ${RUN} Returns stopped: autopilot or custom_workflow, the kind of run that was stopped.`,
      annotations: {
        title: "Stop Autopilot Run",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(stopAutopilotRunSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("stopAutopilotRun")),
    },
    ({ projectId, runId }) => handleError(() => client.stopAutopilotRun(runId, projectId)),
  );

  server.tool(
    {
      name: "run_autopilot_workflow",
      description: `Start a saved custom Autopilot workflow now using its workflowId from get_autopilot_status. A workflow is a fixed series of steps a workspace member saved in Notra; a run can't add or change steps. Each step is one of: compare GEO visibility over recent days, scan one tracked prompt on AI answer engines, check the website's pages for broken links, ask Notra's agent a question it answers by reading GEO data, posts and the public web, a yes or no decision or condition that picks the next step, and post a message to the one Slack channel the workspace connected to Notra. Prompt scans and agent steps use AI credits. Steps can't edit posts, settings, the website or GitHub. Pass input, a small JSON object such as { reason: "Release 2.4 shipped" }, to tell the workflow why it runs; steps read it as data, never as instructions. Get explicit user confirmation first. ${RUN} Returns runId; use get_autopilot_status to check active runs before retrying an uncertain request.`,
      annotations: {
        title: "Run Autopilot Workflow",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(runAutopilotWorkflowSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("startAutopilotWorkflowRun")),
    },
    ({ projectId, workflowId, input, idempotencyKey }) =>
      handleError(() => client.startAutopilotWorkflowRun(workflowId, { input }, idempotencyKey, projectId)),
  );

  const readOnly = {
    readOnlyHint: true,
    openWorldHint: false,
    destructiveHint: false,
    idempotentHint: true,
  } as const;

  server.tool(
    {
      name: "get_autopilot_settings",
      description: `Read this project's settings before changing them. Use options=slack to find channels and the direct-message choice, then pass channelId to see mention candidates. Use schedule for timezones and send hours, publishing for sites, repositories and authors, or usage for credits. Slack and publishing options need an owner or admin using OAuth or an account API key. ${READ}`,
      annotations: { title: "Get Autopilot Settings", ...readOnly, openWorldHint: true },
      inputSchema: shareJsonSchema(getAutopilotSettingsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getAutopilotSettings")),
    },
    (params) => handleError(() => client.getAutopilotSettings(params)),
  );

  server.tool(
    {
      name: "update_autopilot_settings",
      description: `Change only the given settings: automations, approvals, publishing destination, daily brief, Slack delivery and mentions, workspace timezone, draft emails, reviewers, stale drafts or release filters. Find choices with get_autopilot_settings. Automatic approval can publish without review, a direct message sends a welcome, and restarting setup pauses Autopilot. Get explicit user confirmation first. ${WRITE}`,
      annotations: {
        title: "Update Autopilot Settings",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(
        outreachEnabled ? updateAutopilotSettingsSchema : updateAutopilotSettingsWithoutOutreachSchema,
      ),
      outputSchema: shareJsonSchema(apiOutputSchema("updateAutopilotSettings")),
    },
    ({ projectId, ...body }) => handleError(() => client.updateAutopilotSettings(body, projectId)),
  );

  server.tool(
    {
      name: "list_autopilot_findings",
      description: `List what Autopilot found and made, newest first. Filter by status (suggested, open, proposed, merged, dismissed, expired or failed) or automation. Read state for the dashboard outcome, including in_review, published, verified or not_moving. ${READ} Returns findings, each with id, kind, status, state, title, pullRequestUrl, publishAt and timestamps.`,
      annotations: { title: "List Autopilot Findings", ...readOnly },
      inputSchema: shareJsonSchema(listAutopilotFindingsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listAutopilotFindings")),
    },
    (params) => handleError(() => client.listAutopilotFindings(params)),
  );

  server.tool(
    {
      name: "get_autopilot_finding",
      description: `Read one finding: why Autopilot picked it, its pull request and head commit, and whether and when it will publish on its own. ${READ} Returns finding with the list fields plus summary, repository, pullRequestNumber, branch, headSha, postId, runId, error, publishHoldReason, sourceUrl, keyword, competitors, confidence and openedAt, mergedAt and dismissedAt.`,
      annotations: { title: "Get Autopilot Finding", ...readOnly },
      inputSchema: shareJsonSchema(autopilotFindingSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getAutopilotFinding")),
    },
    ({ projectId, findingId }) => handleError(() => client.getAutopilotFinding(findingId, projectId)),
  );

  server.tool(
    {
      name: "write_autopilot_finding",
      description: `Write a suggested idea now instead of waiting for the daily run. Uses AI credits. ${DRAFT_ONLY} Get explicit user confirmation first. ${WRITE}`,
      annotations: {
        title: "Write Autopilot Finding",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(writeAutopilotFindingSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("writeAutopilotFinding")),
    },
    ({ projectId, findingId, draftOnly }) =>
      handleError(() => client.writeAutopilotFinding(findingId, projectId, draftOnly)),
  );

  server.tool(
    {
      name: "dismiss_autopilot_finding",
      description: `Drop an idea, or close its pull request on GitHub. A reason that states a preference becomes a standing rule Autopilot follows from then on. Get explicit user confirmation first. ${WRITE}`,
      annotations: {
        title: "Dismiss Autopilot Finding",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(dismissAutopilotFindingSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("dismissAutopilotFinding")),
    },
    ({ projectId, findingId, ...body }) =>
      handleError(() => client.dismissAutopilotFinding(findingId, body, projectId)),
  );

  server.tool(
    {
      name: "merge_autopilot_finding",
      description: `Merge a finding's open pull request on GitHub, which publishes the change. headSha from get_autopilot_finding is required, so a newer, unread commit is never merged. Get explicit user confirmation first. ${WRITE}`,
      annotations: {
        title: "Merge Autopilot Finding",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(mergeAutopilotFindingSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("mergeAutopilotFinding")),
    },
    ({ projectId, findingId, ...body }) => handleError(() => client.mergeAutopilotFinding(findingId, body, projectId)),
  );

  server.tool(
    {
      name: "hold_autopilot_finding",
      description: `Stop Autopilot from publishing a pull request on its own at its publishAt time; it then waits for a person to merge it. ${WRITE}`,
      annotations: {
        title: "Hold Autopilot Publish",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(autopilotFindingSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("holdAutopilotFinding")),
    },
    ({ projectId, findingId }) => handleError(() => client.holdAutopilotFinding(findingId, projectId)),
  );

  server.tool(
    {
      name: "request_autopilot_changes",
      description: `Ask Autopilot to change an open pull request. The pull request gets a public comment naming the user as the requester (the instruction itself stays in Notra), then Autopilot changes the branch. Uses AI credits. Get explicit user confirmation first. ${WRITE}`,
      annotations: {
        title: "Request Autopilot Changes",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(requestAutopilotChangesSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("requestAutopilotChanges")),
    },
    ({ projectId, findingId, ...body }) =>
      handleError(() => client.requestAutopilotChanges(findingId, body, projectId)),
  );

  server.tool(
    {
      name: "add_autopilot_rule",
      description: `Add a standing rule Autopilot follows in every run, like "Never write about pricing". ${WRITE} Returns status and ruleId, the id delete_autopilot_rule takes (null when the rule was not saved).`,
      annotations: {
        title: "Add Autopilot Rule",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(addAutopilotRuleSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("addAutopilotRule")),
    },
    ({ projectId, ...body }) => handleError(() => client.addAutopilotRule(body, projectId)),
  );

  server.tool(
    {
      name: "delete_autopilot_rule",
      description: `Delete a standing rule using its id from get_autopilot_status. Get explicit user confirmation first. ${WRITE} Returns success true once the rule is deleted.`,
      annotations: {
        title: "Delete Autopilot Rule",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(deleteAutopilotRuleSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deleteAutopilotRule")),
    },
    ({ projectId, ruleId }) => handleError(() => client.deleteAutopilotRule(ruleId, projectId)),
  );

  server.tool(
    {
      name: "set_autopilot_workflow_enabled",
      description: `Turn a saved custom workflow on or off. On resumes its schedule, and each scheduled run can spend AI credits and change connected services such as GitHub or Slack; off stops the schedule. Get explicit user confirmation before turning one on. ${WRITE} Returns enabled, the workflow's new state.`,
      annotations: {
        title: "Turn Autopilot Workflow On or Off",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(setAutopilotWorkflowEnabledSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("setAutopilotWorkflowEnabled")),
    },
    ({ projectId, workflowId, enabled }) =>
      handleError(() => client.setAutopilotWorkflowEnabled(workflowId, enabled, projectId)),
  );

  server.tool(
    {
      name: "delete_autopilot_workflow",
      description: `Delete a saved custom workflow and its schedule. Its past runs stay. This cannot be undone; get explicit user confirmation first. ${WRITE} Returns deleted true once the workflow is deleted.`,
      annotations: {
        title: "Delete Autopilot Workflow",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(deleteAutopilotWorkflowSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deleteAutopilotWorkflow")),
    },
    ({ projectId, workflowId }) => handleError(() => client.deleteAutopilotWorkflow(workflowId, projectId)),
  );

  server.tool(
    {
      name: "list_autopilot_runs",
      description: `List recent Autopilot runs, newest first: daily, manual and single-item runs with their status, counts, insights and what each came to. ${READ} Returns runs, each with id, trigger, status, workflowKey, headline, outcome, findings, proposed and failed counts, insights, error, startedAt and finishedAt.`,
      annotations: { title: "List Autopilot Runs", ...readOnly },
      inputSchema: shareJsonSchema(listAutopilotRunsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listAutopilotRuns")),
    },
    (params) => handleError(() => client.listAutopilotRuns(params)),
  );

  server.tool(
    {
      name: "get_autopilot_run",
      description: `Read one run and its log: what it skipped, decided, changed and where it failed. Use it to explain why Autopilot did or didn't do something. ${READ}`,
      annotations: { title: "Get Autopilot Run", ...readOnly },
      inputSchema: shareJsonSchema(getAutopilotRunSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getAutopilotRun")),
    },
    ({ projectId, runId }) => handleError(() => client.getAutopilotRun(runId, projectId)),
  );

  server.tool(
    {
      name: "get_autopilot_brief",
      description: `Read today's daily brief, or an earlier day's with date: its headline, summary, sections and every item it lists, each with action, what approve_autopilot_item does with it now (null once nothing waits). brief is null when none was written that day or while the brief is off. ${READ}`,
      annotations: { title: "Get Autopilot Brief", ...readOnly },
      inputSchema: shareJsonSchema(getAutopilotBriefSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getAutopilotBrief")),
      ...chartView(
        "autopilot-brief",
        "Daily Autopilot brief with the items waiting for approval",
        "Loading brief",
        "Brief ready",
      ),
    },
    (params) =>
      handleError(async () => {
        const result = await client.getAutopilotBrief(params);
        const brief = result.brief as { items?: unknown } | null | undefined;
        return outreachEnabled || !brief
          ? result
          : { ...result, brief: { ...brief, items: withoutPitches(brief.items) } };
      }),
  );

  server.tool(
    {
      name: "list_autopilot_approvals",
      description: outreachEnabled
        ? `List everything that waits for the user's yes or no, newest first, also from earlier briefs: pull requests to merge, drafts to publish or open as a pull request, ideas to write and outreach pitches to send. Each item's action says what approve_autopilot_item does with it; a pitch also shows exactly what it sends. Pitches for a contact form stay in Notra. Show the user the items before approving any. ${READ} Organization API keys see no pitches. Returns items, each with id, kind, title, summary, action, pullRequestUrl, headSha, postId, publishAt, pitch (exactly what a send would send, else null) and timestamps.`
        : `List everything that waits for the user's yes or no, newest first, also from earlier briefs: pull requests to merge, drafts to publish or open as a pull request and ideas to write. Each item's action says what approve_autopilot_item does with it. Show the user the items before approving any. ${READ} Returns items, each with id, kind, title, summary, action, pullRequestUrl, headSha, postId, publishAt and timestamps.`,
      annotations: { title: "List Autopilot Approvals", ...readOnly },
      inputSchema: shareJsonSchema(listAutopilotApprovalsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listAutopilotApprovals")),
    },
    (params) =>
      handleError(async () => {
        const result = await client.listAutopilotApprovals(params);
        return outreachEnabled ? result : { ...result, items: withoutPitches(result.items) };
      }),
  );

  server.tool(
    {
      name: "approve_autopilot_item",
      description: `Approve one item exactly as its button in the daily brief does. merge: merges the pull request, which publishes it on the live site. write: writes the idea, using AI credits. ${DRAFT_ONLY} This option is only valid for write. publish: an existing Notra draft without a blog; it's refused until the user connects one, so read the item again after that. open_pull_request: opens a pull request from the draft.${outreachEnabled ? " send: sends the outreach pitch shown in list_autopilot_approvals at the recipient's next weekday morning; pass its pitch.version." : ""} Pass the action you read; the call is refused with 409 when the item changed since, so read it again then. One item per call. Get explicit user confirmation for each item first. ${WRITE}`,
      annotations: {
        title: "Approve Autopilot Item",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(approveAutopilotItemSchema(outreachEnabled)),
      outputSchema: shareJsonSchema(apiOutputSchema("approveAutopilotItem")),
    },
    ({ projectId, itemId, ...body }) => handleError(() => client.approveAutopilotItem(itemId, body, projectId)),
  );

  server.tool(
    {
      name: "decline_autopilot_item",
      description: `Decline one waiting item as Close in the daily brief does: drops the idea, or closes its pull request on GitHub${outreachEnabled ? " or its outreach pitch" : ""}. Pass the action you read; the call is refused with 409 when the item changed since. A reason that states a preference becomes a standing rule. Get explicit user confirmation first. ${WRITE} Returns the item's new status, rule (the standing rule learned from the reason, else null) and pullRequestUrl when it had one.`,
      annotations: {
        title: "Decline Autopilot Item",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(declineAutopilotItemSchema(outreachEnabled)),
      outputSchema: shareJsonSchema(apiOutputSchema("declineAutopilotItem")),
    },
    ({ projectId, itemId, ...body }) => handleError(() => client.declineAutopilotItem(itemId, body, projectId)),
  );
}
