import type { Organization } from "./api.js";

interface GeoSearchEngineQuery {
  query: string;
  clicks: number;
  impressions: number;
  position: number;
  page?: string;
  pagePosition?: number;
  pageImpressions?: number;
  aiImpressions?: number;
  aiClicks?: number;
}

interface GeoSearchEngineData {
  connected: boolean;
  status: "active" | "reauth_required" | null;
  siteUrl: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  queries: GeoSearchEngineQuery[];
  organization: Organization;
}

export interface GeoSearchConsoleResponse extends GeoSearchEngineData {
  dataEnabled: boolean;
}

export type GeoBingWebmasterResponse = GeoSearchEngineData;

export interface GeoSearchConsoleParams {
  minPosition?: number;
  maxPosition?: number;
}

interface GeoPerformanceTotals {
  clicks: number;
  impressions: number;
  ctr: number;
}

interface GeoGenerativeAiRow extends GeoPerformanceTotals {
  key: string;
}

export interface GeoSearchConsoleAiPerformanceResponse {
  performance: {
    startDate: string;
    endDate: string;
    generativeAi: GeoPerformanceTotals;
    overall: GeoPerformanceTotals;
    pages: GeoGenerativeAiRow[];
    queries: GeoGenerativeAiRow[] | null;
  } | null;
  organization: Organization;
}

type GscDimension = "query" | "page" | "country" | "device" | "searchAppearance" | "date";
type GscSearchType = "web" | "image" | "video" | "news" | "discover" | "googleNews";
type GscUnavailable = "not_connected" | "reauth_required" | "no_property" | "data_disabled" | null;

interface GscIssue {
  message: string;
  severity: string | null;
}

interface GscRange {
  startDate: string;
  endDate: string;
}

interface GscMetrics {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GeoSearchConsoleAnalyticsParams {
  dimensions?: GscDimension[];
  type?: GscSearchType;
  dataState?: "final" | "all";
  days?: number;
  startDate?: string;
  endDate?: string;
  compare?: "none" | "previous_period" | "previous_year";
  filters?: string;
  rowLimit?: number;
  startRow?: number;
}

export interface GeoSearchConsoleAnalyticsResponse {
  siteUrl: string | null;
  unavailable: GscUnavailable;
  range: GscRange | null;
  comparisonRange: GscRange | null;
  firstIncompleteDate: string | null;
  rows: (GscMetrics & { keys: Partial<Record<GscDimension, string>>; previous: GscMetrics | null })[];
  nextStartRow: number | null;
  comparisonComplete: boolean;
  organization: Organization;
}

export interface GeoSearchConsoleDecliningPagesParams {
  days?: number;
  compare?: "previous_period" | "previous_year";
  type?: GscSearchType;
  minClicks?: number;
  limit?: number;
}

export interface GeoSearchConsoleDecliningPagesResponse {
  siteUrl: string | null;
  unavailable: GscUnavailable;
  range: GscRange | null;
  comparisonRange: GscRange | null;
  totals: { current: GscMetrics; previous: GscMetrics } | null;
  complete: boolean;
  pages: {
    page: string;
    current: GscMetrics;
    previous: GscMetrics;
    clicksLost: number;
    clicksChange: number;
    impressionsChange: number;
    positionChange: number;
  }[];
  organization: Organization;
}

export interface GeoSearchConsoleOpportunitiesParams {
  days?: number;
  minPosition?: number;
  maxPosition?: number;
  minImpressions?: number;
  limit?: number;
}

export interface GeoSearchConsoleOpportunitiesResponse {
  siteUrl: string | null;
  unavailable: GscUnavailable;
  range: GscRange | null;
  complete: boolean;
  opportunities: (GscMetrics & { query: string; page: string })[];
  organization: Organization;
}

export interface GeoSearchConsoleInspectParams {
  url: string;
  fresh?: boolean;
}

export interface GeoSearchConsoleInspectionResponse {
  siteUrl: string | null;
  unavailable: GscUnavailable;
  url: string;
  inspectedAt: string | null;
  cached: boolean;
  inspection: {
    verdict: string;
    coverageState: string | null;
    lastCrawlAt: string | null;
    robotsTxtState: string | null;
    indexingState: string | null;
    pageFetchState: string | null;
    googleCanonical: string | null;
    userCanonical: string | null;
    crawledAs: string | null;
    sitemaps: string[];
    referringUrls: string[];
    inspectionResultLink: string | null;
    mobileUsability: { verdict: string | null; issues: GscIssue[] } | null;
    amp: { verdict: string | null; issues: GscIssue[]; ampUrl: string | null } | null;
    richResults: {
      verdict: string | null;
      items: { type: string; name: string | null; issues: GscIssue[] }[];
    } | null;
    diagnosis: {
      indexed: boolean;
      cause:
        | "indexed"
        | "noindex"
        | "robots_blocked"
        | "not_found"
        | "soft_404"
        | "server_error"
        | "redirect"
        | "access_denied"
        | "canonical_elsewhere"
        | "discovered_not_crawled"
        | "crawled_not_indexed"
        | "unknown_to_google"
        | "other";
      summary: string;
      fix: string | null;
      fixInSiteCode: boolean;
    };
  } | null;
  budget: { used: number; limit: number } | null;
  organization: Organization;
}

export interface GeoSearchConsoleSitemapsResponse {
  siteUrl: string | null;
  unavailable: GscUnavailable;
  health: {
    status: "ok" | "warning" | "error" | "none";
    summary: string;
    totals: Record<"sitemaps" | "withErrors" | "withWarnings" | "pending" | "stale" | "submittedUrls", number>;
    sitemaps: {
      path: string;
      type: string | null;
      isIndex: boolean;
      isPending: boolean;
      lastSubmitted: string | null;
      lastDownloaded: string | null;
      errors: number;
      warnings: number;
      contents: { type: string; submitted: number }[];
      issues: string[];
    }[];
  } | null;
  organization: Organization;
}

export interface GeoSearchConsoleSitesResponse {
  unavailable: GscUnavailable;
  selectedSiteUrl: string | null;
  sites: { siteUrl: string; permissionLevel: string | null; selected: boolean }[];
  organization: Organization;
}
