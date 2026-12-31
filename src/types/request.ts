import type { AuthContext } from "./auth.js";
import type { Toolset } from "./toolset.js";
import type { ToolLog } from "../utils/tool-log.js";

export interface RequestTimeoutOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface RequestOptions<
  B = Record<string, string | number | boolean | null | undefined>,
> extends RequestTimeoutOptions {
  params?: object;
  body?: B;
  idempotencyKey?: string;
  /** Skip the selected workspace header, for endpoints that work without one. */
  withoutOrganization?: boolean;
}

export type RequestScope = {
  toolLog?: ToolLog;
  pendingTools?: ToolLog[];
  /** The client reads structuredContent, so its results carry no JSON text copy. */
  shortText?: boolean;
  debugRequested?: boolean;
  toolsets?: ReadonlySet<Toolset>;
  isToolVisible?: (name: string) => boolean;
  signal?: AbortSignal;
  auth?: AuthContext;
  organizationScope?: string;
};
