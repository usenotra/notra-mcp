import assert from "node:assert/strict";
import { after, mock, test } from "node:test";

process.env.NOTRA_API_BASE = "http://127.0.0.1:1";
const { createServer } = await import("../build/server.js");

const organization = { id: "workspace-test", slug: "test", name: "Test", logo: null, category: null };
const requests = [];
let response = {};
const upstream = mock.method(globalThis, "fetch", async (url, init) => {
  const { pathname, search } = new URL(url);
  if (pathname === "/v1/me/workspaces") return Response.json({});
  requests.push({
    route: `${init.method} ${pathname}${search}`,
    body: init.body === undefined ? undefined : JSON.parse(init.body),
    key: init.headers["Idempotency-Key"],
  });
  return Response.json(response);
});
const server = createServer();
after(async () => {
  upstream.mock.restore();
  await server.close();
});

async function rpc(method, params) {
  const reply = await server.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer test-only",
        "X-Notra-Organization-Id": "workspace-test",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const body = await reply.text();
  const data = body.split("\n").find((line) => line.startsWith("data:"));
  return JSON.parse(data ? data.slice(5) : body).result;
}

const version = "0b9f2f4e-6f0a-4a53-9d5e-2f7f0a1c9b11";
const site = { site_id: "site/1" };
const post = { post_id: "post 1" };
const domain = { ...site, domain_id: "dom_1" };
const reviewed = { revision: 0, hidden: false };
const merge = {
  pull_request_number: 7,
  head_sha: "abc",
  comments_key: null,
  accept_no_checks: true,
  start_checks: false,
};
const merged = { pullRequestNumber: 7, headSha: "abc", commentsKey: null, acceptNoChecks: true, startChecks: false };
const S = "/v1/sites/site%2F1";
const P = "/v1/posts/post%201";

const writes = [
  ["publish_hosted_post", { ...site, ...post, ...reviewed }, `POST ${S}/hosted-posts/post%201/publish`, reviewed],
  ["unpublish_hosted_post", { ...site, ...post, ...reviewed }, `POST ${S}/hosted-posts/post%201/unpublish`, reviewed],
  [
    "add_site_domain",
    { ...site, kind: "proxy", value: " example.com " },
    `POST ${S}/domains`,
    { kind: "proxy", value: "example.com" },
  ],
  ["connect_site_domain", domain, `POST ${S}/domains/dom_1/connect`, {}],
  ["recheck_site_domain", domain, `POST ${S}/domains/dom_1/recheck`, {}],
  ["remove_site_domain", domain, `DELETE ${S}/domains/dom_1`, undefined],
  ["rollback_site_deployment", { ...site, deployment_id: "dep_1" }, `POST ${S}/deployments/dep_1/rollback`, {}],
  ["promote_site_deployment", site, `POST ${S}/deployments/promote`, {}],
  ["restore_site_design_version", { ...site, version_id: "dsgn_1" }, `POST ${S}/design-versions/dsgn_1/restore`, {}],
  ["merge_post_pull_request", { ...post, ...merge }, `POST ${P}/pull-request/merge`, merged],
  ["publish_post_now", post, `POST ${P}/schedule/publish-now`, {}],
  ["retry_post_schedule", { scheduled_publication_id: "pub/1" }, "POST /v1/post-schedules/pub%2F1/retry", {}],
  [
    "retry_post_schedule",
    { scheduled_publication_id: "pub", repeat_of: "send" },
    "POST /v1/post-schedules/pub/retry",
    { repeatOf: "send" },
  ],
  [
    "restore_post_version",
    { ...post, version_id: version, expected_revision: 4 },
    `POST ${P}/versions/${version}/restore`,
    { expectedRevision: 4 },
  ],
];
const reads = [
  ["list_site_design_versions", site, `GET ${S}/design-versions`],
  ["get_post_pull_request", post, `GET ${P}/pull-request`],
  ["list_post_versions", { ...post, cursor: 3, limit: 5 }, `GET ${P}/versions?cursor=3&limit=5`],
  ["get_post_version", { ...post, version_id: version }, `GET ${P}/versions/${version}`],
];

async function requestFor(name, args) {
  requests.length = 0;
  response = { organization, versions: [], version: {} };
  await rpc("tools/call", { name, arguments: args });
  assert.equal(requests.length, 1, name);
  return requests[0];
}

test("publishing writes map to their routes, bodies and idempotency keys", async () => {
  for (const [name, args, route, body] of writes) {
    assert.deepEqual(await requestFor(name, { ...args, idempotency_key: "retry-1" }), { route, body, key: "retry-1" });
    assert.equal((await requestFor(name, args)).key, undefined, name);
  }
});

test("publishing reads map to their routes", async () => {
  for (const [name, args, route] of reads) {
    assert.deepEqual(await requestFor(name, args), { route, body: undefined, key: undefined });
  }
});

test("publishing tools reject invalid input without a request", async () => {
  requests.length = 0;
  const invalid = [
    ...[...writes, ...reads].map(([name, args]) => [name, { ...args, unexpected_field: 1 }]),
    ["publish_hosted_post", { ...site, ...post, revision: -1, hidden: false }],
    ["publish_hosted_post", { ...site, ...post, revision: 1 }],
    ["add_site_domain", { ...site, kind: "apex", value: "example.com" }],
    ["add_site_domain", { ...site, kind: "proxy", value: " a " }],
    ["remove_site_domain", { ...site, domain_id: ".." }],
    ["merge_post_pull_request", { ...post, pull_request_number: 0, head_sha: "abc" }],
    ["merge_post_pull_request", { ...post, pull_request_number: 1, head_sha: "a".repeat(65) }],
    ["retry_post_schedule", { scheduled_publication_id: "pub", repeat_of: "" }],
    ["publish_post_now", { post_id: "." }],
    ["get_post_version", { ...post, version_id: "latest" }],
    ["list_post_versions", { ...post, limit: 51 }],
  ];
  for (const [name, args] of invalid) {
    const result = await rpc("tools/call", { name, arguments: args });
    assert.equal(result.isError, true, `${name} ${JSON.stringify(args)}`);
  }
  assert.equal(requests.length, 0);
});

test("publishing tools are listed by default with write annotations", async () => {
  const tools = new Map((await rpc("tools/list", {})).tools.map((tool) => [tool.name, tool]));
  for (const [name] of writes) {
    const { annotations } = tools.get(name);
    assert.equal(annotations.readOnlyHint, false, name);
    assert.equal(annotations.destructiveHint, true, name);
  }
  for (const [name] of reads) assert.equal(tools.get(name).annotations.readOnlyHint, true, name);
});

test("a large pull request review is returned in chunks", async () => {
  response = { organization, comments: [{ body: "x".repeat(30_000) }] };
  const first = await rpc("tools/call", { name: "get_post_pull_request", arguments: post });
  const { chunk, nextCursor } = first.structuredContent;
  assert.ok(chunk.startsWith('{"comments"'));
  const second = await rpc("tools/call", {
    name: "get_post_pull_request",
    arguments: { ...post, cursor: nextCursor },
  });
  assert.equal(second.isError, undefined, JSON.stringify(second.content));
  assert.ok(second.structuredContent.chunk);
  response.comments[0].body = "Changed";
  const stale = await rpc("tools/call", { name: "get_post_pull_request", arguments: { ...post, cursor: nextCursor } });
  assert.equal(stale.isError, true);
  assert.match(stale.content[0].text, /Pull request changed/);
});

test("large version text can be read completely and design version lists page locally", async () => {
  const record = { id: version, markdown: "long markdown\n".repeat(5000) };
  response = { organization, version: record };
  let cursor;
  let json = "";
  do {
    const page = await rpc("tools/call", {
      name: "get_post_version",
      arguments: { ...post, version_id: version, cursor },
    });
    json += page.structuredContent.version.chunk;
    cursor = page.structuredContent.version.nextCursor;
  } while (cursor);
  assert.deepEqual(JSON.parse(json), record);
  response = {
    organization,
    versions: [2, 1].map((version) => ({
      id: `dsgn_${version}`,
      version,
      origin: "upload",
      fileCount: 1,
      totalBytes: 100,
      createdAt: "2027-01-01T00:00:00Z",
    })),
  };
  const page = await rpc("tools/call", { name: "list_site_design_versions", arguments: { ...site, limit: 1 } });
  assert.deepEqual(page.structuredContent.versions, response.versions.slice(0, 1));
  assert.equal(page.structuredContent.nextCursor, "1");
});
