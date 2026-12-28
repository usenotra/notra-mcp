import type {
  GEO_BRIEF_SOURCE_KIND_VALUES,
  GEO_CLAIM_SOURCE_KIND_VALUES,
  GEO_CONTENT_SUBTYPE_VALUES,
} from "../constants/geo.js";
import type { Organization } from "./api.js";

type GeoContentSubtype = (typeof GEO_CONTENT_SUBTYPE_VALUES)[number];
type GeoBriefSourceKind = (typeof GEO_BRIEF_SOURCE_KIND_VALUES)[number];
type GeoClaimSourceKind = (typeof GEO_CLAIM_SOURCE_KIND_VALUES)[number];
type GeoBriefStatus = "planning" | "draft" | "approved" | "writing" | "completed" | "failed";

interface GeoBriefRef {
  briefId: string;
  status: GeoBriefStatus;
  postId: string | null;
  workingTitle: string | null;
}

interface GeoContentClaimRef {
  agent: string;
  expiresAt: string;
}

export interface GeoContentGapsResponse {
  aiSearchGaps: Array<{ id: string; query: string; opportunity: number }>;
  promptGaps: Array<{
    id: string;
    prompt: string;
    title: string | null;
    engines: string[];
    competitors: string[];
    ownMentionRate: number;
    engineCoverage: number;
    opportunity: number;
    brief: GeoBriefRef | null;
    claim?: GeoContentClaimRef | null;
  }>;
  searchGaps: Array<{
    id: string;
    prompt: string;
    title: string | null;
    impressions: number | null;
    brief: GeoBriefRef | null;
    claim?: GeoContentClaimRef | null;
  }>;
  hasScanData: boolean;
  snapshotReady: boolean;
  organization: Organization;
}

interface GeoBriefDocument {
  targetPrompt: string;
  intent: string;
  contentSubtype: GeoContentSubtype;
  workingTitle: string;
  audience: string;
  jobToBeDone: string;
  sections: Array<{ heading: string; goal: string; claims: string[] }>;
  questionsToAnswer: string[];
  internalLinks: Array<{ url: string; anchor: string; why: string }>;
  acceptanceChecklist: string[];
}

export interface GeoContentBriefListResponse {
  briefs: Array<{
    id: string;
    topic: string;
    workingTitle: string;
    status: GeoBriefStatus;
    postId: string | null;
    createdAt: string;
  }>;
  organization: Organization;
}

export interface PlanGeoContentBriefRequest {
  topic: string;
  autoApprove?: boolean;
  wait?: boolean;
  contentSubtype?: GeoContentSubtype;
  brandVoiceIds?: string[];
  competitorIds?: string[];
  sitemapId?: string;
  sourceKind?: GeoBriefSourceKind;
  sourceId?: string;
  existingPageUrl?: string;
}

export interface PlanGeoContentBriefResponse {
  briefId: string;
  brief: GeoBriefDocument;
  status: GeoBriefStatus;
  runId: string | null;
  postId: string | null;
  organization: Organization;
}

export interface UpdateGeoContentBriefRequest {
  expectedUpdatedAt?: string;
  workingTitle?: string;
  targetPrompt?: string;
  intent?: string;
  audience?: string;
  jobToBeDone?: string;
  sections?: GeoBriefDocument["sections"];
  questionsToAnswer?: string[];
  internalLinks?: GeoBriefDocument["internalLinks"];
  acceptanceChecklist?: string[];
}

export interface GeoContentBriefResponse {
  brief: {
    id: string;
    topic: string;
    brief: GeoBriefDocument;
    status: GeoBriefStatus;
    autoApproved: boolean;
    runId: string | null;
    postId: string | null;
    humanized: boolean;
    error: string | null;
    createdAt: string;
    updatedAt: string;
    completedAt: string | null;
    claim?: GeoContentClaimRef | null;
  };
  organization: Organization;
}

export interface ApproveGeoContentBriefResponse {
  runId: string;
  organization: Organization;
}

export interface UpdateGeoContentGapResponse {
  promptId: string;
  ignored: boolean;
  organization: Organization;
}

export interface GeoContentClaimTarget {
  briefId?: string;
  sourceKind?: GeoClaimSourceKind;
  sourceId?: string;
}

export interface ClaimGeoContentRequest extends GeoContentClaimTarget {
  agent: string;
  ttlMinutes?: number;
}

export interface ReportGeoContentAgentFailureRequest extends GeoContentClaimTarget {
  reason: string;
}

export interface ClaimGeoContentResponse {
  sourceKind: GeoBriefSourceKind | "ai_search" | "sentiment";
  sourceId: string;
  agent: string;
  expiresAt: string;
  organization: Organization;
}

export interface ReleaseGeoContentClaimResponse {
  sourceKind: GeoBriefSourceKind | "ai_search" | "sentiment";
  sourceId: string;
  released: boolean;
  organization: Organization;
}
