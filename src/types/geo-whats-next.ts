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

export interface MarkGeoWhatsNextDoneRequest {
  key: string;
  url?: string;
  recheck?: boolean;
  agent?: string;
}

export interface GeoWhatsNextItemResponse {
  key: string;
  source: GeoWhatsNextItem["source"];
  state: "open" | "done" | "dismissed" | "gone";
  doneAt: string | null;
  doneBy: string | null;
  url: string | null;
  recheck: Record<string, unknown> | null;
  notes: string[];
  organization: Organization;
}

export interface GeoWhatsNextResponse {
  items: GeoWhatsNextItem[];
  organization: Organization;
}
