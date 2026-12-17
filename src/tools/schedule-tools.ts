import {
  listSchedulesSchema,
  schedulePayloadSchema,
  updateScheduleSchema,
  deleteScheduleSchema,
  runScheduleSchema,
  listScheduleRunsSchema,
} from "../schemas/schedule.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";
import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";
import { pagedOutput } from "../schemas/pagination.js";
import { pageTargets } from "../utils/pagination.js";

export function registerScheduleTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_schedules",
      description:
        "List content generation schedules with their name, cron timing, GitHub and Linear targets, output type, brand identity, publishing settings and enabled and autoPublish flags. repositoryMap labels each GitHub integration ID the page targets with its owner/repo. Optionally filter by GitHub integration IDs. Returns schedules (each with id, name, sourceConfig.cron, targets, outputType, outputConfig, enabled, autoPublish, lookbackWindow and timestamps), repositoryMap, and the organization the schedules belong to. Pages with limit and cursor: pass nextCursor until it is null; totalCount counts every row.",
      annotations: {
        title: "List Schedules",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listSchedulesSchema),
      outputSchema: shareJsonSchema(pagedOutput("listSchedules")),
    },
    ({ repositoryIds, limit, cursor }) =>
      handleError(async () => pageTargets(await client.listSchedules({ repositoryIds }), "schedules", limit, cursor)),
  );

  server.tool(
    {
      name: "create_schedule",
      description:
        "Create a content generation schedule using a cron-style daily, weekly, or monthly trigger. It reads from GitHub repositories (targets.repositoryIds), Linear integrations (targets.linearIntegrationIds), or both; get IDs from list_integrations. Generation uses AI credits. When autoPublish is true, generated content is only marked as published in Notra. With outputConfig.site set, each generated blog post or changelog opens a pull request on that Site's repository, with or without autoPublish. An enabled schedule keeps running until it is paused with update_schedule or deleted. Returns the created schedule (id, name, sourceConfig, targets, outputType, outputConfig, enabled, autoPublish, lookbackWindow and timestamps) and the organization it belongs to.",
      annotations: {
        title: "Create Schedule",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(schedulePayloadSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createSchedule")),
    },
    (params) => handleError(() => client.createSchedule(params)),
  );

  server.tool(
    {
      name: "update_schedule",
      description:
        "Update an existing content generation schedule. Only the fields you pass change, and fields you leave out stay as they are; for example { scheduleId, enabled: false } pauses it. targets and outputConfig merge field by field, sourceConfig replaces the cron as a whole, and null clears an outputConfig field. When autoPublish is true, future generated content is only marked as published in Notra. With outputConfig.site set, each generated blog post or changelog opens a pull request on that Site's repository, with or without autoPublish. Returns the updated schedule, with the same fields as create_schedule, and the organization it belongs to.",
      annotations: {
        title: "Update Schedule",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updateScheduleSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateSchedule")),
    },
    ({ scheduleId, ...body }) => handleError(() => client.updateSchedule(scheduleId, body)),
  );

  server.tool(
    {
      name: "delete_schedule",
      description:
        "Confirm the workspace and target with the user first. Permanently delete a content generation schedule so it no longer runs; it cannot be restored. To stop it temporarily, set enabled to false with update_schedule instead. Returns the deleted schedule's id and the organization it belonged to.",
      annotations: {
        title: "Delete Schedule",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(deleteScheduleSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deleteSchedule")),
    },
    ({ scheduleId }) => handleError(() => client.deleteSchedule(scheduleId)),
  );

  server.tool(
    {
      name: "run_schedule",
      description:
        "Run an enabled content generation schedule once right now, outside its cron timing. Generation uses AI credits. When the schedule has autoPublish on, the result is marked as published in Notra, like a scheduled run. Returns the runId and the organization; follow it with list_schedule_runs until its status leaves running. If the call fails, check list_schedule_runs before retrying, because the run may have started anyway.",
      annotations: {
        title: "Run Schedule",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(runScheduleSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("runSchedule")),
    },
    ({ scheduleId }) => handleError(() => client.runSchedule(scheduleId)),
  );

  server.tool(
    {
      name: "list_schedule_runs",
      description:
        "List a schedule's most recent runs, newest first. Returns runs (each with id, status, title, postId of the draft post it created for use with get_post, errorMessage, manual for on-demand runs rather than scheduled ones, startedAt and finishedAt) and the organization.",
      annotations: {
        title: "List Schedule Runs",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listScheduleRunsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listScheduleRuns")),
    },
    ({ scheduleId, limit }) => handleError(() => client.listScheduleRuns(scheduleId, { limit })),
  );
}
