import type { NotraClient } from "../notra-client.js";
import {
  exportGeoChecksOutputSchema,
  exportGeoChecksSchema,
  exportGeoCitationsOutputSchema,
  exportGeoCitationsSchema,
} from "../schemas/geo-export.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";
import { citationsByCheck } from "../utils/geo-compact.js";
import { handleError } from "../utils/mcp.js";
import { takeBytes } from "../utils/pagination.js";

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
        "Export every URL stored GEO answers cited, one row per check and URL: engine, prompt, date, rank, domain, whether the URL is on the brand's own domains, and whether the answer mentioned the brand. Use it to see which pages get cited, by which engine and how often. detail compact holds the same data and fits far more rows in one call; full is for row-by-row syncs. A large page ends early; page with nextCursor and keep the filters unchanged while paging. Needs visibility.read.",
      annotations: { title: "Export GEO Citations", ...READ_ONLY },
      inputSchema: shareJsonSchema(exportGeoCitationsSchema),
      outputSchema: shareJsonSchema(exportGeoCitationsOutputSchema),
    },
    ({ projectId, detail, ...params }) =>
      handleError(async () => {
        const compact = detail === "compact";
        const response = await client.exportGeoCitations(projectId, params);
        const rows = compact
          ? takeBytes(citationsByCheck(response).checks).flatMap(({ citations }) => citations)
          : takeBytes(response.citations);
        // The API signs its cursors, so only the API can end the page earlier.
        const page =
          rows.length < response.citations.length
            ? await client.exportGeoCitations(projectId, { ...params, limit: rows.length })
            : response;
        return compact ? citationsByCheck(page) : page;
      }),
  );
}
