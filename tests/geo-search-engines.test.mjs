import assert from "node:assert/strict";
import { test } from "node:test";
import { getGeoSearchConsoleSchema } from "../build/schemas/geo-search-engines.js";

test("Search Console accepts equal and open bounds but rejects reversed ranges", () => {
  const parse = (minPosition, maxPosition) =>
    getGeoSearchConsoleSchema.safeParse({ projectId: "test", minPosition, maxPosition }).success;
  assert.equal(parse(20, 3), false);
  assert.equal(parse(3, 3), true);
  assert.equal(parse(21), true);
  assert.equal(parse(undefined, 3), true);
});
