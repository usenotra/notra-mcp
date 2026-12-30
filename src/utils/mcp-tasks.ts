import { ProtocolError, type AuthInfo, type ServerContext } from "@modelcontextprotocol/server";
import type { ServerExtension } from "mcp-use";
import * as z from "zod";
import { NotraClient } from "../notra-client.js";
import type { AuthContext } from "../types/auth.js";
import { NotraApiError } from "./api-error.js";
import { InvalidWorkspaceSelectionError } from "./organization.js";
import { getRequestAuth, getRequestToolsets, runInRequestScope } from "./request-scope.js";
import { formatToolResult } from "./tool-result.js";

const extension = "io.modelcontextprotocol/tasks";
const day = 86_400_000;
const jobId = z.string().regex(/^(brand_)?job_[a-f0-9]{32}$/);
const scanHandle =
  /^scan\.([a-zA-Z0-9_-]{1,100})\.([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/;
const params = z.object({ taskId: z.union([jobId, z.string().regex(scanHandle)]) });
const jobSchema = z.object({
  id: jobId,
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  status: z.enum(["queued", "running", "start_unconfirmed", "completed", "failed", "skipped"]),
  step: z.string().nullish(),
});

function optedIn(ctx: ServerContext) {
  const envelope: Record<string, unknown> = ctx.mcpReq.envelope ?? {};
  const caps = envelope["io.modelcontextprotocol/clientCapabilities"] as
    { extensions?: Record<string, unknown> } | undefined;
  const capability = caps?.extensions?.[extension];
  return (
    envelope["io.modelcontextprotocol/protocolVersion"] === "2026-07-28" &&
    capability !== null &&
    typeof capability === "object" &&
    !Array.isArray(capability)
  );
}

type Task = {
  taskId: string;
  status: "working" | "completed";
  statusMessage: string;
  createdAt: string;
  lastUpdatedAt: string;
  ttlMs: number | null;
  pollIntervalMs?: number;
  result?: ReturnType<typeof formatToolResult>;
};

function describeJob(job: z.infer<typeof jobSchema>): Task {
  const working = ["queued", "running", "start_unconfirmed"].includes(job.status);
  return {
    taskId: job.id,
    status: working ? "working" : "completed",
    statusMessage: job.step && working ? job.step : job.status,
    createdAt: job.createdAt,
    lastUpdatedAt: job.updatedAt,
    ttlMs: job.id.startsWith("brand_") ? day : 7 * day,
    ...(working && { pollIntervalMs: 10_000 }),
  };
}

function unknownTask() {
  return new ProtocolError(-32602, "Unknown or expired task");
}

const receipt = z.object({ job: jobSchema });
const scanReceipt = z.object({ scanId: z.string(), statusUrl: z.string() });

function taskFor(name: unknown, data: unknown) {
  if (name === "generate_post" || name === "generate_brand_identity") {
    const parsed = receipt.safeParse(data);
    if (!parsed.success) return;
    const { job } = parsed.data;
    if (job.id.startsWith("brand_") !== (name === "generate_brand_identity")) return;
    if (describeJob(job).status === "working") return job.id;
  }
  if (name === "create_geo_scan" || name === "rescan_geo_prompt") {
    const parsed = scanReceipt.safeParse(data);
    if (!parsed.success) return;
    // Both scan tools return the canonical relative status URL. Use the
    // project and scan IDs only, never issue requests to a supplied URL.
    const { statusUrl, scanId: id } = parsed.data;
    const project = /^\/v1\/projects\/([a-zA-Z0-9_-]{1,100})\/geo\/scans\/([^/]+)$/.exec(statusUrl);
    if (!project || project[2] !== id) return;
    const handle = `scan.${project[1]}.${id}`;
    if (scanHandle.test(handle)) return handle;
  }
}

async function readJob(client: NotraClient, id: string, ack: boolean): Promise<Task> {
  const response = id.startsWith("brand_")
    ? await client.getBrandIdentityGenerationStatus(id)
    : await client.getPostGenerationStatus(id);
  const job = jobSchema.parse(response.job);
  if (job.id !== id) throw unknownTask();
  const task = describeJob(job);
  if (ack || task.status === "working") return task;
  // The post status endpoint returns events instead of the organization
  // declared by generate_post. Restore the tool's original output shape.
  const organization =
    "organization" in response ? response.organization : (await client.getWorkspaceContext()).currentWorkspace;
  if (organization.id !== response.job.organizationId) throw unknownTask();
  const data = { organization, job: response.job };
  const result = formatToolResult(
    {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: data,
      ...(job.status === "failed" && { isError: true }),
    },
    id.startsWith("brand_") ? "generate_brand_identity" : "generate_post",
    false,
    true,
  );
  return { ...task, result };
}

async function readScan(
  client: NotraClient,
  id: string,
  projectId: string,
  scanId: string,
  ack: boolean,
): Promise<Task> {
  const { scan, organization } = await client.getGeoScan(projectId, scanId);
  if (scan.id !== scanId || scan.projectId !== projectId) throw unknownTask();
  const { completedChecks, plannedChecks, mentionCount } = scan.summary;
  const progress = `${completedChecks}${plannedChecks === null ? "" : "/" + plannedChecks} checks, ${mentionCount} mention${mentionCount === 1 ? "" : "s"}`;
  const working = scan.status === "running";
  const task: Task = {
    taskId: id,
    status: working ? "working" : "completed",
    statusMessage: scan.errorMessage ?? progress,
    createdAt: scan.createdAt,
    lastUpdatedAt: scan.finishedAt ?? scan.startedAt,
    ttlMs: null,
    ...(working && { pollIntervalMs: 10_000 }),
  };
  if (ack || working) return task;
  const data = { organization, scanId, statusUrl: `/v1/projects/${projectId}/geo/scans/${scanId}` };
  const result = formatToolResult(
    {
      content: [{ type: "text", text: JSON.stringify({ ...data, scan }) }],
      structuredContent: data,
      ...(scan.status === "failed" && { isError: true }),
    },
    "create_geo_scan",
    false,
    true,
  );
  return { ...task, result };
}

// The API owns durable jobs and checks workspace membership and read permission
// on every lookup. Never retain credentials or run a poll loop in the MCP process.
export function mcpTasks(requestAuth: (info: AuthInfo | undefined, headers?: Headers) => AuthContext): ServerExtension {
  const client = new NotraClient(getRequestAuth);

  async function read(id: string, ctx: ServerContext, mode: "check" | "get" | "ack") {
    if (!optedIn(ctx))
      throw new ProtocolError(-32021, "Tasks capability required", {
        requiredCapabilities: { extensions: { [extension]: {} } },
      });
    const scan = scanHandle.exec(id);
    if (!getRequestToolsets()?.has(scan ? "geo" : "content")) throw unknownTask();
    const auth = requestAuth(ctx.http?.authInfo, ctx.http?.req?.headers);
    // Bound the extra consistency check after a successful write.
    const signal =
      mode === "check" ? AbortSignal.any([ctx.mcpReq.signal, AbortSignal.timeout(3000)]) : ctx.mcpReq.signal;
    return runInRequestScope({ auth, signal }, async () => {
      try {
        return scan
          ? await readScan(client, id, scan[1], scan[2], mode === "ack")
          : await readJob(client, id, mode === "ack");
      } catch (error) {
        if (error instanceof ProtocolError) throw error;
        if (error instanceof InvalidWorkspaceSelectionError) throw unknownTask();
        if (error instanceof NotraApiError && [401, 403, 404].includes(error.status)) throw unknownTask();
        throw new ProtocolError(-32603, "Could not read task status. Retry tasks/get with the same taskId.");
      }
    });
  }

  return {
    id: extension,
    setup(api) {
      // The SDK advertises extensions in legacy initialize responses too.
      // Only server/discover clients can use this revision of Tasks.
      api.use("initialize", async (request, ctx, next) => {
        const result = await next(request, ctx);
        const caps = result.capabilities as { extensions?: Record<string, unknown> } | undefined;
        if (!caps?.extensions) return result;
        const extensions = { ...caps.extensions };
        delete extensions[extension];
        return { ...result, capabilities: { ...caps, extensions } };
      });
      api.use("tools/call", async (request, ctx, next) => {
        const result = await next(request, ctx);
        if (!optedIn(ctx) || result.isError) return result;
        const id = taskFor(request.params?.name, result.structuredContent);
        if (!id) return result;
        // A write-only credential or an unconfirmed start must still get
        // the original receipt. Never retry the write to establish a task.
        try {
          const current = await read(id, ctx, "check");
          if (current.status === "working") return { resultType: "task", ...current };
          return current.result ?? result;
        } catch {
          return result;
        }
      });
      api.setRequestHandler("tasks/get", { params }, async ({ taskId }, ctx) => {
        const task = await read(taskId, ctx, "get");
        // The SDK frames only the outer response. The nested CallToolResult
        // needs its own discriminator for Tasks clients to decode it.
        if (!task.result) return task;
        return { ...task, result: { ...task.result, resultType: "complete" } };
      });
      for (const method of ["tasks/cancel", "tasks/update"]) {
        api.setRequestHandler(method, { params }, async ({ taskId }, ctx) => {
          await read(taskId, ctx, "ack");
          // The SDK lifts inputResponses out of params before schema validation.
          if (method === "tasks/update" && !ctx.mcpReq.inputResponses)
            throw new ProtocolError(-32602, "Missing inputResponses");
          // Cancellation is advisory. No task accepts input or can be stopped.
          return {};
        });
      }
    },
  };
}
