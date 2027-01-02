import type { Organization } from "./api.js";

interface GeoSparklinePoint {
  day: string;
  value: number;
}

export interface GeoVisibilityOverviewResponse {
  configured: boolean;
  engines: Array<{
    engine: string;
    checks: number;
    mentions: number;
    mentionRate: number;
    citations: number;
    visibility: number;
    visibilityRate: number;
    avgPosition: number | null;
    lastCheckedAt: string;
  }>;
  organization: Organization;
}

export interface GeoVisibilityTimeseriesResponse {
  configured: boolean;
  points: Array<{
    day: string;
    engine: string;
    checks: number;
    mentions: number;
    citations: number;
    visibility: number;
    avgPosition?: number | null;
  }>;
  organization: Organization;
}

export interface GeoVisibilityDayResponse {
  configured: boolean;
  day: string;
  previousDay: string | null;
  from: string;
  to: string;
  visibilityPct: number | null;
  previousVisibilityPct: number | null;
  changePts: number | null;
  engines: Array<{
    engine: string;
    name: string;
    visibilityPct: number | null;
    changePts: number | null;
    answers: number;
    visible: number;
  }>;
  scans: Array<{
    scanId: string;
    capturedAt: string;
    answers: number;
    visible: number;
    becameVisible: number;
    noLongerVisible: number;
  }>;
  events: Array<{
    kind: "first_cited" | "model_change";
    engine: string;
    title?: string;
    url?: string;
    publishedDay?: string;
    fromModels?: string[];
    toModels?: string[];
  }>;
  counts: { prompts: number; up: number; down: number; changed: number; turnedBack: number };
  changes: Array<{
    promptId: string;
    prompt: string;
    engine: string;
    language: string;
    previousPct: number | null;
    pct: number | null;
    wasVisible: boolean | null;
    turnedBack: boolean;
    results: Array<{
      scanId: string;
      checkId: string;
      mentioned: boolean;
      position: number | null;
      cited: boolean;
      citedPost: { title: string; url: string } | null;
      cause: "cited_your_site" | null;
    }>;
  }>;
  organization: Organization;
}

interface GeoContentImpact {
  status: "ok" | "not_enough_data";
  windowDays: number;
  answersBefore: number;
  answersAfter: number;
  targetedBefore: number | null;
  targetedAfter: number | null;
  otherBefore: number | null;
  otherAfter: number | null;
  liftPts: number | null;
}

export interface GeoContentCitationsResponse {
  configured: boolean;
  from: string;
  to: string;
  published: number;
  cited: number;
  citations: number;
  medianDaysToFirstCitation: number | null;
  impactMinAnswers: number;
  posts: Array<{
    postId: string;
    title: string;
    url: string | null;
    publishedDay: string;
    firstCitedDay: string | null;
    daysToFirstCitation: number | null;
    firstCitedBy: string | null;
    origin: "autopilot" | "brief" | "manual";
    citations: number;
    citingPrompts: number;
    engines: Array<{ engine: string; citations: number; firstCitedDay: string }>;
    impact: GeoContentImpact | null;
  }>;
  organization: Organization;
}

type GeoFanoutAvailability = "available" | "noSearches" | "unavailable";

interface GeoFanoutEngineSummary {
  engine: string;
  availability: GeoFanoutAvailability;
  answers: number;
  searchedAnswers: number;
}

export interface GeoFanoutsResponse {
  answers: number;
  searchedAnswers: number;
  distinctQueries: number;
  engines: GeoFanoutEngineSummary[];
  queries: Array<{
    query: string;
    answers: number;
    engines: string[];
    promptCount: number;
    prompts: Array<{ id: string; prompt: string }>;
    citedAnswers: number;
    mentionedAnswers: number;
    searchRank: {
      engine: "google" | "bing" | "combined";
      position: number | null;
      clicks: number;
      impressions: number;
      page: string | null;
    } | null;
    lastSeenAt: string;
  }>;
  searchData: {
    googleConnected: boolean;
    bingConnected: boolean;
    refreshedAt: string | null;
  };
  organization: Organization;
}

export interface GeoPromptFanoutsResponse {
  promptId: string;
  engines: Array<
    GeoFanoutEngineSummary & {
      queries: Array<{ query: string; answers: number; lastSeenAt: string }>;
    }
  >;
  organization: Organization;
}

interface GeoVisibilityPromptResultsResponse {
  configured: boolean;
  results: Array<{
    promptId: string;
    engine: string;
    prompt: string;
    answer: string;
    mentioned: boolean;
    ownedSourceCited: boolean;
    position: number | null;
    sentiment: string | null;
    competitors: string[];
    excerpt: string;
    searchQueries: string[];
    sources: Array<{ title: string; url: string; domain: string }>;
    lastCheckedAt: string;
  }>;
  organization: Organization;
}

export interface GeoVisibilityCompetitorShareResponse {
  configured: boolean;
  points: Array<{ brand: string; domain: string | null; mentions: number; trend?: GeoSparklinePoint[] }>;
  checksByDay?: Array<{ day: string; checks: number }>;
  timeseries: Array<{ brand: string; day: string; mentions: number }>;
  organization: Organization;
}

export interface GeoPromptResultSummaryParams {
  scanId?: string;
  days?: number;
  from?: string;
  to?: string;
  cursor?: string;
  limit?: number;
  engine?: string;
  mentioned?: boolean;
  query?: string;
}

export interface GeoPromptResultSummariesResponse {
  configured: boolean;
  results: Array<{
    checkId: string;
    promptId: string;
    engine: string;
    prompt: string;
    mentioned: boolean;
    ownedSourceCited: boolean;
    position: number | null;
    sentiment: string | null;
    competitors: string[];
    lastCheckedAt: string;
    scanId: string;
    answerExcerpt: string;
    sourceDomains: string[];
  }>;
  nextCursor: string | null;
  organization: Organization;
}

export interface GeoPromptResultDetailResponse {
  result: GeoVisibilityPromptResultsResponse["results"][number] & {
    retrievedSources: Array<{ title: string; url: string; domain: string; owned: boolean }>;
    finishReason: string | null;
    promptTokens: number | null;
    outputTokens: number | null;
    reasoningTokens: number | null;
    truncated: boolean | null;
  };
  organization: Organization;
}

export interface GeoVisibilityLanguageShareResponse {
  configured: boolean;
  points: Array<{
    language: string;
    checks: number;
    mentions: number;
    mentionRate: number;
    citations: number;
    visibility: number;
    visibilityRate: number;
    avgPosition: number | null;
    trend?: GeoSparklinePoint[];
  }>;
  organization: Organization;
}

export interface GeoVisibilityCompetitorDetailResponse {
  configured: boolean;
  points: Array<{ day: string; mentions: number; checks: number }>;
  prompts: Array<{
    promptId: string;
    prompt: string;
    engine: string;
    capturedAt: string;
    mentioned: boolean;
    position: number | null;
  }>;
  organization: Organization;
}

export interface GeoCompetitorShareParams {
  days?: number;
  from?: string;
  to?: string;
  brands?: string[];
  cursor?: string;
  limit: number;
  includeTrends: boolean;
}

interface GeoBrandShare {
  mentions: number;
  share: number;
}

export interface GeoCompetitorShareSummary {
  nextCursor: string | null;
  configured: boolean;
  totalBrands: number;
  totalMentions: number;
  points: Array<GeoBrandShare & { brand: string; domain: string | null; trend?: GeoSparklinePoint[] }>;
  otherBrands: GeoBrandShare & { count: number };
  timeseries?: GeoVisibilityCompetitorShareResponse["timeseries"];
  organization: Organization;
}

export interface GeoShareOfVoiceViewTrend {
  days: string[];
  brands: Array<{ brand: string; mentions: number[] }>;
  totals: number[];
  checks: number[] | null;
}
