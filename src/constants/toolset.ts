export const TOOLSET_VALUES = ["content", "geo", "autopilot", "settings", "core"] as const;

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
