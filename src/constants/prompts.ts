import * as z from "zod";
import type { NotraPrompt } from "../types/prompt.js";
import { definePrompt } from "../utils/define-prompt.js";
import { GEO_ANALYTICS_SETUP_GUIDE, GEO_GLOSSARY_URI, GEO_REPORTING_GUIDE_URI } from "./geo-resources.js";

const project = z
  .string()
  .optional()
  .describe("The GEO project's name or ID, which the agent picks from list_projects when you leave it empty.");

const lines = (...parts: (string | false | undefined)[]) => parts.filter((part) => typeof part === "string").join("\n");

const geoHealthCheck = definePrompt({
  name: "geo-health-check",
  title: "GEO health check",
  description:
    "Report how visible the brand is in answers from ChatGPT, Claude, Gemini and the other tracked engines, what changed since the last scan and what to do next.",
  toolsets: ["geo"],
  schema: z.object({
    project,
    window: z
      .string()
      .optional()
      .describe(
        'The reporting window, such as "last 7 days", which defaults to the last 30 days when you leave it empty.',
      ),
  }),
  text: ({ project, window }) =>
    lines(
      `Run a GEO health check for ${project ? `the project "${project}"` : "my GEO project"} over the ${window ?? "last 30 days"}.`,
      "",
      `Before you call any tool, read ${GEO_GLOSSARY_URI} for how each metric is counted and ${GEO_REPORTING_GUIDE_URI} for which tools answer which question.`,
      "1. Call `whoami` to confirm the workspace, then call `list_projects` to find the project, and ask me which one I mean if more than one could match.",
      "2. Call `get_geo_snapshot` for the requested window. Use its engine rows, changes and sentiment. Visibility excludes unscored prompts while sentiment includes them.",
      "3. Call `list_geo_whats_next` for ranked actions. Use `get_geo_changes` if you need individual changes behind the last scan totals.",
      "4. Call `get_geo_competitor_share` with the same explicit window for share of voice. Retry missing sections with `get_geo_sentiment` or `get_geo_visibility_overview` only as needed.",
      '5. Call `list_geo_prompts` with `outcome: "losing"` to find the prompts we clearly lose, who wins them instead, why, and what to fix first.',
      "6. If the snapshot lacks evidence for a proposed fix, use `list_geo_content_gaps` to check which competitors appear on missed prompts. Gaps use their own 30-day window.",
      "",
      "Start the report with a summary of two lines, then add a table with the mention rate, visibility rate, avgPosition and number of checks for each engine, followed by our share of voice against the top competitors and the sentiment score, and finish with the three actions worth doing first.",
      "Scans, persona runs, sequence runs and content briefs use billed AI credits, so suggest them in the report and wait until I say yes before you start any of them.",
    ),
});

const changelogFromShipped = definePrompt({
  name: "changelog-from-shipped",
  title: "Changelog from what shipped",
  description:
    "Draft a changelog or blog post from recent GitHub activity and leave it as a draft, so nothing gets published.",
  toolsets: ["content"],
  schema: z.object({
    since: z
      .string()
      .optional()
      .describe(
        'How far back to look, such as "in the last 14 days" or "since v2.3", which defaults to the last 7 days when you leave it empty.',
      ),
    content_type: z
      .string()
      .optional()
      .describe("Whether to write a changelog or a blog post, which defaults to a changelog."),
    focus: z
      .string()
      .optional()
      .describe("The feature or audience the post should lead with, if you want one to come first."),
  }),
  text: ({ since, content_type, focus }) =>
    lines(
      `Draft a ${content_type ?? "changelog"} that covers what shipped ${since ?? "in the last 7 days"}${focus ? `, and lead with ${focus}` : ""}.`,
      "",
      "1. Call `whoami` to confirm the workspace, then call `list_integrations` to find the connected repositories.",
      "2. Call `list_github_activity` to get the pull requests and releases merged in that window, and show me the list grouped by theme without chores, dependency bumps or internal refactors.",
      "3. When I have confirmed the list, call `generate_post` with the confirmed pull requests in `selected_items.pull_request_numbers` and the confirmed releases in `selected_items.release_tag_names`, so the post covers only what I approved, and keep calling `get_post_generation_status` until the job is completed, failed or skipped. If it failed or was skipped, stop and tell me the reason in its `error`. If I name an author, call `list_post_authors` to find their ID.",
      "4. Call `get_post` and show me the draft.",
      "",
      "Leave the post as a draft, and ask me before you call `update_post`, `schedule_post`, `create_post_pull_request` or `publish_post_to_site`.",
    ),
});

const autopilotDailyBrief = definePrompt({
  name: "autopilot-daily-brief",
  title: "Autopilot daily brief",
  description:
    "Walk through today's Autopilot brief with you and approve or decline each waiting item only after you answer for it.",
  toolsets: ["autopilot"],
  schema: z.object({
    date: z.iso
      .date()
      .optional()
      .describe("The date of the brief as YYYY-MM-DD, which defaults to today when you leave it empty."),
  }),
  text: ({ date }) =>
    lines(
      `Go through my Autopilot daily brief for ${date ?? "today"} with me.`,
      "",
      `1. Call \`whoami\` to confirm the workspace, then call \`get_autopilot_brief\`${date ? ` with the date ${date}` : ""} and summarise its headline and each of its sections in a few lines.`,
      "2. For the same project, call `get_autopilot_status` and `list_autopilot_approvals` to check permissions and find everything still waiting on me, including items from earlier briefs.",
      "3. Show me each item's title, summary, link and proposed action. Wait for my answer before calling `act_on_autopilot_item` with that action and `decision` approve or decline. For a decline, pass my reason as `reason`.",
      "4. With an organization key, call the tool only for an approval when `canApproveDrafts` and the listed item's `canApprove` are both true. For merge, pass the listed `headSha` as `head_sha`. For declines or unsupported actions, ask an owner or admin to decide in the dashboard instead.",
      "",
      "Never approve or decline an item before I have answered for it, because merging, publishing and sending change GitHub, the live site or someone's inbox.",
    ),
});

const closeContentGap = definePrompt({
  name: "close-content-gap",
  title: "Close a content gap",
  description:
    "Find a prompt where AI answers name competitors and not the brand, plan a content brief for it and draft the post that should win it back.",
  toolsets: ["geo", "content"],
  schema: z.object({
    project,
    topic: z
      .string()
      .optional()
      .describe("The prompt or topic to target, which the agent picks from the biggest gaps when you leave it empty."),
  }),
  text: ({ project, topic }) =>
    lines(
      `Help me win back a prompt in AI answers${project ? ` for the project "${project}"` : ""}.`,
      "",
      "1. Call `whoami` to confirm the workspace, then call `list_projects` to find the project.",
      topic
        ? `2. Call \`list_geo_content_gaps\`, page through promptGaps and find the open prompt gap closest to "${topic}" and show me which competitors win it and how often.`
        : "2. Call `list_geo_content_gaps`, look through promptGaps for up to five open gaps with competitors, and let me pick one. Skip won gaps and active claims.",
      '3. For the gap we chose, call `list_geo_prompts` with `outcome: "losing"` to see why we lose it and which pages the engines cite, then `get_geo_prompt_result_detail` on one of its `evidence.checkIds`. The list is paged: pass `nextCursor` as `cursor` until you find the prompt or it is null. Only if the prompt is on none of the pages is it not clearly lost: call `list_geo_prompt_result_summaries` and open an answer that leaves us out.',
      '4. If the gap has a brief, read it with `get_geo_content_brief`. Otherwise ask me before calling `plan_geo_content_brief`, because it uses billed AI credits. Use `source_kind: "gap"`, the gap\'s `id` as `source_id`, its prompt as `topic` and `wait: false`. Poll `get_geo_content_brief` while planning.',
      "5. For a draft brief, show me the outline and ask for explicit approval before calling `approve_geo_content_brief`, because the writer uses billed AI credits. Poll `get_geo_content_brief` while approved or writing, even if a postId already exists. On failure stop and report `error`. On completion use `get_post` to show me the article, or report a missing postId if none is linked.",
      "",
      "Once the post is published, `get_geo_content_citations` shows whether engines cite it and `rescan_geo_prompt` checks the prompt again, but ask me before you start the rescan because it uses credits.",
    ),
});

const setupAnalytics = definePrompt({
  name: "setup-analytics",
  title: "Set up analytics",
  description:
    "Install Notra website analytics, AI crawler and referral tracking or MCP server analytics in this codebase, add the tracking token without pasting it into the chat and check that events arrive.",
  toolsets: ["geo"],
  schema: z.object({
    website: z
      .string()
      .optional()
      .describe("The site's URL, which the agent uses to find or create the project when you leave the project empty."),
    project,
    kinds: z
      .string()
      .optional()
      .describe(
        'What to track, such as "website and AI traffic" or "MCP server", which the agent asks about when you leave it empty.',
      ),
  }),
  text: ({ website, project, kinds }) =>
    lines(
      `Set up Notra analytics in this codebase${kinds ? ` for ${kinds}` : ""}${project ? ` in the project "${project}"` : website ? ` for ${website}` : ""}.`,
      "",
      GEO_ANALYTICS_SETUP_GUIDE,
    ),
});

export const PROMPTS: readonly NotraPrompt[] = [
  setupAnalytics,
  geoHealthCheck,
  changelogFromShipped,
  autopilotDailyBrief,
  closeContentGap,
];
