import assert from "node:assert/strict";
import { test } from "node:test";
import { OAUTH_PERMISSION_RESOURCES } from "../build/constants/oauth.js";
import { extractScopes } from "../build/utils/auth.js";

// usenotra/notra packages/utils/src/api-scopes.ts API_SCOPE_RESOURCES: the
// resources a consent screen can grant. A resource missing here is dropped
// from every OAuth token, so its tools fail with 403 even when the user
// granted it.
const API_SCOPE_RESOURCES = [
  "notifications",
  "webhooks",
  "events",
  "posts",
  "brand-identities",
  "integrations",
  "autopilot",
  "schedules",
  "event-triggers",
  "chats",
  "skills",
  "sites",
  "members",
  "alerts",
  "feedback",
  "projects",
  "geo-settings",
  "prompts",
  "competitors",
  "scans",
  "visibility",
  "shelf",
  "briefs",
  "whats-next",
  "agent-readiness",
  "search-engines",
  "keywords",
  "traffic",
];

const workspaceClaim = { "urn:notra:workspace": "org_1" };

test("OAuth consent maps every resource the API can grant", () => {
  assert.deepEqual([...OAUTH_PERMISSION_RESOURCES].sort(), [...API_SCOPE_RESOURCES].sort());
});

test("per-resource consent grants read, and write only when chosen", () => {
  for (const resource of [
    "members",
    "alerts",
    "search-engines",
    "sites",
    "webhooks",
    "chats",
    "shelf",
    "whats-next",
    "keywords",
  ]) {
    const permission = `urn:notra:permission:${resource}`;
    assert.deepEqual(extractScopes({ ...workspaceClaim, [permission]: "read" }), [`${resource}.read`]);
    assert.deepEqual(extractScopes({ ...workspaceClaim, [permission]: "write" }), [
      `${resource}.read`,
      `${resource}.write`,
    ]);
    assert.deepEqual(extractScopes({ ...workspaceClaim, [permission]: "none" }), []);
  }
});

test("an access level grants the new resources too", () => {
  const read = extractScopes({ ...workspaceClaim, "urn:notra:access": "read" });
  for (const scope of ["keywords.read", "shelf.read", "whats-next.read", "webhooks.read", "chats.read", "sites.read"]) {
    assert.ok(read.includes(scope), scope);
  }
  assert.ok(!read.some((scope) => scope.endsWith(".write")));
  const full = extractScopes({ ...workspaceClaim, "urn:notra:access": "full" });
  assert.ok(full.includes("webhooks.write") && full.includes("keywords.write"));
});
