import * as z from "zod";
import type { NotraClient } from "../notra-client.js";
import { notificationUpdate, settingsDirectory } from "../schemas/settings.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";
import { handleError } from "../utils/mcp.js";
import { isWorkspaceSelectionRequired } from "../utils/organization.js";
import { apiOutputSchema } from "../utils/output-schema.js";
import { getRequestAuth, isToolVisible } from "../utils/request-scope.js";

const geoTools = ["list_projects", "get_geo_settings", "preview_geo_settings", "update_geo_settings"];
const sections: Record<string, string[]> = {
  account: [],
  appearance: [],
  "account-api-keys": [],
  general: ["whoami"],
  members: ["list_members", "list_invitations"],
  "white-label": [],
  notifications: [
    "get_notification_settings",
    "update_notification_settings",
    "list_alerts",
    "list_alert_destinations",
    "create_alert",
    "update_alert",
    "delete_alert",
  ],
  attachments: [],
  webhooks: [
    "list_webhook_endpoints",
    "create_webhook_endpoint",
    "list_webhook_deliveries",
    "get_webhook_delivery",
    "retry_webhook_delivery",
    "delete_webhook_endpoint",
  ],
  "geo-brand": [...geoTools, "get_brand_identity", "update_brand_identity", "list_geo_products"],
  "geo-models": [...geoTools, "list_geo_engines"],
  "geo-tracking": [...geoTools, "list_geo_languages", "list_geo_prompt_translations"],
  billing: [],
  usage: [],
  "usage-alerts": [],
  credits: ["get_credits"],
};
const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true };
const emptyInput = shareJsonSchema(z.strictObject({}));

export function registerSettingsDirectory(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_settings",
      description:
        "Find workspace settings, related tools enabled on this connection and dashboard links. This is a directory, not an access grant: roles, scopes and plan still apply. For actions without a tool, give the user the link; never ask for credentials. Opt in with ?toolsets=…,admin for admin tools or ?toolsets=…,setup for webhook creation and workflow definitions. If selectionRequired, ask which workspace to use first.",
      annotations: { title: "List Settings", ...readOnly },
      inputSchema: emptyInput,
      outputSchema: shareJsonSchema(settingsDirectory),
    },
    () =>
      handleError(async () => {
        const context = await client.getWorkspaceContext();
        if (isWorkspaceSelectionRequired(context, getRequestAuth())) {
          return { workspaceId: null, selectionRequired: true, sections: [] };
        }
        const { id, slug } = context.currentWorkspace;
        return {
          workspaceId: id,
          selectionRequired: false,
          sections: Object.entries(sections).map(([section, tools]) => ({
            section,
            dashboardUrl: `https://app.usenotra.com/${encodeURIComponent(slug)}?settings=${section}`,
            tools: tools.filter(isToolVisible),
          })),
        };
      }),
  );
}

export function registerNotificationTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "get_notification_settings",
      description:
        "Read the selected workspace's scheduled content, GEO and Autopilot email toggles. Excludes personal marketing consent. Requires notifications.read. A toggle is true when that email is on.",
      annotations: { title: "Get Notification Settings", ...readOnly },
      inputSchema: emptyInput,
      outputSchema: shareJsonSchema(apiOutputSchema("getNotificationSettings")),
    },
    () => handleError(() => client.getNotificationSettings()),
  );
  server.tool(
    {
      name: "update_notification_settings",
      description:
        "Change only the specified workspace-wide email toggles. Confirm the workspace and exact changes first, especially before silencing failure or usage alerts. Requires notifications.write and the owner's OAuth connection or account key. The expected ID checks the selected workspace; it cannot switch workspaces.",
      annotations: {
        title: "Update Notification Settings",
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(notificationUpdate),
      outputSchema: shareJsonSchema(apiOutputSchema("updateNotificationSettings")),
    },
    (input) => handleError(() => client.updateNotificationSettings(input)),
  );
}
