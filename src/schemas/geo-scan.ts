import * as z from "zod";
import { idempotencyKeySchema } from "./api.js";
import { GEO_MAX_ENGINES } from "../constants/geo.js";
import { geoResourceIdSchema, geoShortTextSchema, projectIdSchema } from "./geo-fields.js";

const scanEnginesSchema = z
  .array(geoShortTextSchema)
  .min(1)
  .max(GEO_MAX_ENGINES)
  .optional()
  .describe(
    'Run only these answer engine IDs from list_geo_engines, for example ["openai/chatgpt"] for a single engine. An engine the project does not track can be tried once. Omit to run every tracked engine.',
  );

const scanOptions = {
  idempotencyKey: idempotencyKeySchema,
  projectId: projectIdSchema,
  engines: scanEnginesSchema,
  oneShot: z
    .boolean()
    .optional()
    .describe(
      "Run once even when brand tracking is paused, without enabling or moving the schedule or automatically retrying. Omit for a normal scan.",
    ),
};

export const createGeoScanSchema = z.strictObject({
  ...scanOptions,
  includeSequences: z
    .boolean()
    .optional()
    .describe(
      "Include multi-turn sequences (default true). Set false to skip them for this scan only. Persona checks are unaffected.",
    ),
});

export const listGeoScansSchema = z.strictObject({
  projectId: projectIdSchema,
  limit: z.number().int().min(1).max(100).optional().describe("Number of scans per page. Omit for 20."),
  page: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("Page to return; use pagination.nextPage from the previous response. Omit for the first page."),
});

export const getGeoScanSchema = z.strictObject({
  projectId: projectIdSchema,
  scanId: geoResourceIdSchema.describe(
    "ID of the scan, as returned by create_geo_scan, rescan_geo_prompt or list_geo_scans",
  ),
});

export const rescanGeoPromptSchema = z.strictObject({
  ...scanOptions,
  promptId: geoResourceIdSchema.describe("ID of an enabled tracked prompt, from list_geo_prompts"),
});
