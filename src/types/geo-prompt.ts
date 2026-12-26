import type { Organization } from "./api.js";
import type { GeoImportIssue } from "./geo-common.js";
import type { ImportSource } from "./import.js";
import type { GEO_BULK_PROMPT_ACTION_VALUES, GEO_PROMPT_OUTCOME_FILTER_VALUES } from "../constants/geo.js";

export type GeoBulkPromptAction = (typeof GEO_BULK_PROMPT_ACTION_VALUES)[number];

export interface GeoBulkPromptResult {
  promptId: string;
  ok: boolean;
  enabled?: boolean;
  error?: string;
}

type GeoPromptOutcomeFilter = (typeof GEO_PROMPT_OUTCOME_FILTER_VALUES)[number];

interface GeoPrompt {
  id: string;
  prompt: string;
  enabled: boolean;
  source: "custom" | "auto";
  createdAt: string | null;
  /** Checked against the API's response schema, not typed again here. */
  outcome?: object;
}

export interface GeoPromptListParams {
  outcome?: GeoPromptOutcomeFilter;
  limit?: number;
  cursor?: string;
}

export interface GeoPromptListResponse {
  configured: boolean;
  prompts: GeoPrompt[];
  /** Only with `outcome`. */
  outcomeCounts?: Record<Exclude<GeoPromptOutcomeFilter, "all">, number>;
  nextCursor?: string | null;
  organization: Organization;
}

export interface GeoPromptResponse {
  prompt: GeoPrompt;
  organization: Organization;
}

export interface GeoPromptDeleteResponse {
  id: string;
  organization: Organization;
}

export type ImportGeoPromptsRequest = ImportSource<{ prompt: string; enabled?: boolean }>;

export interface ImportGeoPromptsResponse {
  imported: number;
  updated: number;
  skipped: number;
  issues: GeoImportIssue[];
  organization: Organization;
}

interface GeoPromptSuggestion {
  id: string;
  prompt: string;
  title: string | null;
  source: "search_console";
  engine: "google" | "bing";
  keywords: { query: string; clicks: number; impressions: number; position: number }[];
  createdAt: string;
}

export interface GeoPromptSuggestionListResponse {
  suggestions: GeoPromptSuggestion[];
  organization: Organization;
}

export interface DismissGeoPromptSuggestionResponse {
  id: string;
  dismissed: boolean;
  organization: Organization;
}
