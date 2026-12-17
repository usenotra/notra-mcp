import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";

const { waitForSitePublication } = await import("../build/utils/site-publication.js");

const job = (status, extra = {}) => ({
  organization: { id: "workspace-test", slug: "test", name: "Test", logo: null, category: null },
  jobId: "job_1",
  status,
  error: null,
  operation: null,
  branchName: null,
  path: null,
  pullRequestNumber: null,
  pullRequestUrl: null,
  autoMerge: false,
  ...extra,
});

const first = (response) => async () => response;

function reader(...responses) {
  let calls = 0;
  const read = async () => responses[Math.min(calls++, responses.length - 1)];
  return { read, calls: () => calls };
}

test("waits until the job succeeded and returns its pull request", async () => {
  const { read, calls } = reader(job("running"), job("succeeded", { pullRequestNumber: 7 }));
  const result = await waitForSitePublication(first(job("queued")), read, 5, 1);
  assert.equal(result.status, "succeeded");
  assert.equal(result.pullRequestNumber, 7);
  assert.equal(calls(), 2);
});

test("stops at a failed job, a missing one, and without a wait", async () => {
  const failed = reader(job("failed", { error: "GitHub could not create the draft pull request" }));
  assert.equal((await waitForSitePublication(first(job("queued")), failed.read, 5, 1)).error.length > 0, true);
  const none = reader(job(null));
  assert.equal((await waitForSitePublication(first(job(null, { jobId: null })), none.read, 5, 1)).status, null);
  assert.equal(none.calls(), 0);
  const noWait = reader(job("succeeded"));
  assert.equal((await waitForSitePublication(first(job("queued")), noWait.read, 0, 1)).status, "queued");
  assert.equal(noWait.calls(), 0);
});

test("returns the job still running when the wait runs out", async () => {
  const slow = reader(job("running"));
  const started = Date.now();
  const result = await waitForSitePublication(first(job("queued")), slow.read, 0.05, 10);
  assert.equal(result.status, "running");
  assert.ok(Date.now() - started < 500);
});

test("bounds every request by the wait and returns the last job when a read hangs", async () => {
  const { SITE_PUBLICATION_MAX_WAIT_SECONDS, SITE_PUBLICATION_READ_GRACE_MS } =
    await import("../build/constants/site.js");
  const { mock } = await import("node:test");
  mock.timers.enable({ apis: ["Date", "setTimeout"] });
  try {
    const timeouts = [];
    const start = async (timeoutMs) => {
      timeouts.push(timeoutMs);
      return job("queued");
    };
    const read = (timeoutMs) => {
      timeouts.push(timeoutMs);
      // A hung API read: only its timeout ends it.
      return new Promise((_, reject) => setTimeout(() => reject(new Error("timed out")), timeoutMs));
    };
    const started = Date.now();
    let elapsed;
    const waiting = waitForSitePublication(start, read, 45, 1_000).finally(() => (elapsed = Date.now() - started));
    for (let tick = 0; tick < 120 && elapsed === undefined; tick++) {
      await new Promise((resolve) => setImmediate(resolve));
      mock.timers.tick(500);
    }
    const result = await waiting;
    const budget = SITE_PUBLICATION_MAX_WAIT_SECONDS * 1000 + SITE_PUBLICATION_READ_GRACE_MS;
    assert.equal(result.status, "queued");
    assert.ok(elapsed <= budget, `took ${elapsed} ms`);
    assert.ok(timeouts[0] <= budget, `start timeout ${timeouts[0]} ms`);
    assert.ok(timeouts.length > 1);
  } finally {
    mock.timers.reset();
  }
});

test("bounds the first request by the requested wait", async () => {
  const { SITE_PUBLICATION_READ_GRACE_MS } = await import("../build/constants/site.js");
  let startTimeout;
  const start = async (timeoutMs) => {
    startTimeout = timeoutMs;
    return job("queued");
  };
  await waitForSitePublication(start, async () => job("queued"), 0, 1);
  assert.ok(startTimeout <= SITE_PUBLICATION_READ_GRACE_MS, `start timeout ${startTimeout} ms`);
});

test("still reports an API error from a read that ends before the cutoff", async () => {
  const read = async () => {
    throw new Error("HTTP 500");
  };
  await assert.rejects(waitForSitePublication(first(job("queued")), read, 5, 1), { message: "HTTP 500" });
});

test("publish_post_to_site queues once, then follows the job to its pull request", async () => {
  const calls = [];
  let reads = 0;
  const api = createServer((req, res) => {
    if (req.method === "GET" && req.url === "/v1/me/workspaces") return res.writeHead(200).end("{}");
    calls.push(`${req.method} ${req.url}`);
    res.setHeader("content-type", "application/json");
    if (req.method === "POST" && req.url === "/v1/sites/site_1/publications") {
      res.statusCode = 202;
      return res.end(JSON.stringify(job("queued")));
    }
    if (req.method === "GET" && req.url === "/v1/sites/site_1/publications/post_1") {
      reads += 1;
      return res.end(
        JSON.stringify(
          reads < 2
            ? job("running")
            : job("succeeded", {
                operation: "created",
                branchName: "notra/blog-post-launch",
                path: "blog/launch.md",
                pullRequestNumber: 1,
                pullRequestUrl: "https://github.com/acme/blog/pull/1",
              }),
        ),
      );
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "not found" }));
  });
  await new Promise((resolve) => api.listen(0, "127.0.0.1", resolve));
  const child = spawn(process.execPath, ["build/index.js"], {
    env: {
      ...process.env,
      NOTRA_API_KEY: "synthetic",
      NOTRA_MCP_TOOLSETS: "",
      NOTRA_API_BASE: `http://127.0.0.1:${api.address().port}`,
      MCP_USE_ANONYMIZED_TELEMETRY: "false",
    },
    stdio: ["pipe", "pipe", "inherit"],
  });
  try {
    let buffer = "";
    const waiters = new Map();
    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      for (let index; (index = buffer.indexOf("\n")) >= 0;) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 1);
        if (line.trim()) {
          const message = JSON.parse(line);
          waiters.get(message.id)?.(message);
        }
      }
    });
    let id = 0;
    const rpc = (method, params) =>
      new Promise((resolve) => {
        const n = ++id;
        waiters.set(n, resolve);
        child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n");
      });
    await rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    const tools = (await rpc("tools/list", {})).result.tools;
    assert.ok(tools.some((tool) => tool.name === "get_site_publication"));
    const reply = await rpc("tools/call", {
      name: "publish_post_to_site",
      arguments: { siteId: "site_1", postId: "post_1", waitSeconds: 10 },
    });
    assert.equal(reply.result.isError, undefined, JSON.stringify(reply.result));
    assert.equal(reply.result.structuredContent.status, "succeeded");
    assert.equal(reply.result.structuredContent.pullRequestNumber, 1);
    assert.deepEqual(calls.slice(0, 1), ["POST /v1/sites/site_1/publications"]);
    assert.equal(calls.filter((call) => call.startsWith("POST")).length, 1);
  } finally {
    child.kill();
    api.close();
  }
});
