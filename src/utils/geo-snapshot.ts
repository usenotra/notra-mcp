import { competitorMentionCounts } from "./geo-competitor-share.js";
import { GEO_SNAPSHOT_OPTIONAL_TIMEOUT_MS } from "../constants/geo.js";
import type { NotraClient } from "../notra-client.js";
import type { GeoWindowParams } from "../types/geo-common.js";
import type { GeoNextAction, GeoSnapshotResponse } from "../types/geo-diagnostics.js";
import { compactShelfSources } from "./geo-compact.js";
import { trafficClassification } from "./traffic-classification.js";
import { withDailySeriesDefault } from "./geo-window.js";
import { visibilityOverview } from "./visibility-overview.js";
import { isToolVisible } from "./request-scope.js";

function failureMessage(result: PromiseRejectedResult): string {
  return result.reason instanceof Error ? result.reason.message : String(result.reason);
}

export async function loadGeoSnapshot(
  client: NotraClient,
  projectId: string,
  params: GeoWindowParams,
  limit: number,
): Promise<GeoSnapshotResponse> {
  const window = withDailySeriesDefault(params);
  const overviewPromise = visibilityOverview(client, projectId, window);
  // Optional sections are useless without the overview, so stop them when it fails.
  const optionalController = new AbortController();
  const timeout = { timeoutMs: GEO_SNAPSHOT_OPTIONAL_TIMEOUT_MS, signal: optionalController.signal };
  const optionalResults = Promise.allSettled([
    client.getGeoVisibilityCompetitorShare(projectId, window, timeout),
    client.listGeoContentGaps(projectId, timeout),
    client.getGeoAgentReadiness(projectId, timeout),
    client.getGeoTrafficOverview(projectId, window, timeout),
    client.getGeoSentiment(projectId, window, timeout),
    client.getGeoChanges(projectId, timeout),
    client.listGeoShelfSources(projectId, { limit }, timeout),
  ]);
  let overview: Awaited<typeof overviewPromise>;
  try {
    overview = await overviewPromise;
  } catch (error) {
    optionalController.abort();
    throw error;
  }
  const [competitorResult, gapsResult, readinessResult, trafficResult, sentimentResult, changesResult, shelfResult] =
    await optionalResults;
  const warnings: GeoSnapshotResponse["warnings"] = [];

  const competitors =
    competitorResult.status === "fulfilled"
      ? {
          tracked: competitorMentionCounts(competitorResult.value).size,
          leaders: [...competitorResult.value.points]
            .sort((left, right) => right.mentions - left.mentions)
            .slice(0, limit)
            .map(({ brand, domain, mentions }) => ({ brand, domain: domain ?? null, mentions })),
        }
      : null;
  if (competitorResult.status === "rejected") {
    warnings.push({ section: "competitors", message: failureMessage(competitorResult) });
  }

  const contentGaps =
    gapsResult.status === "fulfilled"
      ? {
          hasScanData: gapsResult.value.hasScanData,
          snapshotReady: gapsResult.value.snapshotReady,
          aiSearchGapCount: gapsResult.value.aiSearchGaps.length,
          topAiSearchGaps: [...gapsResult.value.aiSearchGaps]
            .sort((left, right) => right.opportunity - left.opportunity)
            .slice(0, limit)
            .map(({ id, query, opportunity }) => ({ id, query, opportunity })),
          promptGapCount: gapsResult.value.promptGaps.length,
          searchGapCount: gapsResult.value.searchGaps.length,
          topPromptGaps: [...gapsResult.value.promptGaps]
            .sort((left, right) => right.opportunity - left.opportunity)
            .slice(0, limit),
          topSearchGaps: [...gapsResult.value.searchGaps]
            .sort((left, right) => (right.impressions ?? -1) - (left.impressions ?? -1))
            .slice(0, limit),
        }
      : null;
  if (gapsResult.status === "rejected") {
    warnings.push({ section: "contentGaps", message: failureMessage(gapsResult) });
  }

  const readinessReport = readinessResult.status === "fulfilled" ? readinessResult.value.report : null;
  const readinessScan = readinessResult.status === "fulfilled" ? readinessResult.value.scan : null;
  const agentReadiness =
    readinessResult.status === "fulfilled"
      ? {
          targetUrl: readinessResult.value.targetUrl,
          status: readinessScan?.status ?? readinessReport?.status ?? ("not_scanned" as const),
          score: readinessReport?.score ?? null,
          scoreLabel: readinessReport?.scoreLabel ?? null,
          topIssues: (readinessReport?.issues ?? []).slice(0, limit),
        }
      : null;
  if (readinessResult.status === "rejected") {
    warnings.push({ section: "agentReadiness", message: failureMessage(readinessResult) });
  }

  const traffic =
    trafficResult.status === "fulfilled"
      ? {
          configured: trafficResult.value.configured,
          classification: trafficClassification(trafficResult.value.points),
          totals: trafficResult.value.totals,
          topSources: [...trafficResult.value.sources]
            .sort((left, right) => right.visits - left.visits)
            .slice(0, limit),
        }
      : null;
  if (trafficResult.status === "rejected") {
    warnings.push({ section: "traffic", message: failureMessage(trafficResult) });
  }

  const sentiment = sentimentResult.status === "fulfilled" ? sentimentResult.value.summary : null;
  if (sentimentResult.status === "rejected") {
    warnings.push({ section: "sentiment", message: failureMessage(sentimentResult) });
  }
  const changes = changesResult.status === "fulfilled" ? changesResult.value.summary : null;
  if (changesResult.status === "rejected") {
    warnings.push({ section: "changes", message: failureMessage(changesResult) });
  }
  const shelf =
    shelfResult.status === "fulfilled"
      ? {
          returnedSources: shelfResult.value.sources.length,
          hasMore: shelfResult.value.nextOffset !== null,
          topSources: compactShelfSources(shelfResult.value).sources,
        }
      : null;
  if (shelfResult.status === "rejected") {
    warnings.push({ section: "shelf", message: failureMessage(shelfResult) });
  }

  const checks = overview.engines.reduce((sum, engine) => sum + engine.checks, 0);
  const mentions = overview.engines.reduce((sum, engine) => sum + engine.mentions, 0);
  const citations = overview.engines.reduce((sum, engine) => sum + engine.citations, 0);
  const visibility = overview.engines.reduce((sum, engine) => sum + engine.visibility, 0);
  const positioned = overview.engines.filter((engine) => engine.avgPosition !== null && engine.mentions > 0);
  const positionWeight = positioned.reduce((sum, engine) => sum + engine.mentions, 0);
  const avgPosition =
    positionWeight === 0
      ? null
      : positioned.reduce((sum, engine) => sum + (engine.avgPosition ?? 0) * engine.mentions, 0) / positionWeight;
  const mentionRate = checks === 0 ? 0 : mentions / checks;
  const visibilityRate = checks === 0 ? 0 : visibility / checks;
  const pointer = (reason: string, tool: string) =>
    isToolVisible(tool)
      ? { reason, tool, arguments: { project_id: projectId } }
      : { reason: `${reason} Use the dashboard or enable the geo toolset.`, tool: null, arguments: null };

  const recommendedNextActions: GeoNextAction[] = [];
  if (!overview.configured) {
    recommendedNextActions.push({
      priority: "high",
      action: "configure_visibility",
      usesCredits: false,
      reason: "The visibility analytics backend is not configured.",
      tool: null,
      arguments: null,
    });
  } else if (checks === 0 && sentiment && sentiment.totalChecks > 0) {
    recommendedNextActions.push({
      priority: "high",
      action: "review_scored_prompts",
      usesCredits: false,
      ...pointer(
        "Sentiment has answers but visibility has no scored checks. Review which prompts count toward visibility before starting another scan.",
        "list_geo_prompts",
      ),
    });
  } else if (checks === 0) {
    recommendedNextActions.push({
      priority: "high",
      action: "run_geo_scan",
      usesCredits: true,
      ...pointer("No scored visibility checks exist in the selected window.", "create_geo_scan"),
    });
  }
  recommendedNextActions.push({
    priority: "medium",
    action: "review_ranked_tasks",
    usesCredits: false,
    ...pointer("Check the project's current priorities before choosing a fix.", "list_geo_whats_next"),
  });

  const diagnosticHints = [];
  if (changes && (changes.lost > 0 || changes.citationsRemoved > 0)) {
    diagnosticHints.push(
      pointer(
        `Since the previous scan, mentions lost: ${changes.lost}, citations removed: ${changes.citationsRemoved}.`,
        "get_geo_changes",
      ),
    );
  }
  if (sentiment && sentiment.negativeShare !== null && sentiment.negativeShare >= 0.25) {
    const hint = pointer(
      `${Math.round(sentiment.negativeShare * 100)}% of classified mentions are negative.`,
      "list_geo_sentiment_evidence",
    );
    diagnosticHints.push({ ...hint, arguments: hint.arguments && { ...hint.arguments, ...window } });
  }
  if (traffic?.configured === false) {
    diagnosticHints.push(
      pointer("The AI traffic backend is not configured. Review tracking setup.", "get_geo_ingest_setup"),
    );
  }

  return {
    generatedAt: new Date().toISOString(),
    countingNote:
      "Visibility excludes branded and other unscored prompts. Sentiment includes them. Use each section's own checks and mentions.",
    window,
    visibility: {
      configured: overview.configured,
      checks,
      mentions,
      mentionRate,
      citations,
      visibility,
      visibilityRate,
      avgPosition,
      engines: overview.engines,
    },
    sentiment,
    changes,
    competitors,
    contentGaps,
    shelf,
    agentReadiness,
    traffic,
    recommendedNextActions,
    diagnosticHints,
    warnings,
    organization: overview.organization,
  };
}
