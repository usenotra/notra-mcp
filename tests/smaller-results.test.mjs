import assert from "node:assert/strict";
import { test } from "node:test";
import { fakeFetch, world } from "../evals/results/fixtures.mjs";

process.env.NOTRA_API_BASE = "http://127.0.0.1:1";
delete process.env.NOTRA_MCP_TOOLSETS;
const { createServer } = await import("../build/server.js");
const server = createServer();
const project_id = world.PROJECT_ID;

async function call(name, args) {
  const response = await server.fetch(
    new Request("http://localhost/mcp?text=full", {
      method: "POST",
      headers: {
        Authorization: "Bearer test",
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    }),
  );
  const text = await response.text();
  const line = text.split("\n").find((row) => row.startsWith("data:"));
  const { result } = JSON.parse(line ? line.slice(5) : text);
  assert.notEqual(result.isError, true, result.content[0].text);
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  return result.structuredContent;
}

test.beforeEach((t) => t.mock.method(globalThis, "fetch", fakeFetch));

test("a check lists the brand's own uncited pages, counts the rest and returns all on request", async () => {
  const check = world.checks.find(({ retrievedSources }) => retrievedSources.some(({ owned }) => owned));
  const short = (await call("get_geo_prompt_result_detail", { project_id, check_id: check.checkId })).result;
  assert.deepEqual(
    short.retrievedSources,
    check.retrievedSources.filter(({ owned }) => owned),
  );
  assert.equal(short.retrievedSourcesTotal, 20);
  assert.match(short.retrievedSourcesNote, /19 of 20 pages.*include_retrieved_sources: true/);
  assert.deepEqual(short.sources, check.sources);
  assert.equal(short.answer, check.answer);
  const full = await call("get_geo_prompt_result_detail", {
    project_id,
    check_id: check.checkId,
    include_retrieved_sources: true,
  });
  assert.deepEqual(full.result.retrievedSources, check.retrievedSources);
  assert.equal(full.result.retrievedSourcesTotal, 20);
  assert.equal(full.result.retrievedSourcesNote, undefined);
});

test("shelf sources keep every page and every brand's status in both detail levels", async () => {
  for (const detail of ["full", "compact"]) {
    const seen = [];
    let offset = 0;
    do {
      const page = await call("list_geo_shelf_sources", { project_id, limit: 100, offset, detail });
      seen.push(...page.sources);
      offset = page.nextOffset;
    } while (offset !== null);
    assert.deepEqual(
      seen.map(({ id }) => id),
      world.shelf.map(({ id }) => id),
    );
    if (detail === "full") {
      assert.deepEqual(seen, world.shelf);
      continue;
    }
    for (const [index, { placements, absentCompetitors }] of seen.entries()) {
      const all = world.shelf[index].placements;
      const absent = all.filter(({ competitorId, status }) => competitorId && status === "absent");
      assert.deepEqual(
        absentCompetitors,
        absent.map(({ brandName }) => brandName),
      );
      assert.deepEqual(
        placements,
        all.filter((row) => !absent.includes(row)),
      );
    }
  }
});

test("both export shapes carry every cited URL once across pages", async () => {
  const collect = async (args) => {
    const rows = [];
    let cursor;
    do {
      const page = await call("export_geo_citations", { project_id, limit: 200, ...args, ...(cursor && { cursor }) });
      const flat =
        page.citations ??
        page.checks.flatMap(({ citations, ...check }) => citations.map((citation) => ({ ...check, ...citation })));
      if (page.checks) assert.equal(page.citationCount, flat.length);
      rows.push(...flat);
      cursor = page.nextCursor;
    } while (cursor);
    return rows;
  };
  assert.deepEqual(await collect({}), world.citations);
  assert.deepEqual(await collect({ detail: "compact" }), world.citations);
});

test("cited source scores default to one page per domain and return more on request", async () => {
  const short = await call("list_cited_source_scores", { project_id });
  const [first] = short.sources;
  assert.match(short.topUrlsNote, /url_limit/);
  assert.equal(first.topUrls.length, 1);
  assert.equal(first.urlCount, 12);
  const full = await call("list_cited_source_scores", { project_id, url_limit: 12 });
  const [more] = full.sources;
  assert.equal(full.topUrlsNote, undefined);
  assert.equal(more.topUrls.length, 12);
});

function mockMarkdown(t, markdown) {
  const post = { ...world.posts[1], markdown };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      post,
      githubSync: null,
      organization: { id: "o", slug: "o", name: "O", logo: null, category: null },
    }),
  );
  return { post_id: post.id, field: "markdown" };
}

async function readMarkdown(t, markdown) {
  const args = mockMarkdown(t, markdown);
  let text = "";
  let calls = 0;
  let cursor;
  do {
    const page = (await call("get_post", { ...args, ...(cursor && { cursor }) })).post;
    text += page.chunk;
    cursor = page.nextCursor;
    calls++;
  } while (cursor);
  return { text, calls };
}

test("one field of a long post joins back together from larger chunks", async (t) => {
  const markdown = "Shops count stock. ".repeat(2500);
  const { text, calls } = await readMarkdown(t, markdown);
  assert.equal(text, markdown);
  assert.equal(calls, 3);
});

test("the cursor counts code points when an emoji straddles the end of a chunk", async (t) => {
  const args = mockMarkdown(t, `${"a".repeat(19_999)}🛒done`);
  const first = (await call("get_post", args)).post;
  assert.equal(first.nextCursor, "20000");
  assert.ok(first.chunk.endsWith("🛒"));
  const last = (await call("get_post", { ...args, cursor: first.nextCursor })).post;
  assert.equal(last.chunk, "done");
  assert.equal(last.nextCursor, null);
});

test("chunks that grow when encoded still reach clients that only read text", async (t) => {
  for (const markdown of ["库存管理".repeat(12_000), '"\\\n'.repeat(16_000), "🛒".repeat(48_000)]) {
    assert.equal((await readMarkdown(t, markdown)).text, markdown);
  }
});
