import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { promisify } from "node:util";

const run = promisify(execFile);
const config = { AXIOM_TOKEN: "fixture", AXIOM_AI_DATASET: "ai-logs", UNKEY_GIT_COMMIT_SHA: "abcdef0" };

function exercise(program, env = config) {
  return run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
        import { createServer } from "node:http";
        import { once } from "node:events";
        import { setTimeout as delay } from "node:timers/promises";
        import { enableToolLogExport, writeToolEvent } from "./build/utils/tool-log-export.js";
        const listener = createServer().listen(0, "127.0.0.1");
        await once(listener, "listening");
        enableToolLogExport(listener);
        const event = { event: "mcp.tool.call", time: new Date().toISOString(), requestId: "first" };
        ${program}
      `,
    ],
    { env, timeout: 7000 },
  );
}

test("SIGTERM flushes the same stdout events asynchronously and waits for the last acknowledgement", async () => {
  const { stdout, stderr } = await exercise(`
    globalThis.fetch = async (url, options) => {
      console.log(JSON.stringify([url, options.redirect, options.headers.Authorization === "Bearer fixture", JSON.parse(options.body)]));
      await delay(50);
      console.log("ack");
      return Response.json({ ingested: 2, failed: 0 });
    };
    writeToolEvent(event);
    writeToolEvent({ ...event, requestId: "second" });
    console.log("returned");
    process.kill(process.pid, "SIGTERM");
  `);
  const [first, second, returned, posted, ack] = stdout.trim().split("\n");
  assert.equal(stderr, "");
  assert.equal(returned, "returned");
  assert.equal(ack, "ack");
  assert.deepEqual(JSON.parse(posted), [
    "https://api.axiom.co/v1/datasets/ai-logs/ingest?timestamp-field=time",
    "error",
    true,
    [first, second].map((line) => ({ app: "notra-mcp", ...JSON.parse(line) })),
  ]);
});

test("a shutdown during delivery drains later events without logging response bodies or exceptions", async () => {
  const { stdout, stderr } = await exercise(`
    let batches = 0;
    globalThis.fetch = async (_, options) => {
      console.log(JSON.parse(options.body)[0].requestId);
      if (++batches === 1) {
        process.kill(process.pid, "SIGINT");
        await delay(30);
        writeToolEvent({ ...event, requestId: "second" });
        return Response.json({ failed: 1, failures: ["canary"] });
      }
      throw new Error("canary");
    };
    writeToolEvent(event);
  `);
  assert.deepEqual(
    stdout
      .trim()
      .split("\n")
      .filter((s) => !s.startsWith("{")),
    ["first", "second"],
  );
  assert.match(stderr, /not fully acknowledged/);
  assert.match(stderr, /delivery failed/);
  assert.doesNotMatch(stderr, /fixture|canary/);
});

test("without explicit hosted configuration there is only stdout", async () => {
  for (const key of Object.keys(config)) {
    const { stdout, stderr } = await exercise(
      `globalThis.fetch = () => console.warn("unexpected"); writeToolEvent(event); listener.close();`,
      { ...config, [key]: "" },
    );
    assert.equal(JSON.parse(stdout).requestId, "first");
    assert.equal(stderr, "");
  }
});
