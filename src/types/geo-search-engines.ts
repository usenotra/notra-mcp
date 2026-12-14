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
