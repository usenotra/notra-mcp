import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, test } from "node:test";

const SKILLS = ["blog-post", "changelog", "geo-reporting", "humanizer", "linkedin", "twitter", "unslop"];
const IMPERATIVE =
  /\b[Yy]ou (?:must|should|need to|have to)\b|\bMUST\b|^\s*(?:[-*•]\s+|\d+\.\s+)?(?:\*\*)?(?:Always|Never|Do not|Don't|Make sure)\b|^\s*(?:[-*•]\s+|\d+\.\s+)?\*\*(?:Add|Avoid|Identify|Keep|Maintain|Preserve|Remove|Replace|Rewrite|Use|Write)\b/m;

let server;
let url;
let nextId = 1;

const read = (name) => readFileSync(new URL(`../skills/${name}/SKILL.md`, import.meta.url), "utf8");

const frontmatter = (text) => {
  const block = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1];
  assert.ok(block, "SKILL.md starts with frontmatter");
  return Object.fromEntries(
    block.split("\n").map((line) => {
      const index = line.indexOf(": ");
      return [line.slice(0, index), line.slice(index + 2)];
    }),
  );
};

const prose = (text) =>
  text
    .split(/^```.*$/m)
    .filter((_, index) => index % 2 === 0)
    .join("\n")
    .split("\n")
    .filter((line) => !line.startsWith(">"))
    .join("\n");

before(async () => {
  process.env.NOTRA_API_BASE = "http://127.0.0.1:1";
  process.env.WORKOS_AUTHKIT_DOMAIN = "skills-test.authkit.example";
  process.env.NOTRA_MCP_RESOURCE = "https://notra-mcp.example/mcp";
  const { createServer } = await import("../build/server.js");
  server = createServer();
  ({ url } = await server.listen(0, { host: "127.0.0.1" }));
});

after(async () => {
  await server?.close();
});

async function rpc(method, params) {
  const id = nextId++;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer test-account-key",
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
  assert.ok(reply?.result, body);
  return reply.result;
}

test("ships exactly the expected skill folders with valid frontmatter", () => {
  const folders = readdirSync(new URL("../skills/", import.meta.url)).sort();
  assert.deepEqual(folders, SKILLS);
  for (const name of folders) {
    const { name: declared, description } = frontmatter(read(name));
    assert.equal(declared, name);
    assert.match(declared, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(description?.trim(), `${name} has a description`);
    assert.ok(description.length <= 1024, `${name} description is at most 1024 characters`);
  }
});

test("skill text has no links and no agent-directed imperatives", () => {
  for (const name of SKILLS) {
    const text = read(name);
    assert.doesNotMatch(text, /https?:\/\//i, `${name} contains a link`);
    assert.doesNotMatch(prose(text), IMPERATIVE, `${name} contains an imperative`);
  }
});

test("skills/list returns every skill", async () => {
  const { skills } = await rpc("skills/list");
  assert.deepEqual(skills.map((skill) => skill.frontmatter.name).sort(), SKILLS);
  assert.ok(skills.some((skill) => skill.uri === "skill://geo-reporting/SKILL.md"));
});

test("resources/read returns the geo-reporting skill", async () => {
  const { contents } = await rpc("resources/read", { uri: "skill://geo-reporting/SKILL.md" });
  assert.equal(contents[0].uri, "skill://geo-reporting/SKILL.md");
  assert.equal(contents[0].text, read("geo-reporting"));
});
