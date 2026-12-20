import * as z from "zod";
import type {
  createGeoShelfEntrySchema,
  listGeoShelfSchema,
  updateGeoShelfEntrySchema,
} from "../schemas/geo-diagnostics.js";
import type { GEO_CITED_PLATFORMS } from "../constants/geo.js";
import type { Organization } from "./api.js";

export type ListGeoShelfInput = z.infer<typeof listGeoShelfSchema>;
export type UpdateGeoShelfEntryInput = z.infer<typeof updateGeoShelfEntrySchema>;
export type CreateGeoShelfEntryInput = z.input<typeof createGeoShelfEntrySchema>;

/** A Shelf Space page led by its next step; see the API's GeoShelfEntry for every field. */
interface GeoShelfEntry {
  id: string;
  url: string;
  domain: string;
  title: string | null;
  kind: string;
  nextStep: {
    kind:
      | "get_listed"
      | "add_link"
      | "join_thread"
      | "counter_page"
      | "check_page"
      | "keep_current"
      | "wait_for_read"
      | "monitor"
      | "closed";
    actionable: boolean;
    priority: number;
    why: string;
    suggestedAction: string;
  };
  [field: string]: unknown;
}

export interface GeoShelfEntryListResponse {
  entries: GeoShelfEntry[];
  nextOffset: number | null;
  totalCount: number;
  filteredCount: number;
  organization: Organization;
}

export interface GeoShelfEntryResponse {
  entry: GeoShelfEntry;
  organization: Organization;
}

export interface GeoShelfListResponse {
  sources: Array<{
    id: string;
    url: string;
    domain: string;
    title: string | null;
    kind: "listicle" | "review_site" | "community" | "news" | "docs" | "video" | "other";
    ownership: "third_party" | "own" | "competitor";
    origin: "scan" | "manual";
    fetchStatus: "pending" | "ok" | "blocked" | "failed";
    lastFetchedAt: string | null;
    citations: {
      windowCount: number;
      totalCount: number;
      promptCount: number;
      engines: string[];
      firstCitedAt: string | null;
      lastCitedAt: string | null;
    };
    placements: Array<{
      competitorId: string | null;
      brandName: string;
      brandDomain: string | null;
      status: "present" | "absent" | "unknown";
      position: number | null;
      hasLink: boolean;
      evidence: "fetch" | "scan" | "manual";
      excerpt: string | null;
      checkedAt: string;
    }>;
    opportunity: Record<string, unknown> | null;
    createdByUserId: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  nextOffset: number | null;
  organization: Organization;
}

interface GeoCitedSourceCitationFields {
  score: number;
  citations: number;
  previousCitations: number | null;
  trend: "rising" | "steady" | "falling" | "new" | null;
  promptCount: number;
  engines: string[];
  firstCitedAt: string;
  lastCitedAt: string;
  brandState: "present" | "absent" | "blocked" | "unknown";
  competitorsPresent: string[];
  opportunity: "outreach_target" | "community" | "owned" | "ignore";
  opportunityScore: number;
}

export interface GeoCitedSourceScoresResponse {
  from: string;
  to: string;
  trackedEngines: string[];
  sources: Array<
    GeoCitedSourceCitationFields & {
      domain: string;
      sourceClass: "owned" | "competitor" | "ugc" | "reference" | "regulator" | "marketplace" | "news" | "blog_review";
      urlCount: number;
      angle: string | null;
      topUrls: Array<
        GeoCitedSourceCitationFields & {
          url: string;
          title: string | null;
          fetchedAt: string | null;
          evaluatedAt: string | null;
        }
      >;
    }
  >;
  hints: Array<{ code: GeoCitedSourceHintCode; message: string }>;
  organization: Organization;
}

type GeoCitedPlatform = (typeof GEO_CITED_PLATFORMS)[number];

interface GeoCitedPlatformCitationFields {
  citations: number;
  previousCitations: number | null;
  trend: "rising" | "steady" | "falling" | "new" | null;
}

interface GeoCitedPlatformEntryFields extends GeoCitedPlatformCitationFields {
  platform: GeoCitedPlatform;
  engines: string[];
  prompts: Array<{ promptId: string; prompt: string; engines: string[]; citations: number }>;
  lastCitedAt: string;
  brandState: "present" | "absent" | "unknown" | "blocked";
  competitorsPresent: string[];
}

export interface GeoCitedPlatformsResponse {
  from: string;
  to: string;
  trackedEngines: string[];
  platforms: Array<
    GeoCitedPlatformCitationFields & { platform: GeoCitedPlatform; pageCount: number; groupCount: number }
  >;
  pages: Array<
    GeoCitedPlatformEntryFields & {
      url: string;
      title: string | null;
      label: string;
      group: { key: string; label: string; url: string } | null;
      shelfSourceId: string | null;
    }
  >;
  groups: Array<GeoCitedPlatformEntryFields & { key: string; label: string; url: string; pageCount: number }>;
  organization: Organization;
}

const GEO_CITED_SOURCE_HINT_CODES = ["no_competitors_tracked", "presence_recheck_pending"] as const;

type GeoCitedSourceHintCode = (typeof GEO_CITED_SOURCE_HINT_CODES)[number];
