export const TOOLSET_VALUES = ["content", "geo", "autopilot", "settings", "core", "admin"] as const;

/** Opt-in toolsets: enabled only when named in `?toolsets=` or NOTRA_MCP_TOOLSETS. */
export const OPT_IN_TOOLSETS: ReadonlySet<string> = new Set(["admin"]);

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

/** Rarely used setup and destructive tools, moved out of the default catalog into `admin`. */
export const ADMIN_TOOLS: ReadonlySet<string> = new Set([
  "upsert_site_author",
  "delete_site_author",
  "import_site_authors",
  "set_site_author_page",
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
  "generate_geo_personas",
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
  "update_feedback",
]);
