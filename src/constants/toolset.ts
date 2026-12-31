export const TOOLSET_VALUES = ["content", "geo", "autopilot", "settings", "core", "admin", "coding", "setup"] as const;

/** Opt-in toolsets: enabled only when named in `?toolsets=` or NOTRA_MCP_TOOLSETS. */
export const OPT_IN_TOOLSETS: ReadonlySet<string> = new Set(["admin", "coding", "setup"]);

export const SETUP_ONLY_TOOLS: ReadonlySet<string> = new Set(["create_webhook_endpoint"]);

export const SETUP_SHARED_TOOLS: ReadonlySet<string> = new Set([
  "get_autopilot_workflow",
  "save_autopilot_workflow",
  "list_webhook_endpoints",
  "list_projects",
  "get_autopilot_status",
  "list_geo_prompts",
]);

export const CORE_TOOLS = new Set([
  "list_projects",
  "get_geo_snapshot",
  "get_geo_visibility_overview",
  "get_geo_search_console",
  "query_geo_search_console_analytics",
  "list_posts",
  "get_post",
  "create_post",
  "update_post",
]);

export const CODING_TOOLS: ReadonlySet<string> = new Set([
  ...CORE_TOOLS,
  "list_events",
  "list_geo_whats_next",
  "get_geo_whats_next_item",
  "update_geo_whats_next_item",
  "get_geo_agent_readiness",
  "list_geo_content_gaps",
  "get_geo_content_brief",
  "claim_geo_content",
  "release_geo_content_claim",
  "list_autopilot_findings",
  "claim_autopilot_finding",
  "get_autopilot_finding",
  "release_autopilot_finding",
  "report_autopilot_finding_shipped",
  "get_post_schedule",
  "list_post_authors",
  "list_sites",
  "list_site_authors",
  "preview_post_on_site",
  "get_site_post_preview",
  "publish_post_to_site",
  "get_site_publication",
  "get_post_agent_reach",
  "get_geo_changes",
  "list_geo_prompt_result_summaries",
  "get_geo_prompt_result_detail",
  "list_geo_shelf_sources",
  "get_geo_web_analytics",
  "get_geo_web_analytics_breakdowns",
  "get_geo_traffic_overview",
]);

/** Rarely used setup and destructive tools, moved out of the default catalog into `admin`. */
export const ADMIN_TOOLS: ReadonlySet<string> = new Set([
  "upsert_site_author",
  "delete_site_author",
  "import_site_authors",
  "set_site_author_page",
  "update_site_branding",
  "upload_site_image",
  "publish_site_design",
  "deploy_site",
  "redeploy_site_deployment",
  "update_site_sections",
  "create_github_integration",
  "delete_integration",
  "delete_webhook_endpoint",
  "retry_webhook_delivery",
  "create_event_trigger",
  "update_event_trigger",
  "delete_event_trigger",
  "create_schedule",
  "update_schedule",
  "delete_schedule",
  "run_schedule",
  "run_geo_persona",
  "create_geo_sequence",
  "update_geo_sequence",
  "delete_geo_sequence",
  "run_geo_sequence",
  "create_brand_color",
  "update_brand_color",
  "delete_brand_color",
  "delete_project",
  "delete_brand_identity",
]);
