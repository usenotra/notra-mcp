import * as z from "zod";
import { GEO_EXPORT_DEFAULT_LIMIT, GEO_EXPORT_MAX_LIMIT } from "../constants/geo-export.js";
import { anyOfOutputSchema, apiObjectOutputSchema } from "../utils/output-schema.js";
import { geoResourceIdSchema, geoShortTextSchema, projectIdSchema } from "./geo-fields.js";

const dayOrInstant = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);

const geoExportShape = {
  projectId: projectIdSchema,
  since: dayOrInstant
    .optional()
    .describe("Only answers captured at or after this time. A bare date (YYYY-MM-DD) starts at 00:00 UTC."),
  until: dayOrInstant
    .optional()
    .describe("Only answers captured before this time. A bare date includes that whole UTC day."),
  updatedSince: z.iso
    .datetime({ offset: true })
    .optional()
    .describe(
      "Only answers inserted or changed at or after this ISO 8601 time, ordered by updatedAt. For an incremental sync, pass the largest updatedAt from your last run.",
    ),
  engines: z
    .array(geoShortTextSchema)
    .min(1)
    .max(50)
    .optional()
    .describe("Only these answer engine IDs, as listed by list_geo_engines"),
  promptIds: z
    .array(geoResourceIdSchema)
    .min(1)
    .max(50)
    .optional()
    .describe("Only these prompt IDs, from list_geo_prompts"),
  cursor: z
    .string()
    .min(1)
    .max(512)
    .optional()
    .describe("nextCursor from the previous call with the same filters. Omit for the first page."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(GEO_EXPORT_MAX_LIMIT)
    .default(GEO_EXPORT_DEFAULT_LIMIT)
    .describe(`Rows per page, 1 to ${GEO_EXPORT_MAX_LIMIT}`),
};

export const exportGeoChecksSchema = z.strictObject({
  ...geoExportShape,
  includeAnswers: z
    .boolean()
    .default(false)
    .describe(
      "Include the full answer text of every row. Off by default to keep pages small; read one answer with get_geo_prompt_result_detail instead.",
    ),
});

export const exportGeoCitationsSchema = z.strictObject({
  ...geoExportShape,
  detail: z
    .enum(["full", "compact"])
    .default("full")
    .describe(
      "compact: the same data grouped by answer in checks, about a third the size, with citationCount for the page. full: one flat row per URL.",
    ),
});

const checks = apiObjectOutputSchema("listGeoChecks");
const checkRows = checks.shape.checks;
if (!(checkRows instanceof z.ZodArray && checkRows.element instanceof z.ZodObject)) {
  throw new Error("Expected a list of exported checks");
}
export const exportGeoChecksOutputSchema = checks.extend({
  checks: z.array(checkRows.element.extend({ answer: z.string().optional() })),
});

const citations = apiObjectOutputSchema("listGeoCitations");
const citationRows = citations.shape.citations;
if (!(citationRows instanceof z.ZodArray && citationRows.element instanceof z.ZodObject)) {
  throw new Error("Expected a list of exported citations");
}
const citedUrl = { rank: true, url: true, domain: true, title: true, owned: true } as const;
export const exportGeoCitationsOutputSchema = anyOfOutputSchema(
  citations,
  citations.omit({ citations: true }).extend({
    citationCount: z.int().nonnegative().describe("Cited URLs on this page, across all checks"),
    checks: z.array(
      citationRows.element.omit(citedUrl).extend({ citations: z.array(citationRows.element.pick(citedUrl)) }),
    ),
  }),
);
