import type { Organization } from "./api.js";

export type GeoKeywordNextAction = "fix_page" | "write_page" | "track_prompt" | "covered";

export interface GeoKeywordSeoMetrics {
  searchVolume: number | null;
  difficulty: number | null;
  cpc: number | null;
  currency: string | null;
  serpFeatures: string[];
}

export interface GeoKeyword {
  keyword: string;
  sources: string[];
  impressions: number;
  clicks: number;
  position: number | null;
  page: string | null;
  aiSearches: number;
  aiEngines: string[];
  metrics: (GeoKeywordSeoMetrics & { intent: string | null; source: string; updatedAt: string }) | null;
}

export interface GeoKeywordCluster {
  id: string;
  name: string;
  primaryKeyword: string;
  intent: string;
  impressions: number;
  clicks: number;
  position: number | null;
  aiSearches: number;
  sources: string[];
  prompt: {
    id: string;
    prompt: string;
    source: string;
    enabled: boolean;
    pairedBy: string;
    mentionRate: number | null;
    engines: { engine: string; checks: number; mentioned: number; rate: number }[];
  } | null;
  suggestedPrompt: string;
  page: string | null;
  metrics: GeoKeywordSeoMetrics | null;
  nextAction: GeoKeywordNextAction;
  idea: { findingId: string; status: string; pullRequestUrl: string | null } | null;
  keywords: GeoKeyword[];
}

export interface GeoKeywordsResponse {
  connections: { searchConsole: boolean; bing: boolean };
  refreshedAt: string | null;
  modelClustered: boolean;
  seo: { searchVolume: boolean; difficulty: boolean; cpc: boolean; serpFeatures: boolean };
  clusters: GeoKeywordCluster[];
  organization: Organization;
}

export interface GeoKeywordClusterResponse {
  cluster: GeoKeywordCluster;
  organization: Organization;
}

export interface GeoKeywordAutopilotResponse {
  findingId: string;
  action: "fix_page" | "write_page";
  organization: Organization;
}
