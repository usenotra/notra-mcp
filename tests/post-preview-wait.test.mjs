import assert from "node:assert/strict";
import { test } from "node:test";

const { waitForPostPreview } = await import("../build/utils/post-preview.js");

const preview = (status, latestLive = false) => ({
  organization: { id: "workspace-test" },
  preview: { status, live: true, latestLive, deleting: false, errorMessage: null },
});

function reader(...responses) {
  let calls = 0;
  const read = async () => responses[Math.min(calls++, responses.length - 1)];
  return { read, calls: () => calls };
}

test("waits until the latest build is live, not just ready", async () => {
  const { read, calls } = reader(preview("building"), preview("ready"), preview("ready", true));
  const result = await waitForPostPreview(read, 5, 1);
  assert.equal(result.preview.latestLive, true);
  assert.equal(calls(), 3);
});

test("stops at a failed build or a missing preview", async () => {
  const failed = reader(preview("building"), preview("failed"));
  assert.equal((await waitForPostPreview(failed.read, 5, 1)).preview.status, "failed");
  const none = reader({ organization: {}, preview: null });
  assert.equal((await waitForPostPreview(none.read, 5, 1)).preview, null);
  assert.equal(none.calls(), 1);
});

test("a wait shorter than the poll interval still reads again at its deadline", async () => {
  const { read, calls } = reader(preview("building"), preview("ready", true));
  const result = await waitForPostPreview(read, 0.05, 3_000);
  assert.equal(result.preview.latestLive, true);
  assert.equal(calls(), 2);
});

test("returns the current state when the wait runs out, and reads once without one", async () => {
  const slow = reader(preview("building"));
  const started = Date.now();
  assert.equal((await waitForPostPreview(slow.read, 0.05, 10)).preview.status, "building");
  assert.ok(Date.now() - started < 500);
  const once = reader(preview("building"));
  await waitForPostPreview(once.read, 0);
  assert.equal(once.calls(), 1);
});

test("caps a longer wait below the MCP proxy timeout", async () => {
  const { POST_PREVIEW_MAX_WAIT_SECONDS } = await import("../build/constants/site.js");
  assert.ok(POST_PREVIEW_MAX_WAIT_SECONDS <= 25);
  const { mock } = await import("node:test");
  mock.timers.enable({ apis: ["Date", "setTimeout"] });
  try {
    let calls = 0;
    const read = async () => {
      calls++;
      return preview("building");
    };
    const waiting = waitForPostPreview(read, 45, 1_000);
    for (let tick = 0; tick < 60 && calls < POST_PREVIEW_MAX_WAIT_SECONDS + 1; tick++) {
      await new Promise((resolve) => setImmediate(resolve));
      mock.timers.tick(1_000);
    }
    const result = await waiting;
    assert.equal(result.preview.status, "building");
    assert.equal(calls, POST_PREVIEW_MAX_WAIT_SECONDS + 1);
  } finally {
    mock.timers.reset();
  }
});

test("cuts off a read still running after the deadline and returns the last state", async () => {
  const { POST_PREVIEW_MAX_WAIT_SECONDS, POST_PREVIEW_READ_GRACE_MS } = await import("../build/constants/site.js");
  const { mock } = await import("node:test");
  mock.timers.enable({ apis: ["Date", "setTimeout"] });
  try {
    let calls = 0;
    const read = (timeoutMs) => {
      calls++;
      if (calls === 1) return Promise.resolve(preview("building"));
      // A hung API read: only its timeout ends it.
      return new Promise((_, reject) => setTimeout(() => reject(new Error("timed out")), timeoutMs));
    };
    const started = Date.now();
    let elapsed;
    const waiting = waitForPostPreview(read, 45, 1_000).finally(() => (elapsed = Date.now() - started));
    for (let tick = 0; tick < 120 && elapsed === undefined; tick++) {
      await new Promise((resolve) => setImmediate(resolve));
      mock.timers.tick(500);
    }
    const result = await waiting;
    assert.equal(result.preview.status, "building");
    assert.ok(elapsed <= POST_PREVIEW_MAX_WAIT_SECONDS * 1000 + POST_PREVIEW_READ_GRACE_MS);
  } finally {
    mock.timers.reset();
  }
});

test("still reports an API error from a read that ends after the deadline", async () => {
  const { POST_PREVIEW_MAX_WAIT_SECONDS } = await import("../build/constants/site.js");
  const { mock } = await import("node:test");
  mock.timers.enable({ apis: ["Date", "setTimeout"] });
  try {
    let calls = 0;
    const read = () => {
      calls++;
      if (calls === 1) return Promise.resolve(preview("building"));
      // Starts just before the deadline and fails with an API error after it.
      return new Promise((_, reject) => setTimeout(() => reject(new Error("HTTP 500")), 2_000));
    };
    let outcome;
    const waiting = waitForPostPreview(read, 45, POST_PREVIEW_MAX_WAIT_SECONDS * 1000 - 500).then(
      () => (outcome = "resolved"),
      (error) => (outcome = error.message),
    );
    for (let tick = 0; tick < 120 && outcome === undefined; tick++) {
      await new Promise((resolve) => setImmediate(resolve));
      mock.timers.tick(500);
    }
    await waiting;
    assert.equal(outcome, "HTTP 500");
  } finally {
    mock.timers.reset();
  }
});

test("cancellation during the polling delay prevents another preview read", async () => {
  const { runInRequestScope } = await import("../build/utils/request-scope.js");
  const controller = new AbortController();
  const { read, calls } = reader(preview("building"), preview("ready", true));
  const pending = runInRequestScope({ signal: controller.signal }, () => waitForPostPreview(read, 5, 500));
  await new Promise((resolve) => setImmediate(resolve));
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(calls(), 1);
});
