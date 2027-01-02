import type { McpMiddlewareResult } from "mcp-use";
import { TOOL_RESULT_BYTES } from "../constants/results.js";

function summary(name: string, data: object) {
  const counts = Object.entries(data).flatMap(([key, value]) => {
    if (key === "truncatedLists" && Array.isArray(value)) return [`truncated: ${value.join(", ")}`];
    if (Array.isArray(value)) return [`${key}: ${value.length}`];
    if (typeof value === "boolean") return [`${key}: ${value}`];
    if (typeof value === "string" && (key === "status" || key === "unavailable")) return [`${key}: ${value}`];
    return [];
  });
  if ("totalCount" in data && typeof data.totalCount === "number") counts.push(`total: ${data.totalCount}`);
  if ("nextCursor" in data && data.nextCursor) counts.push("more available");
  return `${name}: ${counts.join(", ") || "completed"}. See structuredContent.`;
}

function fits(result: McpMiddlewareResult<"tools/call">) {
  return Buffer.byteLength(JSON.stringify(result)) <= TOOL_RESULT_BYTES;
}

export function formatToolResult(
  result: McpMiddlewareResult<"tools/call">,
  name: string,
  shortText: boolean,
  isWrite = false,
): McpMiddlewareResult<"tools/call"> {
  const output =
    shortText && result.structuredContent && typeof result.structuredContent === "object" && !result.isError
      ? { ...result, content: [{ type: "text" as const, text: summary(name, result.structuredContent) }] }
      : result;
  if (fits(output)) return output;
  const data = result.structuredContent as Record<string, unknown> | undefined;
  if (!shortText && !isWrite && !result.isError && data && typeof data === "object") {
    const text = `${summary(name, data)} The result is too large to repeat as text: if you cannot see structuredContent, narrow the call, for example with a smaller limit.`;
    const structuredOnly = { ...result, content: [{ type: "text" as const, text }] };
    if (fits(structuredOnly)) return structuredOnly;
  }

  if (isWrite && !result.isError && result.resultType !== "input_required") {
    const record = (data?.post ?? data?.skill ?? data?.brief ?? data?.job ?? data) as
      Record<string, unknown> | undefined;
    const id =
      record?.id ??
      data?.briefId ??
      data?.runId ??
      data?.jobId ??
      data?.scanId ??
      data?.queuedScanId ??
      data?.reportId ??
      data?.findingId ??
      data?.postId;
    const receipt = {
      completed: true,
      truncated: true,
      message: `${name} succeeded. Result truncated; verify the change instead of retrying.`,
      id: typeof id === "string" && id.length <= 512 ? id : undefined,
      name: typeof record?.name === "string" && record.name.length <= 512 ? record.name : undefined,
    };
    return { content: [{ type: "text", text: JSON.stringify(receipt) }], structuredContent: receipt };
  }

  const narrow =
    name === "query_geo_search_console_analytics"
      ? "row_limit and start_row"
      : name === "list_github_activity"
        ? "limit, search or a shorter date range"
        : name === "get_geo_snapshot"
          ? "limit or days"
          : "a smaller limit, fewer days or more specific filters";
  const status = result.isError ? "Error details truncated" : "Tool completed, but the response was truncated";
  const skip =
    !result.isError && typeof data?.nextCursor === "string"
      ? ` To skip this page, pass cursor ${data.nextCursor}.`
      : "";
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: `${status} (${TOOL_RESULT_BYTES / 1024} KiB cap). For reads, narrow with ${narrow}. For writes, verify the result before retrying.${skip}`,
      },
    ],
  };
}
