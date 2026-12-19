import {
  getGeoVisibilityOverviewSchema,
  visibilityOverviewOutputSchema,
  getGeoVisibilityTimeseriesSchema,
  getGeoContentCitationsSchema,
  getGeoPromptResultDetailSchema,
  getGeoCompetitorShareSchema,
  geoCompetitorShareOutputSchema,
  getGeoLanguageShareSchema,
  getGeoCompetitorDetailSchema,
  listGeoPromptResultSummariesSchema,
} from "../schemas/geo-visibility.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";

import { summarizeCompetitorShare } from "../utils/geo-competitor-share.js";
import { handleError, handleViewResult } from "../utils/mcp.js";
import { GEO_SHARE_OF_VOICE_CHECKS_TIMEOUT_MS } from "../constants/geo.js";
import { shareOfVoiceViewMeta } from "../utils/geo-share-of-voice-view.js";
import { chartView } from "../utils/views.js";
import { withDailySeriesDefault } from "../utils/geo-window.js";
import { visibilityOverview } from "../utils/visibility-overview.js";
import { apiOutputSchema } from "../utils/output-schema.js";

export function registerGeoVisibilityTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "get_geo_visibility_overview",
      description:
        "Get GEO mention and visibility rates per answer engine. Defaults to 30 days; pass scanId to read one scan on its own. Currently tracked engines come first. Retired engines have active false, and active is null if settings are unavailable. Returns checks, mentions, mentionRate, citations, visibility, visibilityRate, avgPosition and lastCheckedAt per engine. Metric definitions: notra://geo/glossary.",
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
        "Get daily GEO visibility per answer engine, at most 90 days per call. Without days or from, covers the last 30 days; page back through older history with consecutive from and to windows. Returns configured, points (one per day and engine with day, engine, checks, mentions, citations, visibility and avgPosition) and the organization.",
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
      name: "get_geo_content_citations",
      description:
        "Get the project's published posts and whether AI answers cite them: the first-cited dots on the dashboard's visibility chart. Covers posts published in the window or first cited in it; without days or from, the last 30 days. Returns configured, from, to, published (posts published in the window), cited (of those, the ones an AI answer has cited since), citations (answers in the window citing any listed post), medianDaysToFirstCitation, impactMinAnswers, posts (newest first, per post: postId, title, url, publishedDay, firstCitedDay, daysToFirstCitation, firstCitedBy engine, origin (autopilot, brief or manual), citations, citingPrompts, engines with per-engine citations, and impact) and the organization. impact compares the visibility of the prompt the post's GEO brief targeted with all other prompts, 14 days before and after publishing; liftPts is the difference in percentage points. impact is null when the brief targeted no tracked prompt or the post hasn't been cited, and its status is not_enough_data (only answer counts set) with too few answers on a side. Metric definitions: notra://geo/glossary.",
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
      name: "list_geo_prompt_result_summaries",
      description:
        "List the latest GEO answer per prompt and engine, filtered and paginated, without full answer text or sources. Without days or from, covers all stored history; pass scanId to list one scan's answers. Returns configured, results (per row: promptId, engine, prompt, mentioned, ownedSourceCited, position, sentiment, competitors, lastCheckedAt and checkId), nextCursor (null on the last page) and the organization. Pass a row's checkId to get_geo_prompt_result_detail for the full answer.",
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
        "Get the full record of one GEO check. Returns result (promptId, engine, prompt, the complete answer, mentioned, ownedSourceCited, position, sentiment, competitors named, excerpt, searchQueries the engine ran, grounding sources, lastCheckedAt, finishReason, token counts and truncated) and the organization.",
      annotations: {
        title: "Get GEO Prompt Result Detail",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoPromptResultDetailSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoPromptResultDetail")),
    },
    ({ projectId, checkId }) => handleError(() => client.getGeoPromptResultDetail(projectId, checkId)),
  );

  server.tool(
    {
      name: "get_geo_competitor_share",
      description:
        "Get GEO share of voice: the top brands by mentions with their share of all brand mentions, including the project's own brand, plus a summary of the remaining brands. Filter with brands, cap with limit, and set includeTrends for daily trends of the returned brands. Without days or from, covers all stored history. Returns configured, totalBrands, totalMentions, points (per brand: brand, mentions, share and, with includeTrends, trend), otherBrands (count, mentions and share of brands not in points), timeseries (only with includeTrends) and the organization. Metric definitions: notra://geo/glossary.",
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
    ({ projectId, brands, limit, includeTrends, ...window }) =>
      handleViewResult(async () => {
        const [response, visibility] = await Promise.all([
          client.getGeoVisibilityCompetitorShare(projectId, window),
          client
            .getGeoVisibilityTimeseries(projectId, window, { timeoutMs: GEO_SHARE_OF_VOICE_CHECKS_TIMEOUT_MS })
            .catch(() => null),
        ]);
        const data = summarizeCompetitorShare(response, { brands, limit, includeTrends });
        return { data, viewMeta: shareOfVoiceViewMeta(response, data, visibility) };
      }),
  );

  server.tool(
    {
      name: "get_geo_language_share",
      description:
        "Get GEO visibility broken down by tracked language. Only tracked prompts count, not sequences or personas. Covers at most 90 days per call; without days or from, the last 30 days. Read older history with an earlier from and to window. Returns configured, points (per language: language, checks, mentions, mentionRate, citations, visibility, visibilityRate, avgPosition and a daily trend) and the organization.",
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
        "Get one competitor's GEO mention history. Use the brand names reported by get_geo_competitor_share. Without days or from, covers the last 30 days (the API's default, like get_geo_visibility_timeseries and get_geo_language_share, unlike the all-history default of get_geo_competitor_share); pass days or from to match them. Returns configured, points (daily mentions and checks), prompts (the prompts behind them with promptId, prompt, engine, capturedAt, mentioned and position) and the organization.",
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
