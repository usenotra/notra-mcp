import type { ToolRegistry } from "../types/server.js";
import type { NotraClient } from "../notra-client.js";
import { getGeoSearchConsoleSchema } from "../schemas/geo-search-engines.js";
import { geoProjectOnlySchema } from "../schemas/geo-traffic.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";
import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true } as const;

export function registerGeoSearchEngineTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "get_geo_search_console",
      description:
        "Get a project's Google Search Console data. Returns connected, status (active, reauth_required or null), siteUrl as the Search Console property, lastSyncedAt, lastError, dataEnabled and queries from the last daily sync, ranked by opportunity: per query clicks, impressions, average position, the page Google showed most with its pagePosition and pageImpressions, and aiImpressions and aiClicks from AI Overviews and AI Mode where Google reported them. Pass minPosition and maxPosition to only get queries in that range of average positions, for example 5 and 20 for queries close to page one that are worth improving. dataEnabled false means the project turned Google Search data off, so nothing syncs and queries is empty. Use get_geo_search_console_ai_performance for AI Overview totals. Connect, change the property and turn the data on or off in the Notra dashboard.",
      annotations: { title: "Get Google Search Console Data", ...READ_ONLY },
      inputSchema: shareJsonSchema(getGeoSearchConsoleSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoSearchConsole")),
    },
    ({ projectId, minPosition, maxPosition }) =>
      handleError(() => client.getGeoSearchConsole(projectId, { minPosition, maxPosition })),
  );

  server.tool(
    {
      name: "get_geo_search_console_ai_performance",
      description:
        "Get a project's Google AI Overviews and AI Mode performance, live from Google Search Console for the last 28 days. Returns performance with startDate, endDate, generativeAi (clicks, impressions and ctr from 0 to 1 in AI answers), overall (the same totals for all web search, to compare the AI share against), pages and queries that appeared in AI answers with their clicks, impressions and ctr. performance is null when Search Console is not connected, has no property, needs reconnecting or Google Search data is off. queries is null when Google returns no queries for this scope. Google reports this data from May 18, 2026. Rate limited per workspace because each call queries Google.",
      annotations: { title: "Get Google AI Overview Performance", ...READ_ONLY, openWorldHint: true },
      inputSchema: shareJsonSchema(geoProjectOnlySchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoSearchConsoleAiPerformance")),
    },
    ({ projectId }) => handleError(() => client.getGeoSearchConsoleAiPerformance(projectId)),
  );

  server.tool(
    {
      name: "get_geo_bing_webmaster",
      description:
        "Get a project's Bing Webmaster Tools data. Returns connected, status (active, reauth_required or null), siteUrl, lastSyncedAt, lastError and queries from the last weekly sync, ranked by opportunity: per query clicks, impressions and average position over the last four weeks. Bing does not report AI answer data. Connect and change the site in the Notra dashboard.",
      annotations: { title: "Get Bing Webmaster Tools Data", ...READ_ONLY },
      inputSchema: shareJsonSchema(geoProjectOnlySchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoBingWebmaster")),
    },
    ({ projectId }) => handleError(() => client.getGeoBingWebmaster(projectId)),
  );
}
