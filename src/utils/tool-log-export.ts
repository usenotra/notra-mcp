import type { Server } from "node:http";

const endpoint = "https://api.axiom.co/v1/datasets/ai-logs/ingest?timestamp-field=time";
const maxPending = 1000;
let enqueue: ((event: object) => void) | undefined;

export function writeToolEvent(event: object) {
  console.log(JSON.stringify(event));
  enqueue?.(event);
}

async function send(token: string, events: object[]) {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(events),
      redirect: "error",
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) {
      await response.body?.cancel();
      console.warn("MCP log delivery rejected", response.status, events.length);
      return;
    }
    const result = await response.json();
    if (result?.failed !== 0 || result.ingested !== events.length) {
      console.warn("MCP log batch not fully acknowledged", events.length);
    }
  } catch {
    console.warn("MCP log delivery failed", events.length);
  }
}

export function enableToolLogExport(listener: Server) {
  const token = process.env.AXIOM_TOKEN;
  if (!token || process.env.AXIOM_AI_DATASET !== "ai-logs" || !process.env.UNKEY_GIT_COMMIT_SHA) return;

  let pending: object[] = [];
  let dropped = 0;
  let timer: NodeJS.Timeout | undefined;
  let sending = false;
  let stopping = false;

  const flush = async () => {
    clearTimeout(timer);
    timer = undefined;
    if (sending || !pending.length) return;
    sending = true;
    do {
      const batch = pending;
      pending = [];
      await send(token, batch);
      if (dropped) {
        console.warn("MCP log queue full, stdout only", dropped);
        dropped = 0;
      }
    } while (pending.length);
    sending = false;
  };

  enqueue = (event) => {
    if (pending.length >= maxPending) {
      dropped++;
      return;
    }
    pending.push({ app: "notra-mcp", ...event });
    if (!sending && !timer) timer = setTimeout(flush, stopping ? 0 : 250);
  };

  function stop() {
    if (stopping) return;
    stopping = true;
    listener.close();
    setTimeout(() => listener.closeAllConnections(), 5000).unref();
    void flush();
  }

  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  listener.once("close", () => {
    if (!stopping) {
      process.off("SIGTERM", stop);
      process.off("SIGINT", stop);
    }
    void flush();
  });
}
