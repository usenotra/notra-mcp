import {
  getGeoVisibilityOverviewSchema,
  visibilityOverviewOutputSchema,
  getGeoVisibilityTimeseriesSchema,
  getGeoContentCitationsSchema,
  getGeoVisibilityDaySchema,
  listGeoFanoutsSchema,
  getGeoPromptFanoutsSchema,
  getGeoPromptResultDetailSchema,
  geoPromptResultDetailOutputSchema,
  getGeoCompetitorShareSchema,
  geoCompetitorShareOutputSchema,
  getGeoLanguageShareSchema,
  getGeoCompetitorDetailSchema,
  listGeoPromptResultSummariesSchema,
} from "../schemas/geo-visibility.js";
import { pagedOutput } from "../schemas/pagination.js";
import { MAX_ITEM_BYTES_WITH_TEXT } from "../constants/results.js";
import { pageList } from "../utils/pagination.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";

import { summarizeCompetitorShare } from "../utils/geo-competitor-share.js";
import { withRetrievedSources } from "../utils/geo-compact.js";
import { handleError, handleViewResult } from "../utils/mcp.js";
import { GEO_SHARE_OF_VOICE_CHECKS_TIMEOUT_MS } from "../constants/geo.js";
import { chartView } from "../utils/views.js";
import { withDailySeriesDefault } from "../utils/geo-window.js";
import { visibilityOverview } from "../utils/visibility-overview.js";
import { apiOutputSchema } from "../utils/output-schema.js";

export function registerGeoVisibilityTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "get_geo_visibility_overview",
      description:
        "Get GEO mention, visibility and recommendation rates per answer engine. Excludes branded and unscored prompts. recommendationRate counts answers that picked the brand, not only named it. Defaults to 30 days; pass scanId to read one scan on its own. Currently tracked engines come first. Retired engines have active false, and active is null if settings are unavailable. Metric definitions: notra://geo/glossary.",
      annotations: {
        title: "Get GEO Visibility Overview",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoVisibilityOverviewSchema),
      outputSchema: shareJsonSchema(visibilityOverviewOutputSchema),
      ...chartView(
        "geo-visibility-overview",
        "Mention rate per AI engine",
        "Loading engine visibility",
        "Engine visibility ready",
      ),
    },
    ({ projectId, ...params }) => handleError(() => visibilityOverview(client, projectId, params)),
  );

  server.tool(
    {
      name: "get_geo_visibility_timeseries",
      description:
        "Get daily GEO visibility per answer engine, including how many answers recommended the brand, at most 365 days per call. Excludes branded and unscored prompts. Without days or from, covers the last 30 days; page back through older history with consecutive from and to windows.",
      annotations: {
        title: "Get GEO Visibility Timeseries",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoVisibilityTimeseriesSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoVisibilityTimeseries")),
      ...chartView(
        "geo-visibility-trend",
        "Daily AI mention trend across engines",
        "Loading visibility trend",
        "Visibility trend ready",
      ),
    },
    ({ projectId, ...params }) =>
      handleError(() => client.getGeoVisibilityTimeseries(projectId, withDailySeriesDefault(params))),
  );

  server.tool(
    {
      name: "get_geo_visibility_day",
      description:
        "Explain what changed in AI visibility on one day, in one call, with the same numbers as the day view in the dashboard: visibility and its change since the scan day before, overall and per engine, every scan of the day on its own, and the prompts that became visible or stopped being visible. turnedBack marks changes that were undone by the day's last scan, which points to chance. Say what changed, and name a cause only where a result's cause is set; events fell on the same day but aren't proof. Needs no other tool first. Open an answer with get_geo_prompt_result_detail and its checkId.",
      annotations: {
        title: "Explain a GEO Visibility Day",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoVisibilityDaySchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoVisibilityDay")),
    },
    ({ projectId, day, ...params }) => handleError(() => client.getGeoVisibilityDay(projectId, day, params)),
  );

  server.tool(
    {
      name: "get_geo_content_citations",
      description:
        "Get the project's published posts and whether AI answers cite them: the first-cited dots on the dashboard's visibility chart. Covers posts published in the window or first cited in it; without days or from, the last 30 days. published counts posts published in the window; cited, those an AI answer has cited since. impact compares the visibility of the prompt the post's GEO brief targeted with all other prompts, 14 days before and after publishing; liftPts is the difference in percentage points. impact is null when the brief targeted no tracked prompt or the post hasn't been cited, and its status is not_enough_data (only answer counts set) with too few answers on a side. Metric definitions: notra://geo/glossary.",
      annotations: {
        title: "Get GEO Content Citations",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoContentCitationsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoContentCitations")),
      ...chartView(
        "geo-content-citations",
        "Published posts and when AI answers first cited them",
        "Loading content citations",
        "Content citations ready",
      ),
    },
    ({ projectId, ...params }) => handleError(() => client.getGeoContentCitations(projectId, params)),
  );

  server.tool(
    {
      name: "list_geo_fanouts",
      description:
        "List the web searches (query fan-outs) AI engines ran behind their answers to the project's tracked prompts, most frequent first. Defaults to 30 days and up to 100 queries per page. Large pages end early. Pass nextCursor as cursor until null. totalCount counts the top 100 available queries at most. distinctQueries counts all searches with unique text in the window. Each query shows how many answers ran it, which engines, the prompts behind it, how many of those answers cited your pages or mentioned your brand, and where you rank for it in Google Search Console or Bing Webmaster Tools (searchRank, null when neither reports it). engines[].availability is unavailable for engines that don't report their searches and noSearches when they answered without searching. Use get_geo_prompt_fanouts for one prompt's searches per engine.",
      annotations: {
        title: "List GEO Fan-out Searches",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listGeoFanoutsSchema),
      outputSchema: shareJsonSchema(pagedOutput("listGeoFanouts")),
    },
    ({ projectId, limit, cursor, ...params }) =>
      handleError(async () =>
        pageList(
          await client.listGeoFanouts(projectId, withDailySeriesDefault(params)),
          "queries",
          limit,
          cursor,
          MAX_ITEM_BYTES_WITH_TEXT,
        ),
      ),
  );

  server.tool(
    {
      name: "get_geo_prompt_fanouts",
      description:
        "Get the web searches each AI engine ran behind its answers to one tracked prompt: up to 50 per engine, most frequent first, with answer counts and when each was last seen. Searches that differ only in case or spacing are merged. Without days or from, the last 30 days.",
      annotations: {
        title: "Get GEO Prompt Fan-out Searches",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoPromptFanoutsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoPromptFanouts")),
    },
    ({ projectId, promptId, ...params }) =>
      handleError(() => client.getGeoPromptFanouts(projectId, promptId, withDailySeriesDefault(params))),
  );

  server.tool(
    {
      name: "list_geo_prompt_result_summaries",
      description:
        "List the latest GEO answer per prompt and engine, filtered and paginated, without full answer text or sources. Each row says why the brand lost (lossReason), which brands the answer recommended instead and the downside it named, so you rarely need the full answer. Without days or from, covers all stored history; pass scanId to list one scan's answers. nextCursor is null on the last page. Pass a row's checkId to get_geo_prompt_result_detail for the full answer.",
      annotations: {
        title: "List GEO Prompt Result Summaries",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listGeoPromptResultSummariesSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoPromptResultSummaries")),
    },
    ({ projectId, ...params }) => handleError(() => client.listGeoPromptResultSummaries(projectId, params)),
  );

  server.tool(
    {
      name: "get_geo_prompt_result_detail",
      description:
        "Get the full record of one GEO check: answer, sources, the judge's verdict (recommended brands, lossReason, downside) and, for consumer apps, the ads and products shown (surfaces). sources has every cited page. Of the pages read but not cited, retrievedSources always lists the brand's own and retrievedSourcesTotal counts them all; only pass includeRetrievedSources to see the others.",
      annotations: {
        title: "Get GEO Prompt Result Detail",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoPromptResultDetailSchema),
      outputSchema: shareJsonSchema(geoPromptResultDetailOutputSchema),
    },
    ({ projectId, checkId, includeRetrievedSources }) =>
      handleError(async () =>
        withRetrievedSources(await client.getGeoPromptResultDetail(projectId, checkId), includeRetrievedSources),
      ),
  );

  server.tool(
    {
      name: "get_geo_competitor_share",
      description:
        "Get GEO share of voice: the top brands by mentions with their share of all brand mentions, including the project's own brand, plus a summary of the remaining brands. Filter with brands, cap with limit, and set includeTrends for daily trends. Large trend pages end early. Pass nextCursor as cursor for more brands with the same filters. Without days or from, covers all stored history. otherBrands sums brands not in points; trend and timeseries come only with includeTrends. Metric definitions: notra://geo/glossary.",
      annotations: {
        title: "Get GEO Competitor Share",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoCompetitorShareSchema),
      outputSchema: shareJsonSchema(geoCompetitorShareOutputSchema),
      ...chartView(
        "geo-share-of-voice",
        "Daily visibility and share of voice per brand",
        "Loading share of voice",
        "Share of voice ready",
      ),
    },
    ({ projectId, brands, limit, cursor, includeTrends, ...window }) =>
      handleViewResult(async () => {
        const response = await client.getGeoVisibilityCompetitorShare(projectId, window);
        // Older API versions don't include the daily check counts needed by the chart.
        const checks =
          response.checksByDay ??
          (await client
            .getGeoVisibilityTimeseries(projectId, window, { timeoutMs: GEO_SHARE_OF_VOICE_CHECKS_TIMEOUT_MS })
            .then((visibility) => visibility.points)
            .catch(() => null));
        return summarizeCompetitorShare(response, { brands, limit, cursor, includeTrends }, checks);
      }),
  );

  server.tool(
    {
      name: "get_geo_language_share",
      description:
        "Get GEO visibility broken down by tracked language. Only tracked prompts count, not sequences or personas. Covers at most 365 days per call; without days or from, the last 30 days. Read older history with an earlier from and to window.",
      annotations: {
        title: "Get GEO Language Share",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoLanguageShareSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoVisibilityLanguageShare")),
      ...chartView("geo-language-share", "Mention rate per prompt language", "Loading languages", "Languages ready"),
    },
    ({ projectId, ...params }) =>
      handleError(() => client.getGeoVisibilityLanguageShare(projectId, withDailySeriesDefault(params))),
  );

  server.tool(
    {
      name: "get_geo_competitor_detail",
      description:
        "Get one competitor's GEO mention history. Use the brand names reported by get_geo_competitor_share. Without days or from, covers the last 30 days (the API's default, like get_geo_visibility_timeseries and get_geo_language_share, unlike the all-history default of get_geo_competitor_share); pass days or from to match them.",
      annotations: {
        title: "Get GEO Competitor Detail",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoCompetitorDetailSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoVisibilityCompetitorDetail")),
      ...chartView(
        "geo-competitor-detail",
        "Daily mentions and recent prompts for one brand",
        "Loading competitor",
        "Competitor ready",
      ),
    },
    ({ projectId, brand, ...params }) =>
      handleError(() => client.getGeoVisibilityCompetitorDetail(projectId, brand, params)),
  );
}
