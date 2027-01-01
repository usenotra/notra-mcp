import { randomUUID } from "node:crypto";
import { HTTPException } from "hono/http-exception";
import { getRequestBag } from "mcp-use";
import { MCP_BASE_PATH } from "../constants/http.js";
import type { NotraMcpServer } from "../types/server.js";
import { getPendingTools, getToolLog, runInRequestScope } from "./request-scope.js";
import { readMessages } from "./stdio.js";
import { writeToolEvent } from "./tool-log-export.js";

type ApiCause = "api_error" | "timeout" | "cancelled" | "network_error" | "invalid_json";
type Cause = ApiCause | "tool_error" | "rpc_error" | "http_error" | "unhandled" | "stream_error";

export type ToolLog = {
  requestId: string;
  tool: string;
  started: number;
  api?: { requestId?: string; status?: number; cause?: ApiCause };
  unhandled?: boolean;
};

const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const SDK_MAX_BATCH_SIZE = 100;

export function recordApiResponse(response?: Response, cause?: ApiCause) {
  const log = getToolLog();
  if (!log || (log.api?.cause && !cause)) return;
  const id = response?.headers.get("x-request-id");
  log.api = { requestId: id && uuid.test(id) ? id : undefined, status: response?.status, cause };
}

function finish(log: ToolLog, status: number, cause?: Cause) {
  try {
    writeToolEvent({
      event: "mcp.tool.call",
      time: new Date().toISOString(),
      requestId: log.requestId,
      tool: log.tool,
      outcome: cause ? "error" : "success",
      status,
      cause: cause && (log.unhandled ? "unhandled" : (log.api?.cause ?? cause)),
      apiStatus: log.api?.status,
      apiRequestId: log.api?.requestId,
      durationMs: Math.round(performance.now() - log.started),
      release: process.env.UNKEY_GIT_COMMIT_SHA?.match(/^[a-f0-9]{7,40}$/i)?.[0] ?? "local",
    });
  } catch {}
}

async function observeReply(log: ToolLog, response: Response, signal: AbortSignal) {
  if (!response.ok) return finish(log, response.status, "http_error");
  let cause: Cause | undefined = "stream_error";
  try {
    for await (const reply of readMessages(response.clone(), signal)) {
      if (reply.method) continue;
      cause = reply.error ? "rpc_error" : reply.result?.isError ? "tool_error" : undefined;
      break;
    }
  } catch {}
  finish(log, response.status, cause);
}

async function finishUndispatched(pending: ToolLog[], response: Response, signal: AbortSignal) {
  let cause: Cause = "http_error";
  if (response.ok) {
    try {
      await response.clone().body?.pipeTo(new WritableStream(), { signal });
      cause = "rpc_error";
    } catch {
      cause = "stream_error";
    }
  }
  for (const log of pending.splice(0)) finish(log, response.status, cause);
}

export function instrumentToolCalls(server: NotraMcpServer, tools: ReadonlyMap<string, unknown>) {
  function start(name: unknown): ToolLog {
    const tool = typeof name === "string" && tools.has(name) ? name : "unknown";
    const pending = getPendingTools();
    const index = pending?.findIndex((log) => log.tool === tool) ?? -1;
    if (pending && index >= 0) return pending.splice(index, 1)[0];
    return { tool, requestId: randomUUID(), started: performance.now() };
  }

  server.app.onError((error, c) => {
    if (error instanceof HTTPException) return error.getResponse();
    const log = getToolLog();
    if (log) log.unhandled = true;
    else console.error("Unhandled MCP HTTP error");
    return c.text("Internal Server Error", 500);
  });

  for (const path of [MCP_BASE_PATH, `${MCP_BASE_PATH}/:organization`] as const) {
    server.use(path, async (c, next) => {
      if (getToolLog() || getPendingTools()) return next();
      type Message = { method?: unknown; params?: { name?: unknown } };
      const body = getRequestBag(c.req.raw).parsedBody as Message | Message[] | undefined;
      if (Array.isArray(body)) {
        if (body.length > SDK_MAX_BATCH_SIZE) return next();
        const pendingTools = body
          .filter((item) => item?.method === "tools/call")
          .map((item) => start(item.params?.name));
        if (!pendingTools.length) return next();
        await runInRequestScope({ pendingTools }, next);
        if (pendingTools.length) void finishUndispatched(pendingTools, c.res, c.req.raw.signal);
        return;
      }
      if (body?.method !== "tools/call") return next();
      const toolLog = start(body.params?.name);
      await runInRequestScope({ toolLog }, next);
      c.header("X-Request-Id", toolLog.requestId);
      void observeReply(toolLog, c.res, c.req.raw.signal);
    });
  }

  server.use("mcp:tools/call", async (ctx, next) => {
    const parent = getToolLog();
    const toolLog = parent ?? start(ctx.params.name);
    try {
      const result = await (parent ? next() : runInRequestScope({ toolLog }, next));
      if (!parent) finish(toolLog, 200, result.isError ? "tool_error" : undefined);
      return result;
    } catch (error) {
      toolLog.unhandled = true;
      if (!parent) finish(toolLog, 200, "unhandled");
      throw error;
    }
  });
}
