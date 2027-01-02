import * as z from "zod";

export const automationNotifySchema = z.strictObject({
  slack: z.boolean().describe("Post to the workspace's Slack notification channel after a successful run"),
  email: z.boolean().describe("Email workspace owners after a successful run"),
  slackFullText: z
    .boolean()
    .optional()
    .describe("Include the generated text in Slack instead of only a link. Defaults to false."),
});

export const automationProjectSchema = z
  .string()
  .trim()
  .min(1)
  .nullable()
  .optional()
  .describe("Project ID from list_projects. Omit on update to keep it. null writes for all projects.");
