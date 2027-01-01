import * as z from "zod";
import { EVENT_LIST_MAX_LIMIT } from "../constants/event.js";
import { WEBHOOK_EVENT_VALUES } from "../constants/webhook.js";

export const listEventsSchema = z.strictObject({
  cursor: z
    .string()
    .min(1)
    .max(512)
    .optional()
    .describe(
      "nextCursor from your previous list_events call. Keep it between checks so you only see newer events. Omit on the first call to start at the oldest event kept (30 days), or at since.",
    ),
  types: z
    .array(z.enum(WEBHOOK_EVENT_VALUES))
    .min(1)
    .max(WEBHOOK_EVENT_VALUES.length)
    .optional()
    .describe(
      "Only these event types, for example autopilot.run.finished (an Autopilot run ended) and geo.alert.triggered (a GEO alert fired). geo.prompt.won and geo.prompt.lost only occur for projects with an enabled mention_gained or mention_lost alert. Omit for every type.",
    ),
  since: z.iso
    .datetime({ offset: true })
    .optional()
    .describe(
      "Only events created at or after this ISO 8601 time, for example to look back a few hours on a first call. With cursor, both apply.",
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(EVENT_LIST_MAX_LIMIT)
    .optional()
    .describe(`Events per page, 1 to ${EVENT_LIST_MAX_LIMIT}. Defaults to 50.`),
});
