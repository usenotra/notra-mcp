#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { rm, writeFile } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = path.join(ROOT, "build");
const SCRIPT = fileURLToPath(import.meta.url);
const { SKILLS_SNAPSHOT_FILE, toolSchemasSnapshotFile } = await import("../build/constants/build-snapshots.js");
const VARIANTS = { default: false, outreach: true };
const variant = process.argv.find((arg) => arg.startsWith("--variant="))?.slice("--variant=".length);

if (variant === undefined) {
  for (const outreach of Object.values(VARIANTS)) {
    await rm(path.join(BUILD, toolSchemasSnapshotFile(outreach)), { force: true });
  }

  const { loadSkills } = await import("../build/utils/skills.js");
  const skills = await loadSkills(ROOT);
  await writeFile(path.join(BUILD, SKILLS_SNAPSHOT_FILE), JSON.stringify(skills ?? null));
  console.log(`Wrote ${skills?.skills.length ?? 0} skills to build/${SKILLS_SNAPSHOT_FILE}`);

  if (process.argv.includes("--tool-schemas")) {
    for (const name of Object.keys(VARIANTS)) {
      execFileSync(process.execPath, [SCRIPT, `--variant=${name}`], { stdio: "inherit" });
    }
  }
  process.exit(0);
}

if (!(variant in VARIANTS)) throw new Error(`Unknown variant ${variant}`);
const outreachEnabled = VARIANTS[variant];
const output = toolSchemasSnapshotFile(outreachEnabled);

const api = createHttpServer((req, res) => {
  req.resume();
  res.writeHead(200, { "Content-Type": "application/json" }).end("{}");
}).listen(0, "127.0.0.1");
await once(api, "listening");

Object.assign(process.env, {
  NOTRA_API_BASE: `http://127.0.0.1:${api.address().port}`,
  WORKOS_AUTHKIT_DOMAIN: "snapshot.authkit.example",
  NOTRA_MCP_RESOURCE: "https://notra-mcp.example/mcp",
  NOTRA_MCP_ENABLE_OUTREACH: String(outreachEnabled),
  NOTRA_MCP_TOOLSETS: "",
  MCP_USE_ANONYMIZED_TELEMETRY: "false",
});

const { createServer } = await import("../build/server.js");
const { captureToolSchemas } = await import("../build/utils/tool-schema-snapshot.js");
const server = createServer();
const { url } = await server.listen(0, { host: "127.0.0.1" });

for (const version of ["2025-11-25", "2026-07-28"]) {
  const modern = version >= "2026-07-28";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer snapshot-key",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": version,
      ...(modern ? { "Mcp-Method": "tools/list" } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: modern
        ? {
            _meta: {
              "io.modelcontextprotocol/protocolVersion": version,
              "io.modelcontextprotocol/clientInfo": { name: "build-snapshots", version: "1" },
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          }
        : {},
    }),
  });
  const body = await response.text();
  if (!response.ok || !body.includes('"tools"')) {
    throw new Error(`tools/list on ${version} failed with HTTP ${response.status}: ${body.slice(0, 300)}`);
  }
}

const toolSchemas = captureToolSchemas();
await writeFile(path.join(BUILD, output), JSON.stringify(toolSchemas));
await server.close();
api.close();
console.log(`Wrote ${Object.keys(toolSchemas).length} tool schemas to build/${output}`);
process.exit(0);
