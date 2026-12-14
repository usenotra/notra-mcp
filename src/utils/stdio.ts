import { createInterface } from "node:readline";
import { MCP_STDIO_URL } from "../constants/http.js";
import type { NotraMcpServer } from "../types/server.js";

type JsonRpcMessage = {
  id?: string | number | null;
  method?: string;
  params?: { requestId?: string | number };
  result?: { protocolVersion?: unknown };
  error?: unknown;
  error_description?: unknown;
};

/** Names why the HTTP handler refused a request, from a JSON-RPC error or an OAuth challenge body. */
function refusalMessage(reply: JsonRpcMessage | undefined, status: number): string {
  if (typeof reply?.error_description === "string") return reply.error_description;
  const error = reply?.error as { message?: unknown } | undefined;
  if (typeof error?.message === "string") return error.message;
  return `Request failed with HTTP ${status}`;
}

async function readMessages(response: Response): Promise<JsonRpcMessage[]> {
  const body = await response.text();
  if (!body.trim()) {
    return [];
  }
  if (response.headers.get("content-type")?.includes("text/event-stream")) {
    return body
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => JSON.parse(line.slice(5)) as JsonRpcMessage);
  }
  const parsed = JSON.parse(body) as JsonRpcMessage | JsonRpcMessage[];
  return [parsed].flat();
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
            ...(protocolVersion ? { "MCP-Protocol-Version": protocolVersion } : {}),
          },
          body: line,
          signal: controller.signal,
        }),
      );
      const replies = response.ok ? await readMessages(response) : await readMessages(response).catch(() => []);
      // A refusal without this request's ID (an auth challenge, id: null) would leave the client waiting.
      if (!response.ok && !replies.some((reply) => id !== undefined && reply.id === id)) {
        if (id !== undefined) throw new Error(refusalMessage(replies[0], response.status));
        console.error("MCP stdio notification refused:", refusalMessage(replies[0], response.status));
        return;
      }
      for (const reply of replies) {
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
