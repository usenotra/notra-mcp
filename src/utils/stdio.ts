import { createInterface } from "node:readline";
import { MCP_STDIO_URL } from "../constants/http.js";
import type { NotraMcpServer } from "../types/server.js";

type JsonRpcMessage = {
  id?: string | number | null;
  method?: string;
  params?: {
    requestId?: string | number;
    _meta?: Record<string, unknown>;
    name?: unknown;
    uri?: unknown;
    taskId?: unknown;
  };
  result?: { protocolVersion?: unknown; isError?: boolean };
  error?: unknown;
  error_description?: unknown;
};

function refusalMessage(reply: JsonRpcMessage | undefined, status: number): string {
  if (typeof reply?.error_description === "string") return reply.error_description;
  const error = reply?.error as { message?: unknown } | undefined;
  if (typeof error?.message === "string") return error.message;
  return `Request failed with HTTP ${status}`;
}

function protocolHeaders(message: JsonRpcMessage, negotiated?: string): Record<string, string> {
  const version = message.params?._meta?.["io.modelcontextprotocol/protocolVersion"];
  if (typeof version !== "string" || typeof message.method !== "string" || message.id == null) {
    return negotiated ? { "MCP-Protocol-Version": negotiated } : {};
  }
  const headers: Record<string, string> = { "MCP-Protocol-Version": version, "MCP-Method": message.method };
  const { method, params } = message;
  const name =
    method === "resources/read"
      ? params?.uri
      : method === "tools/call" ||
          method === "prompts/get" ||
          (method.startsWith("events/") && method !== "events/list")
        ? params?.name
        : ["tasks/get", "tasks/update", "tasks/cancel"].includes(method)
          ? params?.taskId
          : undefined;
  if (typeof name === "string") {
    const encode =
      !name ||
      name.trim() !== name ||
      /[^\t\x20-\x7e]/.test(name) ||
      (name.startsWith("=?base64?") && name.endsWith("?="));
    headers["MCP-Name"] = encode ? `=?base64?${Buffer.from(name).toString("base64")}?=` : name;
  }
  return headers;
}

export async function* readMessages(response: Response, signal: AbortSignal): AsyncGenerator<JsonRpcMessage> {
  if (response.body && response.headers.get("content-type")?.includes("text/event-stream")) {
    let buffer = "";
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream(), { signal })) {
      buffer += chunk;
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? "";
      for (const event of events) {
        const data = event
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5))
          .join("\n");
        if (data.trim()) yield JSON.parse(data) as JsonRpcMessage;
      }
    }
    return;
  }
  const body = await response.text();
  if (!body.trim()) {
    return;
  }
  const parsed = JSON.parse(body) as JsonRpcMessage | JsonRpcMessage[];
  yield* [parsed].flat();
}

export function serveStdio(server: NotraMcpServer, headers: Record<string, string>): void {
  const inFlight = new Map<string | number, AbortController>();
  let protocolVersion: string | undefined;

  const write = (message: unknown) => {
    process.stdout.write(`${JSON.stringify(message)}\n`);
  };

  const forward = async (line: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      write({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: invalid JSON" } });
      return;
    }
    if (typeof parsed !== "object" || parsed === null) {
      write({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } });
      return;
    }
    const message = parsed as JsonRpcMessage;

    if (message.method === "notifications/cancelled" && message.params?.requestId !== undefined) {
      inFlight.get(message.params.requestId)?.abort();
      return;
    }

    const id = message.id ?? undefined;
    const controller = new AbortController();
    if (id !== undefined) inFlight.set(id, controller);
    try {
      const response = await server.fetch(
        new Request(MCP_STDIO_URL, {
          method: "POST",
          headers: {
            ...headers,
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            ...protocolHeaders(message, protocolVersion),
          },
          body: line,
          signal: controller.signal,
        }),
      );
      if (!response.ok) {
        const replies: JsonRpcMessage[] = [];
        try {
          for await (const reply of readMessages(response, controller.signal)) replies.push(reply);
        } catch {}
        if (!replies.some((reply) => id !== undefined && reply.id === id)) {
          if (id !== undefined) throw new Error(refusalMessage(replies[0], response.status));
          console.error("MCP stdio notification refused:", refusalMessage(replies[0], response.status));
          return;
        }
        for (const reply of replies) write(reply);
        return;
      }
      for await (const reply of readMessages(response, controller.signal)) {
        if (controller.signal.aborted) return;
        if (message.method === "initialize" && typeof reply.result?.protocolVersion === "string") {
          protocolVersion = reply.result.protocolVersion;
        }
        write(reply);
      }
    } catch (error) {
      if (id !== undefined && !controller.signal.aborted) {
        write({
          jsonrpc: "2.0",
          id,
          error: { code: -32603, message: error instanceof Error ? error.message : "Internal error" },
        });
      }
    } finally {
      if (id !== undefined && inFlight.get(id) === controller) inFlight.delete(id);
    }
  };

  // Let Node drain pending replies and stdout on EOF. Forcing exit truncates large tool lists.
  createInterface({ input: process.stdin, crlfDelay: Infinity }).on("line", (line) => {
    if (!line.trim()) return;
    forward(line).catch((error: unknown) => {
      console.error("MCP stdio error:", error);
    });
  });
}
