import * as z from "zod";

export const notificationSettings = z.object({
  scheduledContentCreation: z.boolean(),
  scheduledContentFailed: z.boolean(),
  scheduledContentSkipped: z.boolean(),
  dailySummary: z.boolean().describe("Daily GEO summary"),
  autopilotDrafts: z.boolean(),
  autopilotUsage: z.boolean(),
});

export const notificationUpdate = z.strictObject({
  expectedWorkspaceId: z.string().min(1).max(255).describe("Workspace ID from list_settings or whoami, not its slug"),
  changes: notificationSettings
    .partial()
    .strict()
    .refine((changes) => Object.keys(changes).length > 0, "Provide at least one notification setting"),
});

export const settingsDirectory = z.object({
  workspaceId: z.string().nullable(),
  selectionRequired: z.boolean(),
  sections: z.array(z.object({ section: z.string(), dashboardUrl: z.string(), tools: z.array(z.string()) })),
});

export type NotificationUpdate = z.infer<typeof notificationUpdate>;
