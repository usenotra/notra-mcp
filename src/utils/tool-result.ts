import type { McpMiddlewareResult } from "mcp-use";
import { TOOL_RESULT_BYTES } from "../constants/results.js";

function summary(name: string, data: object) {
  const counts = Object.entries(data).flatMap(([key, value]) => {
    if (Array.isArray(value)) return [`${key}: ${value.length}`];
    if (typeof value === "boolean") return [`${key}: ${value}`];
    if (typeof value === "string" && (key === "status" || key === "unavailable")) return [`${key}: ${value}`];
    return [];
  });
  if ("totalCount" in data && typeof data.totalCount === "number") counts.push(`total: ${data.totalCount}`);
  if ("nextCursor" in data && data.nextCursor) counts.push("more available");
  return `${name}: ${counts.join(", ") || "completed"}. See structuredContent.`;
}

function narrowHint(name: string) {
  if (name === "query_geo_search_console_analytics") return "row_limit and start_row";
  if (name === "list_github_activity") return "limit, search or a shorter date range";
  if (name === "get_geo_snapshot") return "limit or days";
  return "a smaller limit, fewer days or more specific filters";
}

function withText(result: McpMiddlewareResult<"tools/call">, text: string): McpMiddlewareResult<"tools/call"> {
  return { ...result, content: [{ type: "text" as const, text }] };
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
  const structured =
    result.structuredContent && typeof result.structuredContent === "object" && !result.isError
      ? result.structuredContent
      : undefined;
  const output = shortText && structured ? withText(result, summary(name, structured)) : result;
  if (fits(output)) return output;

  if (structured && !shortText && !isWrite) {
    const short = withText(
      result,
      `${summary(name, structured)} The JSON text was left out to fit the ${TOOL_RESULT_BYTES / 1024} KiB cap; if you can't read structuredContent, narrow with ${narrowHint(name)}.`,
    );
    if (fits(short)) return short;
  }

  if (isWrite && !result.isError && result.resultType !== "input_required") {
    const data = result.structuredContent as Record<string, unknown> | undefined;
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

  const narrow = narrowHint(name);
  const status = result.isError ? "Error details truncated" : "Tool completed, but the response was truncated";
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: `${status} (${TOOL_RESULT_BYTES / 1024} KiB cap). For reads, narrow with ${narrow}. For writes, verify the result before retrying.`,
      },
    ],
  };
}
