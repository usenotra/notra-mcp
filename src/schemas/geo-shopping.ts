import * as z from "zod";
import { apiObjectOutputSchema } from "../utils/output-schema.js";
import type { ApiOperationId } from "./api-responses.js";
import { geoResourceIdSchema, geoWindowShape, projectIdSchema } from "./geo-fields.js";

export const getGeoShoppingSchema = z.strictObject({
  projectId: projectIdSchema,
  view: z
    .enum(["products", "brands", "merchants", "issues"])
    .describe(
      "products: the products shown, most often first. brands: product brands ranked, the project's own marked. merchants: merchants by share of all cards. issues: cards whose merchant page disagrees on price or stock.",
    ),
  ...geoWindowShape,
  scanId: geoResourceIdSchema
    .optional()
    .describe("Only count answers sampled in this scan, from list_geo_scans. Omit for every scan in the window."),
  promptId: geoResourceIdSchema
    .optional()
    .describe("Only count answers to this tracked prompt, from list_geo_prompts. Omit for every prompt."),
});

const geoShoppingTriggerRateSchema = z
  .number()
  .min(0)
  .max(1)
  .nullable()
  .describe(
    "runsWithProducts / runs, from 0 to 1: how often a sampled ChatGPT answer showed any product at all. Null when no answers were sampled. A low rate means the prompts rarely lead ChatGPT to shop, so every visibility rate in this report is low too.",
  );

export const geoShoppingOutputSchema = (
  ["getGeoShoppingProducts", "getGeoShoppingBrands", "getGeoShoppingMerchants", "getGeoShoppingIssues"] as const
).map((operationId: ApiOperationId) =>
  apiObjectOutputSchema(operationId).extend({ triggerRate: geoShoppingTriggerRateSchema }),
);
