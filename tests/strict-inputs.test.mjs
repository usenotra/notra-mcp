import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { LEGACY_TOOL_ALIASES } from "../build/constants/legacy-tool-aliases.js";
import { TOOLSET_VALUES } from "../build/constants/toolset.js";
import { deletePostSchema } from "../build/schemas/post.js";
import { snakeCaseTool } from "../build/utils/snake-case-input.js";

process.env.NOTRA_MCP_ENABLE_OUTREACH = "true";
process.env.NOTRA_API_BASE = "http://127.0.0.1:1";
const { createServer } = await import("../build/server.js");
const upstream = mock.method(globalThis, "fetch", async (url) => {
  assert.equal(new URL(url).pathname, "/v1/me/workspaces");
  return Response.json({});
});
const server = createServer();
after(() => server.close());

async function rpc(method, params) {
  const response = await server.fetch(
    new Request(`http://localhost/mcp?toolsets=${TOOLSET_VALUES.join(",")}`, {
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
  const body = await response.text();
  const data = body.split("\n").find((line) => line.startsWith("data:"));
  const reply = JSON.parse(data ? data.slice(5) : body);
  assert.equal(reply.error, undefined, body);
  return reply.result;
}

async function invalid(name, args) {
  const before = upstream.mock.callCount();
  const result = await rpc("tools/call", { name, arguments: args });
  assert.equal(upstream.mock.callCount(), before, name);
  assert.equal(result.isError, true, name);
  return result.content[0].text;
}

function checkObjects(schema, path) {
  if (!schema || typeof schema !== "object") return;
  if (schema.properties) assert.equal(schema.additionalProperties, false, path);
  for (const [key, child] of Object.entries(schema)) checkObjects(child, `${path}.${key}`);
}

test("every advertised tool closes its input schema and rejects unknown arguments at runtime", async () => {
  const { tools } = await rpc("tools/list", {});
  assert.ok(tools.length > 200);
  for (const { name, inputSchema } of tools) {
    assert.equal(inputSchema.additionalProperties, false, name);
    checkObjects(inputSchema, name);
    assert.match(await invalid(name, { unexpected_field: 1 }), /unexpected_field/, name);
  }
});

test("hidden aliases validate unknown arguments after rewriting old names", async () => {
  const required = {
    set_autopilot_workflow_enabled: { enabled: true },
    report_geo_content_agent_failure: { reason: "test" },
    get_geo_web_analytics_utm: { dimension: "source" },
  };
  for (const name of Object.keys(LEGACY_TOOL_ALIASES)) {
    assert.match(await invalid(name, { ...required[name], unexpected_field: 1 }), /unexpected_field/, name);
  }
});

test("nested settings and both spellings of one argument cannot silently lose a field", async () => {
  const message = await invalid("update_schedule", {
    schedule_id: "demo",
    output_config: { site: { site_id: "site", merge: true } },
  });
  assert.match(message, /output_config\.site.*merge.*auto_merge/);
  assert.match(await invalid("delete_post", { postId: "one", post_id: "two" }), /post_id/);
  assert.match(await invalid("create_event_trigger", { name: "demo" }), /name/);
});

test("argument normalization does not swallow prototype-named fields", async () => {
  const tool = snakeCaseTool({ name: "delete_post", inputSchema: deletePostSchema }, new Set(), new Set());
  const result = await tool.inputSchema["~standard"].validate({ post_id: "one", ["__proto__"]: "two" });
  assert.match(result.issues[0].message, /__proto__/);
});

test("errors name the extra fields and how to correct the call", async () => {
  const cases = [
    [
      "get_geo_visibility_overview",
      { start_date: "2026-12-20", end_date: "2026-12-20" },
      /start_date.*end_date.*from and to/,
    ],
    ["create_schedule", { output_config: { project_id: "project" } }, /project_id.*top level/],
    [
      "update_schedule",
      { schedule_id: "schedule", instructions: "brief", notify: {} },
      /instructions.*notify.*output_config\.instructions.*output_config\.notify/,
    ],
    ["create_event_trigger", { notify: {} }, /notify.*output_config\.notify/],
    ["update_event_trigger", { id: "trigger", name: "demo" }, /id.*name.*trigger_id/],
    ["update_geo_prompt", { wording: "demo" }, /wording.*enabled.*create_geo_prompt/],
    ["delete_post", { post_id: "post", remove_from_repository: true }, /remove_from_repository.*dashboard/],
    ["create_post_pull_request", { post_id: "post", path: "demo" }, /path.*integration_id/],
    ["update_geo_shelf_entry", { title: "demo" }, /title.*cannot be changed/],
    ["get_geo_traffic_log", { path: "/demo" }, /path.*get_geo_traffic_overview/],
    ["get_geo_changes", { from: "2026-12-20" }, /from.*get_geo_visibility_timeseries/],
    ["list_schedule_runs", { scheduleId: "schedule", status: "failed" }, /status.*filter/],
    [
      "schedule_post",
      { destinations: [{ destination: "github", repository_id: "repo", account_id: "social" }] },
      /destinations.*github.*repository_id.*social.*account_id/,
    ],
    [
      "generate_post",
      { selected_items: { release_tag_names: [{ repository_id: "repo", tag_name: "v1", ref: "main" }] } },
      /selected_items\.release_tag_names.*ref.*tag_name/,
    ],
  ];
  for (const [name, args, hint] of cases) assert.match(await invalid(name, args), hint, name);
});
