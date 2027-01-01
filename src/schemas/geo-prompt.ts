import * as z from "zod";
import {
  GEO_BULK_PROMPT_ACTION_VALUES,
  GEO_BULK_PROMPT_MAX_IDS,
  GEO_PROMPT_OUTCOME_FILTER_VALUES,
  GEO_PROMPT_OUTCOME_PAGE_SIZE,
} from "../constants/geo.js";
import { geoPromptTextSchema, geoResourceIdSchema, projectIdSchema } from "./geo-fields.js";
import { listPageInput, pageOutput } from "./pagination.js";
import { apiObjectOutputSchema, apiResponsePropertySchema } from "../utils/output-schema.js";

export const listGeoPromptsSchema = z.strictObject({
  projectId: projectIdSchema,
  ...listPageInput,
  detail: z
    .enum(["full", "compact"])
    .default("full")
    .describe("compact returns only id, prompt, enabled and source per prompt, for finding IDs to enable or disable."),
  outcome: z
    .enum(GEO_PROMPT_OUTCOME_FILTER_VALUES)
    .optional()
    .describe(
      `Adds whether the brand wins or loses each prompt, why, and what to do next, the most worth fixing first. losing, unclear or winning returns only those prompts; all returns every one. Leaves out paused and unscored prompts, ignores detail and returns at most ${GEO_PROMPT_OUTCOME_PAGE_SIZE} compact rows per page.`,
    ),
});

const listGeoPromptsResponse = apiObjectOutputSchema("listGeoPrompts");
const promptRows = listGeoPromptsResponse.shape.prompts;
if (!(promptRows instanceof z.ZodArray && promptRows.element instanceof z.ZodObject)) {
  throw new Error("Expected a list of prompts");
}

const compactGeoPromptSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  enabled: z.boolean(),
  source: z.enum(["custom", "auto"]),
  outcome: promptRows.element.shape.outcome,
});

export const listGeoPromptsOutputSchema = listGeoPromptsResponse.extend({
  ...pageOutput,
  prompts: z.union([apiResponsePropertySchema("listGeoPrompts", "prompts"), z.array(compactGeoPromptSchema)]),
});

export const createGeoPromptSchema = z.strictObject({
  projectId: projectIdSchema,
  prompt: geoPromptTextSchema.describe(
    "Question to ask the answer engines, phrased the way a real buyer would ask an AI assistant",
  ),
});

export const updateGeoPromptSchema = z.strictObject({
  projectId: projectIdSchema,
  promptId: geoResourceIdSchema.describe("ID of the prompt to enable or disable, from list_geo_prompts"),
  enabled: z.boolean().describe("Whether the prompt is checked during scans"),
});

export const deleteGeoPromptSchema = z.strictObject({
  projectId: projectIdSchema,
  promptId: geoResourceIdSchema.describe("ID of the prompt to delete, from list_geo_prompts"),
});

export const listGeoPromptSuggestionsSchema = z.strictObject({
  projectId: projectIdSchema,
  ...listPageInput,
});

export const resolveGeoPromptSuggestionSchema = z.strictObject({
  projectId: projectIdSchema,
  action: z.enum(["accept", "dismiss"]),
  suggestionId: geoResourceIdSchema.describe("The suggestion ID from list_geo_prompt_suggestions"),
});

export const bulkUpdateGeoPromptsSchema = z.strictObject({
  projectId: projectIdSchema,
  promptIds: z
    .array(geoResourceIdSchema)
    .min(1)
    .max(GEO_BULK_PROMPT_MAX_IDS)
    .describe(
      `IDs of tracked prompts from list_geo_prompts, up to ${GEO_BULK_PROMPT_MAX_IDS}. Repeated IDs are applied once.`,
    ),
  action: z
    .enum(GEO_BULK_PROMPT_ACTION_VALUES)
    .describe(
      "enable: scans check the prompts again. disable: scans skip them and they stay in the project (reversible). delete: removes them for good.",
    ),
});

export const bulkUpdateGeoPromptsOutputSchema = z.object({
  action: z.enum(GEO_BULK_PROMPT_ACTION_VALUES),
  succeeded: z.number().int().describe("Prompts the action was applied to"),
  failed: z.number().int().describe("Prompts the action failed for; see each result's error"),
  results: z
    .array(
      z.object({
        promptId: z.string(),
        ok: z.boolean(),
        enabled: z.boolean().optional().describe("The prompt's enabled state after enable or disable"),
        error: z
          .string()
          .optional()
          .describe("Why the action failed for this prompt, such as an unknown ID, a timeout or a network error"),
      }),
    )
    .describe("One entry per distinct prompt ID, in the order given"),
});
