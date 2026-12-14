import type { Organization } from "./api.js";

interface GeoWhatsNextItem {
  key: string;
  rank: number;
  featured: boolean;
  source: "todo" | "draft" | "readiness" | "gap";
  kind: string;
  why: string;
  suggestedAction: string;
  category:
    | "blocker"
    | "setting"
    | "site_fix_draft"
    | "draft"
    | "essential_fix"
    | "todo"
    | "recommended_fix"
    | "content_gap"
    | "api_agent_fix";
  score: number;
  title: string;
  detail: string | null;
  url: string | null;
  codingPrompt: string | null;
  todo: { id: string; kind: string; fixable: boolean } | null;
  draft: {
    findingId: string;
    type: "pull_request" | "notra";
    pullRequestUrl: string | null;
    waitingSince: string;
  } | null;
  readiness: {
    checkId: string;
    result: "failed" | "partial";
    tier: "essential" | "recommended" | "bonus";
  } | null;
  gap: {
    signal: { kind: "answers"; engines: string[] } | { kind: "search"; impressions: number };
    sourceKind: "prompt" | "ai_search" | "search_console";
    sourceId: string | null;
    topic: string;
  } | null;
}

export interface GeoWhatsNextResponse {
  items: GeoWhatsNextItem[];
  organization: Organization;
}
