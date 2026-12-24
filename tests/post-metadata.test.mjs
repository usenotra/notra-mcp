import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";

const organization = { id: "workspace-test", slug: "workspace-test", name: "Workspace", logo: null, category: null };
const post = {
  id: "post-1",
  title: "Launch notes",
  slug: "launch-notes",
  projectId: null,
  contentType: "blog_post",
  status: "draft",
  publishedAt: null,
  createdAt: "2026-12-12T09:00:00.000Z",
  updatedAt: "2026-12-12T09:00:00.000Z",
  content: "<p>Launch notes</p>",
  markdown: "Launch notes",
  htmlUrl: null,
  rawHtml: null,
  recommendations: null,
  metadata: null,
  site: null,
};
const job = (status) => ({
  organization,
  jobId: "job-1",
  status,
  error: null,
  operation: status === "succeeded" ? "created" : null,
  branchName: status === "succeeded" ? "notra/launch-notes" : null,
  path: status === "succeeded" ? "blog/launch-notes.mdx" : null,
  pullRequestNumber: status === "succeeded" ? 3 : null,
  pullRequestUrl: status === "succeeded" ? "https://github.com/acme/blog/pull/3" : null,
  autoMerge: false,
});
const lockBusy = { error: "Another request is publishing or updating this post. Retry in 10 seconds." };

const requests = [];
// Responses the publications route returns in order; the last one repeats.
let publishReplies = [];
let upstream;
let server;
let url;
let nextId = 1;

before(async () => {
  upstream = createHttpServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : undefined;
    const route = `${req.method} ${req.url}`;
    requests.push({ route, body });
    const routes = {
      "POST /v1/posts": [201, {}, { organization, post }],
      "PATCH /v1/posts/post-1": [
        200,
        {},
        {
          organization,
          post,
          githubSync: null,
          siteRemoval: body?.status === "draft" ? { pullRequestUrl: "https://github.com/acme/blog/pull/4" } : null,
        },
      ],
      "GET /v1/sites/site-1/publications/post-1": [200, {}, job("succeeded")],
      "POST /v1/posts/images": [
        201,
        {},
        {
          organization,
          image: {
            url: "https://assets.usenotra.com/organization/workspace-test/content/img.png",
            mimeType: "image/png",
            bytes: 1234,
          },
        },
      ],
    };
    const publish = route === "POST /v1/sites/site-1/publications" ? publishReplies.shift() : undefined;
    if (publish && publishReplies.length === 0) publishReplies.push(publish);
    const [code, headers, data] = publish ?? routes[route] ?? [404, {}, { error: "Not found" }];
    res
      .writeHead(code, { "Content-Type": "application/json", ...headers })
      .end(typeof data === "string" ? data : JSON.stringify(data));
  }).listen(0, "127.0.0.1");
  await once(upstream, "listening");
  process.env.NOTRA_API_BASE = `http://127.0.0.1:${upstream.address().port}`;
  delete process.env.NOTRA_MCP_TOOLSETS;
  const { createServer } = await import("../build/server.js");
  server = createServer();
  ({ url } = await server.listen(0, { host: "127.0.0.1" }));
});

beforeEach(() => {
  requests.length = 0;
  publishReplies = [[202, {}, job("succeeded")]];
});

after(async () => {
  try {
    await server?.close();
  } finally {
    if (upstream) await new Promise((resolve) => upstream.close(resolve));
  }
});

async function call(name, args) {
  const id = nextId++;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer test-account-key",
      "X-Notra-Organization-Id": organization.id,
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
      "MCP-Protocol-Version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  assert.equal(response.status, 200, text);
  const messages = response.headers.get("content-type")?.includes("text/event-stream")
    ? text
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => JSON.parse(line.slice(5)))
    : [JSON.parse(text)];
  const reply = messages.find((message) => message.id === id);
  assert.ok(reply, text);
  return reply;
}

async function callTool(name, args) {
  const reply = await call(name, args);
  assert.equal(reply.error, undefined, JSON.stringify(reply));
  assert.notEqual(reply.result.isError, true, JSON.stringify(reply.result));
  return reply.result;
}

async function rejectedText(name, args) {
  const reply = await call(name, args);
  if (reply.error) return reply.error.message;
  assert.equal(reply.result.isError, true, JSON.stringify(reply.result));
  return reply.result.content.map((part) => part.text).join("\n");
}

const routesCalled = () => requests.map((request) => request.route);

test("create_post forwards site metadata, displayDate included", async () => {
  const metadata = {
    coverImage: { url: "https://cdn.example.com/cover.png", alt: "Cover" },
    tags: ["launch", "editor"],
    excerpt: "The editor opens twice as fast.",
    authorIds: ["site:jane-doe"],
    featured: true,
    noindex: false,
    hidden: false,
    displayDate: "2026-10-01",
  };
  await callTool("create_post", { title: "Launch notes", contentType: "blog_post", metadata });
  assert.deepEqual(routesCalled(), ["POST /v1/posts"]);
  assert.deepEqual(requests[0].body.metadata, metadata);
});

test("create_post rejects a displayDate that is not YYYY-MM-DD before calling the API", async () => {
  const text = await rejectedText("create_post", {
    title: "Launch notes",
    contentType: "blog_post",
    metadata: { displayDate: "10/01/2026" },
  });
  assert.match(text, /YYYY-MM-DD/);
  assert.deepEqual(routesCalled(), []);
});

test("create_post rejects a plain http cover image and accepts a Notra upload path", async () => {
  const base = { title: "Launch notes", contentType: "blog_post" };
  const text = await rejectedText("create_post", {
    ...base,
    metadata: { coverImage: { url: "http://example.com/a.png" } },
  });
  assert.match(text, /https URL/);
  assert.deepEqual(routesCalled(), []);
  await callTool("create_post", { ...base, metadata: { coverImage: { url: "/api/uploads/cover.png" } } });
  assert.deepEqual(requests[0].body.metadata, { coverImage: { url: "/api/uploads/cover.png" } });
});

test("publish_post_to_site retries a busy lock whose error body is not JSON", async () => {
  publishReplies = [
    [409, { "Retry-After": "1", "Content-Type": "text/plain" }, "busy"],
    [202, {}, job("succeeded")],
  ];
  const result = await callTool("publish_post_to_site", { siteId: "site-1", postId: "post-1", waitSeconds: 5 });
  assert.equal(result.structuredContent.status, "succeeded");
  assert.equal(routesCalled().length, 2);
});

test("update_post returns the removal pull request when a published post becomes a draft", async () => {
  const result = await callTool("update_post", { post_id: "post-1", status: "draft" });
  assert.equal(result.structuredContent.post.publishedAt, null);
  assert.deepEqual(result.structuredContent.siteRemoval, { pullRequestUrl: "https://github.com/acme/blog/pull/4" });
});

test("update_post sends displayDate null to fall back to the publish date", async () => {
  await callTool("update_post", { postId: "post-1", metadata: { displayDate: null } });
  assert.deepEqual(requests[0], { route: "PATCH /v1/posts/post-1", body: { metadata: { displayDate: null } } });
});

test("update_post merges top-level authorIds into metadata and keeps metadata.authorIds", async () => {
  await callTool("update_post", { postId: "post-1", authorIds: ["auth_1"], metadata: { featured: true } });
  assert.deepEqual(requests[0].body, { metadata: { featured: true, authorIds: ["auth_1"] } });
  requests.length = 0;
  await callTool("update_post", { postId: "post-1", metadata: { authorIds: ["site:jane-doe"] } });
  assert.deepEqual(requests[0].body, { metadata: { authorIds: ["site:jane-doe"] } });
  requests.length = 0;
  await callTool("update_post", { postId: "post-1", title: "New title" });
  assert.deepEqual(requests[0].body, { title: "New title" });
});

test("update_post refuses authorIds in both places", async () => {
  const text = await rejectedText("update_post", {
    postId: "post-1",
    authorIds: ["auth_1"],
    metadata: { authorIds: ["auth_2"] },
  });
  assert.match(text, /not both/);
  assert.deepEqual(routesCalled(), []);
});

test("publish_post_to_site sends updateExisting only when it is set", async () => {
  await callTool("publish_post_to_site", { siteId: "site-1", postId: "post-1", updateExisting: true });
  assert.deepEqual(requests[0].body, { postId: "post-1", updateExisting: true });
  requests.length = 0;
  await callTool("publish_post_to_site", { siteId: "site-1", postId: "post-1" });
  assert.deepEqual(requests[0].body, { postId: "post-1" });
});

test("publish_post_to_site retries once when the post's lock frees up within the wait", async () => {
  publishReplies = [
    [409, { "Retry-After": "1" }, lockBusy],
    [202, {}, job("succeeded")],
  ];
  const result = await callTool("publish_post_to_site", { siteId: "site-1", postId: "post-1", waitSeconds: 5 });
  assert.equal(result.structuredContent.status, "succeeded");
  assert.deepEqual(routesCalled(), ["POST /v1/sites/site-1/publications", "POST /v1/sites/site-1/publications"]);
});

test("publish_post_to_site returns a lock that outlasts the wait as retryable, without retrying", async () => {
  publishReplies = [[409, { "Retry-After": "10" }, lockBusy]];
  const text = await rejectedText("publish_post_to_site", { siteId: "site-1", postId: "post-1", waitSeconds: 5 });
  assert.match(text, /HTTP 409/);
  assert.match(text, /Retry after 10s/);
  assert.deepEqual(routesCalled(), ["POST /v1/sites/site-1/publications"]);
});

test("publish_post_to_site retries a busy lock only once", async () => {
  publishReplies = [[409, { "Retry-After": "1" }, lockBusy]];
  const text = await rejectedText("publish_post_to_site", { siteId: "site-1", postId: "post-1", waitSeconds: 5 });
  assert.match(text, /Retry after 1s/);
  assert.equal(routesCalled().length, 2);
});

test("upload_image forwards a URL and returns the stored image", async () => {
  const result = await callTool("upload_image", { url: "https://images.example.com/editor.png" });
  assert.deepEqual(requests[0], {
    route: "POST /v1/posts/images",
    body: { url: "https://images.example.com/editor.png" },
  });
  assert.equal(
    result.structuredContent.image.url,
    "https://assets.usenotra.com/organization/workspace-test/content/img.png",
  );
});

test("upload_image forwards base64", async () => {
  const base64 = Buffer.from("png bytes").toString("base64");
  await callTool("upload_image", { base64 });
  assert.deepEqual(requests[0].body, { base64 });
});

test("upload_image needs exactly one source and an https URL", async () => {
  assert.match(await rejectedText("upload_image", {}), /exactly one of url or base64/);
  assert.match(
    await rejectedText("upload_image", { url: "https://a.example/x.png", base64: "AA==" }),
    /exactly one of url or base64/,
  );
  assert.match(await rejectedText("upload_image", { url: "http://a.example/x.png" }), /https URL/);
  assert.deepEqual(routesCalled(), []);
});

test("set_post_cover sets the cover with alt text and removes it with null", async () => {
  await callTool("set_post_cover", { postId: "post-1", url: "https://cdn.example.com/c.png", alt: "Cover" });
  assert.deepEqual(requests[0], {
    route: "PATCH /v1/posts/post-1",
    body: { metadata: { coverImage: { url: "https://cdn.example.com/c.png", alt: "Cover" } } },
  });
  requests.length = 0;
  await callTool("set_post_cover", { post_id: "post-1", url: null });
  assert.deepEqual(requests[0].body, { metadata: { coverImage: null } });
});

test("set_post_cover rejects a plain http cover before calling the API", async () => {
  assert.match(await rejectedText("set_post_cover", { postId: "post-1", url: "http://a.example/c.png" }), /https URL/);
  assert.deepEqual(routesCalled(), []);
});
