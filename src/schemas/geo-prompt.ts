import * as z from "zod";
import { GEO_BULK_PROMPT_ACTION_VALUES, GEO_BULK_PROMPT_MAX_IDS } from "../constants/geo.js";
import { geoPromptTextSchema, geoResourceIdSchema, projectIdSchema } from "./geo-fields.js";

export const listGeoPromptsSchema = z.object({
  projectId: projectIdSchema,
});

export const createGeoPromptSchema = z.object({
  projectId: projectIdSchema,
  prompt: geoPromptTextSchema.describe(
    "Question to ask the answer engines, phrased the way a real buyer would ask an AI assistant",
  ),
});

export const updateGeoPromptSchema = z.object({
  projectId: projectIdSchema,
  promptId: geoResourceIdSchema.describe("ID of the prompt to enable or disable, from list_geo_prompts"),
  enabled: z.boolean().describe("Whether the prompt is checked during scans"),
});

export const deleteGeoPromptSchema = z.object({
  projectId: projectIdSchema,
  promptId: geoResourceIdSchema.describe("ID of the prompt to delete, from list_geo_prompts"),
});

export const listGeoPromptSuggestionsSchema = z.object({
  projectId: projectIdSchema,
});

export const geoPromptSuggestionSchema = z.object({
  projectId: projectIdSchema,
  suggestionId: geoResourceIdSchema.describe("The suggestion ID from list_geo_prompt_suggestions"),
});

export const bulkUpdateGeoPromptsSchema = z.object({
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
