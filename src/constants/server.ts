export const SERVER_INSTRUCTIONS = [
  "Notra: write, schedule and publish content, and track how AI assistants mention a brand (GEO).",
  "Use `list_settings` to find settings tools or hand off to the dashboard. Confirm the workspace and exact notification changes with the user before updating. Never ask for keys or login codes.",
  "Confirm with the user before scans, sequence or persona runs, persona generation and content briefs (they use billed AI credits), and before `publish_site_design` or `force`. Only call `submit_feedback` when the user explicitly asks, with content they approved. Never send secrets, credentials, payment or health data, or unrelated personal information through tool inputs.",
  "Content: `list_integrations`, then `list_github_activity` shows what shipped. Draft with `create_post` or let Notra draft with `generate_post`, then publish with `update_post` or `schedule_post`.",
  "Sites (hosted blogs and changelogs): start with `list_sites`. `preview_post_on_site` builds a private preview, `publish_post_to_site` opens a publishing pull request, `get_site_deployment` explains failed builds. Author edits stay unpublished until `publish_site_design`; credit an author with its `site:<id>` ref in `update_post`'s `authorIds`.",
  "Autopilot: start with `get_autopilot_status` for settings, active runs, findings, custom workflows and rules. `update_autopilot_settings` changes only the fields given. Review work with `list_autopilot_findings`, `get_autopilot_finding` and `get_autopilot_brief`; explain what a run did with `list_autopilot_runs` and `get_autopilot_run`. Confirm with the user before starting or stopping a run, merging, dismissing, requesting changes, setting an approval to auto, or deleting: these can spend credits or change GitHub or the live site.",
  "GEO: start with `list_projects`, then `get_geo_snapshot` for a diagnosis and next actions. `create_geo_scan` starts a scan; visibility tools return results. Prefer prompt-result summaries plus targeted detail. Read the `notra://geo/glossary` resource for how each metric is computed and each tool's default window, and `notra://geo/reporting-guide` for which tools answer common questions. GEO needs a workspace (OAuth, an organization API key, or an account API key with a selected workspace) and the GEO plan.",
  "Multi-workspace account keys: call `list_workspaces` on /mcp and ask which workspace to use. Send its id or slug in X-Notra-Organization-Id on each HTTP request; no second connection is needed. For fixed clients use /mcp/<slug> (HTTP) or NOTRA_ORGANIZATION_ID (stdio). `whoami` confirms the selected workspace; while none is selected it returns selectionRequired true and no workspace.",
].join("\n\n");

export const OUTREACH_INSTRUCTIONS =
  "Outreach: start with `list_outreach_pitches` to review pitches; `log_outreach_contact` records someone the user contacted themselves. Confirm with the user before sending a pitch: it emails someone outside the company.";

export const SERVER_TITLE = "Notra";
export const SERVER_DESCRIPTION =
  "Turn shipped work into blog posts, changelogs and social posts, publish them to hosted Notra Sites, and track how ChatGPT, Claude, Perplexity and Gemini mention your brand, competitors and content gaps.";
export const SERVER_WEBSITE_URL = "https://www.usenotra.com";
export const SERVER_DOCUMENTATION_URL = "https://www.usenotra.com/docs";
export const SERVER_ICON_SVG_URL = "https://www.usenotra.com/favicon.svg";
const SERVER_ICON_PNG_URL = "https://www.usenotra.com/apple-icon.png";
export const SERVER_FAVICON_URL = "https://www.usenotra.com/favicon.ico";
export const SERVER_ICONS = [
  { src: SERVER_ICON_SVG_URL, mimeType: "image/svg+xml", sizes: ["any"] },
  { src: SERVER_ICON_PNG_URL, mimeType: "image/png", sizes: ["180x180"] },
];

export const SERVER_REGISTRY_NAME = "io.github.usenotra/notra";
export const SERVER_CARD_DESCRIPTION =
  "Write and publish content from shipped work, and track your brand's AI search visibility.";
export const SERVER_REPOSITORY_URL = "https://github.com/usenotra/notra-mcp";
export const SERVER_CARD_SCHEMA_URL = "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json";
export const SERVER_CARD_CONTENT_TYPE = "application/mcp-server-card+json";
export const AI_CATALOG_CONTENT_TYPE = "application/ai-catalog+json";
/** Pre-connection summary for the server card, by toolset. Tool lists still come from tools/list. */
export const SERVER_CAPABILITY_SUMMARY = {
  content:
    "Posts, AI post generation from GitHub and Linear activity, scheduling, hosted Notra Sites with previews and publishing, brand identities, integrations, schedules, event triggers, webhooks, skills and the feedback inbox.",
  geo: "GEO projects, prompts, sequences and personas, scans, visibility, share of voice, sentiment, content gaps and briefs, cited sources and shelf space, ChatGPT Shopping, agent readiness, AI traffic, website and MCP server analytics.",
  autopilot: "Autopilot settings, findings, rules, workflows, runs and the daily brief, with opt-in outreach.",
  settings: "Read and update workspace notification settings.",
  resources:
    "notra://geo/glossary (metric definitions and default windows) and notra://geo/reporting-guide (which tools to call).",
};

export const SERVER_DIRECTORY_LISTINGS = {
  chatgpt: "https://chatgpt.com/plugins/plugin_asdk_app_6ad054bf08248191a320ed1334e3ffde",
  claude: "https://claude.ai/directory/notra",
  composio: "https://composio.dev/toolkits/notra",
};
