import assert from "node:assert/strict";
import { test } from "node:test";
import { getGeoSearchConsoleSchema } from "../build/schemas/geo-search-engines.js";
import {
  inspectUrlSchema,
  listOpportunitiesSchema,
  querySearchConsoleSchema,
} from "../build/schemas/geo-search-console-live.js";
import { NotraClient } from "../build/notra-client.js";

test("Search Console accepts equal and open bounds but rejects reversed ranges", () => {
  const parse = (minPosition, maxPosition) =>
    getGeoSearchConsoleSchema.safeParse({ projectId: "test", minPosition, maxPosition }).success;
  assert.equal(parse(20, 3), false);
  assert.equal(parse(3, 3), true);
  assert.equal(parse(21), true);
  assert.equal(parse(undefined, 3), true);
});

test("Search Console analytics needs both window dates or neither", () => {
  const parse = (input) => querySearchConsoleSchema.safeParse({ projectId: "test", ...input }).success;
  assert.equal(parse({ startDate: "2026-11-01" }), false);
  assert.equal(parse({ startDate: "2026-11-01", endDate: "2026-11-28" }), true);
  assert.equal(parse({ dimensions: [] }), false);
  assert.equal(parse({ dimensions: ["date"], compare: "previous_year" }), false);
  assert.equal(parse({ dimensions: ["date"], compare: "none" }), true);
  assert.equal(parse({ dimensions: ["searchAppearance", "page"] }), false);
  assert.equal(parse({ dimensions: ["searchAppearance"] }), true);
  assert.equal(parse({ compare: "previous_year", rowLimit: 1001 }), false);
  assert.equal(parse({ compare: "previous_year", rowLimit: 1000 }), true);
  assert.equal(parse({ rowLimit: 5000 }), true);
  assert.equal(parse({ filters: [{ dimension: "page", operator: "contains", expression: "/blog/" }] }), true);
});

test("Search Console opportunities reject a reversed position range", () => {
  const parse = (minPosition, maxPosition) =>
    listOpportunitiesSchema.safeParse({ projectId: "test", minPosition, maxPosition }).success;
  assert.equal(parse(15, 5), false);
  assert.equal(parse(5, 5), true);
  assert.equal(parse(undefined, 3), false);
  assert.equal(parse(20, undefined), false);
});

test("URL inspection only takes http(s) URLs", () => {
  const parse = (url) => inspectUrlSchema.safeParse({ projectId: "test", url }).success;
  assert.equal(parse("https://example.com/blog/launch"), true);
  assert.equal(parse("ftp://example.com/file"), false);
  assert.equal(parse("/blog/launch"), false);
});

test("Search Console analytics filters reach the API as one JSON parameter", async () => {
  const requests = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    requests.push(new URL(String(input)));
    return new Response(JSON.stringify({ rows: [] }), { headers: { "content-type": "application/json" } });
  };
  try {
    const client = new NotraClient("test-key", "https://api.example.test");
    const filters = [{ dimension: "page", operator: "contains", expression: "/blog/" }];
    await client.queryGeoSearchConsoleAnalytics("proj", {
      dimensions: ["query", "page"],
      filters: JSON.stringify(filters),
    });
    await client.inspectGeoSearchConsoleUrl("proj", { url: "https://example.com/a", fresh: true });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(requests[0].pathname, "/v1/projects/proj/geo/search-console/analytics");
  assert.equal(requests[0].searchParams.get("dimensions"), "query,page");
  assert.deepEqual(JSON.parse(requests[0].searchParams.get("filters")), [
    { dimension: "page", operator: "contains", expression: "/blog/" },
  ]);
  assert.equal(requests[1].searchParams.get("fresh"), "true");
});
