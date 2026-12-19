type Args = Record<string, unknown>;

/**
 * Tool names merged in 1.7.0. Each old name stays callable, hidden from
 * tools/list, until 1.8.0: its arguments are rewritten for the new tool, which
 * validates and runs them. Calls are tracked under the old name.
 */
export const LEGACY_TOOL_ALIASES: Readonly<Record<string, { tool: string; args: (args: Args) => Args }>> = {
  get_geo_shopping_products: { tool: "get_geo_shopping", args: (args) => ({ ...args, view: "products" }) },
  get_geo_shopping_brands: { tool: "get_geo_shopping", args: (args) => ({ ...args, view: "brands" }) },
  get_geo_shopping_merchants: { tool: "get_geo_shopping", args: (args) => ({ ...args, view: "merchants" }) },
  get_geo_shopping_issues: { tool: "get_geo_shopping", args: (args) => ({ ...args, view: "issues" }) },
  write_autopilot_finding: { tool: "act_on_autopilot_finding", args: (args) => ({ ...args, action: "write" }) },
  dismiss_autopilot_finding: { tool: "act_on_autopilot_finding", args: (args) => ({ ...args, action: "dismiss" }) },
  merge_autopilot_finding: { tool: "act_on_autopilot_finding", args: (args) => ({ ...args, action: "merge" }) },
  hold_autopilot_finding: { tool: "act_on_autopilot_finding", args: (args) => ({ ...args, action: "hold" }) },
  request_autopilot_changes: {
    tool: "act_on_autopilot_finding",
    args: (args) => ({ ...args, action: "request_changes" }),
  },
  run_autopilot_workflow: { tool: "act_on_autopilot_workflow", args: (args) => ({ ...args, action: "run" }) },
  set_autopilot_workflow_enabled: {
    tool: "act_on_autopilot_workflow",
    args: ({ enabled, ...args }) => ({ ...args, action: enabled === true ? "enable" : "disable" }),
  },
  delete_autopilot_workflow: { tool: "act_on_autopilot_workflow", args: (args) => ({ ...args, action: "delete" }) },
  approve_autopilot_item: { tool: "act_on_autopilot_item", args: (args) => ({ ...args, decision: "approve" }) },
  decline_autopilot_item: { tool: "act_on_autopilot_item", args: (args) => ({ ...args, decision: "decline" }) },
  add_autopilot_rule: { tool: "update_autopilot_rules", args: (args) => ({ ...args, action: "add" }) },
  delete_autopilot_rule: { tool: "update_autopilot_rules", args: (args) => ({ ...args, action: "delete" }) },
  archive_geo_persona: { tool: "update_geo_persona", args: (args) => ({ ...args, archived: true }) },
  restore_geo_persona: { tool: "update_geo_persona", args: (args) => ({ ...args, archived: false }) },
  accept_geo_name_collision: { tool: "resolve_geo_name_collision", args: (args) => ({ ...args, action: "accept" }) },
  dismiss_geo_name_collision: { tool: "resolve_geo_name_collision", args: (args) => ({ ...args, action: "dismiss" }) },
  accept_geo_prompt_suggestion: {
    tool: "resolve_geo_prompt_suggestion",
    args: (args) => ({ ...args, action: "accept" }),
  },
  dismiss_geo_prompt_suggestion: {
    tool: "resolve_geo_prompt_suggestion",
    args: (args) => ({ ...args, action: "dismiss" }),
  },
  report_geo_content_agent_failure: { tool: "release_geo_content_claim", args: (args) => args },
  list_geo_shelf_next: { tool: "list_geo_shelf", args: (args) => ({ ...args, view: "next" }) },
  get_geo_web_analytics_utm: {
    tool: "get_geo_web_analytics_breakdowns",
    args: ({ dimension, ...args }) => ({ ...args, utm_dimension: dimension }),
  },
};
