import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { updateSiteSettingsSchema } from "../build/schemas/agent-settings.js";

const organization = { id: "workspace-test", slug: "workspace-test", name: "Workspace", logo: null, category: null };
const branding = {
  logoLight: "/images/logo.svg",
  logoDark: "",
  separateLogos: false,
  logoHref: "",
  faviconLight: "",
  faviconDark: "",
  separateFavicons: false,
  primary: "#8B5CF6",
  darkModeAccent: "",
  button: "",
  backgroundLight: "",
  backgroundDark: "",
  headingFamily: "Inter",
  bodyFamily: "Inter",
  theme: "notra",
};
const brandingResponse = {
  site: { id: "site-1", name: "Blog" },
  revision: "rev-2",
  live: null,
  base: branding,
  draft: branding,
  hasUnpublishedChanges: true,
};

const requests = [];
let upstream;
let server;
let url;
let nextId = 1;

before(async () => {
  upstream = createHttpServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const route = `${req.method} ${req.url}`;
    requests.push({ route, body: raw ? JSON.parse(raw) : undefined });
    const routes = {
      "GET /v1/sites/site-1/branding": [200, brandingResponse],
      "PATCH /v1/sites/site-1/branding": [200, brandingResponse],
      "POST /v1/sites/site-1/images": [200, { path: "/images/logo.svg", staged: true }],
      "POST /v1/sites/site-1/publish": [200, { published: true, commitSha: null, deploymentQueued: true }],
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

async function succeed(name, args) {
  const reply = await callTool(name, args);
  assert.equal(reply.error, undefined, JSON.stringify(reply));
  assert.notEqual(reply.result.isError, true, JSON.stringify(reply));
  return reply.result.structuredContent;
}

async function refused(name, args) {
  const reply = await callTool(name, args);
  assert.ok(reply.error || reply.result.isError, JSON.stringify(reply));
  assert.equal(requests.length, 0);
}

test("get_site_branding returns live, base and draft with the revision", async () => {
  const result = await succeed("get_site_branding", { site_id: "site-1" });
  assert.equal(result.revision, "rev-2");
  assert.equal(result.live, null);
  assert.equal(result.base.theme, "notra");
  assert.deepEqual(requests, [{ route: "GET /v1/sites/site-1/branding", body: undefined }]);
});

test("update_site_branding sends only the named changes, keeping empty strings", async () => {
  await succeed("update_site_branding", {
    site_id: "site-1",
    revision: "rev-1",
    logo_light: "/images/logo.svg",
    background_dark: "",
  });
  assert.deepEqual(requests, [
    {
      route: "PATCH /v1/sites/site-1/branding",
      body: { revision: "rev-1", logoLight: "/images/logo.svg", backgroundDark: "" },
    },
  ]);
});

test("update_site_branding refuses no change and invalid values", async () => {
  const base = { site_id: "site-1", revision: "rev-1" };
  await refused("update_site_branding", base);
  await refused("update_site_branding", { ...base, primary: "" });
  await refused("update_site_branding", { ...base, logo_light: "//evil.example/logo.png" });
  await refused("update_site_branding", { ...base, theme: "../themes/acme" });
});

test("upload_site_image forwards base64 and returns the path", async () => {
  const result = await succeed("upload_site_image", {
    site_id: "site-1",
    kind: "logo",
    file_name: "logo.svg",
    base64: "PHN2Zy8+",
  });
  assert.equal(result.path, "/images/logo.svg");
  assert.deepEqual(requests[0].body, { kind: "logo", fileName: "logo.svg", base64: "PHN2Zy8+" });
});

test("upload_site_image needs one https or base64 source within the limit", async () => {
  const base = { site_id: "site-1", kind: "logo" };
  await refused("upload_site_image", base);
  await refused("upload_site_image", { ...base, url: "http://example.com/logo.png" });
  await refused("upload_site_image", { ...base, url: "https://example.com/logo.png", base64: "AA==" });
  await refused("upload_site_image", { ...base, base64: "A".repeat(4_000_004) });
  await refused("upload_site_image", { ...base, file_path: "/tmp/logo.png" });
});

test("upload_site_image accepts 4,000,000 base64 characters over HTTP", async () => {
  await succeed("upload_site_image", { site_id: "site-1", kind: "logo", base64: "A".repeat(4_000_000) });
  assert.equal(requests[0].body.base64.length, 4_000_000);
});

test("HTTP refuses a 3 MiB image before it reaches the API", async () => {
  const response = await fetch(`${url}?toolsets=content,admin`, {
    method: "POST",
    headers: {
      Authorization: "Bearer test-account-key",
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
      "MCP-Protocol-Version": "2025-06-18",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "upload_site_image",
        arguments: { site_id: "site-1", kind: "logo", base64: "A".repeat(4 * 1024 * 1024) },
      },
    }),
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 413);
  assert.match((await response.json()).error.message, /4 MiB/);
  assert.equal(requests.length, 0);
});

test("a 3 MiB image overflows the envelope and stdio responds instead of hanging", () => {
  const message = {
    jsonrpc: "2.0",
    id: 123,
    method: "tools/call",
    params: {
      name: "upload_site_image",
      arguments: { site_id: "site-1", kind: "logo", base64: Buffer.alloc(3 * 1024 * 1024).toString("base64") },
    },
  };
  const child = spawnSync(process.execPath, ["build/index.js"], {
    env: {
      ...process.env,
      NOTRA_API_KEY: "synthetic",
      NOTRA_MCP_TOOLSETS: "content,admin",
      NOTRA_API_BASE: "http://127.0.0.1:1",
    },
    input: `${JSON.stringify(message)}\n`,
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(child.status, 0, child.stderr);
  const reply = JSON.parse(child.stdout);
  assert.equal(reply.id, message.id);
  assert.match(reply.error.message, /4 MiB/);
});

test("update_site_settings accepts section mounts but not an empty replacement", () => {
  const settings = { siteId: "site-1", mounts: { blog: "/news" } };
  assert.deepEqual(updateSiteSettingsSchema.parse(settings), settings);
  assert.equal(updateSiteSettingsSchema.safeParse({ ...settings, mounts: {} }).success, false);
});

test("publish_site_design passes the reviewed revision", async () => {
  const result = await succeed("publish_site_design", { site_id: "site-1", revision: "rev-2" });
  assert.equal(result.commitSha, null);
  assert.deepEqual(requests, [{ route: "POST /v1/sites/site-1/publish", body: { revision: "rev-2" } }]);
});
