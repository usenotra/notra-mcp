import { createHmac } from "node:crypto";
import { ORGANIZATION_SCOPE_CACHE_MAX_ENTRIES, ORGANIZATION_SCOPE_CACHE_TTL_MS } from "../constants/organization.js";
import { USAGE_LOOKUP_MAX_PENDING, USAGE_LOOKUP_RETRY_MS, USAGE_LOOKUP_TIMEOUT_MS } from "../constants/usage.js";
import { NotraClient } from "../notra-client.js";
import type { AuthContext } from "../types/auth.js";
import type { WorkspaceCacheEntry } from "../types/usage.js";
import { isWorkspaceSelectionRequired, selectRequestOrganization } from "./organization.js";
import { getOrganizationScope } from "./request-scope.js";

const workspaces = new Map<string, WorkspaceCacheEntry>();
let pending = 0;

async function lookup(auth: AuthContext): Promise<string | undefined> {
  const context = await new NotraClient(auth).getWorkspaceContext(false, false, USAGE_LOOKUP_TIMEOUT_MS);
  if (context.authentication.type !== auth.kind || isWorkspaceSelectionRequired(context, auth)) return;
  const { id, slug } = context.currentWorkspace;
  if (auth.kind === "apiKey" && auth.organizationId && auth.organizationId !== id && auth.organizationId !== slug) {
    return;
  }
  if (
    context.workspaces.some((workspace) => workspace.isCurrent && workspace.status === "active" && workspace.id === id)
  ) {
    return id;
  }
}

function workspaceId(auth: AuthContext, secret: string) {
  if (auth.kind === "oauth" && auth.organizationSource === "local") return auth.organizationId;

  const key = createHmac("sha256", secret)
    .update(JSON.stringify([auth.kind, auth.token, auth.organizationId]))
    .digest("hex");
  const now = Date.now();
  const cached = workspaces.get(key);
  if (cached && cached.expires > now) return cached.id;
  if (pending >= USAGE_LOOKUP_MAX_PENDING) return;

  pending++;
  const entry: WorkspaceCacheEntry = {
    expires: now + ORGANIZATION_SCOPE_CACHE_TTL_MS,
    id: lookup(auth)
      .catch(() => undefined)
      .then((id) => {
        pending--;
        entry.id = id;
        if (!id) entry.expires = now + USAGE_LOOKUP_RETRY_MS;
        return id;
      }),
  };
  workspaces.delete(key);
  workspaces.set(key, entry);
  if (workspaces.size > ORGANIZATION_SCOPE_CACHE_MAX_ENTRIES) workspaces.delete(workspaces.keys().next().value!);
  return entry.id;
}

export async function workspaceSessionId(
  auth: AuthContext,
  headers: Headers | undefined,
  session: string,
  secret: string,
) {
  const caller =
    auth.kind === "apiKey"
      ? { ...auth, organizationId: selectRequestOrganization(getOrganizationScope(), headers ?? new Headers()) }
      : auth;
  const workspace = await workspaceId(caller, secret);
  if (typeof workspace !== "string" || !/^[A-Za-z0-9_-]{1,60}$/.test(workspace)) return session;
  let identity = "oauth";
  if (caller.kind === "apiKey") {
    const digest = createHmac("sha256", secret)
      .update(JSON.stringify([workspace, caller.token]))
      .digest("base64url");
    identity = `key-${digest.slice(0, 22)}`;
  }
  return `ws:${workspace}:${identity}:${session}`;
}
