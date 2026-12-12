import type { ToolRegistry } from "../types/server.js";
import type { NotraClient } from "../notra-client.js";
import { getGeoSearchConsoleSchema } from "../schemas/geo-search-engines.js";
import {
  inspectUrlSchema,
  listDecliningPagesSchema,
  listOpportunitiesSchema,
  querySearchConsoleSchema,
} from "../schemas/geo-search-console-live.js";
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
      name: "query_geo_search_console",
      description:
        "Query Google Search Console performance live, like the Performance report: clicks, impressions, ctr from 0 to 1 and average position grouped by up to four dimensions (query, page, country, device, searchAppearance, date). Use it to see which queries a page ranks for (dimensions [query] with a page filter), how a query or page trended (dimensions [date]), or what changed against the previous period or year (compare). Filter by type for image, video, news, discover or googleNews results. Returns siteUrl, range, comparisonRange, firstIncompleteDate (set with dataState all), rows with keys per dimension and previous when compared, nextStartRow for the next page, and comparisonComplete (false when some rows' earlier metrics weren't looked up, so previous: null there means unchecked; ask again with a smaller rowLimit or fewer dimensions). unavailable says why there is no data: not_connected, reauth_required, no_property or data_disabled. Rate limited per workspace because each call queries Google.",
      annotations: { title: "Query Google Search Console", ...READ_ONLY, openWorldHint: true },
      inputSchema: shareJsonSchema(querySearchConsoleSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("queryGeoSearchConsoleAnalytics")),
    },
    ({ projectId, filters, ...params }) =>
      handleError(() =>
        client.queryGeoSearchConsoleAnalytics(projectId, {
          ...params,
          filters: filters?.length ? JSON.stringify(filters) : undefined,
        }),
      ),
  );

  server.tool(
    {
      name: "list_geo_search_console_declining_pages",
      description:
        "List the pages losing the most Google clicks, live from Search Console, to pick pages worth refreshing. Compares the last days (28 by default) with the period right before or, to rule out seasonality, the same days a year earlier. Returns range, comparisonRange, totals for the whole site in both windows, complete (false when the window had too many pages to check in time, so some losing pages may be missing; try a shorter window or a higher minClicks), and pages sorted by clicksLost with current and previous clicks, impressions, ctr and position plus clicksChange, impressionsChange and positionChange (positive means it ranks lower now). A drop in impressions means demand or rankings fell; a drop in clicks at steady impressions points to the title, snippet or an AI Overview. Use query_geo_search_console with a page filter to see which queries fell.",
      annotations: { title: "List Pages Losing Google Clicks", ...READ_ONLY, openWorldHint: true },
      inputSchema: shareJsonSchema(listDecliningPagesSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoSearchConsoleDecliningPages")),
    },
    ({ projectId, ...params }) => handleError(() => client.listGeoSearchConsoleDecliningPages(projectId, params)),
  );

  server.tool(
    {
      name: "list_geo_search_console_opportunities",
      description:
        "List query and page pairs that rank just off the top of Google (average position 5 to 15 with at least 100 impressions by default), live from Search Console, sorted by impressions. These are the cheapest SEO wins: improve the page that already ranks, by answering the query directly, tightening its title and headings, or adding internal links, instead of writing a new page. Returns range, complete (false when the property has more than 50,000 query and page pairs in this window, so the ones with the fewest clicks were not checked) and opportunities with query, page, clicks, impressions, ctr and position.",
      annotations: { title: "List Google Ranking Opportunities", ...READ_ONLY, openWorldHint: true },
      inputSchema: shareJsonSchema(listOpportunitiesSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoSearchConsoleOpportunities")),
    },
    ({ projectId, ...params }) => handleError(() => client.listGeoSearchConsoleOpportunities(projectId, params)),
  );

  server.tool(
    {
      name: "inspect_geo_search_console_url",
      description:
        "Check whether Google indexed a URL and why not, with Search Console's URL Inspection. Returns inspection with verdict, coverageState, lastCrawlAt, robotsTxtState, indexingState, pageFetchState, googleCanonical against userCanonical, crawledAs, the sitemaps and referringUrls Google found it through, rich result items with their issues, and diagnosis: cause (such as noindex, robots_blocked, not_found, soft_404, redirect, canonical_elsewhere, discovered_not_crawled or crawled_not_indexed), a summary, the fix, and fixInSiteCode, true when the site itself has to change rather than waiting for Google. Results are cached for 12 hours; fresh asks Google again and spends the property's daily budget, reported in budget. Notra cannot request indexing: tell the user to use Request indexing in Search Console after fixing the cause.",
      annotations: { title: "Inspect URL in Google Search Console", ...READ_ONLY, openWorldHint: true },
      inputSchema: shareJsonSchema(inspectUrlSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("inspectGeoSearchConsoleUrl")),
    },
    ({ projectId, url, fresh }) => handleError(() => client.inspectGeoSearchConsoleUrl(projectId, { url, fresh })),
  );

  server.tool(
    {
      name: "get_geo_search_console_sitemaps",
      description:
        "Check the sitemaps submitted to Google Search Console. Returns health with status (ok, warning, error or none when nothing is submitted), a summary, totals (sitemaps, withErrors, withWarnings, pending, stale and submittedUrls) and sitemaps with path, type, isIndex, isPending, lastSubmitted, lastDownloaded, errors, warnings, submitted URLs per content type and issues in plain words. Use it when pages are not getting indexed. Submit or resubmit sitemaps in Search Console itself.",
      annotations: { title: "Get Google Search Console Sitemaps", ...READ_ONLY, openWorldHint: true },
      inputSchema: shareJsonSchema(geoProjectOnlySchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoSearchConsoleSitemaps")),
    },
    ({ projectId }) => handleError(() => client.getGeoSearchConsoleSitemaps(projectId)),
  );

  server.tool(
    {
      name: "list_geo_search_console_sites",
      description:
        "List the Search Console properties the connected Google account can read, with siteUrl, permissionLevel and selected, plus selectedSiteUrl for the property this project uses. Use it when another Search Console tool returns no_property or data for the wrong site. Change the property in the Notra dashboard.",
      annotations: { title: "List Google Search Console Properties", ...READ_ONLY, openWorldHint: true },
      inputSchema: shareJsonSchema(geoProjectOnlySchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoSearchConsoleSites")),
    },
    ({ projectId }) => handleError(() => client.listGeoSearchConsoleSites(projectId)),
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
