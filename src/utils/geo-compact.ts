import type { GeoCitationsByCheckResponse, GeoCitationsExportResponse } from "../types/geo-export.js";
import type { GeoShelfListResponse } from "../types/geo-shelf.js";
import type { GeoPromptResultDetailResponse } from "../types/geo-visibility.js";

/** ChatGPT, Perplexity and Copilot report up to 20 pages they read without citing; the brand's own are the finding. */
export function withRetrievedSources(response: GeoPromptResultDetailResponse, includeAll: boolean) {
  const { retrievedSources, ...result } = response.result;
  const listed = includeAll ? retrievedSources : retrievedSources.filter(({ owned }) => owned);
  const omitted = retrievedSources.length - listed.length;
  return {
    ...response,
    result: {
      ...result,
      retrievedSources: listed,
      retrievedSourcesTotal: retrievedSources.length,
      ...(omitted > 0 && {
        retrievedSourcesNote: `Left out: ${omitted} of ${retrievedSources.length} pages, all on other sites. Pass include_retrieved_sources: true to list them.`,
      }),
    },
  };
}

/** Most placements say a competitor is absent, so those become a list of names. */
export function compactShelfSources(response: GeoShelfListResponse) {
  return {
    ...response,
    sources: response.sources.map(({ placements, ...source }) => {
      const isAbsent = ({ competitorId, status, evidence }: (typeof placements)[number]) =>
        competitorId !== null && status === "absent" && evidence !== "manual";
      return {
        ...source,
        placements: placements.filter((placement) => !isAbsent(placement)),
        absentCompetitors: placements.filter(isAbsent).map(({ brandName }) => brandName),
      };
    }),
  };
}

/** Rows arrive grouped by answer, and every row of an answer repeats the same check. */
export function citationsByCheck({ citations, ...response }: GeoCitationsExportResponse): GeoCitationsByCheckResponse {
  const checks: GeoCitationsByCheckResponse["checks"] = [];
  for (const { rank, url, domain, title, owned, ...check } of citations) {
    let current = checks.at(-1);
    if (current?.checkId !== check.checkId) {
      current = { ...check, citations: [] };
      checks.push(current);
    }
    current.citations.push({ rank, url, domain, title, owned });
  }
  return { ...response, citationCount: citations.length, checks };
}
