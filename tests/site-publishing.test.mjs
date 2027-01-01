import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";

const organization = { id: "workspace-test", slug: "workspace-test", name: "Workspace", logo: null, category: null };
const timestamps = { createdAt: "2026-12-12T09:00:00.000Z", updatedAt: "2026-12-12T09:00:00.000Z" };
const schedule = {
  id: "schedule-1",
  organizationId: organization.id,
  projectId: null,
  name: "Weekly changelog",
  sourceType: "cron",
  sourceConfig: { cron: { frequency: "weekly", hour: 9, minute: 0, dayOfWeek: 1 } },
  targets: { repositoryIds: ["repo-1"] },
  outputType: "changelog",
  outputConfig: { site: { siteId: "site-1", autoMerge: false } },
  enabled: true,
  autoPublish: false,
  lookbackWindow: "last_7_days",
  ...timestamps,
};
const eventTrigger = {
  id: "trigger-1",
  organizationId: organization.id,
  projectId: null,
  name: "Release changelog",
  sourceType: "github_webhook",
  sourceConfig: { eventTypes: ["release"] },
  targets: { repositoryIds: ["repo-1"] },
  outputType: "changelog",
  outputConfig: {
    site: { siteId: "site-1", autoMerge: true },
    notify: { slack: true, email: false, slackFullText: true },
  },
  enabled: true,
  autoPublish: false,
  ...timestamps,
};
const publication = (autoMerge) => ({
  jobId: "job-1",
  status: "succeeded",
  error: null,
  operation: "created",
  branchName: "notra/post-1",
  path: "content/changelog/post-1.mdx",
  pullRequestNumber: 7,
  pullRequestUrl: "https://github.com/example/site/pull/7",
  autoMerge,
  organization,
});

const requests = [];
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
      "GET /v1/sites/site-1/publications/post-1": [200, publication(false)],
      "POST /v1/sites/site-1/publications": [
        202,
        body?.postId === "queued-post"
          ? {
              organization,
              jobId: "job-2",
              status: "queued",
              error: null,
              operation: null,
              branchName: null,
              path: null,
              pullRequestNumber: null,
              pullRequestUrl: null,
              autoMerge: false,
            }
          : publication(body?.autoMerge ?? false),
      ],
      "POST /v1/schedules": [201, { schedule, organization }],
      "PATCH /v1/schedules/schedule-1": [200, { schedule, organization }],
      "POST /v1/event-triggers": [201, { eventTrigger, organization }],
      "GET /v1/event-triggers/trigger-1": [200, { eventTrigger, organization }],
      "PATCH /v1/event-triggers/trigger-1": [200, { eventTrigger, organization }],
    };
    const [code, data] = routes[route] ?? [404, { error: "Not found" }];
    res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(data));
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
});

after(async () => {
  try {
    await server?.close();
  } finally {
    if (upstream) await new Promise((resolve) => upstream.close(resolve));
  }
});

async function callTool(name, args) {
  const id = nextId++;
  const response = await fetch(`${url}?toolsets=content,admin`, {
    method: "POST",
    headers: {
      Authorization: "Bearer test-account-key",
      "X-Notra-Organization-Id": organization.id,
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
      "MCP-Protocol-Version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }),
    signal: AbortSignal.timeout(5_000),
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
  assert.equal(reply.error, undefined, text);
  assert.notEqual(reply.result.isError, true, text);
  return reply.result;
}

function onlyRequest() {
  assert.equal(requests.length, 1, JSON.stringify(requests));
  return requests[0];
}

test("get_site_publication reads the latest job without republishing", async () => {
  const result = await callTool("get_site_publication", { siteId: "site-1", postId: "post-1" });
  assert.equal(onlyRequest().route, "GET /v1/sites/site-1/publications/post-1");
  assert.equal(result.structuredContent.status, "succeeded");
});

test("publish_post_to_site accepts queued jobs before a pull request exists", async () => {
  const result = await callTool("publish_post_to_site", { siteId: "site-1", postId: "queued-post", waitSeconds: 0 });
  assert.equal(result.structuredContent.status, "queued");
  assert.equal(result.structuredContent.pullRequestUrl, null);
  assert.equal(requests.length, 1);
});

test("publish_post_to_site leaves autoMerge to the API when it is omitted", async () => {
  const result = await callTool("publish_post_to_site", { siteId: "site-1", postId: "post-1" });
  const request = onlyRequest();
  assert.equal(request.route, "POST /v1/sites/site-1/publications");
  assert.deepEqual(request.body, { postId: "post-1" });
  assert.equal(result.structuredContent.autoMerge, false);
});

test("publish_post_to_site forwards autoMerge false and true as given", async () => {
  for (const autoMerge of [false, true]) {
    requests.length = 0;
    const result = await callTool("publish_post_to_site", { siteId: "site-1", postId: "post-1", autoMerge });
    assert.deepEqual(onlyRequest().body, { postId: "post-1", autoMerge });
    assert.equal(result.structuredContent.autoMerge, autoMerge);
  }
});

test("create_schedule forwards outputConfig.site without autoPublish", async () => {
  const site = { siteId: "site-1", autoMerge: true };
  const result = await callTool("create_schedule", {
    name: schedule.name,
    sourceType: "cron",
    sourceConfig: schedule.sourceConfig,
    targets: { repositoryIds: ["repo-1"] },
    outputType: "changelog",
    outputConfig: { site },
    enabled: true,
  });
  const request = onlyRequest();
  assert.equal(request.route, "POST /v1/schedules");
  assert.deepEqual(request.body.outputConfig, { site });
  assert.equal(request.body.autoPublish, undefined);
  assert.deepEqual(result.structuredContent.schedule.outputConfig.site, schedule.outputConfig.site);
});

test("update_schedule sends site: null to remove the Site and leaves the rest out", async () => {
  await callTool("update_schedule", { scheduleId: "schedule-1", outputConfig: { site: null } });
  const request = onlyRequest();
  assert.equal(request.route, "PATCH /v1/schedules/schedule-1");
  assert.deepEqual(request.body, { outputConfig: { site: null } });
});

test("update_schedule forwards a new Site target", async () => {
  await callTool("update_schedule", { scheduleId: "schedule-1", outputConfig: { site: { siteId: "site-1" } } });
  assert.deepEqual(onlyRequest().body, { outputConfig: { site: { siteId: "site-1" } } });
});

test("schedule writes preserve the timezone when replacing cron settings", async () => {
  const sourceConfig = { cron: { frequency: "daily", hour: 9, minute: 0, timezone: "Europe/Berlin" } };
  await callTool("create_schedule", {
    name: schedule.name,
    sourceType: "cron",
    sourceConfig,
    targets: { repositoryIds: ["repo-1"] },
    outputType: "changelog",
    enabled: true,
  });
  assert.deepEqual(onlyRequest().body.sourceConfig, sourceConfig);
  await callTool("update_schedule", { scheduleId: "schedule-1", sourceConfig });
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1].body, { sourceConfig });
});

const triggerBody = {
  name: eventTrigger.name,
  sourceType: "github_webhook",
  sourceConfig: { eventTypes: ["release"] },
  targets: { repositoryIds: ["repo-1"] },
  outputType: "changelog",
  enabled: true,
};

test("create_event_trigger forwards outputConfig.site", async () => {
  const site = { siteId: "site-1", autoMerge: false };
  const result = await callTool("create_event_trigger", { ...triggerBody, outputConfig: { site } });
  const request = onlyRequest();
  assert.equal(request.route, "POST /v1/event-triggers");
  assert.deepEqual(request.body.outputConfig, { site });
  assert.deepEqual(result.structuredContent.eventTrigger.outputConfig.site, eventTrigger.outputConfig.site);
});

test("create_event_trigger accepts notification settings with and without full text", async () => {
  const notify = { slack: true, email: false };
  await callTool("create_event_trigger", { ...triggerBody, output_config: { notify } });
  assert.deepEqual(onlyRequest().body.outputConfig.notify, notify);
  await callTool("create_event_trigger", {
    ...triggerBody,
    output_config: { notify: { ...notify, slack_full_text: false } },
  });
  assert.deepEqual(requests[1].body.outputConfig.notify, { ...notify, slackFullText: false });
});

test("pausing a trigger preserves the complete outputConfig returned by get_event_trigger", async () => {
  const { structuredContent } = await callTool("get_event_trigger", { trigger_id: eventTrigger.id });
  const { id, sourceType, sourceConfig, targets, outputType, outputConfig, autoPublish } =
    structuredContent.eventTrigger;
  await callTool("update_event_trigger", {
    trigger_id: id,
    sourceType,
    sourceConfig,
    targets,
    outputType,
    outputConfig,
    autoPublish,
    enabled: false,
  });
  assert.equal(requests[1].route, "PATCH /v1/event-triggers/trigger-1");
  assert.deepEqual(requests[1].body.outputConfig, eventTrigger.outputConfig);
  assert.equal(requests[1].body.enabled, false);
});

test("update_event_trigger forwards outputConfig.site and drops a null outputConfig", async () => {
  const site = { siteId: "site-1", autoMerge: true };
  await callTool("update_event_trigger", {
    triggerId: "trigger-1",
    ...triggerBody,
    outputConfig: { site },
    autoPublish: false,
  });
  let request = onlyRequest();
  assert.equal(request.route, "PATCH /v1/event-triggers/trigger-1");
  assert.deepEqual(request.body.outputConfig, { site });

  requests.length = 0;
  await callTool("update_event_trigger", {
    triggerId: "trigger-1",
    ...triggerBody,
    outputConfig: null,
    autoPublish: true,
  });
  request = onlyRequest();
  assert.equal("outputConfig" in request.body, false);
  assert.equal(request.body.autoPublish, true);
});
