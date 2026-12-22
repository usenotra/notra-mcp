import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { after, before, test } from "node:test";
import { API_RESPONSE_SCHEMAS } from "../build/schemas/api-responses.js";

const workspace = "workspace-test";
const bearer = "Bearer test-account-key";
const geo = "/v1/projects/project-1/geo";
const operations = {
  "PATCH /v1/sites/site-1/settings": "updateSiteSettings",
  "GET /v1/sites/site-1/newsletter": "getSiteNewsletter",
  "PATCH /v1/sites/site-1/newsletter": "updateSiteNewsletter",
  "GET /v1/sites/site-1/newsletter/emails": "listSiteNewsletterEmails",
  "GET /v1/sites/site-1/newsletter/emails/snls_1": "getSiteNewsletterEmail",
  "POST /v1/sites/site-1/newsletter/emails/snls_1/cancel": "cancelSiteNewsletterEmail",
  "POST /v1/sites/site-1/newsletter/emails/snls_1/send": "sendSiteNewsletterEmail",
  "GET /v1/members": "listMembers",
  "GET /v1/invitations": "listInvitations",
  "GET /v1/alerts": "listAlerts",
  "GET /v1/alerts/destinations": "listAlertDestinations",
  "POST /v1/alerts": "createAlert",
  "PUT /v1/alerts/alert-1": "updateAlert",
  "DELETE /v1/alerts/alert-1": "deleteAlert",
  [`GET ${geo}/languages`]: "listGeoLanguages",
  [`GET ${geo}/products`]: "listGeoProducts",
  [`POST ${geo}/products`]: "createGeoProduct",
  [`PATCH ${geo}/products/product-1`]: "updateGeoProduct",
  [`DELETE ${geo}/products/product-1`]: "deleteGeoProduct",
  [`PUT ${geo}/competitors/ignored`]: "setGeoCompetitorIgnored",
  [`GET ${geo}/prompts/translations`]: "listGeoPromptTranslations",
  [`PUT ${geo}/prompts/translations/German/prompt-1/selected`]: "selectGeoPromptTranslation",
  [`PUT ${geo}/prompts/translations/German/prompt-1`]: "updateGeoPromptTranslation",
  [`DELETE ${geo}/prompts/translations/German/prompt-1`]: "resetGeoPromptTranslation",
  [`POST ${geo}/prompts/translations/translate`]: "translateGeoPrompts",
  [`PUT ${geo}/search-console/property`]: "selectGeoSearchConsoleProperty",
  [`PUT ${geo}/search-console/data`]: "setGeoSearchConsoleData",
  [`POST ${geo}/search-console/sync`]: "syncGeoSearchConsole",
  [`DELETE ${geo}/search-console/connection`]: "disconnectGeoSearchConsole",
  [`GET ${geo}/bing-webmaster/sites`]: "listGeoBingWebmasterSites",
  [`PUT ${geo}/bing-webmaster/site`]: "selectGeoBingWebmasterSite",
  [`POST ${geo}/bing-webmaster/sync`]: "syncGeoBingWebmaster",
  [`DELETE ${geo}/bing-webmaster/connection`]: "disconnectGeoBingWebmaster",
};

/** A minimal response that satisfies the operation's response schema. */
function sample(schema) {
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum.find((value) => value !== null);
  if (schema.anyOf) return sample(schema.anyOf.find((branch) => branch.type !== "null") ?? schema.anyOf[0]);
  if (schema.oneOf) return sample(schema.oneOf[0]);
  if (schema.allOf) return Object.assign({}, ...schema.allOf.map(sample));
  const types = Array.isArray(schema.type) ? schema.type : [schema.type];
  if (types.includes("null")) return null;
  const [type] = types;
  if (type === "object") {
    return Object.fromEntries(
      Object.entries(schema.properties ?? {})
        .filter(([key]) => schema.required?.includes(key))
        .map(([key, value]) => [key, sample(value)]),
    );
  }
  if (type === "array") return Array.from({ length: schema.minItems ?? 0 }, () => sample(schema.items));
  if (type === "string") return schema.format === "date-time" ? "2026-01-01T00:00:00.000Z" : "x";
  if (type === "integer" || type === "number") return schema.minimum ?? 1;
  if (type === "boolean") return false;
  return null;
}

const alertInput = {
  name: "Visibility drop",
  source: { signal: "visibility_drop", threshold: 10 },
  actions: { slack: true, email: false, webhook: false },
};
const calls = [
  ["update_site_settings", { site_id: "site-1", headless_enabled: true }, { headlessEnabled: true }],
  ["get_site_newsletter", { site_id: "site-1" }],
  ["update_site_newsletter", { site_id: "site-1", email_blog_posts: false }, { emailBlogPosts: false }],
  ["list_site_newsletter_emails", { site_id: "site-1" }],
  ["get_site_newsletter_email", { site_id: "site-1", email_id: "snls_1" }],
  ["cancel_site_newsletter_email", { site_id: "site-1", email_id: "snls_1" }],
  ["send_site_newsletter_email", { site_id: "site-1", email_id: "snls_1", confirm: true }, { confirm: true }],
  ["list_members", {}],
  ["list_invitations", {}],
  ["list_alerts", {}],
  ["list_alert_destinations", {}],
  ["create_alert", alertInput, alertInput],
  [
    "update_alert",
    { alert_id: "alert-1", ...alertInput, enabled: false, confirm: true },
    { ...alertInput, enabled: false },
  ],
  ["delete_alert", { alert_id: "alert-1" }],
  ["list_geo_languages", { project_id: "project-1" }],
  ["list_geo_products", { project_id: "project-1" }],
  ["create_geo_product", { project_id: "project-1", name: "Changelog" }, { name: "Changelog" }],
  ["update_geo_product", { project_id: "project-1", product_id: "product-1", niche: null }, { niche: null }],
  ["delete_geo_product", { project_id: "project-1", product_id: "product-1" }],
  [
    "set_geo_competitor_ignored",
    { project_id: "project-1", name: "Initech", ignored: true },
    { name: "Initech", ignored: true },
  ],
  ["list_geo_prompt_translations", { project_id: "project-1" }],
  [
    "select_geo_prompt_translation",
    { project_id: "project-1", language: "German", prompt_id: "prompt-1", selected: true },
    { selected: true },
  ],
  [
    "update_geo_prompt_translation",
    { project_id: "project-1", language: "German", prompt_id: "prompt-1", text: "Beste Changelog-Tools" },
    { text: "Beste Changelog-Tools" },
  ],
  ["reset_geo_prompt_translation", { project_id: "project-1", language: "German", prompt_id: "prompt-1" }],
  ["translate_geo_prompts", { project_id: "project-1", confirm: true }, { confirm: true }],
  [
    "select_geo_search_console_property",
    { project_id: "project-1", site_url: "sc-domain:example.com" },
    { siteUrl: "sc-domain:example.com" },
  ],
  ["set_geo_search_console_data", { project_id: "project-1", enabled: false }, { enabled: false }],
  ["sync_geo_search_console", { project_id: "project-1" }],
  ["disconnect_geo_search_console", { project_id: "project-1", confirm: true }],
  ["list_geo_bing_webmaster_sites", { project_id: "project-1" }],
  [
    "select_geo_bing_webmaster_site",
    { project_id: "project-1", site_url: "https://example.com/" },
    { siteUrl: "https://example.com/" },
  ],
  ["sync_geo_bing_webmaster", { project_id: "project-1" }],
  ["disconnect_geo_bing_webmaster", { project_id: "project-1", confirm: true }],
];
const TOOLSETS = {
  content: [
    "update_site_settings",
    "get_site_newsletter",
    "update_site_newsletter",
    "list_site_newsletter_emails",
    "get_site_newsletter_email",
    "cancel_site_newsletter_email",
    "send_site_newsletter_email",
  ],
  settings: [
    "list_members",
    "list_invitations",
    "list_alerts",
    "list_alert_destinations",
    "create_alert",
    "update_alert",
    "delete_alert",
  ],
};

const requests = [];
const overrides = new Map();
let upstream;
let server;
let url;
let nextId = 1;

before(async () => {
  upstream = createHttpServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/v1/me/workspaces") return res.writeHead(200).end("{}");
    let body = "";
    for await (const chunk of req) body += chunk;
    const route = `${req.method} ${req.url}`;
    requests.push({
      route,
      workspace: req.headers["x-notra-organization-id"],
      body: body ? JSON.parse(body) : undefined,
    });
    const operation = operations[route];
    const data = overrides.get(route) ?? (operation && sample(API_RESPONSE_SCHEMAS[operation]));
    res
      .writeHead(data ? 200 : 404, { "Content-Type": "application/json" })
      .end(JSON.stringify(data ?? { error: "Not found" }));
  }).listen(0, "127.0.0.1");
  await once(upstream, "listening");
  process.env.NOTRA_API_BASE = `http://127.0.0.1:${upstream.address().port}`;
  delete process.env.NOTRA_MCP_TOOLSETS;
  delete process.env.NOTRA_MCP_ENABLE_OUTREACH;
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

async function rpc(method, params, toolsets) {
  const endpoint = new URL(url);
  if (toolsets) endpoint.searchParams.set("toolsets", toolsets);
  const id = nextId++;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: bearer,
      "X-Notra-Organization-Id": workspace,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    signal: AbortSignal.timeout(10_000),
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

const callTool = (name, args, toolsets) => rpc("tools/call", { name, arguments: args }, toolsets);

test("lists every new tool with an output schema, in the expected toolsets", async () => {
  const names = calls.map(([name]) => name);
  const all = (await rpc("tools/list")).result.tools;
  for (const name of names) {
    const tool = all.find((candidate) => candidate.name === name);
    assert.ok(tool, name);
    assert.equal(tool.outputSchema?.type, "object", name);
    assert.equal(tool.annotations.readOnlyHint, /^(?:list|get)_/.test(name), name);
  }
  for (const [toolset, members] of Object.entries(TOOLSETS)) {
    const listed = new Set((await rpc("tools/list", undefined, toolset)).result.tools.map(({ name }) => name));
    for (const name of members) assert.ok(listed.has(name), `${name} in ${toolset}`);
  }
  const geoTools = new Set((await rpc("tools/list", undefined, "geo")).result.tools.map(({ name }) => name));
  for (const name of names.filter((name) => !Object.values(TOOLSETS).flat().includes(name))) {
    assert.ok(geoTools.has(name), `${name} in geo`);
  }
});

test("disconnecting and translating say they need the user's confirmation", async () => {
  const all = (await rpc("tools/list")).result.tools;
  for (const name of ["disconnect_geo_search_console", "disconnect_geo_bing_webmaster", "translate_geo_prompts"]) {
    const tool = all.find((candidate) => candidate.name === name);
    assert.deepEqual(tool.inputSchema.required.sort(), ["confirm", "project_id"], name);
    assert.match(tool.description, /confirm true only after/, name);
  }
  assert.equal(all.find(({ name }) => name === "disconnect_geo_search_console").annotations.destructiveHint, true);
  const site = all.find(({ name }) => name === "update_site_settings");
  assert.match(site.description, /confirm true after the user agreed/);
  assert.equal(site.annotations.openWorldHint, true);
  assert.equal(all.find(({ name }) => name === "update_alert").annotations.destructiveHint, true);
});

test("a newsletter digest is never sent without the user's confirmation", async () => {
  const all = (await rpc("tools/list")).result.tools;
  const send = all.find(({ name }) => name === "send_site_newsletter_email");
  assert.deepEqual(send.inputSchema.required.sort(), ["confirm", "email_id", "site_id"]);
  assert.equal(send.annotations.destructiveHint, true);
  requests.length = 0;
  for (const confirm of [undefined, false]) {
    const reply = await callTool("send_site_newsletter_email", { site_id: "site-1", email_id: "snls_1", confirm });
    assert.ok(reply.error || reply.result.isError, JSON.stringify(reply));
  }
  assert.deepEqual(requests, []);
});

test("sends confirm with a hosted-pages or frontendOrigin change", async () => {
  requests.length = 0;
  const { result } = await callTool("update_site_settings", {
    site_id: "site-1",
    hosted_site_enabled: false,
    frontend_origin: "https://www.acme.com",
    confirm: true,
  });
  assert.notEqual(result.isError, true, JSON.stringify(result));
  assert.deepEqual(requests[0].body, {
    hostedSiteEnabled: false,
    frontendOrigin: "https://www.acme.com",
    confirm: true,
  });
});

const ROUTES = Object.keys(operations);

test("forwards each tool to its API route with the selected workspace", async () => {
  assert.equal(calls.length, ROUTES.length);
  for (const [index, [name, args, body]] of calls.entries()) {
    requests.length = 0;
    const { result } = await callTool(name, args);
    assert.notEqual(result.isError, true, `${name}: ${JSON.stringify(result)}`);
    assert.equal(requests.length, 1, name);
    const [request] = requests;
    assert.equal(request.route, ROUTES[index], name);
    assert.equal(request.workspace, workspace, name);
    assert.deepEqual(request.body, body, name);
  }
});

test("turning Google data off returns a null sync", async () => {
  const response = { ...sample(API_RESPONSE_SCHEMAS.setGeoSearchConsoleData), enabled: false, sync: null };
  overrides.set(`PUT ${geo}/search-console/data`, response);
  try {
    const { result } = await callTool("set_geo_search_console_data", { project_id: "project-1", enabled: false });
    assert.notEqual(result.isError, true, JSON.stringify(result));
    assert.equal(result.structuredContent.sync, null);
  } finally {
    overrides.clear();
  }
});

test("rejects unconfirmed or empty changes before calling the API", async () => {
  requests.length = 0;
  for (const [name, args] of [
    ["disconnect_geo_search_console", { project_id: "project-1" }],
    ["disconnect_geo_bing_webmaster", { project_id: "project-1", confirm: false }],
    ["translate_geo_prompts", { project_id: "project-1" }],
    ["update_alert", { alert_id: "alert-1", ...alertInput }],
    ["reset_geo_prompt_translation", { project_id: "project-1", language: "..", prompt_id: "prompt-1" }],
    ["update_site_settings", { site_id: "site-1" }],
    ["update_site_settings", { site_id: "site-1", preview_password: "secret" }],
    ["update_site_settings", { site_id: "site-1", hosted_site_enabled: false }],
    ["update_site_settings", { site_id: "site-1", frontend_origin: "https://evil.example" }],
    ["update_site_settings", { site_id: "site-1", frontend_origin: null, confirm: false }],
    ["update_site_settings", { site_id: "site-1", confirm: true }],
    ["update_geo_product", { project_id: "project-1", product_id: "product-1" }],
    ["create_alert", { ...alertInput, actions: { slack: true } }],
    ["create_alert", { ...alertInput, actions: { slack: false, email: false, webhook: false } }],
  ]) {
    const { result, error } = await callTool(name, args);
    assert.ok(error || result.isError, `${name} ${JSON.stringify(args)}`);
  }
  assert.equal(requests.length, 0);
});
