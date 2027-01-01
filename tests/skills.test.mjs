import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SKILLS = [
  "blog-post",
  "changelog",
  "geo-reporting",
  "humanizer",
  "linkedin",
  "setup-analytics",
  "twitter",
  "unslop",
];
const VALID_KEY = "valid-account-key";
const MODERN = "2026-07-28";

let api;
let apiUrl;
let server;
let url;
let nextId = 1;
const keyChecks = [];

const read = (name) => readFileSync(path.join(ROOT, "skills", name, "SKILL.md"), "utf8");
const digest = (text) => `sha256:${createHash("sha256").update(text).digest("hex")}`;

before(async () => {
  api = createHttpServer((req, res) => {
    const token = req.headers.authorization?.replace(/^Bearer /, "");
    if (req.url === "/v1/me/workspaces") keyChecks.push(token);
    const status = token === VALID_KEY ? 200 : token === "flaky-key" ? 503 : 401;
    res
      .writeHead(status, { "Content-Type": "application/json" })
      .end(JSON.stringify(status === 200 ? {} : { error: "Invalid API key" }));
  }).listen(0, "127.0.0.1");
  await once(api, "listening");
  apiUrl = `http://127.0.0.1:${api.address().port}`;
  process.env.NOTRA_API_BASE = apiUrl;
  process.env.WORKOS_AUTHKIT_DOMAIN = "skills-test.authkit.example";
  process.env.NOTRA_MCP_RESOURCE = "https://notra-mcp.example/mcp";
  const { createServer } = await import("../build/server.js");
  server = createServer();
  ({ url } = await server.listen(0, { host: "127.0.0.1" }));
});

after(async () => {
  await server?.close();
  await new Promise((resolve) => api?.close(resolve));
});

function requestInit(method, params, { key = VALID_KEY, version = "2025-06-18" } = {}) {
  const modern = version >= MODERN;
  const body = {
    jsonrpc: "2.0",
    id: nextId++,
    method,
    params: modern
      ? {
          ...params,
          _meta: {
            "io.modelcontextprotocol/protocolVersion": version,
            "io.modelcontextprotocol/clientInfo": { name: "skills-test", version: "1" },
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        }
      : params,
  };
  return {
    method: "POST",
    headers: {
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": version,
      ...(modern ? { "Mcp-Method": method, ...(params?.uri ? { "Mcp-Name": params.uri } : {}) } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5_000),
  };
}

async function rpc(method, params, options) {
  const init = requestInit(method, params, options);
  const response = await fetch(url, init);
  const body = await response.text();
  assert.equal(response.status, 200, body);
  const messages = response.headers.get("content-type")?.includes("text/event-stream")
    ? body
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => JSON.parse(line.slice(5)))
    : [JSON.parse(body)];
  const reply = messages.find((message) => message.id === JSON.parse(init.body).id);
  assert.ok(reply?.result, body);
  return reply.result;
}

test("ships exactly the expected skill folders with valid frontmatter", () => {
  assert.deepEqual(readdirSync(path.join(ROOT, "skills")).sort(), SKILLS);
  for (const name of SKILLS) {
    const block = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(read(name));
    assert.ok(block, `${name} starts with frontmatter`);
    assert.equal(block[1], name);
    const description = JSON.parse(block[2]);
    assert.ok(description.trim() && description.length <= 1024, `${name} has a description of at most 1024 characters`);
  }
});

test("writer skill discovery and lookup map to the MCP tools", async () => {
  const { forMcp } = await import("../scripts/generate-skills.mjs");
  assert.equal(forMcp("example", "Call listAvailableSkills then getSkillByName."), "Call list_skills then get_skill.");
});

test("writing skills omit the writer-only deployment tag and unsupported create_post fields", () => {
  for (const name of ["changelog", "linkedin", "twitter"]) {
    assert.doesNotMatch(read(name), /<publishes-to-site>|^- pullRequests:/m);
  }
});

test("skill files match Notra's system skills and the notra://geo resources", () => {
  const check = spawnSync(process.execPath, ["scripts/generate-skills.mjs", "--check"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  assert.equal(check.status, 0, check.stderr);
});

test("skills only name tools this server lists", async () => {
  const { tools } = await rpc("tools/list", {});
  const publicTools = new Set(tools.map((tool) => tool.name));
  const verbs = new Set([...publicTools].map((name) => name.split("_")[0]));
  for (const name of SKILLS) {
    const text = read(name);
    const named = [...new Set(text.match(/\b[a-z]+(?:_[a-z0-9]+)+\b/g) ?? [])].filter((word) =>
      verbs.has(word.split("_")[0]),
    );
    assert.deepEqual(
      named.filter((tool) => !publicTools.has(tool)),
      [],
      `${name} names tools this server doesn't list`,
    );
    assert.doesNotMatch(
      text,
      /\b(?:get|list|create|update|view|search|delete|fetch|publish|generate)[A-Z]\w*\b|\bthe (?:skip|fail) tool\b/,
      `${name} names a Notra writer-agent tool`,
    );
  }
});

test("the drift check fails on a hand-edited skill", () => {
  const copy = mkdtempSync(path.join(tmpdir(), "notra-skills-drift-"));
  try {
    for (const dir of ["scripts", "skills", "build"]) {
      spawnSync("cp", ["-R", path.join(ROOT, dir), copy]);
    }
    writeFileSync(path.join(copy, "skills", "twitter", "SKILL.md"), `${read("twitter")}\nEdited by hand.\n`);
    const check = spawnSync(process.execPath, ["scripts/generate-skills.mjs", "--check"], {
      cwd: copy,
      encoding: "utf8",
      env: { ...process.env, NOTRA_DIR: path.join(copy, "no-notra-checkout") },
    });
    assert.equal(check.status, 1, check.stdout);
    assert.match(check.stderr, /twitter: edited by hand/);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

async function listAllSkills(version) {
  const first = await rpc("skills/list", {}, { version });
  assert.deepEqual(
    first.skills.map((skill) => skill.frontmatter.name),
    SKILLS.slice(0, 5),
  );
  assert.equal(typeof first.nextCursor, "string");
  const second = await rpc("skills/list", { cursor: first.nextCursor }, { version });
  assert.deepEqual(
    second.skills.map((skill) => skill.frontmatter.name),
    SKILLS.slice(5),
  );
  assert.equal(second.nextCursor, undefined);
  return [...first.skills, ...second.skills];
}

for (const version of ["2025-06-18", "2025-11-25", MODERN]) {
  test(`skills/list entries carry the spec-required size and digest (${version})`, async () => {
    const skills = await listAllSkills(version);
    assert.deepEqual(skills.map((skill) => skill.frontmatter.name).sort(), SKILLS);
    for (const skill of skills) {
      const name = skill.frontmatter.name;
      assert.deepEqual(skill.resources, [
        { uri: `skill://${name}/SKILL.md`, digest: digest(read(name)), size: Buffer.byteLength(read(name)) },
      ]);
    }
  });
}

test("2026-07-28 skill results carry ttlMs and cacheScope", async () => {
  const list = await rpc("skills/list", {}, { version: MODERN });
  const get = await rpc("skills/get", { uri: "skill://changelog/SKILL.md" }, { version: MODERN });
  const directory = await rpc("resources/directory/read", { uri: "skill://changelog" }, { version: MODERN });
  for (const result of [list, get, directory]) {
    assert.equal(result.resultType, "complete");
    assert.equal(result._meta["io.modelcontextprotocol/serverInfo"].name, "notra");
    assert.equal(result.ttlMs, 300_000);
    assert.equal(result.cacheScope, "private");
  }
  assert.equal(get.skill.resources[0].size, Buffer.byteLength(read("changelog")));
});

test("2025-era skill results keep their shape", async () => {
  const list = await rpc("skills/list", {});
  assert.equal(list.ttlMs, undefined);
  assert.equal(list.cacheScope, undefined);
});

test("resources/read returns the generated geo-reporting skill", async () => {
  const { contents } = await rpc("resources/read", { uri: "skill://geo-reporting/SKILL.md" });
  assert.equal(contents[0].uri, "skill://geo-reporting/SKILL.md");
  assert.equal(contents[0].text, read("geo-reporting"));
});

test("skill methods refuse missing and invalid keys like every other endpoint", async () => {
  const requests = [
    ["skills/list", {}],
    ["skills/get", { uri: "skill://changelog/SKILL.md" }],
    ["resources/read", { uri: "skill://changelog/SKILL.md" }],
    ["resources/directory/read", { uri: "skill://changelog" }],
  ];
  for (const version of ["2025-06-18", "2025-11-25", MODERN]) {
    for (const [method, params] of requests) {
      for (const key of [null, "garbage-key"]) {
        const response = await fetch(url, requestInit(method, params, { key, version }));
        assert.equal(response.status, 401, `${method} ${version} ${key ?? "no key"}`);
        assert.match(response.headers.get("www-authenticate"), /^Bearer error="invalid_token"/);
        const body = await response.json();
        assert.equal(body.error, "invalid_token");
        assert.doesNotMatch(JSON.stringify(body), /skill:\/\//);
      }
    }
  }
});

test("a body with a byte order mark still gets the key check", async () => {
  const init = requestInit("skills/list", {}, { key: "garbage-key" });
  const response = await fetch(url, { ...init, body: `\uFEFF${init.body}` });
  assert.notEqual(response.status, 200);
  assert.doesNotMatch(await response.text(), /skill:\/\//);
});

test("a valid key is checked once, then remembered", async () => {
  const before = keyChecks.filter((token) => token === VALID_KEY).length;
  await rpc("skills/list", {});
  await rpc("skills/list", {});
  assert.ok(keyChecks.filter((token) => token === VALID_KEY).length - before <= 1);
});

test("an unreachable key check fails closed without serving skills", async () => {
  const response = await fetch(url, requestInit("skills/list", {}, { key: "flaky-key" }));
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /skill:\/\//);
});

test("tool calls keep going to the API without a skills key check", async () => {
  const checks = keyChecks.length;
  await rpc("tools/call", { name: "list_projects", arguments: {} }, { key: "garbage-key-for-tools" });
  assert.equal(keyChecks.length, checks);
});

test("tool discovery rejects invalid keys before returning a catalog", async () => {
  const response = await fetch(url, requestInit("tools/list", {}, { key: "garbage-key-for-tools" }));
  assert.equal(response.status, 401);
  assert.match(response.headers.get("www-authenticate"), /invalid_token/);
  assert.doesNotMatch(await response.text(), /list_projects/);
});

test("a SKILL.md without or with bad frontmatter is skipped with a warning", async () => {
  const { loadSkills } = await import("../build/utils/skills.js");
  const project = mkdtempSync(path.join(tmpdir(), "notra-skills-"));
  const write = (name, text) => {
    mkdirSync(path.join(project, "skills", name), { recursive: true });
    writeFileSync(path.join(project, "skills", name, "SKILL.md"), text);
  };
  write("good", "---\nname: good\ndescription: Works.\n---\n\n# Good\n");
  write("no-frontmatter", "# No frontmatter\n");
  write("bad-yaml", "---\nname: [unclosed\ndescription: x\n---\n");
  write("wrong-name", "---\nname: other\ndescription: Name differs from folder.\n---\n");
  const warnings = [];
  const warn = console.warn;
  console.warn = (message) => warnings.push(String(message));
  try {
    const snapshot = await loadSkills(project);
    assert.deepEqual(
      snapshot.skills.map((skill) => skill.uri),
      ["skill://good/SKILL.md"],
    );
    assert.equal(
      snapshot.skills[0].resources[0].size,
      Buffer.byteLength("---\nname: good\ndescription: Works.\n---\n\n# Good\n"),
    );
    assert.equal(warnings.length, 3, warnings.join("\n"));
    for (const name of ["no-frontmatter", "bad-yaml", "wrong-name"]) {
      assert.ok(
        warnings.some((warning) => warning.startsWith("[skills] Skipping invalid skill:") && warning.includes(name)),
      );
    }
    assert.equal(await loadSkills(path.join(project, "missing")), undefined);
  } finally {
    console.warn = warn;
    rmSync(project, { recursive: true, force: true });
  }
});

test("stdio serves the skills from any working directory", async () => {
  const child = execFile(process.execPath, [path.join(ROOT, "build/index.js")], {
    cwd: tmpdir(),
    env: { ...process.env, NOTRA_API_KEY: VALID_KEY, NOTRA_MCP_TOOLSETS: "", NOTRA_API_BASE: apiUrl },
    timeout: 10_000,
  });
  child.stdin.end(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "skills/list" })}\n`);
  let stdout = "";
  child.stdout.on("data", (chunk) => (stdout += chunk));
  const [code] = await once(child, "exit");
  assert.equal(code, 0);
  const reply = JSON.parse(stdout.trim().split("\n")[0]);
  assert.deepEqual(
    reply.result.skills.map((skill) => skill.frontmatter.name),
    SKILLS.slice(0, 5),
  );
  assert.equal(typeof reply.result.nextCursor, "string");
});

test("stdio answers a refused skill request with its own ID", async () => {
  const child = execFile(process.execPath, [path.join(ROOT, "build/index.js")], {
    cwd: tmpdir(),
    env: { ...process.env, NOTRA_API_KEY: "garbage-key", NOTRA_MCP_TOOLSETS: "", NOTRA_API_BASE: apiUrl },
    timeout: 10_000,
  });
  child.stdin.end(
    `${JSON.stringify({ jsonrpc: "2.0", method: "skills/list" })}\n${JSON.stringify({ jsonrpc: "2.0", id: 7, method: "skills/list" })}\n`,
  );
  let stdout = "";
  child.stdout.on("data", (chunk) => (stdout += chunk));
  const [code] = await once(child, "exit");
  assert.equal(code, 0);
  const lines = stdout.trim().split("\n");
  assert.equal(lines.length, 1, "a refused notification writes nothing to stdout");
  const reply = JSON.parse(lines[0]);
  assert.equal(reply.id, 7);
  assert.match(reply.error.message, /Invalid API key/);
  assert.doesNotMatch(stdout, /skill:\/\//);
});
