import type * as z from "zod";
import type { exportGeoCitationsSchema } from "../schemas/geo-export.js";
import type { Organization } from "./api.js";

export type GeoExportParams = Omit<z.infer<typeof exportGeoCitationsSchema>, "projectId" | "detail">;

type GeoLossReason = "wrong_facts" | "no_recommendation" | "named_not_picked" | "cited_not_picked" | "not_mentioned";
type GeoPromptKind = "prompt" | "sequence" | "persona";

interface GeoExportRowBase {
  checkId: string;
  scanId: string;
  capturedAt: string;
  updatedAt: string;
  date: string;
  engine: string;
  language: string;
  promptId: string;
  promptKind: GeoPromptKind;
  prompt: string;
  mentioned: boolean;
  lossReason: GeoLossReason | null;
}

interface GeoCheckExportRow extends GeoExportRowBase {
  sequenceId: string | null;
  personaId: string | null;
  turn: number;
  ownedSourceCited: boolean;
  visible: boolean;
  branded: boolean;
  position: number | null;
  sentiment: string | null;
  recommended: string[] | null;
  downside: string | null;
  competitors: string[];
  citedUrls: string[];
  citedDomains: string[];
  citationCount: number;
  ownedCitationCount: number;
  searchQueries: string[];
  answer: string;
  excerpt: string;
  finishReason: string | null;
  promptTokens: number | null;
  outputTokens: number | null;
  reasoningTokens: number | null;
}

interface GeoCitationExportRow extends GeoExportRowBase {
  rank: number;
  url: string;
  domain: string;
  title: string;
  owned: boolean;
}

export interface GeoChecksExportResponse {
  checks: GeoCheckExportRow[];
  nextCursor: string | null;
  organization: Organization;
}

type GeoCitedUrl = Pick<GeoCitationExportRow, "rank" | "url" | "domain" | "title" | "owned">;

export interface GeoCitationsByCheckResponse {
  citationCount: number;
  checks: Array<GeoExportRowBase & { citations: GeoCitedUrl[] }>;
  nextCursor: string | null;
  organization: Organization;
}

export interface GeoCitationsExportResponse {
  citations: GeoCitationExportRow[];
  nextCursor: string | null;
  organization: Organization;
}
