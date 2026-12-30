import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { after, before, test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const status = {
  canManage: true,
  settings: {
    enabled: true,
    schedulesPaused: false,
    dailyBrief: false,
    briefHour: 9,
    timezone: "UTC",
    jobs: { links: true },
    repository: "example/docs",
    slackChannelName: null,
    reviewers: ["reviewer"],
    lastRunAt: null,
  },
  activeRuns: [
    { runId: "run-1", type: "autopilot", trigger: "manual", workflowKey: null, startedAt: "2026-11-20T09:00:00Z" },
    { runId: "workflow-run-1", type: "custom_workflow", workflowId: "workflow-1", status: "queued" },
  ],
  openFindings: [{ id: "finding-1", kind: "links", title: "Broken link", status: "suggested", pullRequestUrl: null }],
  workflows: [{ id: "workflow-1", name: "Check docs", enabled: true, schedule: null, lastRunAt: null }],
  rules: [{ id: "rule-1", text: "Prefer canonical URLs." }],
};
const directoryCheck = {
  path: "data/vendors.json",
  lastCheck: {
    at: "2026-11-20T09:00:00.000Z",
    vendorsChecked: 5,
    skipped: [{ reason: "The pricing link is on another domain", count: 1, vendors: ["Acme"] }],
  },
};
const finding = {
  id: "finding-1",
  kind: "links",
  status: "proposed",
  state: "in_review",
  title: "Broken link",
  pullRequestUrl: "https://github.com/example/docs/pull/1",
  publishAt: null,
  createdAt: "2026-11-20T09:00:00.000Z",
  updatedAt: "2026-11-20T09:00:00.000Z",
  summary: "A docs link 404s",
  repository: "example/docs",
  pullRequestNumber: 1,
  branch: "notra/autopilot/links",
  headSha: "abc1234",
  postId: null,
  runId: "run-1",
  error: null,
  publishHoldReason: null,
  sourceUrl: null,
  keyword: null,
  competitors: [],
  confidence: null,
  openedAt: "2026-11-20T09:00:00.000Z",
  mergedAt: null,
  dismissedAt: null,
};
const run = {
  id: "run-1",
  trigger: "cron",
  status: "completed",
  workflowKey: null,
  headline: null,
  outcome: null,
  findings: 1,
  proposed: 1,
  failed: 0,
  insights: [],
  error: null,
  startedAt: "2026-11-20T09:00:00.000Z",
  finishedAt: "2026-11-20T09:05:00.000Z",
};
const heldRun = {
  ...run,
  outcome: "No new findings",
  reason: 'Not acting on "Exports": not sure enough',
  findings: 0,
  proposed: 0,
  heldTopic: { topic: "Exports", confidence: 0.52 },
};
const pitch = {
  id: "pitch-1",
  status: "draft",
  stage: "drafted",
  page: { url: "https://example.com/best", domain: "example.com", title: "Best tools", publisher: "Example" },
  recipient: { name: "Liz", email: "liz@example.com" },
  subject: "your tools list",
  problem: null,
  sentAt: null,
  scheduledAt: null,
  followUpAt: null,
  followUpDue: false,
  lastActivityAt: "2026-11-20T09:00:00.000Z",
  replyCount: 0,
  later: false,
  deal: null,
  origin: "autopilot",
  body: "Hi Liz",
  from: null,
  reason: "Cited without the brand",
  note: null,
  citedFor: [],
  competitorsListed: [],
  contactRoutes: [],
  suggestedSendAt: null,
  optedOut: false,
  thread: [],
};
const ruleId = `autopilot-rule-${"a".repeat(64)}`;
const findingAction = { status: "proposed" };
const setupSettings = {
  ...status.settings,
  projectId: "project-1",
  siteId: "site-1",
  onboarded: true,
  slackIntegrationId: null,
  slackChannelId: null,
  slackDirectMessage: false,
};
const manageRoutes = {
  "POST /v1/autopilot/setup": { created: true, settings: setupSettings },
  "GET /v1/autopilot/settings?options=slack&integrationId=slack-1&channelId=C123": {
    projectId: "project-1",
    canManage: true,
    canResetOnboarding: false,
    outreachAvailable: false,
    settings: {
      ...status.settings,
      onboarded: true,
      slackIntegrationId: "slack-1",
      slackChannelId: "C123",
      slackDirectMessage: false,
    },
    slack: {
      integrations: [{ id: "slack-1", name: "Example" }],
      integrationId: "slack-1",
      channels: [{ id: "C123", name: "testing" }],
      directMessage: "me",
      broadcasts: ["here", "channel"],
      members: [{ id: "U123", name: "Alex" }],
    },
  },
  "GET /v1/autopilot/settings?options=slack": {
    projectId: "project-1",
    canManage: true,
    canResetOnboarding: false,
    outreachAvailable: false,
    settings: null,
    slack: {
      integrations: [],
      integrationId: null,
      channels: [],
      directMessage: null,
      broadcasts: ["here", "channel"],
    },
  },
  "PATCH /v1/autopilot/settings": { success: true },
  "GET /v1/autopilot/findings?status=proposed&limit=5": { findings: [] },
  "GET /v1/autopilot/findings?ready=true": { findings: [] },
  "GET /v1/autopilot/findings/finding-1": { finding },
  "POST /v1/autopilot/findings/finding-1/claim": { agent: "Test agent", expiresAt: "2026-12-22T12:00:00.000Z" },
  "POST /v1/autopilot/findings/finding-1/release": { released: true },
  "POST /v1/autopilot/findings/finding-1/shipped": {
    status: "merged",
    url: "https://example.com/blog/post",
    shippedAt: "2026-12-22T12:00:00.000Z",
    live: true,
  },
  "POST /v1/autopilot/findings/finding-1/write": { status: "writing", runId: "run-2" },
  "POST /v1/autopilot/findings/finding-1/dismiss": { status: "dismissed", rule: "Never link to old docs" },
  "POST /v1/autopilot/findings/finding-1/merge": { status: "merged", pullRequestUrl: finding.pullRequestUrl },
  "POST /v1/autopilot/findings/finding-1/hold": findingAction,
  "POST /v1/autopilot/findings/finding-1/request-changes": findingAction,
  "POST /v1/autopilot/rules": { status: "added", ruleId },
  [`DELETE /v1/autopilot/rules/${ruleId}`]: { success: true },
  "PATCH /v1/autopilot/workflows/workflow-1": { enabled: false, warning: null },
  "DELETE /v1/autopilot/workflows/workflow-1": { deleted: true },
  "GET /v1/autopilot/runs?limit=3": { runs: [run] },
  "GET /v1/autopilot/runs/run-1": { run, events: [] },
  "GET /v1/autopilot/brief": { brief: null },
  "GET /v1/autopilot/brief?date=2026-12-13": { brief: null },
  "GET /v1/autopilot/approvals?limit=10": {
    items: [
      {
        id: "finding-1",
        kind: "keywords",
        title: "Write about AI visibility",
        summary: "Buyers ask this and nobody answers it",
        action: "merge",
        pullRequestUrl: "https://github.com/acme/site/pull/1",
        headSha: "abc1234",
        postId: null,
        publishAt: null,
        pitch: null,
        createdAt: "2026-12-14T08:00:00.000Z",
        updatedAt: "2026-12-14T08:00:00.000Z",
      },
      {
        id: "pitch-1",
        kind: "outreach",
        title: "Jane Doe at Tools Weekly",
        summary: "It cites competitors",
        action: "send",
        pullRequestUrl: null,
        headSha: null,
        postId: null,
        publishAt: null,
        pitch: {
          from: "owner@acme.test",
          to: "jane@tools.example",
          subject: "Your list",
          body: "Hi Jane",
          version: "0123456789abcdef",
        },
        createdAt: "2026-12-14T08:00:00.000Z",
        updatedAt: "2026-12-14T08:00:00.000Z",
      },
    ],
  },
  "GET /v1/autopilot/brief?date=2026-12-12": {
    brief: {
      id: "brief-1",
      date: "2026-12-12",
      headline: "One pull request waits",
      summary: "And one pitch.",
      sectionTitles: ["Content"],
      createdAt: "2026-12-12T08:00:00.000Z",
      items: [
        {
          id: "finding-1",
          kind: "keywords",
          title: "Write about AI visibility",
          status: "proposed",
          state: "in_review",
          action: "merge",
        },
        {
          id: "pitch-1",
          kind: "outreach",
          title: "Jane Doe at Tools Weekly",
          status: "suggested",
          state: "idea",
          action: "send",
        },
      ],
    },
  },
  "POST /v1/autopilot/approvals/finding-1/approve": {
    status: "merged",
    pullRequestUrl: "https://github.com/acme/site/pull/1",
  },
  "POST /v1/autopilot/approvals/finding-1/decline": { status: "dismissed", rule: null },
  "POST /v1/autopilot/approvals/pitch-1/approve": { status: "proposed", scheduledAt: "2026-12-15T08:12:00.000Z" },
  "GET /v1/autopilot/outreach/pitches?status=draft&followUpDue=true": { pitches: [] },
  "GET /v1/autopilot/outreach/pitches/pitch-1": { pitch },
  "POST /v1/autopilot/outreach/pitches": { pitch: { ...pitch, origin: "person", note: "Met at SaaStr" } },
  "PATCH /v1/autopilot/outreach/pitches/pitch-1": { pitch },
  "POST /v1/autopilot/outreach/pitches/pitch-1/send": { pitch, scheduledAt: null },
  "POST /v1/autopilot/outreach/pitches/pitch-1/cancel": { pitch },
  "POST /v1/autopilot/outreach/pitches/pitch-1/mark-sent": { pitch },
  "POST /v1/autopilot/outreach/pitches/pitch-1/mark-listed": { pitch },
  "POST /v1/autopilot/outreach/pitches/pitch-1/later": { pitch },
  "DELETE /v1/autopilot/outreach/pitches/pitch-1/later": { pitch },
  "PATCH /v1/autopilot/outreach/pitches/pitch-1/details": { pitch },
  "DELETE /v1/autopilot/outreach/pitches/pitch-1": { deleted: true },
  "GET /v1/autopilot/outreach/mailbox": { mailbox: null, connectUrl: "https://app.example/connect" },
  "DELETE /v1/autopilot/outreach/mailbox": { disconnected: true },
};
const bearer = "Bearer test-account-key";
const workspace = "workspace-test";
const authkitDomain = "autopilot-test.authkit.example";
const resource = "https://notra-mcp.example/mcp";
const requests = [];
let upstream;
let defaultServer;
let defaultUrl;
let server;
let url;
let nextId = 1;

before(async () => {
  upstream = createHttpServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/v1/me/workspaces") return res.writeHead(200).end("{}");
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push({
      route: `${req.method} ${req.url}`,
      ...(req.headers["idempotency-key"] && { idempotencyKey: req.headers["idempotency-key"] }),
      authorization: req.headers.authorization,
      workspace: req.headers["x-notra-organization-id"],
      body: body ? JSON.parse(body) : undefined,
    });
    const path = new URL(req.url, "http://localhost");
    if (path.searchParams.get("projectId") === "delegated" && path.pathname === "/v1/autopilot/approvals") {
      const [draft] = manageRoutes["GET /v1/autopilot/approvals?limit=10"].items;
      return res
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ items: [{ ...draft, canApprove: true }] }));
    }
    if (path.searchParams.get("projectId") === "delegated" && path.pathname === "/v1/autopilot/status") {
      return res.writeHead(200, { "Content-Type": "application/json" }).end(
        JSON.stringify({
          ...status,
          projectId: "delegated",
          canManage: false,
          canApproveDrafts: true,
          canManageRules: false,
          rules: [{ ...status.rules[0], canDelete: false }],
        }),
      );
    }
    if (path.searchParams.get("projectId") === "unknown") {
      return res
        .writeHead(400, { "Content-Type": "application/json" })
        .end(JSON.stringify({ error: "That project is not part of this workspace" }));
    }
    const hasDirectory = path.searchParams.get("projectId") === "listings";
    path.searchParams.delete("projectId");
    const route = `${req.method} ${path.pathname}${path.search}`;
    const routes = {
      "GET /v1/projects": [
        200,
        {
          organization: { id: workspace, name: "Example", slug: "example", logo: null, category: null },
          projects: [
            {
              id: "project-1",
              name: "Docs",
              brandSettingsId: "brand",
              projectType: "business",
              websiteUrl: "https://example.com",
              isPitch: false,
              pitchEndsAt: null,
              createdAt: "2026-01-01T00:00:00Z",
            },
          ],
        },
      ],
      "GET /v1/projects/project-1/geo/prompts": [
        200,
        {
          organization: { id: workspace, name: "Example", slug: "example", logo: null, category: null },
          configured: true,
          prompts: [{ id: "prompt-1", prompt: "Best docs tools?", enabled: true, source: "custom" }],
        },
      ],
      "GET /v1/autopilot/status": [200, hasDirectory ? { ...status, directoryCheck } : status],
      "GET /v1/autopilot/runs?limit=1": [200, { runs: [heldRun] }],
      "POST /v1/autopilot/runs": [202, { runId: "run-1", alreadyRunning: false }],
      "POST /v1/autopilot/runs/run-1/stop": [200, { stopped: "autopilot" }],
      "POST /v1/autopilot/workflows/workflow-1/run": [202, { runId: "workflow-run-1" }],
      ...Object.fromEntries(Object.entries(manageRoutes).map(([key, data]) => [key, [200, data]])),
    };
    const alreadyPitched =
      route === "POST /v1/autopilot/outreach/pitches" && body.includes("already-pitched")
        ? [
            409,
            {
              error:
                "This page already has a pitch (pitch-1). Mark that one sent or update its details instead of logging it again.",
            },
          ]
        : null;
    const [code, data] =
      req.headers.authorization === "Bearer test-read-only-key" && req.method !== "GET"
        ? [403, { error: "Missing required scope: autopilot.write" }]
        : (alreadyPitched ?? routes[route] ?? [404, { error: "Not found" }]);
    res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  }).listen(0, "127.0.0.1");
  await once(upstream, "listening");
  process.env.NOTRA_API_BASE = `http://127.0.0.1:${upstream.address().port}`;
  delete process.env.NOTRA_MCP_TOOLSETS;
  process.env.WORKOS_AUTHKIT_DOMAIN = authkitDomain;
  process.env.NOTRA_MCP_RESOURCE = resource;

  const { createServer } = await import("../build/server.js");
  delete process.env.NOTRA_MCP_ENABLE_OUTREACH;
  defaultServer = createServer();
  ({ url: defaultUrl } = await defaultServer.listen(0, { host: "127.0.0.1" }));

  process.env.NOTRA_MCP_ENABLE_OUTREACH = "true";
  server = createServer();
  ({ url } = await server.listen(0, { host: "127.0.0.1" }));
});

after(async () => {
  try {
    await Promise.all([server?.close(), defaultServer?.close()]);
  } finally {
    if (upstream) await new Promise((resolve) => upstream.close(resolve));
  }
});

async function rpc(method, params, { toolsets, authorization = bearer, endpointUrl = url } = {}) {
  const endpoint = new URL(endpointUrl);
  if (toolsets) endpoint.searchParams.set("toolsets", toolsets);
  const id = nextId++;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "X-Notra-Organization-Id": workspace,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-06-18",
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

function callTool(name, args = {}, options) {
  return rpc("tools/call", { name, arguments: args }, options);
}

test("run reasons and optional check summaries survive the MCP output schemas", async (t) => {
  const start = requests.length;
  t.after(() => requests.splice(start));
  const list = await callTool("list_autopilot_runs", { limit: 1 });
  assert.deepEqual(list.result.structuredContent.runs, [heldRun]);
  const listings = await callTool("get_autopilot_status", { project_id: "listings" });
  assert.deepEqual(listings.result.structuredContent.directoryCheck, directoryCheck);
  const blog = await callTool("get_autopilot_status", { project_id: "blog" });
  assert.equal("directoryCheck" in blog.result.structuredContent, false);
});

async function assertScopedCall(tool, args, route, body, expected) {
  const { result } = await callTool(tool, { ...args, project_id: " project-1 " }, { toolsets: "autopilot" });
  assert.deepEqual(result.structuredContent, expected, `${tool}: ${JSON.stringify(result)}`);
  const [method, path] = route.split(" ");
  const scoped = new URL(path, "http://localhost");
  scoped.searchParams.set("projectId", "project-1");
  const actual = requests.at(-1);
  const [actualMethod, actualPath] = actual.route.split(" ");
  const url = new URL(actualPath, "http://localhost");
  url.searchParams.sort();
  scoped.searchParams.sort();
  assert.equal(actualMethod, method, tool);
  assert.equal(url.href, scoped.href, tool);
  assert.deepEqual(actual.body, body, tool);
  assert.equal(actual.authorization, bearer, tool);
  assert.equal(actual.workspace, workspace, tool);
}

const READ_ONLY_TOOLS = [
  "get_autopilot_settings",
  "get_autopilot_brief",
  "get_autopilot_finding",
  "get_autopilot_run",
  "get_autopilot_status",
  "get_autopilot_workflow",
  "get_outreach_mailbox",
  "get_outreach_pitch",
  "list_autopilot_approvals",
  "list_autopilot_findings",
  "list_autopilot_runs",
  "list_outreach_pitches",
];
const WRITE_TOOLS = [
  "act_on_autopilot_finding",
  "act_on_autopilot_item",
  "act_on_autopilot_workflow",
  "cancel_outreach_pitch",
  "claim_autopilot_finding",
  "delete_outreach_pitch",
  "disconnect_outreach_mailbox",
  "edit_outreach_pitch",
  "log_outreach_contact",
  "mark_outreach_pitch_listed",
  "mark_outreach_pitch_sent",
  "release_autopilot_finding",
  "report_autopilot_finding_shipped",
  "run_autopilot",
  "save_autopilot_workflow",
  "send_outreach_pitch",
  "set_outreach_pitch_later",
  "setup_autopilot",
  "stop_autopilot_run",
  "update_autopilot_rules",
  "update_autopilot_settings",
  "update_outreach_pitch_details",
];
const isAutopilotTool = (name) => READ_ONLY_TOOLS.includes(name) || WRITE_TOOLS.includes(name);
const initializeParams = {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "test", version: "1" },
};

test("discovers the Autopilot tools and enforces toolset filtering", async () => {
  const names = [...READ_ONLY_TOOLS, ...WRITE_TOOLS].sort();
  const defaults = await rpc("tools/list");
  const autopilot = await rpc("tools/list", undefined, { toolsets: "autopilot" });
  const geo = await rpc("tools/list", undefined, { toolsets: "geo" });

  for (const result of [defaults, autopilot]) {
    const tools = result.result.tools.filter((tool) => isAutopilotTool(tool.name));
    assert.deepEqual(tools.map((tool) => tool.name).sort(), names);
    for (const tool of tools) {
      assert.equal(tool.annotations.readOnlyHint, READ_ONLY_TOOLS.includes(tool.name), tool.name);
      assert.equal(tool.outputSchema.type, "object", tool.name);
      if (tool.annotations.destructiveHint) assert.match(tool.description, /explicit user confirmation/i, tool.name);
    }
  }
  assert.ok(autopilot.result.tools.some((tool) => tool.name === "whoami"));
  assert.ok(!autopilot.result.tools.some((tool) => tool.name === "list_posts"));
  assert.ok(!geo.result.tools.some((tool) => isAutopilotTool(tool.name)));
  const settings = autopilot.result.tools.find((tool) => tool.name === "update_autopilot_settings");
  assert.ok(settings.inputSchema.properties.jobs.propertyNames.enum.includes("outreach"));
  assert.match(settings.description, /settings are null, call setup_autopilot first/i);
  const setup = autopilot.result.tools.find((tool) => tool.name === "setup_autopilot");
  assert.equal(setup.annotations.idempotentHint, true);
  assert.equal(setup.annotations.destructiveHint, false);
  assert.ok(setup.inputSchema.properties.jobs.propertyNames.enum.includes("outreach"));
  assert.deepEqual(setup.outputSchema.anyOf[0].required, ["created", "settings"]);
  const { result: initialized } = await rpc("initialize", initializeParams);
  assert.match(initialized.instructions, /list_outreach_pitches/);
  const hidden = await callTool("get_autopilot_status", {}, { toolsets: "geo" });
  assert.equal(hidden.result.isError, true);
  assert.equal(requests.length, 0);
});

test("Autopilot-only connections can find a project and select it on every tool", async () => {
  for (const endpointUrl of [defaultUrl, url]) {
    const options = { toolsets: "autopilot", endpointUrl };
    const {
      result: { tools },
    } = await rpc("tools/list", undefined, options);
    assert.match(tools.find((tool) => tool.name === "list_projects").description, /projects\.read/);
    assert.equal(tools.find((tool) => tool.name === "list_geo_prompts").annotations.readOnlyHint, true);
    assert.ok(!tools.some((tool) => tool.name === "update_geo_prompt"));
    assert.ok(!tools.some((tool) => tool.name === "create_project"));
    for (const tool of tools.filter((tool) => isAutopilotTool(tool.name))) {
      assert.equal(tool.inputSchema.properties.project_id.type, "string", tool.name);
      if (tool.name === "setup_autopilot") {
        assert.deepEqual(tool.inputSchema.required, ["project_id"]);
        assert.match(tool.description, /project_id.*list_projects.*projects\.read.*ask the user/i);
        continue;
      }
      assert.ok(!tool.inputSchema.required?.includes("project_id"), tool.name);
      assert.match(
        tool.description,
        /project_id.*one Autopilot.*several.*list_projects.*projects\.read.*ask the user/i,
        tool.name,
      );
      if (tool.name.endsWith("_mailbox")) assert.match(tool.description, /workspace-wide|entire workspace/);
    }
    const { result } = await callTool("list_projects", {}, options);
    const projectId = result.structuredContent.projects[0].id;
    const prompts = await callTool("list_geo_prompts", { project_id: projectId, detail: "compact" }, options);
    assert.equal(prompts.result.structuredContent.prompts[0].id, "prompt-1");
    const snapshot = await callTool("get_autopilot_status", { projectId }, options);
    assert.deepEqual(snapshot.result.structuredContent, status);
    assert.equal(requests.at(-1).route, "GET /v1/autopilot/status?projectId=project-1");
  }
});

test("the daily brief and initialization both explain delegated decisions", async () => {
  const { result: initialized } = await rpc("initialize", initializeParams);
  const { result: prompt } = await rpc("prompts/get", { name: "autopilot-daily-brief", arguments: {} });
  for (const text of [initialized.instructions, prompt.messages[0].content.text]) {
    assert.match(text, /get_autopilot_status.*list_autopilot_approvals/s);
    assert.match(text, /canApproveDrafts.*canApprove.*headSha.*head_sha.*declines.*owner or admin.*dashboard/s);
  }
});

test("an agent can discover delegated grants before acting on a draft or rule", async () => {
  const { result } = await callTool("get_autopilot_status", { project_id: "delegated" });
  assert.equal(result.structuredContent.canManage, false);
  assert.equal(result.structuredContent.canApproveDrafts, true);
  assert.equal(result.structuredContent.canManageRules, false);
  assert.equal(result.structuredContent.rules[0].canDelete, false);
  const {
    result: { tools },
  } = await rpc("tools/list", undefined, { toolsets: "autopilot" });
  const tool = (name) => tools.find((entry) => entry.name === name);
  assert.match(tool("update_autopilot_rules").description, /canManageRules.*canDelete/);
  assert.match(tool("act_on_autopilot_item").description, /canApproveDrafts.*canApprove true.*head_sha/);
  assert.match(
    tool("act_on_autopilot_item").inputSchema.properties.head_sha.description,
    /OAuth or an account key.*only the commit Autopilot pushed is merged.*Organization keys must pass the original/,
  );
  const approvals = await callTool("list_autopilot_approvals", { project_id: "delegated" });
  assert.equal(approvals.result.structuredContent.items[0].canApprove, true);
  const { properties } = tool("get_autopilot_status").outputSchema;
  assert.equal(properties.canManageRules.type, "boolean");
  assert.equal(properties.canApproveDrafts.type, "boolean");
});

test("an unknown project returns the API error without retrying unscoped", async () => {
  const before = requests.length;
  const { result } = await callTool("get_autopilot_status", { project_id: "unknown" });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /That project is not part of this workspace.*HTTP 400/s);
  assert.equal(requests.length, before + 1);
});

test("concurrent workflow runs keep each project's query, idempotency key and input separate", async () => {
  const before = requests.length;
  const ids = ["a", "b"];
  const results = await Promise.all(
    ids.map((id) =>
      callTool("act_on_autopilot_workflow", {
        action: "run",
        workflow_id: "workflow-1",
        project_id: id,
        idempotency_key: `key-${id}`,
        input: { projectId: `input-${id}` },
      }),
    ),
  );
  for (const { result } of results) assert.deepEqual(result.structuredContent, { runId: "workflow-run-1" });
  const runs = requests.slice(before);
  assert.equal(runs.length, 2);
  for (const id of ids) {
    const run = runs.find((request) => request.idempotencyKey === `key-${id}`);
    assert.equal(run.route, `POST /v1/autopilot/workflows/workflow-1/run?projectId=${id}`);
    assert.deepEqual(run.body, { input: { projectId: `input-${id}` } });
  }
});

test("does not advertise or dispatch outreach by default, even with the Autopilot toolset selected", async () => {
  const options = { endpointUrl: defaultUrl, toolsets: "autopilot" };
  const {
    result: { tools },
  } = await rpc("tools/list", undefined, options);
  const autopilotTools = tools.filter((tool) => isAutopilotTool(tool.name));
  const names = [...READ_ONLY_TOOLS, ...WRITE_TOOLS].filter((name) => !name.includes("_outreach_")).sort();
  assert.deepEqual(autopilotTools.map((tool) => tool.name).sort(), names);
  const settings = autopilotTools.find((tool) => tool.name === "update_autopilot_settings");
  assert.ok(!settings.inputSchema.properties.jobs.propertyNames.enum.includes("outreach"));
  assert.doesNotMatch(JSON.stringify(settings.inputSchema), /outreach/i);

  const { result: initialized } = await rpc("initialize", initializeParams, options);
  assert.doesNotMatch(initialized.instructions, /outreach/i);

  const approve = autopilotTools.find((tool) => tool.name === "act_on_autopilot_item");
  assert.ok(!approve.inputSchema.properties.action.enum.includes("send"));
  // Repo setups commit to a default branch: only the dashboard approves them.
  assert.match(approve.description, /repositorySetups item can't be approved or declined here.*approvalUrl/);
  assert.match(
    autopilotTools.find((tool) => tool.name === "list_autopilot_approvals").description,
    /repositorySetups.*read-only.*approvalUrl.*owner or admin.*dashboard/,
  );
  assert.ok(!("version" in approve.inputSchema.properties));
  const write = autopilotTools.find((tool) => tool.name === "act_on_autopilot_finding");
  for (const tool of [approve, write]) {
    assert.equal(tool.inputSchema.properties.draft_only.const, true);
    assert.ok(!tool.inputSchema.required.includes("draft_only"));
    assert.match(tool.description, /draft_only.*explicitly asks.*Notra draft/);
  }
  await callTool(
    "act_on_autopilot_item",
    { itemId: "finding-1", decision: "approve", action: "write", draftOnly: true },
    options,
  );
  assert.deepEqual(requests.at(-1).body, { action: "write", draftOnly: true });
  for (const name of ["list_autopilot_approvals", "get_autopilot_brief", "act_on_autopilot_item"]) {
    assert.doesNotMatch(autopilotTools.find((tool) => tool.name === name).description, /pitch/i);
  }
  const approvals = await callTool("list_autopilot_approvals", { limit: 10 }, options);
  assert.deepEqual(
    approvals.result.structuredContent.items.map((item) => item.id),
    ["finding-1"],
  );
  const brief = await callTool("get_autopilot_brief", { date: "2026-12-12" }, options);
  assert.deepEqual(
    brief.result.structuredContent.brief.items.map((item) => item.id),
    ["finding-1"],
  );

  const requestCount = requests.length;
  for (const [name, args] of [
    ["list_outreach_pitches", {}],
    ["send_outreach_pitch", { pitchId: "pitch-1" }],
    ["setup_autopilot", { project_id: "project-1", jobs: { outreach: true } }],
    ["update_autopilot_settings", { jobs: { outreach: true } }],
    ["act_on_autopilot_item", { itemId: "pitch-1", decision: "approve", action: "send", version: "0123456789abcdef" }],
    ["act_on_autopilot_item", { itemId: "pitch-1", decision: "decline", action: "send" }],
  ]) {
    const reply = await callTool(name, args, options);
    assert.ok(reply.error || reply.result?.isError, JSON.stringify(reply));
  }
  assert.equal(requests.length, requestCount);

  const { result } = await callTool("update_autopilot_settings", { jobs: { links: false } }, options);
  assert.deepEqual(result.structuredContent, manageRoutes["PATCH /v1/autopilot/settings"]);
  assert.deepEqual(requests.at(-1), {
    route: "PATCH /v1/autopilot/settings",
    body: { jobs: { links: false } },
    authorization: bearer,
    workspace,
  });
});

test("forwards status and run controls with the request's workspace and account key", async () => {
  const calls = [
    ["get_autopilot_status", {}, "GET /v1/autopilot/status", undefined, status],
    ["run_autopilot", {}, "POST /v1/autopilot/runs", {}, { runId: "run-1", alreadyRunning: false }],
    [
      "run_autopilot",
      { kind: "links" },
      "POST /v1/autopilot/runs",
      { kind: "links" },
      { runId: "run-1", alreadyRunning: false },
    ],
    [
      "stop_autopilot_run",
      { runId: "run-1" },
      "POST /v1/autopilot/runs/run-1/stop",
      undefined,
      { stopped: "autopilot" },
    ],
    [
      "act_on_autopilot_workflow",
      { workflowId: "workflow-1", action: "run" },
      "POST /v1/autopilot/workflows/workflow-1/run",
      undefined,
      { runId: "workflow-run-1" },
    ],
    [
      "act_on_autopilot_workflow",
      { workflowId: "workflow-1", action: "run", input: { reason: "Release 2.4 shipped", pullRequest: 412 } },
      "POST /v1/autopilot/workflows/workflow-1/run",
      { input: { reason: "Release 2.4 shipped", pullRequest: 412 } },
      { runId: "workflow-run-1" },
    ],
  ];
  for (const [tool, args, route, body, expected] of calls) {
    const { result } = await callTool(tool, args);
    assert.deepEqual(result.structuredContent, expected, JSON.stringify(result));
    assert.deepEqual(JSON.parse(result.content[0].text), expected);
    assert.deepEqual(requests.at(-1), { route, body, authorization: bearer, workspace });
    await assertScopedCall(tool, args, route, body, expected);
  }
});

test("setup sends the project in the query and only the initial settings in the body", async () => {
  const options = { endpointUrl: defaultUrl, toolsets: "autopilot" };
  const { result } = await callTool(
    "setup_autopilot",
    {
      project_id: "project-1",
      site_id: "site-1",
      enabled: true,
      jobs: { links: true },
      approvals: { posts: "ask" },
    },
    options,
  );
  assert.deepEqual(result.structuredContent, manageRoutes["POST /v1/autopilot/setup"]);
  assert.deepEqual(requests.at(-1), {
    route: "POST /v1/autopilot/setup?projectId=project-1",
    body: { siteId: "site-1", enabled: true, jobs: { links: true }, approvals: { posts: "ask" } },
    authorization: bearer,
    workspace,
  });
});

test("setup returns the client's new or existing settings without applying changes", async () => {
  const { registerAutopilotTools } = await import("../build/tools/autopilot-tools.js");
  const tools = new Map();
  const calls = [];
  const client = {
    async setupAutopilot(body, projectId) {
      calls.push({ body, projectId });
      return { created: calls.length === 1, settings: setupSettings };
    },
  };
  registerAutopilotTools(
    {
      tool({ name }, handler) {
        tools.set(name, handler);
      },
    },
    client,
    false,
  );
  const setup = tools.get("setup_autopilot");
  const projectId = "project-1";
  for (const [input, created] of [
    [{ projectId }, true],
    [{ projectId, enabled: false }, false],
  ]) {
    const result = await setup(input);
    assert.deepEqual(result.structuredContent, { created, settings: setupSettings });
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  }
  assert.deepEqual(calls, [
    { body: {}, projectId },
    { body: { enabled: false }, projectId },
  ]);
});

test("forwards settings, findings, rules, workflows, runs, the brief and outreach", async () => {
  const calls = [
    [
      "get_autopilot_settings",
      { options: "slack", integration_id: "slack-1", channel_id: "C123" },
      "GET /v1/autopilot/settings?options=slack&integrationId=slack-1&channelId=C123",
    ],
    ["get_autopilot_settings", { options: "slack" }, "GET /v1/autopilot/settings?options=slack"],
    [
      "update_autopilot_settings",
      {
        slack: { integration_id: "slack-1", channel_id: "me" },
        daily_brief: true,
        brief_hour: 12,
        slack_brief_mentions: ["here"],
      },
      "PATCH /v1/autopilot/settings",
      {
        slack: { integrationId: "slack-1", channelId: "me" },
        dailyBrief: true,
        briefHour: 12,
        slackBriefMentions: ["here"],
      },
    ],
    [
      "update_autopilot_settings",
      { site_id: null, repository: { owner: "docs", name: "blog", branch: "main" }, slack: null },
      "PATCH /v1/autopilot/settings",
      { siteId: null, repository: { owner: "docs", name: "blog", branch: "main" }, slack: null },
    ],
    [
      "update_autopilot_settings",
      { reset_onboarding: true },
      "PATCH /v1/autopilot/settings",
      { resetOnboarding: true },
    ],
    [
      "update_autopilot_settings",
      { approvals: { posts: "auto" }, jobs: { refresh: false, outreach: true }, releaseFilters: { repositories: [] } },
      "PATCH /v1/autopilot/settings",
      { approvals: { posts: "auto" }, jobs: { refresh: false, outreach: true }, releaseFilters: { repositories: [] } },
    ],
    ["list_autopilot_findings", { status: "proposed", limit: 5 }, "GET /v1/autopilot/findings?status=proposed&limit=5"],
    ["get_autopilot_finding", { findingId: "finding-1" }, "GET /v1/autopilot/findings/finding-1"],
    ["list_autopilot_findings", { ready: true }, "GET /v1/autopilot/findings?ready=true"],
    [
      "claim_autopilot_finding",
      { finding_id: "finding-1", agent: "Test agent", ttl_minutes: 60 },
      "POST /v1/autopilot/findings/finding-1/claim",
      { agent: "Test agent", ttlMinutes: 60 },
    ],
    ["release_autopilot_finding", { findingId: "finding-1" }, "POST /v1/autopilot/findings/finding-1/release"],
    [
      "report_autopilot_finding_shipped",
      {
        findingId: "finding-1",
        url: "https://example.com/blog/post",
        path: "content/blog/post.mdx",
        agent: "Test agent",
      },
      "POST /v1/autopilot/findings/finding-1/shipped",
      { url: "https://example.com/blog/post", path: "content/blog/post.mdx", agent: "Test agent" },
    ],
    [
      "act_on_autopilot_finding",
      { findingId: "finding-1", action: "write" },
      "POST /v1/autopilot/findings/finding-1/write",
    ],
    [
      "act_on_autopilot_finding",
      { finding_id: "finding-1", action: "write", draft_only: true },
      "POST /v1/autopilot/findings/finding-1/write",
      { draftOnly: true },
    ],
    [
      "act_on_autopilot_item",
      { item_id: "finding-1", decision: "approve", action: "write" },
      "POST /v1/autopilot/approvals/finding-1/approve",
      { action: "write" },
    ],
    [
      "act_on_autopilot_item",
      { item_id: "finding-1", decision: "approve", action: "write", draft_only: true },
      "POST /v1/autopilot/approvals/finding-1/approve",
      { action: "write", draftOnly: true },
    ],
    [
      "act_on_autopilot_finding",
      { findingId: "finding-1", action: "dismiss", reason: "Old docs" },
      "POST /v1/autopilot/findings/finding-1/dismiss",
      { reason: "Old docs" },
    ],
    [
      "act_on_autopilot_finding",
      { findingId: "finding-1", action: "merge", headSha: "abc1234" },
      "POST /v1/autopilot/findings/finding-1/merge",
      { headSha: "abc1234" },
    ],
    [
      "act_on_autopilot_finding",
      { findingId: "finding-1", action: "hold" },
      "POST /v1/autopilot/findings/finding-1/hold",
    ],
    [
      "act_on_autopilot_finding",
      { findingId: "finding-1", action: "request_changes", instruction: "Shorter intro" },
      "POST /v1/autopilot/findings/finding-1/request-changes",
      { instruction: "Shorter intro" },
    ],
    [
      "update_autopilot_rules",
      { action: "add", text: "Never link old docs" },
      "POST /v1/autopilot/rules",
      { text: "Never link old docs" },
    ],
    ["update_autopilot_rules", { action: "delete", ruleId }, `DELETE /v1/autopilot/rules/${ruleId}`],
    [
      "act_on_autopilot_workflow",
      { workflowId: "workflow-1", action: "disable" },
      "PATCH /v1/autopilot/workflows/workflow-1",
      { enabled: false },
    ],
    [
      "act_on_autopilot_workflow",
      { workflowId: "workflow-1", action: "delete" },
      "DELETE /v1/autopilot/workflows/workflow-1",
    ],
    ["list_autopilot_runs", { limit: 3 }, "GET /v1/autopilot/runs?limit=3"],
    ["get_autopilot_run", { runId: "run-1" }, "GET /v1/autopilot/runs/run-1"],
    ["get_autopilot_brief", {}, "GET /v1/autopilot/brief"],
    ["get_autopilot_brief", { date: "2026-12-13" }, "GET /v1/autopilot/brief?date=2026-12-13"],
    ["list_autopilot_approvals", { limit: 10 }, "GET /v1/autopilot/approvals?limit=10"],
    [
      "act_on_autopilot_item",
      { itemId: "finding-1", decision: "approve", action: "merge", headSha: "abc1234" },
      "POST /v1/autopilot/approvals/finding-1/approve",
      { action: "merge", headSha: "abc1234" },
    ],
    [
      "act_on_autopilot_item",
      { itemId: "pitch-1", decision: "approve", action: "send", version: "0123456789abcdef" },
      "POST /v1/autopilot/approvals/pitch-1/approve",
      { action: "send", version: "0123456789abcdef" },
    ],
    [
      "act_on_autopilot_item",
      { itemId: "finding-1", decision: "decline", action: "write", reason: "Not our readers" },
      "POST /v1/autopilot/approvals/finding-1/decline",
      { action: "write", reason: "Not our readers" },
    ],
    [
      "list_outreach_pitches",
      { status: "draft", followUpDue: true },
      "GET /v1/autopilot/outreach/pitches?status=draft&followUpDue=true",
    ],
    ["get_outreach_pitch", { pitchId: "pitch-1" }, "GET /v1/autopilot/outreach/pitches/pitch-1"],
    [
      "log_outreach_contact",
      { url: "https://example.com/list", name: "Liz", email: "liz@example.com", note: "Met at SaaStr" },
      "POST /v1/autopilot/outreach/pitches",
      { url: "https://example.com/list", name: "Liz", email: "liz@example.com", note: "Met at SaaStr" },
    ],
    [
      "edit_outreach_pitch",
      { pitchId: "pitch-1", subject: "your list" },
      "PATCH /v1/autopilot/outreach/pitches/pitch-1",
      { subject: "your list" },
    ],
    [
      "send_outreach_pitch",
      { pitchId: "pitch-1", sendAt: "suggested" },
      "POST /v1/autopilot/outreach/pitches/pitch-1/send",
      { sendAt: "suggested" },
    ],
    ["cancel_outreach_pitch", { pitchId: "pitch-1" }, "POST /v1/autopilot/outreach/pitches/pitch-1/cancel"],
    ["mark_outreach_pitch_sent", { pitchId: "pitch-1" }, "POST /v1/autopilot/outreach/pitches/pitch-1/mark-sent"],
    ["mark_outreach_pitch_listed", { pitchId: "pitch-1" }, "POST /v1/autopilot/outreach/pitches/pitch-1/mark-listed"],
    [
      "set_outreach_pitch_later",
      { pitchId: "pitch-1", later: true },
      "POST /v1/autopilot/outreach/pitches/pitch-1/later",
    ],
    [
      "set_outreach_pitch_later",
      { pitchId: "pitch-1", later: false },
      "DELETE /v1/autopilot/outreach/pitches/pitch-1/later",
    ],
    [
      "update_outreach_pitch_details",
      { pitchId: "pitch-1", stage: "negotiating", followUpAt: null },
      "PATCH /v1/autopilot/outreach/pitches/pitch-1/details",
      { stage: "negotiating", followUpAt: null },
    ],
    [
      "update_outreach_pitch_details",
      { pitchId: "pitch-1", note: "Prefers Tuesdays" },
      "PATCH /v1/autopilot/outreach/pitches/pitch-1/details",
      { note: "Prefers Tuesdays" },
    ],
    ["delete_outreach_pitch", { pitchId: "pitch-1" }, "DELETE /v1/autopilot/outreach/pitches/pitch-1"],
    ["get_outreach_mailbox", {}, "GET /v1/autopilot/outreach/mailbox"],
    ["disconnect_outreach_mailbox", {}, "DELETE /v1/autopilot/outreach/mailbox"],
  ];
  for (const [tool, args, route, body] of calls) {
    const { result } = await callTool(tool, args);
    assert.notEqual(result.isError, true, `${tool}: ${JSON.stringify(result)}`);
    assert.deepEqual(result.structuredContent, manageRoutes[route], tool);
    assert.deepEqual(requests.at(-1), { route, body, authorization: bearer, workspace }, tool);
    await assertScopedCall(tool, args, route, body, manageRoutes[route]);
  }
});

test("log_outreach_contact hands the existing pitch's id to the agent on a conflict", async () => {
  const { result } = await callTool("log_outreach_contact", {
    url: "https://example.com/already-pitched",
    name: "Liz",
  });
  assert.equal(result.isError, true, JSON.stringify(result));
  assert.match(result.content[0].text, /already has a pitch \(pitch-1\).*HTTP 409/s);
  assert.deepEqual(requests.at(-1).route, "POST /v1/autopilot/outreach/pitches");
});

test("rejects invalid inputs before calling the API and reports an API permission denial", async () => {
  const requestCount = requests.length;
  for (const [name, args] of [
    ["get_autopilot_status", { organizationId: "other" }],
    ["get_autopilot_status", { project_id: "  " }],
    ["get_autopilot_status", { projectId: "x".repeat(65) }],
    ["setup_autopilot", {}],
    ["setup_autopilot", { project_id: "project-1", site_id: null }],
    ["setup_autopilot", { project_id: "project-1", brief_hour: 11 }],
    ["setup_autopilot", { project_id: "project-1", jobs: { competitors: true } }],
    ["setup_autopilot", { project_id: "project-1", approvals: { posts: "yes" } }],
    ["update_autopilot_settings", { project_id: "project-1" }],
    ["get_autopilot_settings", { options: "schedule", channel_id: "C123" }],
    ["update_autopilot_settings", { reset_onboarding: true, enabled: true }],
    ["update_autopilot_settings", { slack: { integration_id: "slack-1", channel_id: "C123", channel_name: "forged" } }],
    ["update_autopilot_settings", { repository: { owner: "docs", name: "../invalid", branch: "main" } }],
    ["run_autopilot", { kind: "bad-kind" }],
    ["stop_autopilot_run", { runId: "../escape" }],
    ["act_on_autopilot_workflow", { action: "run" }],
    ["act_on_autopilot_workflow", { workflowId: "workflow-1", action: "run", input: "run it" }],
    ["act_on_autopilot_workflow", { workflowId: "workflow-1", action: "run", input: { note: "x".repeat(8200) } }],
    ["act_on_autopilot_workflow", { workflowId: "workflow-1", action: "enable", input: { reason: "x" } }],
    ["act_on_autopilot_workflow", { workflowId: "w".repeat(65), action: "run" }],
    ["update_autopilot_settings", {}],
    ["update_autopilot_settings", { maxOpenPullRequests: 9 }],
    ["update_autopilot_settings", { jobs: { podcasts: true } }],
    ["update_autopilot_settings", { stalePullRequestDays: 3 }],
    ["list_autopilot_findings", { kind: "outreach" }],
    ["get_autopilot_finding", { findingId: "../escape" }],
    ["claim_autopilot_finding", { findingId: "finding-1" }],
    ["report_autopilot_finding_shipped", { findingId: "finding-1", url: "not a url" }],
    [
      "act_on_autopilot_finding",
      { findingId: "finding-1", action: "merge", method: "fast-forward", headSha: "abc1234" },
    ],
    ["act_on_autopilot_finding", { findingId: "finding-1", action: "merge" }],
    ["act_on_autopilot_finding", { findingId: "finding-1", action: "hold", reason: "Old" }],
    ["merge_autopilot_finding", { findingId: "finding-1" }],
    ["get_autopilot_brief", { date: "yesterday" }],
    ["act_on_autopilot_item", { itemId: "finding-1", decision: "approve" }],
    ["act_on_autopilot_finding", { finding_id: "finding-1", action: "write", draft_only: false }],
    ["act_on_autopilot_item", { item_id: "finding-1", decision: "approve", action: "merge", draft_only: true }],
    ["act_on_autopilot_item", { item_id: "finding-1", decision: "approve", action: "publish", draft_only: true }],
    ["act_on_autopilot_item", { item_id: "finding-1", decision: "approve", action: "write", draft_only: false }],
    ["act_on_autopilot_item", { itemId: "finding-1", decision: "approve", action: "approve_all" }],
    ["act_on_autopilot_item", { itemId: "../escape", decision: "approve", action: "merge" }],
    ["act_on_autopilot_item", { itemId: "finding-1", decision: "decline", reason: "No" }],
    ["act_on_autopilot_item", { itemId: "finding-1", decision: "decline", action: "write", headSha: "abc1234" }],
    ["act_on_autopilot_item", { itemId: "pitch-1", decision: "approve", action: "send" }],
    ["update_autopilot_rules", { action: "add" }],
    ["update_autopilot_rules", { action: "delete", text: "Never" }],
    ["update_autopilot_settings", { jobs: { competitors: false } }],
    ["act_on_autopilot_finding", { findingId: "finding-1", action: "request_changes", instruction: " " }],
    ["act_on_autopilot_finding", { findingId: "finding-1", action: "request_changes" }],
    ["act_on_autopilot_workflow", { workflowId: "workflow-1" }],
    ["edit_outreach_pitch", { pitchId: "pitch-1", to: "liz at example" }],
    ["send_outreach_pitch", { pitchId: "pitch-1", sendAt: "tomorrow" }],
    ["update_outreach_pitch_details", { pitchId: "pitch-1", stage: "won" }],
    ["log_outreach_contact", { name: "Liz" }],
    ["log_outreach_contact", { url: "https://example.com", stage: "drafted" }],
    ["log_outreach_contact", { url: "https://example.com", email: "liz at example" }],
  ]) {
    const reply = await callTool(name, args);
    assert.ok(reply.error || reply.result?.isError, JSON.stringify(reply));
  }
  assert.equal(requests.length, requestCount);

  const denied = await callTool("run_autopilot", {}, { authorization: "Bearer test-read-only-key" });
  assert.equal(denied.result.isError, true);
  assert.match(denied.result.content[0].text, /autopilot\.write.*HTTP 403/);
});

test("maps Autopilot OAuth consent without adding write to a read-only grant", async () => {
  const { extractScopes } = await import("../build/utils/auth.js");
  const workspaceClaim = { "urn:notra:workspace": workspace };
  const permission = "urn:notra:permission:autopilot";
  assert.deepEqual(extractScopes({ ...workspaceClaim, [permission]: "read" }), ["autopilot.read"]);
  assert.deepEqual(extractScopes({ ...workspaceClaim, [permission]: "write" }), ["autopilot.read", "autopilot.write"]);
  assert.deepEqual(extractScopes(workspaceClaim), []);
});

test("forwards an OAuth token without letting a workspace header override its consent", async (t) => {
  const issuer = `https://${authkitDomain}`;
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const key = await exportJWK(publicKey);
  const fetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", (input, options) => {
    if (String(input) === `${issuer}/oauth2/jwks`) {
      return Promise.resolve(Response.json({ keys: [key] }));
    }
    return fetch(input, options);
  });
  const token = await new SignJWT({
    "urn:notra:workspace": "oauth-workspace",
    "urn:notra:permission:autopilot": "read",
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(issuer)
    .setAudience(resource)
    .setSubject("test-user")
    .setExpirationTime("5m")
    .sign(privateKey);
  const authorization = `Bearer ${token}`;

  const { result } = await callTool("get_autopilot_status", {}, { authorization });
  assert.deepEqual(result.structuredContent, status);
  assert.deepEqual(requests.at(-1), {
    route: "GET /v1/autopilot/status",
    authorization,
    workspace: undefined,
    body: undefined,
  });
});

test("workflow actions accept the longer IDs edits take", async () => {
  const {
    result: { tools },
  } = await rpc("tools/list", undefined, { toolsets: "autopilot" });
  const tool = tools.find((candidate) => candidate.name === "act_on_autopilot_workflow");
  assert.equal(tool.inputSchema.properties.workflow_id.maxLength, 128);
  assert.equal(tool.inputSchema.type, "object");
  assert.equal(tool.inputSchema.anyOf, undefined);
  const id = "w".repeat(100);
  await callTool("act_on_autopilot_workflow", { workflowId: id, action: "disable" });
  assert.equal(requests.at(-1).route, `PATCH /v1/autopilot/workflows/${id}`);
});

test("the 1.6 Autopilot tool names stay callable but unlisted", async () => {
  const listed = new Set((await rpc("tools/list")).result.tools.map((tool) => tool.name));
  const calls = [
    ["write_autopilot_finding", { findingId: "finding-1" }, "POST /v1/autopilot/findings/finding-1/write"],
    ["dismiss_autopilot_finding", { findingId: "finding-1" }, "POST /v1/autopilot/findings/finding-1/dismiss"],
    [
      "merge_autopilot_finding",
      { findingId: "finding-1", headSha: "abc1234" },
      "POST /v1/autopilot/findings/finding-1/merge",
    ],
    ["hold_autopilot_finding", { findingId: "finding-1" }, "POST /v1/autopilot/findings/finding-1/hold"],
    [
      "request_autopilot_changes",
      { findingId: "finding-1", instruction: "Shorter intro" },
      "POST /v1/autopilot/findings/finding-1/request-changes",
    ],
    ["run_autopilot_workflow", { workflowId: "workflow-1" }, "POST /v1/autopilot/workflows/workflow-1/run"],
    [
      "set_autopilot_workflow_enabled",
      { workflow_id: "workflow-1", enabled: true },
      "PATCH /v1/autopilot/workflows/workflow-1",
      { enabled: true },
    ],
    [
      "set_autopilot_workflow_enabled",
      { workflow_id: "workflow-1", enabled: false },
      "PATCH /v1/autopilot/workflows/workflow-1",
      { enabled: false },
    ],
    ["delete_autopilot_workflow", { workflowId: "workflow-1" }, "DELETE /v1/autopilot/workflows/workflow-1"],
    [
      "approve_autopilot_item",
      { item_id: "finding-1", action: "write" },
      "POST /v1/autopilot/approvals/finding-1/approve",
      { action: "write" },
    ],
    [
      "decline_autopilot_item",
      { itemId: "finding-1", action: "merge", reason: "No" },
      "POST /v1/autopilot/approvals/finding-1/decline",
      { action: "merge", reason: "No" },
    ],
    ["add_autopilot_rule", { text: "Never link old docs" }, "POST /v1/autopilot/rules"],
    ["delete_autopilot_rule", { ruleId }, `DELETE /v1/autopilot/rules/${ruleId}`],
  ];
  for (const [name, args, route, body] of calls) {
    assert.ok(!listed.has(name), name);
    const { result } = await callTool(name, args);
    assert.notEqual(result.isError, true, `${name}: ${JSON.stringify(result)}`);
    assert.equal(requests.at(-1).route, route, name);
    if (body) assert.deepEqual(requests.at(-1).body, body, name);
  }
  const requestCount = requests.length;
  for (const args of [{ workflowId: "workflow-1" }, { workflowId: "workflow-1", enabled: "true" }]) {
    const { result } = await callTool("set_autopilot_workflow_enabled", args);
    assert.equal(result.isError, true, JSON.stringify(args));
    assert.match(result.content[0].text, /enabled/);
  }
  assert.equal(requests.length, requestCount);
  const hidden = await callTool("hold_autopilot_finding", { findingId: "finding-1" }, { toolsets: "geo" });
  assert.equal(hidden.result.isError, true);
});

test("Autopilot modes: schedules_paused maps to schedulesPaused and the descriptions explain all three", async () => {
  const options = { endpointUrl: defaultUrl, toolsets: "autopilot" };
  const { result: listed } = await rpc("tools/list", {}, options);
  const tool = (name) => listed.tools.find((candidate) => candidate.name === name);
  for (const name of ["update_autopilot_settings", "setup_autopilot"]) {
    const { inputSchema, description } = tool(name);
    assert.equal(inputSchema.properties.schedules_paused.type, "boolean", name);
    assert.doesNotMatch(JSON.stringify(inputSchema.properties.schedules_paused), /schedulesPaused/);
    assert.match(
      description,
      /Off is enabled false: no run starts, by hand or on the schedule, runs already in progress stop/i,
      name,
    );
    assert.match(description, /Manual runs only is enabled true with schedules_paused true/i, name);
    assert.match(description, /Scheduled and manual is enabled true with schedules_paused false/i, name);
    assert.match(description, /already set to publish on their own still publish/i, name);
    assert.doesNotMatch(inputSchema.properties.enabled.description, /pauses Autopilot entirely|start paused/i, name);
  }
  assert.match(tool("update_autopilot_settings").description, /enabled true alone keeps the saved schedules_paused/i);
  for (const name of ["get_autopilot_status", "get_autopilot_settings"]) {
    assert.match(tool(name).description, /enabled true with schedulesPaused true means Manual runs only/i, name);
  }
  const updateEnabled = tool("update_autopilot_settings").inputSchema.properties.enabled.description;
  assert.match(updateEnabled, /no runs at all, manual or scheduled/i);
  assert.match(updateEnabled, /leave enabled true and set schedules_paused true/i);
  assert.match(tool("setup_autopilot").inputSchema.properties.schedules_paused.description, /Defaults to false/);
  assert.match(tool("run_autopilot").description, /Works in Manual runs only.*no bypass when Autopilot is Off/is);
  assert.match(tool("run_autopilot").description, /send enabled true and schedules_paused true together/i);
  assert.match(
    tool("act_on_autopilot_workflow").description,
    /also in Manual runs only, and is refused while Autopilot is Off/i,
  );
  const { API_RESPONSE_SCHEMAS } = await import("../build/schemas/api-responses.js");
  for (const id of ["getAutopilotStatus", "getAutopilotSettings", "setupAutopilot"]) {
    assert.match(JSON.stringify(API_RESPONSE_SCHEMAS[id]), /"schedulesPaused":\{"type":"boolean","default":false/, id);
  }

  await callTool("update_autopilot_settings", { enabled: true, schedules_paused: true }, options);
  assert.deepEqual(requests.at(-1).body, { enabled: true, schedulesPaused: true });
  await callTool("update_autopilot_settings", { schedules_paused: false }, options);
  assert.deepEqual(requests.at(-1).body, { schedulesPaused: false });
  await callTool("setup_autopilot", { project_id: "project-1", schedules_paused: true }, options);
  assert.deepEqual(requests.at(-1).body, { schedulesPaused: true });
  await callTool("setup_autopilot", { project_id: "project-1" }, options);
  assert.deepEqual(requests.at(-1).body, {});

  const { result } = await callTool("get_autopilot_status", {}, options);
  assert.equal(result.structuredContent.settings.schedulesPaused, false);
  assert.equal(result.structuredContent.settings.enabled, true);
});
