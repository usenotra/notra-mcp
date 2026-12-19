import * as z from "zod";
import { apiResponseDescription } from "../utils/output-schema.js";

const toggle = (key: string) => z.boolean().describe(apiResponseDescription("getNotificationSettings", key));

export const notificationSettings = z.object({
  scheduledContentCreation: toggle("scheduledContentCreation"),
  scheduledContentFailed: toggle("scheduledContentFailed"),
  scheduledContentSkipped: toggle("scheduledContentSkipped"),
  dailySummary: toggle("dailySummary"),
  autopilotDrafts: toggle("autopilotDrafts"),
  autopilotUsage: toggle("autopilotUsage"),
});

export const notificationUpdate = z.strictObject({
  expectedWorkspaceId: z.string().min(1).max(255).describe("Workspace ID from list_settings or whoami, not its slug"),
  changes: notificationSettings
    .partial()
    .strict()
    .refine((changes) => Object.keys(changes).length > 0, "Provide at least one notification setting")
    .describe("Toggles to change. Omitted toggles keep their current value; read them with get_notification_settings"),
});

export const settingsDirectory = z.object({
  workspaceId: z.string().nullable().describe("Selected workspace ID, or null when selectionRequired is true"),
  selectionRequired: z.boolean().describe("True when no workspace is selected yet; sections is then empty"),
  sections: z
    .array(
      z.object({
        section: z.string().describe("Settings section key"),
        dashboardUrl: z.string().describe("Link to this section in the Notra dashboard"),
        tools: z.array(z.string()).describe("Tools on this connection for the section; empty means dashboard only"),
      }),
    )
    .describe("Every settings section with its dashboard link and related tools"),
});

export type NotificationUpdate = z.infer<typeof notificationUpdate>;
