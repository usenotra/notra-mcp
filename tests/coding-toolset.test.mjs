import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer as httpServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { CODING_TOOLS } from "../build/constants/toolset.js";

const organization = { id: "demo", name: "Demo", slug: "demo", logo: null, category: null };
const date = "2026-12-26T12:00:00.000Z";
const task = {
  key: "todo:links",
  rank: 1,
  featured: true,
  source: "todo",
  kind: "fix_site",
  why: "The help link is broken",
  suggestedAction: "Update the link",
  category: "blocker",
  score: 90,
  title: "Repair the help link",
  detail: null,
  url: null,
  codingPrompt: "Point the help link at /docs.",
  todo: { id: "links", kind: "broken_link", fixable: true },
  draft: null,
  readiness: null,
  gap: null,
};
const finding = {
  id: "fix",
  kind: "links",
  status: "proposed",
  state: "in_review",
  title: task.title,
  pullRequestUrl: null,
  publishAt: null,
  createdAt: date,
  updatedAt: date,
  summary: task.why,
  repository: null,
  pullRequestNumber: null,
  branch: null,
  headSha: null,
  postId: null,
  runId: "run",
  error: null,
  publishHoldReason: null,
  sourceUrl: null,
  keyword: null,
  competitors: [],
  confidence: null,
  openedAt: date,
  mergedAt: null,
  dismissedAt: null,
  change: { type: "prompt", prompt: task.codingPrompt, targetUrl: "https://example.com", checks: [] },
};
let projectDir;
let page;
let claimed = false;
let done;
let post;
let publication;
const api = httpServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  const path = new URL(req.url, "http://localhost").pathname;
  const send = (data, status = 200) =>
    res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  switch (`${req.method} ${path}`) {
    case "GET /v1/me/workspaces":
      return send({ currentWorkspace: organization, workspaces: [organization], authentication: { type: "apiKey" } });
    case "GET /v1/projects/active/geo/whats-next":
      return send({ organization, items: done ? [] : [task] });
    case "GET /v1/autopilot/findings":
      return send({ findings: [finding] });
    case "POST /v1/autopilot/findings/fix/claim":
      claimed = true;
      return send({ agent: body.agent, expiresAt: date });
    case "GET /v1/autopilot/findings/fix":
      return send({ finding });
    case "POST /v1/autopilot/findings/fix/shipped":
      if (!claimed || !(await readFile(page, "utf8")).includes('href="/docs"')) return send({ error: "Not live" }, 409);
      finding.status = "merged";
      finding.state = "verified";
      return send({ status: finding.status, url: body.url, shippedAt: date, live: true });
    case "POST /v1/projects/active/geo/whats-next/done":
      done = {
        organization,
        key: body.key,
        source: "todo",
        state: "done",
        doneAt: date,
        doneBy: null,
        url: null,
        recheck: null,
        notes: [],
      };
      return send(done);
    case "GET /v1/projects/active/geo/whats-next/item":
      return send(done);
    case "POST /v1/posts":
      post = {
        ...body,
        id: "article",
        slug: "help",
        projectId: null,
        status: "draft",
        publishedAt: null,
        createdAt: date,
        updatedAt: date,
        content: body.markdown,
        htmlUrl: null,
        rawHtml: null,
        recommendations: null,
        metadata: null,
        site: null,
      };
      return send({ organization, post }, 201);
    case "PATCH /v1/posts/article":
      post = { ...post, ...body, publishedAt: body.status === "published" ? date : null };
      return send({ organization, post, githubSync: null, siteRemoval: null });
    case "GET /v1/posts/article":
      return send({ organization, post, githubSync: null });
    case "POST /v1/sites/demo/publications":
      if (body.postId !== post.id || body.autoMerge !== false) return send({ error: "Review required" }, 400);
      publication = {
        organization,
        jobId: "publish",
        status: "succeeded",
        error: null,
        operation: "created",
        branchName: "notra/article",
        path: "posts/help.mdx",
        pullRequestNumber: 1,
        pullRequestUrl: "https://github.com/example/site/pull/1",
        autoMerge: false,
      };
      return send(publication, 202);
    case "GET /v1/sites/demo/publications/article":
      return send(publication);
    case "GET /v1/posts/article/agent-reach":
      return send({
        organization,
        agentReach: {
          postId: post.id,
          siteId: "demo",
          path: "/help",
          url: "https://example.com/help",
          configured: true,
          totals: { crawled: 4, cited: 2, referred: 1, total: 7 },
          sources: [],
          points: [],
        },
      });
    default:
      return send({ error: `Unexpected route ${req.method} ${path}` }, 404);
  }
});
let server;
let url;
before(async () => {
  projectDir = await mkdtemp(join(tmpdir(), "notra-coding-"));
  page = join(projectDir, "index.html");
  await writeFile(page, '<a href="/removed">Help</a>');
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  process.env.NOTRA_API_BASE = `http://127.0.0.1:${api.address().port}`;
  delete process.env.NOTRA_MCP_TOOLSETS;
  const { createServer } = await import("../build/server.js");
  server = createServer();
  ({ url } = await server.listen(0, { host: "127.0.0.1" }));
});
after(async () => {
  api.close();
  await server?.close();
  if (projectDir) await rm(projectDir, { recursive: true });
});

let id = 0;
async function rpc(method, params, query = "?toolsets=coding") {
  const response = await fetch(`${url}${query}`, {
    method: "POST",
    headers: {
      Authorization: "Bearer synthetic",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
  });
  const text = await response.text();
  const data = text.split("\n").find((line) => line.startsWith("data:"));
  const { result, error } = JSON.parse(data ? data.slice(5) : text);
  assert.equal(error, undefined, JSON.stringify(error));
  return result;
}

async function connect(query, otherTools = 0) {
  const { tools } = await rpc("tools/list", {}, query);
  if (tools.length + otherTools > 128) throw new Error("128-tool request limit exceeded");
  return new Set(tools.map(({ name }) => name));
}

test("limited catalogs leave at least 64 slots for editor and other server tools", async () => {
  await assert.rejects(connect(""), /128-tool/);
  await assert.rejects(connect("?toolsets=geo,autopilot"), /128-tool/);
  for (const set of ["core", "coding"]) await connect(`?toolsets=${set}`, 64);
  const coding = await connect("?toolsets=coding");
  for (const name of CODING_TOOLS) assert.ok(coding.has(name), name);
  assert.equal(coding.has("delete_post"), false);
  assert.equal((await rpc("tools/call", { name: "delete_post", arguments: { post_id: "article" } })).isError, true);
  assert.ok((await connect("?toolsets=coding,content")).has("delete_post"));
});

test("a limited client can fix a task, report it, publish a draft and read both outcomes", async () => {
  const tools = await connect("?toolsets=coding", 64);
  async function call(name, args) {
    assert.ok(tools.has(name), name);
    const result = await rpc("tools/call", { name, arguments: args });
    assert.ok(!result.isError, `${name}: ${JSON.stringify(result.content)}`);
    return result.structuredContent;
  }
  const project = { project_id: "active" };
  const [next] = (await call("list_geo_whats_next", project)).items;
  const [ready] = (await call("list_autopilot_findings", { ...project, ready: true })).findings;
  const target = { ...project, finding_id: ready.id };
  await call("claim_autopilot_finding", { ...target, agent: "Test editor" });
  const { change } = (await call("get_autopilot_finding", target)).finding;
  assert.equal(change.prompt, next.codingPrompt);
  await writeFile(page, (await readFile(page, "utf8")).replace("/removed", "/docs"));
  assert.equal((await call("report_autopilot_finding_shipped", { ...target, url: change.targetUrl })).live, true);
  assert.equal((await call("get_autopilot_finding", target)).finding.state, "verified");
  const item = { ...project, key: next.key };
  await call("update_geo_whats_next_item", { ...item, action: "done" });
  assert.equal((await call("get_geo_whats_next_item", item)).state, "done");
  assert.deepEqual((await call("list_geo_whats_next", project)).items, []);
  const draft = await call("create_post", { title: "Help", markdown: "[Help](/docs)", content_type: "blog_post" });
  assert.equal(draft.post.status, "draft");
  const article = { post_id: draft.post.id };
  await call("update_post", { ...article, status: "published" });
  const published = (await call("get_post", article)).post;
  assert.equal(published.markdown, "[Help](/docs)");
  assert.equal(published.status, "published");
  const site = { ...article, site_id: "demo" };
  const submitted = await call("publish_post_to_site", { ...site, auto_merge: false });
  const job = await call("get_site_publication", site);
  assert.equal(job.jobId, submitted.jobId);
  assert.equal(job.status, "succeeded");
  assert.equal(job.autoMerge, false);
  assert.equal((await call("get_post_agent_reach", article)).agentReach.totals.cited, 2);
});
