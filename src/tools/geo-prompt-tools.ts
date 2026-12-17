import {
  listGeoPromptsSchema,
  createGeoPromptSchema,
  updateGeoPromptSchema,
  deleteGeoPromptSchema,
  listGeoPromptSuggestionsSchema,
  geoPromptSuggestionSchema,
  bulkUpdateGeoPromptsSchema,
  bulkUpdateGeoPromptsOutputSchema,
  listGeoPromptsOutputSchema,
} from "../schemas/geo-prompt.js";
import { pagedOutput } from "../schemas/pagination.js";
import { pageList } from "../utils/pagination.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";

import { geoPromptImportSchema } from "../schemas/geo-import.js";
import { bulkUpdateGeoPrompts } from "../utils/geo-prompt-bulk.js";
import { toImportSource } from "../utils/import-source.js";
import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";

export function registerGeoPromptTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_geo_prompts",
      description:
        "Page through the GEO prompts tracked for a project: custom prompts, newest first, then the ones derived automatically from the brand context. Pass nextCursor as cursor until it is null; totalCount counts every prompt. detail compact returns only id, prompt, enabled and source, which is enough to pick IDs for update_geo_prompt or bulk_update_geo_prompts. Every enabled prompt is asked on all of the project's engines (get_geo_settings). Returns a configured flag, the prompts (full: id, prompt text, enabled, source custom or auto, wording, branded, scored, unscoredReason and createdAt), totalCount, nextCursor and the organization.",
      annotations: {
        title: "List GEO Prompts",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listGeoPromptsSchema),
      outputSchema: shareJsonSchema(listGeoPromptsOutputSchema),
    },
    ({ projectId, limit, cursor, detail }) =>
      handleError(async () => {
        const result = await client.listGeoPrompts(projectId);
        const prompts =
          detail === "compact"
            ? result.prompts.map(({ id, prompt, enabled, source }) => ({ id, prompt, enabled, source }))
            : result.prompts;
        return pageList({ ...result, prompts }, "prompts", limit, cursor);
      }),
  );

  server.tool(
    {
      name: "create_geo_prompt",
      description:
        "Track a new GEO prompt so future scans check it against every configured answer engine. Returns the created prompt (id, prompt text, enabled, source, tags, createdAt) and the organization.",
      annotations: {
        title: "Create GEO Prompt",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(createGeoPromptSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createGeoPrompt")),
    },
    ({ projectId, prompt }) => handleError(() => client.createGeoPrompt(projectId, prompt)),
  );

  server.tool(
    {
      name: "update_geo_prompt",
      description:
        "Enable or disable a tracked GEO prompt. Disabled prompts are skipped by future scans and stay in the project, so you can enable them again later; this is the reversible alternative to delete_geo_prompt. Get prompt IDs from list_geo_prompts. Returns the updated prompt (id, prompt text, enabled, source, tags, createdAt) and the organization.",
      annotations: {
        title: "Update GEO Prompt",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updateGeoPromptSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateGeoPrompt")),
    },
    ({ projectId, promptId, enabled }) => handleError(() => client.updateGeoPrompt(projectId, promptId, enabled)),
  );

  server.tool(
    {
      name: "delete_geo_prompt",
      description:
        "Confirm the workspace and target with the user first. Permanently stop tracking a GEO prompt and remove it from the project. This cannot be undone; adding the same text again creates a new prompt. To pause a prompt instead, use update_geo_prompt with enabled false. Get prompt IDs from list_geo_prompts. Returns the deleted prompt's id and the organization.",
      annotations: {
        title: "Delete GEO Prompt",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(deleteGeoPromptSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deleteGeoPrompt")),
    },
    ({ projectId, promptId }) => handleError(() => client.deleteGeoPrompt(projectId, promptId)),
  );

  server.tool(
    {
      name: "bulk_update_geo_prompts",
      description:
        "Enable, disable or delete many tracked GEO prompts in one call, for example to pause every prompt about a retired product. Each prompt is changed on its own, so one bad ID does not stop the rest. disable is the reversible way to stop scanning prompts; delete cannot be undone, so confirm the list with the user first. Get prompt IDs from list_geo_prompts. Prompt text cannot be edited; create a new prompt instead. Returns action, succeeded and failed counts, and results (per distinct ID in the order given: promptId, ok, enabled after enable or disable, and error when it failed). The call is an error when no prompt succeeded. Retry only the failed IDs.",
      annotations: {
        title: "Bulk Update GEO Prompts",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(bulkUpdateGeoPromptsSchema),
      outputSchema: shareJsonSchema(bulkUpdateGeoPromptsOutputSchema),
    },
    async ({ projectId, promptIds, action }) => {
      const result = await handleError(() => bulkUpdateGeoPrompts(client, projectId, promptIds, action));
      return result.structuredContent?.succeeded === 0 ? { ...result, isError: true } : result;
    },
  );

  server.tool(
    {
      name: "import_geo_prompts",
      description:
        "Bulk import GEO prompts from structured rows or raw CSV text. Prompts that already exist are skipped, not duplicated. Returns counts of imported, updated and skipped prompts, issues listing CSV lines rejected while parsing (always empty when rows are sent), and the organization.",
      annotations: {
        title: "Import GEO Prompts",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(geoPromptImportSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("importGeoPrompts")),
    },
    ({ projectId, rows, csv }) => handleError(() => client.importGeoPrompts(projectId, toImportSource(rows, csv))),
  );

  server.tool(
    {
      name: "list_geo_prompt_suggestions",
      description:
        "List prompts Notra suggests tracking, derived from the project's search queries in Google Search Console or Bing Webmaster Tools. Returns the suggestions (id, prompt text, title, source, engine (google or bing), createdAt and the search keywords behind it with their clicks, impressions and position) and the organization. Empty until Search Console or Bing Webmaster Tools is connected in the dashboard. Accept or dismiss each with accept_geo_prompt_suggestion or dismiss_geo_prompt_suggestion. Pages with limit and cursor: pass nextCursor until it is null; totalCount counts every row.",
      annotations: {
        title: "List GEO Prompt Suggestions",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listGeoPromptSuggestionsSchema),
      outputSchema: shareJsonSchema(pagedOutput("listGeoPromptSuggestions")),
    },
    ({ projectId, limit, cursor }) =>
      handleError(async () => pageList(await client.listGeoPromptSuggestions(projectId), "suggestions", limit, cursor)),
  );

  server.tool(
    {
      name: "accept_geo_prompt_suggestion",
      description:
        "Start tracking a suggested prompt: it is added to the project's tracked prompts, and future scans, which use billed AI credits, check it. Returns the tracked prompt (id, prompt text, enabled, source, tags, createdAt) and the organization. If the project already tracks the same prompt, that prompt is returned instead of a duplicate. Undo with update_geo_prompt or delete_geo_prompt. Get suggestion IDs from list_geo_prompt_suggestions.",
      annotations: {
        title: "Accept GEO Prompt Suggestion",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(geoPromptSuggestionSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("acceptGeoPromptSuggestion")),
    },
    ({ projectId, suggestionId }) => handleError(() => client.acceptGeoPromptSuggestion(projectId, suggestionId)),
  );

  server.tool(
    {
      name: "dismiss_geo_prompt_suggestion",
      description:
        "Confirm the workspace and target with the user first. Dismiss a suggested prompt without tracking it, hiding it from list_geo_prompt_suggestions. This is permanent: dismissed suggestions cannot be brought back. Tracked prompts are not affected. Returns the suggestion id, the dismissed flag and the organization.",
      annotations: {
        title: "Dismiss GEO Prompt Suggestion",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(geoPromptSuggestionSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("dismissGeoPromptSuggestion")),
    },
    ({ projectId, suggestionId }) => handleError(() => client.dismissGeoPromptSuggestion(projectId, suggestionId)),
  );
}
