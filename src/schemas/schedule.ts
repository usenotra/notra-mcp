import * as z from "zod";
import { GENERATABLE_CONTENT_TYPE_VALUES } from "../constants/post.js";
import { automationNotifySchema, automationProjectSchema } from "./automation.js";
import { listPageInput } from "./pagination.js";

const scheduleCronConfigSchema = z
  .strictObject({
    frequency: z
      .enum(["daily", "weekly", "monthly", "custom"])
      .describe(
        "How often the schedule runs: daily, weekly on dayOfWeek, monthly on dayOfMonth, or custom every intervalDays",
      ),
    intervalDays: z.number().int().min(2).max(90).optional().describe("Days between runs. Required for custom."),
    anchorDate: z.iso.date().optional().describe("Date the custom interval counts from (YYYY-MM-DD)."),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .optional()
      .describe("IANA time zone for the schedule, such as Europe/Berlin. Defaults to UTC."),
    hour: z.number().int().min(0).max(23).describe("Hour of the day in the schedule's time zone"),
    minute: z.number().int().min(0).max(59).describe("Minute past the hour"),
    dayOfWeek: z
      .number()
      .int()
      .min(0)
      .max(6)
      .optional()
      .describe("Day of the week a weekly schedule runs, counting Sunday as 0. Required when frequency is weekly."),
    dayOfMonth: z
      .number()
      .int()
      .min(1)
      .max(31)
      .optional()
      .describe("Day of the month a monthly schedule runs. Required when frequency is monthly."),
  })
  .superRefine((cron, ctx) => {
    if (cron.frequency === "custom" && cron.intervalDays === undefined) {
      ctx.addIssue({ code: "custom", path: ["intervalDays"], message: "Custom schedules require intervalDays" });
    }
    if (cron.frequency === "weekly" && cron.dayOfWeek === undefined) {
      ctx.addIssue({ code: "custom", path: ["dayOfWeek"], message: "Weekly schedules require dayOfWeek" });
    }
    if (cron.frequency === "monthly" && cron.dayOfMonth === undefined) {
      ctx.addIssue({ code: "custom", path: ["dayOfMonth"], message: "Monthly schedules require dayOfMonth" });
    }
  });

const integrationIdsSchema = z.array(z.string().min(1));
const repositoryIdsDescription =
  "GitHub integration IDs to generate from, taken from the github array of list_integrations";
const linearIntegrationIdsDescription =
  "Linear integration IDs to generate from, taken from the linear array of list_integrations";

const scheduleSourceConfigSchema = z
  .strictObject({
    cron: scheduleCronConfigSchema.describe(
      "When the schedule runs: frequency plus local hour and minute, with dayOfWeek for weekly or dayOfMonth for monthly",
    ),
  })
  .describe("Cron trigger configuration");

const outputTypeSchema = z
  .enum(GENERATABLE_CONTENT_TYPE_VALUES)
  .describe("Kind of post each run writes, such as a changelog or a LinkedIn post");
const publishDestinationDescription =
  "Deprecated and ignored. To publish generated posts to a Notra Site, set outputConfig.site instead.";
const publishDestinationSchema = z.enum(["webflow", "framer", "custom"]).describe(publishDestinationDescription);
const lookbackWindowSchema = z
  .enum(["current_day", "yesterday", "last_7_days", "last_14_days", "last_30_days"])
  .describe(
    "How far back each run looks for GitHub and Linear activity to write about. The last 7 days are used when it is not set.",
  );

const instructionsSchema = z.string().trim().min(1).max(2000).describe("Writing instructions applied to every run.");

export const schedulePayloadSchema = z.strictObject({
  projectId: automationProjectSchema,
  name: z.string().min(1).max(120).describe("Label for the schedule shown in Notra"),
  sourceType: z
    .literal("cron")
    .describe("How the schedule is triggered; cron runs it on the timing in sourceConfig.cron"),
  sourceConfig: scheduleSourceConfigSchema,
  targets: z
    .strictObject({
      repositoryIds: integrationIdsSchema.optional().describe(repositoryIdsDescription),
      linearIntegrationIds: integrationIdsSchema
        .optional()
        .describe(`${linearIntegrationIdsDescription}. Omit to read every enabled Linear integration; [] reads none.`),
    })
    .refine(
      ({ repositoryIds, linearIntegrationIds }) =>
        (repositoryIds?.length ?? 0) > 0 || (linearIntegrationIds?.length ?? 0) > 0,
      { message: "Set at least one GitHub or Linear integration" },
    )
    .describe("Data sources the schedule reads from: GitHub, Linear, or both"),
  outputType: outputTypeSchema,
  outputConfig: z
    .strictObject({
      instructions: instructionsSchema.optional(),
      notify: automationNotifySchema.optional(),
      publishDestination: publishDestinationSchema.optional(),
      brandVoiceId: z
        .string()
        .min(1)
        .optional()
        .describe(
          "Brand identity ID, from list_brand_identities, whose voice each run writes in. Omit to use the default brand identity.",
        ),
      site: z
        .strictObject({
          siteId: z.string().min(1).describe("Notra Site ID, from list_sites"),
          autoMerge: z
            .boolean()
            .optional()
            .describe(
              "Merge each pull request without a person once every check passed, the Site preview built, only the post's files changed and the workspace is under its daily auto-merge limit; otherwise it stays open and the workspace is emailed. Defaults to false. Set true only when the user explicitly asked to publish without review.",
            ),
        })
        .optional()
        .describe(
          "Open a pull request on this Notra Site's GitHub repository for each generated blog post or changelog; other output types are skipped. A person merges it; with autoMerge true, Notra merges it only once every auto-merge guard passes and otherwise leaves it open for a person. Works with or without autoPublish.",
        ),
    })
    .optional()
    .describe("Optional publishing and voice settings"),
  enabled: z.boolean().describe("true to run the schedule on its timing, false to create it paused"),
  autoPublish: z
    .boolean()
    .optional()
    .describe(
      "Mark generated changelogs and blog posts as published in Notra instead of saving them as drafts; other output types stay drafts. It publishes nothing outside Notra: to open a pull request on a Notra Site's repository, set outputConfig.site, which works with or without autoPublish. Defaults to false.",
    ),
  lookbackWindow: lookbackWindowSchema.optional(),
});

export const listSchedulesSchema = z.strictObject({
  repositoryIds: z
    .array(z.string().min(1))
    .optional()
    .describe(
      "Only return schedules that read from these GitHub integration IDs, from the github array of list_integrations. Omit to list all schedules.",
    ),
  ...listPageInput,
});

export const updateScheduleSchema = z
  .strictObject({
    projectId: automationProjectSchema,
    sourceType: schedulePayloadSchema.shape.sourceType.optional(),
    scheduleId: z.string().min(1).describe("ID of the schedule to change, as returned by list_schedules"),
    name: z
      .string()
      .min(1)
      .max(120)
      .optional()
      .describe("New display name for the schedule in Notra. Omit to keep the current name."),
    sourceConfig: scheduleSourceConfigSchema.optional().describe("Replaces the cron configuration as a whole"),
    targets: z
      .strictObject({
        repositoryIds: integrationIdsSchema
          .optional()
          .describe(`${repositoryIdsDescription}. Replaces the current GitHub targets; omit to keep them.`),
        linearIntegrationIds: integrationIdsSchema
          .optional()
          .describe(
            `${linearIntegrationIdsDescription}. Replaces the current Linear targets; omit to keep them, [] removes them.`,
          ),
      })
      .optional()
      .describe("Data source changes; the schedule must keep at least one GitHub or Linear integration"),
    outputType: outputTypeSchema.optional(),
    outputConfig: z
      .strictObject({
        instructions: instructionsSchema.nullish(),
        notify: automationNotifySchema.nullish(),
        publishDestination: publishDestinationSchema
          .nullable()
          .optional()
          .describe(`${publishDestinationDescription} null clears it; omit to keep it.`),
        brandVoiceId: z
          .string()
          .min(1)
          .nullable()
          .optional()
          .describe(
            "Brand identity ID, from list_brand_identities, whose voice each run writes in. null switches to the default brand identity; omit to keep it.",
          ),
        site: z
          .strictObject({
            siteId: z.string().min(1).describe("Notra Site ID, from list_sites"),
            autoMerge: z
              .boolean()
              .optional()
              .describe(
                "Merge each pull request without a person once every check passed, the Site preview built, only the post's files changed and the workspace is under its daily auto-merge limit; otherwise it stays open and the workspace is emailed. Defaults to false. Set true only when the user explicitly asked to publish without review.",
              ),
          })
          .nullable()
          .optional()
          .describe(
            "Open a pull request on this Notra Site's GitHub repository for each generated blog post or changelog; other output types are skipped. A person merges it; with autoMerge true, Notra merges it only once every auto-merge guard passes and otherwise leaves it open for a person. Works with or without autoPublish. null removes it; omit to keep it.",
          ),
      })
      .nullable()
      .optional()
      .describe("Merged field by field into the current settings; null clears a field, or all of them"),
    enabled: z.boolean().optional().describe("false pauses the schedule and true resumes it. Omit to leave it as is."),
    autoPublish: z
      .boolean()
      .optional()
      .describe(
        "Mark generated changelogs and blog posts as published in Notra instead of saving them as drafts; other output types stay drafts. It publishes nothing outside Notra: to open a pull request on a Notra Site's repository, set outputConfig.site, which works with or without autoPublish. Omit to keep the current setting.",
      ),
    lookbackWindow: lookbackWindowSchema.optional(),
  })
  .refine(({ scheduleId: _scheduleId, ...fields }) => Object.values(fields).some((value) => value !== undefined), {
    message: "Pass at least one field to update",
  });

export const deleteScheduleSchema = z.strictObject({
  scheduleId: z.string().min(1).describe("ID of the schedule to delete, as returned by list_schedules"),
});

export const runScheduleSchema = z.strictObject({
  scheduleId: z.string().min(1).describe("ID of the enabled schedule to run now, as returned by list_schedules"),
});

export const listScheduleRunsSchema = z.strictObject({
  scheduleId: z.string().min(1).describe("ID of the schedule whose runs to list, as returned by list_schedules"),
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe("Number of the most recent runs to return. Defaults to 10."),
});

export const listAutomationRunsSchema = z.strictObject({
  automationId: z.string().min(1).optional().describe("Only this schedule, event trigger or alert."),
  projectId: z.string().min(1).optional().describe("Only this project and automations covering every project."),
  status: z.enum(["running", "success", "failed", "skipped"]).optional(),
  cursor: z.string().min(1).optional().describe("nextCursor from the previous page."),
  limit: z.number().int().min(1).max(100).optional().describe("Page size. Defaults to 25."),
});
