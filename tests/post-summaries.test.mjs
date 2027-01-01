import assert from "node:assert/strict";
import { test } from "node:test";
import { NotraClient } from "../build/notra-client.js";
import { registerPostTools } from "../build/tools/post-tools.js";

const client = new NotraClient({ kind: "apiKey", token: "test", organizationId: "acme" }, "http://127.0.0.1:1");
let list;
registerPostTools(
  {
    tool({ name }, callback) {
      if (name === "list_posts") list = callback;
    },
  },
  client,
);

test("list_posts gets only summaries and keeps the same answer on an older API", async (t) => {
  const organization = { id: "acme", slug: "acme", name: "Acme", logo: null };
  const pagination = { limit: 2, currentPage: 2, nextPage: null, previousPage: 1, totalPages: 2, totalItems: 4 };
  const base = {
    projectId: "project-1",
    title: "Article",
    slug: null,
    status: "draft",
    createdAt: "2026-12-01T12:00:00Z",
    updatedAt: "2026-12-02T12:00:00Z",
  };
  const url = "https://example.com/photo.png";
  const text = { ...base, id: "text", contentType: "blog_post" };
  const photo = { ...base, projectId: null, id: "photo", contentType: "image" };
  const posts = [
    { ...text, publishedAt: null, excerpt: "First line", imageUrl: null },
    { ...photo, publishedAt: null, excerpt: null, imageUrl: url },
  ];
  const calls = [];
  let legacy = false;
  t.mock.method(globalThis, "fetch", async (input, { headers }) => {
    const { pathname, search } = new URL(input);
    calls.push({ pathname, search, headers });
    if (pathname === "/v1/post-summaries") {
      return legacy
        ? Response.json({ error: "Not found" }, { status: 404 })
        : Response.json({ organization, posts, pagination });
    }
    return Response.json({
      organization,
      posts: [
        { ...text, markdown: " First\n  line ", content: "<p>First line</p>" },
        { ...photo, markdown: null, content: url },
      ],
      pagination,
    });
  });
  const params = { page: 2, limit: 2, status: ["draft"], projectId: "project-1" };
  const result = await list(params);
  assert.deepEqual(result.structuredContent, { organization, posts, pagination });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].pathname, "/v1/post-summaries");
  assert.equal(calls[0].search, "?page=2&limit=2&projectId=project-1&status=draft");
  legacy = true;
  assert.deepEqual(await list(params), result);
  assert.deepEqual(calls.slice(1), [calls[0], { ...calls[0], pathname: "/v1/posts" }]);
});

test("list_posts does not retry authorization, application or server errors on the full list", async (t) => {
  const errors = [
    [403, { error: "Forbidden" }],
    [404, { error: "Not found", code: "WORKSPACE_NOT_FOUND" }],
    [404, { error: "Posts is not available for this workspace" }],
    [429, { error: "Too many requests" }],
    [500, { error: "Not found" }],
  ];
  for (const [status, body] of errors) {
    const api = t.mock.method(globalThis, "fetch", async () => Response.json(body, { status }));
    const result = await list({});
    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.includes(body.error));
    assert.equal(api.mock.callCount(), 1);
    api.mock.restore();
  }
});
