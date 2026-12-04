import assert from "node:assert/strict";
import { test } from "node:test";
import { API_RESPONSE_SCHEMAS } from "../build/schemas/api-responses.js";
import { GEO_CITED_SOURCE_HINT_CODES } from "../build/types/geo-shelf.js";
import { apiOutputSchema } from "../build/utils/output-schema.js";

test("listCitedSourceScores output schema accepts every cited-source hint code", () => {
  const schema = apiOutputSchema("listCitedSourceScores");
  const codes = API_RESPONSE_SCHEMAS.listCitedSourceScores.properties.hints.items.properties.code.enum;
  assert.deepEqual(codes, [...GEO_CITED_SOURCE_HINT_CODES]);
  schema.parse({
    from: "2026-11-05",
    to: "2026-12-04",
    trackedEngines: ["openai/chatgpt"],
    sources: [],
    hints: codes.map((code) => ({ code, message: `hint:${code}` })),
    organization: { id: "org_test", slug: "test", name: "Test", logo: null },
  });
});
