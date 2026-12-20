import type { NotraClient } from "../notra-client.js";
import {
  exportGeoChecksOutputSchema,
  exportGeoChecksSchema,
  exportGeoCitationsOutputSchema,
  exportGeoCitationsSchema,
} from "../schemas/geo-export.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";
import { handleError } from "../utils/mcp.js";

const READ_ONLY = {
  readOnlyHint: true,
  openWorldHint: false,
  destructiveHint: false,
  idempotentHint: true,
} as const;

export function registerGeoExportTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "export_geo_checks",
      description:
        "Export stored GEO answers in bulk, one row per check (prompt × engine × language × scan × turn), oldest first: verdict (mentioned, position, sentiment, lossReason, recommended), competitors and every cited URL. Covers all history, sequences and personas. Page with nextCursor; keep the filters unchanged while paging. For incremental syncs pass updatedSince. Answer text is left out unless includeAnswers is true. For CSV files use the API with Accept: text/csv or `notra geo export`. Needs visibility.read.",
      annotations: { title: "Export GEO Checks", ...READ_ONLY },
      inputSchema: shareJsonSchema(exportGeoChecksSchema),
      outputSchema: shareJsonSchema(exportGeoChecksOutputSchema),
    },
    ({ projectId, includeAnswers, ...params }) =>
      handleError(async () => {
        const response = await client.exportGeoChecks(projectId, params);
        if (includeAnswers) return response;
        return { ...response, checks: response.checks.map(({ answer: _answer, ...row }) => row) };
      }),
  );

  server.tool(
    {
      name: "export_geo_citations",
      description:
        "Export every URL stored GEO answers cited, one row per check and URL: engine, prompt, date, rank, domain, whether the URL is on the brand's own domains, and whether the answer mentioned the brand. Use it to see which pages get cited, by which engine and how often. Page with nextCursor; keep the filters unchanged while paging. Needs visibility.read.",
      annotations: { title: "Export GEO Citations", ...READ_ONLY },
      inputSchema: shareJsonSchema(exportGeoCitationsSchema),
      outputSchema: shareJsonSchema(exportGeoCitationsOutputSchema),
    },
    ({ projectId, ...params }) => handleError(() => client.exportGeoCitations(projectId, params)),
  );
}
