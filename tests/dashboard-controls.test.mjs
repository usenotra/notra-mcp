import assert from "node:assert/strict";
import { after, mock, test } from "node:test";

process.env.NOTRA_API_BASE = "http://127.0.0.1:1";
const { createServer } = await import("../build/server.js");
const server = createServer();
const organization = { id: "workspace-test", slug: "workspace-test", name: "Workspace", logo: null, category: null };
const record = {
  organizationId: organization.id,
  createdAt: "2027-01-01T00:00:00.000Z",
  updatedAt: "2027-01-01T00:00:00.000Z",
  autoPublish: false,
  enabled: false,
};
const upstream = mock.method(globalThis, "fetch", async (url) => {
  assert.equal(new URL(url).pathname, "/v1/me/workspaces");
  return Response.json({});
});
after(async () => {
  upstream.mock.restore();
  await server.close();
});

async function call(name, args = {}, invalid = false) {
  const response = await server.fetch(
    new Request("http://localhost/mcp?toolsets=content,admin", {
      method: "POST",
      headers: {
        Authorization: "Bearer synthetic",
        "X-Notra-Organization-Id": organization.id,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    }),
  );
  const body = await response.text();
  const data = body.split("\n").find((line) => line.startsWith("data:"));
  const { result, error } = JSON.parse(data ? data.slice(5) : body);
  assert.equal(error, undefined, body);
  assert.equal(Boolean(result.isError), invalid, body);
  return result.structuredContent;
}

function endpoint(handler) {
  upstream.mock.mockImplementation(async (url, init) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname === "/v1/me/workspaces") return Response.json({});
    const body = init.body ? JSON.parse(init.body) : undefined;
    return Response.json({
      organization,
      ...handler(`${init.method} ${pathname}`, body, Object.fromEntries(searchParams)),
    });
  });
}

const targets = { repository_ids: ["repo"] };
const notify = { slack: true, email: false, slack_full_text: false };
const cron = { frequency: "custom", hour: 9, minute: 15, interval_days: 14, anchor_date: "2027-01-01" };

test("schedule settings survive a fresh list, merge by field and clear independently", async () => {
  let saved;
  endpoint((route, body) => {
    if (route === "GET /v1/schedules") return { schedules: [saved], repositoryMap: { repo: "example/repo" } };
    if (route === "POST /v1/schedules") {
      saved = { ...record, id: "schedule", lookbackWindow: "last_7_days", ...body };
    } else {
      assert.equal(route, "PATCH /v1/schedules/schedule");
      const outputConfig = { ...saved.outputConfig, ...body.outputConfig };
      for (const field of Object.keys(outputConfig)) if (outputConfig[field] === null) delete outputConfig[field];
      saved = { ...saved, ...body, outputConfig: body.outputConfig === null ? null : outputConfig };
    }
    return { schedule: saved };
  });
  const read = async () => (await call("list_schedules")).schedules[0];
  const created = await call("create_schedule", {
    name: "Digest",
    project_id: "project",
    source_type: "cron",
    source_config: { cron },
    output_config: { instructions: "Focus on fixes", notify },
    targets,
    output_type: "changelog",
    enabled: false,
  });
  const first = await read();
  assert.deepEqual(first, created.schedule);
  assert.equal(first.projectId, "project");
  assert.deepEqual(first.sourceConfig.cron, {
    frequency: "custom",
    hour: 9,
    minute: 15,
    intervalDays: 14,
    anchorDate: "2027-01-01",
  });
  assert.deepEqual(first.outputConfig, {
    instructions: "Focus on fixes",
    notify: { slack: true, email: false, slackFullText: false },
  });
  const patch = async (fields) => {
    const result = await call("update_schedule", { schedule_id: first.id, ...fields });
    const fresh = await read();
    assert.deepEqual(fresh, result.schedule);
    return fresh;
  };
  const changed = await patch({
    source_type: "cron",
    source_config: { cron: { ...cron, interval_days: 7, anchor_date: "2027-01-02" } },
    project_id: "other",
    output_config: { instructions: "New brief" },
  });
  assert.equal(changed.projectId, "other");
  assert.equal(changed.sourceConfig.cron.intervalDays, 7);
  assert.equal(changed.sourceConfig.cron.anchorDate, "2027-01-02");
  assert.deepEqual(changed.outputConfig, { ...first.outputConfig, instructions: "New brief" });
  const cleared = await patch({
    project_id: null,
    output_config: { instructions: null, notify: { slack: false, email: true, slack_full_text: true } },
  });
  assert.equal(cleared.projectId, null);
  assert.deepEqual(cleared.outputConfig, { notify: { slack: false, email: true, slackFullText: true } });
  assert.deepEqual((await patch({ output_config: { notify: null } })).outputConfig, {});
  assert.equal((await patch({ output_config: null })).outputConfig, null);
});

test("image triggers replace settings on update and keep explicit project changes on read", async () => {
  let saved;
  endpoint((route, body) => {
    if (route !== "GET /v1/event-triggers/trigger") {
      assert.ok(["POST /v1/event-triggers", "PATCH /v1/event-triggers/trigger"].includes(route));
      saved = { ...record, id: "trigger", name: "Release", projectId: saved?.projectId, outputConfig: null, ...body };
    }
    return { eventTrigger: saved };
  });
  const settings = {
    source_type: "github_webhook",
    source_config: { event_types: ["release"] },
    targets,
    output_type: "image",
    enabled: false,
    auto_publish: false,
  };
  const read = async () => (await call("get_event_trigger", { trigger_id: "trigger" })).eventTrigger;
  const created = await call("create_event_trigger", { ...settings, project_id: "project", output_config: { notify } });
  const first = await read();
  assert.deepEqual(first, created.eventTrigger);
  assert.equal(first.outputType, "image");
  assert.equal(first.projectId, "project");
  const kept = await call("update_event_trigger", {
    ...settings,
    trigger_id: first.id,
    output_config: { notify },
  });
  const preserved = await read();
  assert.deepEqual(preserved, kept.eventTrigger);
  assert.equal(preserved.projectId, "project");
  assert.deepEqual(preserved.outputConfig.notify, { slack: true, email: false, slackFullText: false });
  for (const project_id of ["other", null]) {
    const changed = await call("update_event_trigger", { ...settings, trigger_id: first.id, project_id });
    const fresh = await read();
    assert.deepEqual(fresh, changed.eventTrigger);
    assert.equal(fresh.projectId, project_id);
    assert.equal(fresh.outputType, "image");
    assert.equal(fresh.outputConfig, null);
  }
});

test("unknown nested fields and invalid custom intervals fail before a request", async () => {
  const before = upstream.mock.callCount();
  for (const bad of [
    { ...cron, interval_days: 1 },
    { ...cron, interval_days: 91 },
    { ...cron, interval_days: undefined },
    { ...cron, anchor_date: "2027-02-29" },
    { ...cron, typo: true },
  ]) {
    await call("update_schedule", { schedule_id: "schedule", source_config: { cron: bad } }, true);
  }
  await call(
    "update_schedule",
    { schedule_id: "schedule", output_config: { notify: { ...notify, extra: false } } },
    true,
  );
  await call(
    "update_repository_settings",
    { integration_id: "repo", output: { output_type: "changelog", directory: "news", extra: false } },
    true,
  );
  assert.equal(upstream.mock.callCount(), before);
});

test("select by GitHub ID, edit by Notra ID and read back the saved repository", async () => {
  let selected = false;
  let repository = { id: "repo", owner: "example", repo: "sample", defaultBranch: "main", enabled: true, outputs: [] };
  endpoint((route, body) => {
    switch (route) {
      case "GET /v1/integrations/github/catalog":
        return {
          incomplete: false,
          repositories: [{ id: "12", fullName: "example/sample", private: true, defaultBranch: "main", selected }],
        };
      case "POST /v1/integrations/github/selection":
        assert.deepEqual(body, { repositoryIds: ["12"] });
        selected = true;
        return { selectedRepositoryIds: body.repositoryIds };
      case "GET /v1/integrations/github/repositories":
        return { repositories: selected ? [repository] : [] };
      case "PATCH /v1/integrations/github/repo": {
        const { output, ...fields } = body;
        repository = {
          ...repository,
          ...fields,
          outputs: [{ reviewProcess: "pull_request", ...repository.outputs[0], ...output }],
        };
        return { repository };
      }
      default:
        throw new Error(route);
    }
  });
  const catalog = async () => (await call("list_github_repository_catalog")).repositories[0];
  const read = async () => (await call("list_repository_settings")).repositories[0];
  const candidate = await catalog();
  assert.equal(candidate.selected, false);
  const saved = await call("select_github_repositories", { repository_ids: [candidate.id] });
  assert.equal((await catalog()).selected, true);
  assert.deepEqual(saved.selectedRepositoryIds, [candidate.id]);
  assert.equal((await read()).id, "repo");
  const result = await call("update_repository_settings", {
    integration_id: "repo",
    enabled: false,
    default_branch: "docs",
    output: {
      output_type: "blog_post",
      enabled: true,
      directory: "content",
      content_path: "content/:slug.md",
      image_path: "images/:slug",
      site_id: "site",
    },
  });
  assert.deepEqual(await read(), result.repository);
  assert.deepEqual(await read(), {
    id: "repo",
    owner: "example",
    repo: "sample",
    defaultBranch: "docs",
    enabled: false,
    outputs: [
      {
        reviewProcess: "pull_request",
        outputType: "blog_post",
        enabled: true,
        directory: "content",
        contentPath: "content/:slug.md",
        imagePath: "images/:slug",
        siteId: "site",
      },
    ],
  });
  await call("update_repository_settings", {
    integration_id: "repo",
    default_branch: null,
    output: {
      output_type: "blog_post",
      enabled: false,
      directory: "",
      content_path: null,
      image_path: null,
      site_id: null,
    },
  });
  const fresh = await read();
  assert.equal(fresh.defaultBranch, null);
  assert.deepEqual(fresh.outputs[0], {
    reviewProcess: "pull_request",
    outputType: "blog_post",
    enabled: false,
    directory: "",
    contentPath: null,
    imagePath: null,
    siteId: null,
  });
});

test("reads scoped account IDs, service links, calendar dates and automation filters", async () => {
  const from = "2027-01-01T00:00:00Z",
    to = "2027-01-08T00:00:00Z";
  endpoint((route, _, query) => {
    switch (route) {
      case "GET /v1/integrations/social-accounts":
        return { accounts: [{ id: "social", provider: "linkedin", username: "demo", displayName: "Demo" }] };
      case "GET /v1/integrations":
        return {
          github: [],
          linear: [],
          slack: [{ id: "slack", displayName: "Demo" }],
          connections: [{ service: "slack", connected: true, url: "https://example.invalid/demo/integrations/slack" }],
        };
      case "GET /v1/post-schedules":
        assert.deepEqual(query, { from, to, projectId: "project", status: "failed" });
        return { entries: [] };
      case "GET /v1/schedules/runs":
        assert.deepEqual(query, {
          automationId: "trigger",
          projectId: "project",
          status: "failed",
          cursor: "next",
          limit: "10",
        });
        return { runs: [], nextCursor: null };
      default:
        throw new Error(route);
    }
  });
  assert.equal((await call("list_social_accounts")).accounts[0].id, "social");
  const services = await call("list_integrations");
  assert.equal(services.slack[0].id, "slack");
  assert.equal(services.connections[0].connected, true);
  assert.match(services.connections[0].url, /integrations\/slack$/);
  assert.deepEqual(
    (await call("list_post_schedules", { from, to, project_id: "project", status: "failed" })).entries,
    [],
  );
  assert.equal(
    (
      await call("list_automation_runs", {
        automation_id: "trigger",
        project_id: "project",
        status: "failed",
        cursor: "next",
        limit: 10,
      })
    ).nextCursor,
    null,
  );
});
