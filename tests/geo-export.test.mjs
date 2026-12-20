import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { after, before, test } from "node:test";

const check = {
  checkId: "chk_1",
  scanId: "scan_1",
  capturedAt: "2026-12-19T06:00:00.000Z",
  updatedAt: "2026-12-19T06:00:01.000Z",
  date: "2026-12-19",
  engine: "chatgpt",
  language: "English",
  promptId: "best-tools",
  promptKind: "prompt",
  sequenceId: null,
  personaId: null,
  turn: 0,
  prompt: "best crm for small agencies",
  mentioned: true,
  ownedSourceCited: true,
  visible: true,
  branded: false,
  position: 2,
  sentiment: "positive",
  lossReason: "named_not_picked",
  recommended: ["Rival"],
  downside: null,
  competitors: ["Rival"],
  citedUrls: ["https://rival.com/blog", "https://acme.com/pricing"],
  citedDomains: ["rival.com", "acme.com"],
  citationCount: 2,
  ownedCitationCount: 1,
  searchQueries: ["best crm"],
  answer: "A long answer.",
  excerpt: "Acme, too.",
  finishReason: null,
  promptTokens: null,
  outputTokens: null,
  reasoningTokens: null,
};
const citation = {
  checkId: "chk_1",
  scanId: "scan_1",
  capturedAt: check.capturedAt,
  updatedAt: check.updatedAt,
  date: check.date,
  engine: "chatgpt",
  language: "English",
  promptId: "best-tools",
  promptKind: "prompt",
  prompt: check.prompt,
  rank: 2,
  url: "https://acme.com/pricing",
  domain: "acme.com",
  title: "Acme pricing",
  owned: true,
  mentioned: true,
  lossReason: "named_not_picked",
};
const organization = { id: "org_1", slug: "acme", name: "Acme", logo: null, category: null };
const requests = [];
let upstream;
let server;
let url;
let nextId = 1;

before(async () => {
  upstream = createHttpServer((req, res) => {
    if (req.method === "GET" && req.url === "/v1/me/workspaces") return res.writeHead(200).end("{}");
    requests.push(req.url);
    const path = new URL(req.url, "http://x").pathname;
    const body =
      path === "/v1/projects/p1/geo/checks"
        ? { checks: [check], nextCursor: "next-1", organization }
        : path === "/v1/projects/p1/geo/citations"
          ? { citations: [citation], nextCursor: null, organization }
          : null;
    res
      .writeHead(body ? 200 : 404, { "Content-Type": "application/json" })
      .end(JSON.stringify(body ?? { error: "Not found" }));
  }).listen(0, "127.0.0.1");
  await once(upstream, "listening");
  process.env.NOTRA_API_BASE = `http://127.0.0.1:${upstream.address().port}`;
  delete process.env.NOTRA_MCP_TOOLSETS;
  const { createServer } = await import("../build/server.js");
  server = createServer();
  ({ url } = await server.listen(0, { host: "127.0.0.1" }));
});

after(async () => {
  try {
    await server?.close();
  } finally {
    if (upstream) await new Promise((resolve) => upstream.close(resolve));
  }
});

async function rpc(method, params) {
  const id = nextId++;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer test-account-key",
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    signal: AbortSignal.timeout(5_000),
  });
  const body = await response.text();
  assert.equal(response.status, 200, body);
  const messages = response.headers.get("content-type")?.includes("text/event-stream")
    ? body
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => JSON.parse(line.slice(5)))
    : [JSON.parse(body)];
  const reply = messages.find((message) => message.id === id);
  assert.ok(reply, body);
  return reply;
}

test("both export tools are listed as read-only", async () => {
  const { result } = await rpc("tools/list");
  for (const name of ["export_geo_checks", "export_geo_citations"]) {
    const tool = result.tools.find((candidate) => candidate.name === name);
    assert.ok(tool, name);
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
  }
});

test("export_geo_checks sends the filters and drops answers unless asked", async () => {
  requests.length = 0;
  const { result } = await rpc("tools/call", {
    name: "export_geo_checks",
    arguments: {
      projectId: "p1",
      since: "2026-12-01",
      engines: ["chatgpt", "gemini"],
      promptIds: ["best-tools"],
      limit: 10,
    },
  });
  assert.equal(result.isError, undefined, JSON.stringify(result));
  const sent = new URL(requests.at(-1), "http://x");
  assert.equal(sent.pathname, "/v1/projects/p1/geo/checks");
  assert.equal(sent.searchParams.get("since"), "2026-12-01");
  assert.equal(sent.searchParams.get("engine"), "chatgpt,gemini");
  assert.equal(sent.searchParams.get("promptId"), "best-tools");
  assert.equal(sent.searchParams.get("limit"), "10");
  assert.equal(result.structuredContent.nextCursor, "next-1");
  assert.equal(result.structuredContent.checks[0].lossReason, "named_not_picked");
  assert.equal("answer" in result.structuredContent.checks[0], false);

  const withAnswers = await rpc("tools/call", {
    name: "export_geo_checks",
    arguments: { projectId: "p1", includeAnswers: true, cursor: "next-1" },
  });
  assert.equal(withAnswers.result.structuredContent.checks[0].answer, "A long answer.");
  assert.equal(new URL(requests.at(-1), "http://x").searchParams.get("cursor"), "next-1");
});

test("export_geo_citations returns one row per cited URL", async () => {
  const { result } = await rpc("tools/call", {
    name: "export_geo_citations",
    arguments: { projectId: "p1", updatedSince: "2026-12-19T00:00:00Z" },
  });
  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.equal(new URL(requests.at(-1), "http://x").searchParams.get("updatedSince"), "2026-12-19T00:00:00Z");
  assert.deepEqual(result.structuredContent.citations, [citation]);
  assert.equal(result.structuredContent.nextCursor, null);
});
