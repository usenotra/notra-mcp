import type { Organization } from "./api.js";
import type { GeoImportIssue } from "./geo-common.js";
import type { ImportSource } from "./import.js";
import type { GEO_BULK_PROMPT_ACTION_VALUES } from "../constants/geo.js";

export type GeoBulkPromptAction = (typeof GEO_BULK_PROMPT_ACTION_VALUES)[number];

export interface GeoBulkPromptResult {
  promptId: string;
  ok: boolean;
  enabled?: boolean;
  error?: string;
}

interface GeoPrompt {
  id: string;
  prompt: string;
  enabled: boolean;
  source: "custom" | "auto";
  createdAt: string | null;
}

export interface GeoPromptListResponse {
  configured: boolean;
  prompts: GeoPrompt[];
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
