import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";
import type { NotraClient } from "../notra-client.js";
import {
  createEventTriggerSchema,
  deleteEventTriggerSchema,
  getEventTriggerSchema,
  listEventTriggersSchema,
  updateEventTriggerSchema,
} from "../schemas/event-trigger.js";
import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";
import { pagedOutput } from "../schemas/pagination.js";
import { pageTargets } from "../utils/pagination.js";

export function registerEventTriggerTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_event_triggers",
      description:
        "List event triggers that generate content automatically from GitHub releases or pushes, with each trigger's ID, name, event types, target repositories, output type, publishing settings and enabled and autoPublish flags. repositoryMap labels each GitHub integration ID the page targets with its owner/repo. Returns eventTriggers, repositoryMap and the organization. Pages with limit and cursor: pass nextCursor until it is null; totalCount counts every row.",
      annotations: {
        title: "List Event Triggers",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listEventTriggersSchema),
      outputSchema: shareJsonSchema(pagedOutput("listEventTriggers")),
    },
    ({ repositoryIds, limit, cursor }) =>
      handleError(async () =>
        pageTargets(await client.listEventTriggers({ repositoryIds }), "eventTriggers", limit, cursor),
      ),
  );

  server.tool(
    {
      name: "get_event_trigger",
      description:
        "Get one event trigger by its ID with its full configuration: event types, pre-release and commit filters, target repositories, output type, outputConfig, enabled and autoPublish. Use it before update_event_trigger, which needs every field sent back. Returns eventTrigger (id, name, sourceType, sourceConfig, targets, outputType, outputConfig, enabled, autoPublish and timestamps) and the organization.",
      annotations: {
        title: "Get Event Trigger",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getEventTriggerSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getEventTrigger")),
    },
    ({ triggerId }) => handleError(() => client.getEventTrigger(triggerId)),
  );

  server.tool(
    {
      name: "create_event_trigger",
      description:
        "Create an event trigger that generates content whenever a GitHub release or push happens in the targeted repositories. Generated content uses AI credits each time the trigger fires. When autoPublish is true, generated content is only marked as published in Notra. With outputConfig.site set, each generated blog post or changelog opens a pull request on that Site's repository, with or without autoPublish. An enabled trigger keeps firing until it is disabled with update_event_trigger or deleted. Returns the created eventTrigger, with the same fields as get_event_trigger, and the organization.",
      annotations: {
        title: "Create Event Trigger",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(createEventTriggerSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createEventTrigger")),
    },
    (body) => handleError(() => client.createEventTrigger(body)),
  );

  server.tool(
    {
      name: "update_event_trigger",
      description:
        "Replace an event trigger's whole configuration. Fields you leave out are reset, not kept, so read it with get_event_trigger first and send every field back. When autoPublish is true, future generated content is only marked as published in Notra. With outputConfig.site set, each generated blog post or changelog opens a pull request on that Site's repository, with or without autoPublish. Returns the updated eventTrigger, with the same fields as get_event_trigger, and the organization.",
      annotations: {
        title: "Update Event Trigger",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updateEventTriggerSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateEventTrigger")),
    },
    // The API rejects outputConfig: null, which get_event_trigger returns for triggers without one.
    ({ triggerId, outputConfig, ...body }) =>
      handleError(() => client.updateEventTrigger(triggerId, { ...body, ...(outputConfig && { outputConfig }) })),
  );

  server.tool(
    {
      name: "delete_event_trigger",
      description:
        "Confirm the workspace and target with the user first. Permanently delete an event trigger so new GitHub releases or pushes no longer generate content; it cannot be restored. To pause it instead, set enabled to false with update_event_trigger. Returns the deleted trigger's id and the organization it belonged to.",
      annotations: {
        title: "Delete Event Trigger",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(deleteEventTriggerSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deleteEventTrigger")),
    },
    ({ triggerId }) => handleError(() => client.deleteEventTrigger(triggerId)),
  );
}
