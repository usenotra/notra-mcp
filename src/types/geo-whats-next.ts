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

interface GeoWorkItem extends Pick<GeoWhatsNextItem, "key" | "rank" | "title" | "suggestedAction" | "url" | "why"> {
  source: GeoWhatsNextItem["source"] | "shelf" | "outreach";
  category: GeoWhatsNextItem["category"] | "shelf" | "outreach";
  action:
    | "update_page"
    | "create_page"
    | "check_target"
    | "fix_site"
    | "review_draft"
    | "review_todo"
    | "review_listing"
    | "review_outreach";
  targetUrl: string | null;
  actor: "agent" | "person";
  evidence: Record<string, unknown>;
  steps: string[];
  check: {
    kind: "page_and_prompts" | "page" | "readiness" | "none";
    optIn: boolean;
    usesPlanAnswers: boolean;
    description: string;
  };
}

export interface GeoWhatsNextResponse {
  view?: "work";
  items: (GeoWhatsNextItem | GeoWorkItem)[];
  organization: Organization;
}

export interface GeoWhatsNextItemRequest {
  key: string;
}

export interface MarkGeoWhatsNextDoneRequest extends GeoWhatsNextItemRequest {
  agent?: string;
  url?: string;
  recheck?: boolean;
}

export interface GeoWhatsNextItemResponse {
  key: string;
  source: GeoWhatsNextItem["source"];
  state: "open" | "done" | "dismissed" | "gone";
  doneAt: string | null;
  doneBy: string | null;
  url: string | null;
  recheck: {
    status: "pending" | "verified" | "unverified";
    finished: boolean;
    checking: boolean;
    nextCheckAt: string | null;
    lastCheckedAt: string | null;
    checks: number;
    confirmedBy: "answers" | "page" | "readiness_scan" | "autopilot" | null;
    reasons: string[];
    page: {
      url: string;
      httpStatus: number | null;
      readable: boolean;
      noindex: boolean;
      coverage: number;
      missingTerms: string[];
    } | null;
    prompts: { promptId: string; prompt: string; engines: { engine: string; mentioned: boolean }[] }[];
  } | null;
  notes: string[];
  organization: Organization;
}
