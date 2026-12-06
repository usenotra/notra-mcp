import { GEO_BULK_PROMPT_CONCURRENCY } from "../constants/geo.js";
import type { NotraClient } from "../notra-client.js";
import type { GeoBulkPromptAction, GeoBulkPromptResult } from "../types/geo-prompt.js";
import { formatMcpError } from "./mcp-error.js";

/**
 * The API changes one prompt per request, so this applies the action to each
 * distinct ID a few at a time and reports every outcome instead of stopping
 * at the first failure.
 */
export async function bulkUpdateGeoPrompts(
  client: NotraClient,
  projectId: string,
  promptIds: readonly string[],
  action: GeoBulkPromptAction,
) {
  const ids = [...new Set(promptIds)];
  const results: GeoBulkPromptResult[] = new Array(ids.length);
  let next = 0;
  const worker = async () => {
    while (next < ids.length) {
      const index = next++;
      const promptId = ids[index];
      try {
        if (action === "delete") {
          await client.deleteGeoPrompt(projectId, promptId);
          results[index] = { promptId, ok: true };
        } else {
          const { prompt } = await client.updateGeoPrompt(projectId, promptId, action === "enable");
          results[index] = { promptId, ok: true, enabled: prompt.enabled };
        }
      } catch (error) {
        results[index] = { promptId, ok: false, error: formatMcpError(error) };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(GEO_BULK_PROMPT_CONCURRENCY, ids.length) }, worker));
  const succeeded = results.filter((result) => result.ok).length;
  return { action, succeeded, failed: results.length - succeeded, results };
}
