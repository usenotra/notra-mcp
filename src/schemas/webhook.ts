import * as z from "zod";
import { WEBHOOK_DELIVERY_STATUS_FILTER_VALUES, WEBHOOK_EVENT_VALUES } from "../constants/webhook.js";
import { apiResponsePropertySchema } from "../utils/output-schema.js";

const endpointIdSchema = z.string().min(1).describe("ID of the webhook endpoint, from list_webhook_endpoints");
const deliveryIdSchema = z.string().min(1).describe("ID of the webhook delivery, from list_webhook_deliveries");

export const listWebhookEndpointsSchema = z.strictObject({});

export const createWebhookEndpointSchema = z.strictObject({
  url: z
    .url({ protocol: /^https$/ })
    .max(2048)
    .describe("User-approved public HTTPS hostname on port 443, without credentials or fragment."),
  events: z.array(z.enum(WEBHOOK_EVENT_VALUES)).min(1).max(WEBHOOK_EVENT_VALUES.length),
  confirm: z
    .literal(true)
    .describe("Only after the user explicitly confirms this workspace, exact URL and event list."),
});

export const createWebhookEndpointOutput = z.object({
  endpoint: apiResponsePropertySchema("createWebhookEndpoint", "endpoint"),
  notice: z.string().optional(),
});

export const deleteWebhookEndpointSchema = z.strictObject({ endpointId: endpointIdSchema });

export const listWebhookDeliveriesSchema = z.strictObject({
  offset: z
    .number()
    .int()
    .min(0)
    .max(100_000)
    .optional()
    .describe(
      "How many of the newest deliveries to skip, for paging. Add the number of deliveries already received while hasMore is true. Omit to start at the newest.",
    ),
  status: z
    .enum(WEBHOOK_DELIVERY_STATUS_FILTER_VALUES)
    .optional()
    .describe(
      "Only return deliveries in this state. Pass failed to find deliveries worth retrying. Omit or pass all for every state.",
    ),
});

export const getWebhookDeliverySchema = z.strictObject({ deliveryId: deliveryIdSchema });
export const retryWebhookDeliverySchema = z.strictObject({ deliveryId: deliveryIdSchema });
