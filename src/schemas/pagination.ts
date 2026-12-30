import * as z from "zod";
import { LIST_PAGE_SIZE, RESULT_PAGE_SIZE } from "../constants/results.js";
import type { ApiOperationId } from "./api-responses.js";
import { apiObjectOutputSchema, apiResponsePropertySchema } from "../utils/output-schema.js";

export const pageInput = {
  limit: z.int().min(1).max(200).default(RESULT_PAGE_SIZE).describe("Rows per list. Defaults to 10."),
  cursor: z
    .string()
    .regex(/^(0|[1-9]\d{0,8})$/)
    .optional()
    .describe("Pass nextCursor with the same filters."),
};

/** For lists the API returns whole: the MCP pages them so no response hits the size cap. */
export const listPageInput = {
  limit: pageInput.limit
    .default(LIST_PAGE_SIZE)
    .describe(`Rows per page, up to 200. Defaults to ${LIST_PAGE_SIZE}. A page ends early when its rows get large.`),
  cursor: pageInput.cursor.describe(
    "Pass nextCursor from the previous page until it is null. After deleting, dismissing or accepting rows, list again from the first page.",
  ),
};

export const pageOutput = {
  totalCount: z.int().nonnegative(),
  nextCursor: z.string().nullable().describe("Null on the last page."),
};

export const pagedOutput = (operation: ApiOperationId) => apiObjectOutputSchema(operation).extend(pageOutput);

export const recordCursor = pageInput.cursor.describe(
  "Pass the record's nextCursor with the same field. Concatenate chunks in order.",
);

const recordChunk = z.object({
  id: z.string(),
  updatedAt: z.string(),
  field: z.string(),
  chunk: z.string(),
  nextCursor: z.string().nullable(),
});

export const postReadOutput = apiObjectOutputSchema("getPost").extend({
  post: z.union([apiResponsePropertySchema("getPost", "post"), recordChunk]),
});
export const skillReadOutput = apiObjectOutputSchema("getSkill").extend({
  skill: z.union([apiResponsePropertySchema("getSkill", "skill"), recordChunk]),
});
export const workflowReadOutput = apiObjectOutputSchema("getAutopilotWorkflow").extend({
  definition: z.union([
    apiResponsePropertySchema("getAutopilotWorkflow", "definition"),
    recordChunk.pick({ chunk: true, nextCursor: true }),
  ]),
});
