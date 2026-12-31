import * as z from "zod";
import {
  GEO_CONVERSION_PATH_MAX_LENGTH,
  GEO_MAX_ALIASES,
  GEO_MAX_AUTO_PROMPT_IDS,
  GEO_MAX_CONVERSION_PATHS,
  GEO_MAX_DOMAINS,
  GEO_MAX_ENGINES,
  GEO_MAX_LANGUAGES,
  GEO_SCAN_HOURS_PER_DAY,
  GEO_SCAN_INTERVAL_HOURS,
  GEO_SCAN_MAX_INTERVAL_HOURS,
  GEO_SCAN_MIN_INTERVAL_HOURS,
} from "../constants/geo.js";
import { geoResourceIdSchema, geoShortTextSchema, projectIdSchema } from "./geo-fields.js";

export const getGeoSettingsSchema = z.object({
  projectId: projectIdSchema,
});

export const listGeoEnginesSchema = z.object({
  projectId: projectIdSchema,
});

const updateGeoSettingsInput = z.strictObject({
  projectId: projectIdSchema,
  companyName: geoShortTextSchema.optional().describe("Brand name Notra looks for in AI answers to count a mention"),
  aliases: z
    .array(geoShortTextSchema)
    .max(GEO_MAX_ALIASES)
    .optional()
    .describe("Alternative names that also count as a brand mention. Replaces the whole list."),
  domains: z
    .array(geoShortTextSchema)
    .max(GEO_MAX_DOMAINS)
    .optional()
    .describe(
      "Extra hostnames that send AI traffic to this project, besides the brand website, e.g. docs.example.com. Replaces the whole list. A leading www. is removed and duplicate domains are merged; traffic from www. is still tracked.",
    ),
  conversionPaths: z
    .array(z.string().trim().min(1).max(GEO_CONVERSION_PATH_MAX_LENGTH).startsWith("/"))
    .max(GEO_MAX_CONVERSION_PATHS)
    .optional()
    .describe("Paths that count as a conversion when an AI referral reaches them, prefix match, e.g. /signup"),
  languages: z
    .array(geoShortTextSchema)
    .min(1)
    .max(GEO_MAX_LANGUAGES)
    .optional()
    .describe(
      "Languages to run prompts in, written as English language names such as English, German or Spanish. Replaces the whole list. The language the prompts are written in always stays tracked.",
    ),
  promptLanguage: geoShortTextSchema
    .optional()
    .describe(
      "English name of the language the project's prompts are written in, such as German. Added to languages when missing. Switching away from English is refused while auto-generated prompts are active, unless their IDs are sent in removedAutoPromptIds in the same update.",
    ),
  engines: z
    .array(geoShortTextSchema)
    .min(1)
    .max(GEO_MAX_ENGINES)
    .optional()
    .describe("Answer engine IDs from list_geo_engines. Replaces the whole list."),
  enforceZdr: z.boolean().optional().describe("Restrict scanning to zero-data-retention engines"),
  nonZdrApprovedEngines: z
    .array(geoShortTextSchema)
    .max(GEO_MAX_ENGINES)
    .optional()
    .describe("Engines explicitly approved despite not being zero-data-retention"),
  trackWithoutSearch: z.boolean().optional().describe("Also scan search-capable models without web search"),
  shoppingTracking: z
    .boolean()
    .optional()
    .describe(
      "Sample ChatGPT Shopping results for every tracked prompt on each scan, for the get_geo_shopping_* tools. Needs openai/chatgpt in engines. Each prompt is asked 3 times per scan and the 2 extra answers count as billed AI answers.",
    ),
  pausedAutoPromptIds: z
    .array(geoResourceIdSchema)
    .max(GEO_MAX_AUTO_PROMPT_IDS)
    .optional()
    .describe("IDs of auto-generated prompts (from list_geo_prompts) to skip in scans. Replaces the whole list."),
  removedAutoPromptIds: z
    .array(geoResourceIdSchema)
    .max(GEO_MAX_AUTO_PROMPT_IDS)
    .optional()
    .describe(
      "IDs of auto-generated prompts (from list_geo_prompts) that scans no longer track. Replaces the whole list; drop an ID to track that prompt again.",
    ),
  enabled: z.boolean().optional().describe("Whether recurring scans are enabled"),
  scanIntervalHours: z
    .number()
    .int()
    .min(GEO_SCAN_MIN_INTERVAL_HOURS)
    .max(GEO_SCAN_MAX_INTERVAL_HOURS)
    .refine((hours) => hours % GEO_SCAN_HOURS_PER_DAY === 0, {
      message: `scanIntervalHours must be a whole number of days, a multiple of ${GEO_SCAN_HOURS_PER_DAY} such as ${GEO_SCAN_INTERVAL_HOURS.join(", ")}`,
    })
    .optional()
    .describe(
      `How often recurring scans run, in hours. Common values: ${GEO_SCAN_INTERVAL_HOURS.join(", ")} (daily to monthly). Must be a multiple of ${GEO_SCAN_HOURS_PER_DAY}`,
    ),
});

export const previewGeoSettingsSchema = updateGeoSettingsInput
  .pick({ projectId: true, engines: true, languages: true, scanIntervalHours: true, enabled: true })
  .extend({ additionalPrompts: z.number().int().min(0).max(1000).optional().describe("Number of prompts to add") });

export const updateGeoSettingsSchema = updateGeoSettingsInput.refine(
  ({ projectId, ...changes }) => Object.values(changes).some((value) => value !== undefined),
  { message: "Provide at least one field to update" },
);
