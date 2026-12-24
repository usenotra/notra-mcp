/**
 * Stdio MCP server for the eval: one build of this server over the made-up workspace, answering the way one kind of
 * client reads results. usage: node server.mjs <build directory> <habit> <call log> [tools file]
 *
 * With a tools file, tools/list is answered from it and the build loads on the first call, so a slow start cannot make a
 * client ask the model before it has the tools.
 *
 * text: gets the JSON as text and reads only that. claude-code: recognized, so it gets a one-line text and reads
 * structuredContent, like Codex. cursor: gets the text copy too but reads only structuredContent. both: reads both.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { fakeFetch } from "./fixtures.mjs";

const TOOLS = new Set([
  "list_projects",
  "get_geo_prompt_result_detail",
  "list_geo_prompt_result_summaries",
  "list_github_activity",
  "list_geo_prompts",
  "list_geo_shelf_sources",
  "list_geo_content_gaps",
  "get_post",
  "list_posts",
  "export_geo_citations",
  "list_cited_source_scores",
]);

const [build, habit, log, toolsFile] = process.argv.slice(2);
process.env.NOTRA_API_BASE = "https://api.notra.invalid";
globalThis.fetch = fakeFetch;
let server;
async function getServer() {
  server ??= import(pathToFileURL(`${build}/server.js`).href).then(({ createServer }) =>
    createServer({ withoutSkills: true }),
  );
  return server;
}

async function rpc(method, params) {
  const response = await (
    await getServer()
  ).fetch(
    new Request(`http://localhost/mcp?text=${habit === "claude-code" ? "summary" : "full"}`, {
      method: "POST",
      headers: {
        Authorization: "Bearer eval",
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const text = await response.text();
  const line = text.split("\n").find((row) => row.startsWith("data:"));
  return JSON.parse(line ? line.slice(5) : text);
}

function seenBy(result) {
  const text = result.content.map((part) => part.text ?? "").join("\n");
  const structured = result.structuredContent && JSON.stringify(result.structuredContent);
  if (habit === "text" || !structured) return text;
  return habit === "both" ? `${text}\n${structured}` : structured;
}

async function answer({ method, params }) {
  if (method === "initialize") {
    return {
      result: {
        protocolVersion: params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "notra", version: "eval" },
      },
    };
  }
  if (method === "tools/list") {
    if (toolsFile) return { result: JSON.parse(readFileSync(toolsFile, "utf8")) };
    const { result } = await rpc(method, {});
    const tools = result.tools.filter(({ name }) => TOOLS.has(name));
    return {
      result: { tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) },
    };
  }
  if (method === "tools/call") {
    const { result, error } = await rpc(method, params);
    if (error) return { error };
    const text = seenBy(result);
    const { name, arguments: args } = params;
    const bytes = Buffer.byteLength(JSON.stringify(result));
    appendFileSync(log, `${JSON.stringify({ name, args, bytes, isError: result.isError === true, text })}\n`);
    return { result: { content: [{ type: "text", text }], isError: result.isError === true } };
  }
  return { result: {} };
}

for await (const line of createInterface({ input: process.stdin })) {
  if (!line.trim()) continue;
  const message = JSON.parse(line);
  if (message.id === undefined) continue;
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: message.id, ...(await answer(message)) })}\n`);
}
