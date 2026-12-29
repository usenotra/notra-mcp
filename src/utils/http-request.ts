import { getRequestBag } from "mcp-use";
import type { AuthContext } from "../types/auth.js";
import { authenticateBearerToken, parseBearerToken } from "./auth.js";
import { getOAuthConfig } from "./oauth-config.js";

export async function requestBearer(request: Request): Promise<AuthContext | undefined> {
  const token = parseBearerToken(request.headers.get("authorization") ?? undefined);
  if (!token) return;
  const verified = getRequestBag(request).authInfo?.extra?.auth as AuthContext | undefined;
  if (verified?.token === token) return verified;
  return authenticateBearerToken(token, getOAuthConfig()).catch(() => undefined);
}

export async function requestMessage(request: Request): Promise<unknown> {
  const { parsedBody } = getRequestBag(request);
  if (parsedBody !== undefined) return parsedBody;
  return request
    .clone()
    .json()
    .catch(() => undefined);
}
