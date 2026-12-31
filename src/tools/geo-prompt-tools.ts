import {
  listGeoPromptsSchema,
  createGeoPromptSchema,
  updateGeoPromptSchema,
  deleteGeoPromptSchema,
  listGeoPromptSuggestionsSchema,
  resolveGeoPromptSuggestionSchema,
  bulkUpdateGeoPromptsSchema,
  bulkUpdateGeoPromptsOutputSchema,
  listGeoPromptsOutputSchema,
} from "../schemas/geo-prompt.js";
import { pagedOutput } from "../schemas/pagination.js";
import { pageList } from "../utils/pagination.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";

import { GEO_PROMPT_OUTCOME_PAGE_SIZE } from "../constants/geo.js";
import { geoPromptImportSchema } from "../schemas/geo-import.js";
import { bulkUpdateGeoPrompts } from "../utils/geo-prompt-bulk.js";
import { toImportSource } from "../utils/import-source.js";
import { handleError } from "../utils/mcp.js";
import { anyOfOutputSchema, apiOutputSchema } from "../utils/output-schema.js";

export function registerGeoPromptTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_geo_prompts",
      description:
        "Page through the GEO prompts tracked for a project: custom prompts, newest first, then the ones derived automatically from the brand context. Pass nextCursor as cursor until it is null; totalCount counts every prompt. detail compact returns only id, prompt, enabled and source, which is enough to pick IDs for update_geo_prompt or bulk_update_geo_prompts. To learn which prompts the brand loses, why, and what to fix first, pass outcome losing: one call returns them ranked, each with its reasons, the answers that prove them and the next step. Every enabled prompt is asked on all of the project's engines (get_geo_settings).",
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
    ({ projectId, limit, cursor, detail, outcome }) =>
      handleError(async () => {
        if (outcome) {
          const page = await client.listGeoPrompts(projectId, {
            outcome,
            cursor,
            limit: Math.min(limit, GEO_PROMPT_OUTCOME_PAGE_SIZE),
          });
          const counts = page.outcomeCounts;
          return {
            ...page,
            prompts: page.prompts.map(({ id, prompt, enabled, source, outcome }) => ({
              id,
              prompt,
              enabled,
              source,
              outcome,
            })),
            totalCount: counts
              ? outcome === "all"
                ? counts.losing + counts.unclear + counts.winning
                : counts[outcome]
              : page.prompts.length,
            nextCursor: page.nextCursor ?? null,
          };
        }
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
        "First show the estimate from preview_geo_settings with additionalPrompts: 1. Track a new GEO prompt so future scans check it against every configured answer engine.",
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
        "Before enabling, show preview_geo_settings with additionalPrompts: 1. Enable or disable a tracked GEO prompt. Disabled prompts are skipped by future scans and stay in the project, so you can enable them again later; this is the reversible alternative to delete_geo_prompt. Get prompt IDs from list_geo_prompts.",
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
        "Confirm the workspace and target with the user first. Permanently stop tracking a GEO prompt and remove it from the project. This cannot be undone; adding the same text again creates a new prompt. To pause a prompt instead, use update_geo_prompt with enabled false. Get prompt IDs from list_geo_prompts.",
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
        "Before enabling, show preview_geo_settings with additionalPrompts set to the number being enabled. Enable, disable or delete many tracked GEO prompts in one call, for example to pause every prompt about a retired product. Each prompt is changed on its own, so one bad ID does not stop the rest. disable is the reversible way to stop scanning prompts; delete cannot be undone, so confirm the list with the user first. Get prompt IDs from list_geo_prompts. Prompt text cannot be edited; create a new prompt instead. results has one entry per distinct ID, in the order given. The call is an error when no prompt succeeded. Retry only the failed IDs.",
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
        "Before importing, show preview_geo_settings with additionalPrompts set to the number of new prompts. Bulk import GEO prompts from structured rows or raw CSV text. Prompts that already exist are skipped, not duplicated. issues lists CSV lines rejected while parsing (always empty when rows are sent).",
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
        "List prompts Notra suggests tracking, derived from the project's search queries in Google Search Console or Bing Webmaster Tools. Empty until Search Console or Bing Webmaster Tools is connected in the dashboard. Accept or dismiss each with resolve_geo_prompt_suggestion. Pages with limit and cursor: pass nextCursor until it is null; totalCount counts every row.",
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
      name: "resolve_geo_prompt_suggestion",
      description:
        "Before accepting, show preview_geo_settings with additionalPrompts: 1. accept: start tracking a suggested prompt; it is added to the project's tracked prompts, and future scans, which use billed AI credits, check it. If the project already tracks the same prompt, that prompt is returned instead of a duplicate; undo with update_geo_prompt or delete_geo_prompt. dismiss: hide it from list_geo_prompt_suggestions without tracking it. This is permanent: dismissed suggestions cannot be brought back; tracked prompts are not affected. Confirm the workspace and target with the user before dismissing. Get suggestion IDs from list_geo_prompt_suggestions.",
      annotations: {
        title: "Accept or Dismiss GEO Prompt Suggestion",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(resolveGeoPromptSuggestionSchema),
      outputSchema: anyOfOutputSchema(
        apiOutputSchema("acceptGeoPromptSuggestion"),
        apiOutputSchema("dismissGeoPromptSuggestion"),
      ),
    },
    ({ projectId, suggestionId, action }) =>
      handleError(async (): Promise<object> =>
        action === "accept"
          ? client.acceptGeoPromptSuggestion(projectId, suggestionId)
          : client.dismissGeoPromptSuggestion(projectId, suggestionId),
      ),
  );
}
