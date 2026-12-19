import type { CallToolResult } from "mcp-use";
import { formatMcpError } from "./mcp-error.js";

type HandledResult = (CallToolResult & { structuredContent: any }) | (CallToolResult & { isError: true });

export async function handleError<T>(fn: () => Promise<T>, forText?: (data: T) => unknown): Promise<HandledResult> {
  try {
    const data = await fn();
    const result = {
      content: [{ type: "text" as const, text: JSON.stringify(forText ? forText(data) : data) }],
    };

    if (typeof data === "object" && data !== null && !Array.isArray(data)) {
      return { ...result, structuredContent: data as Record<string, unknown> };
    }

    return { ...result, structuredContent: undefined };
  } catch (error) {
    const message = formatMcpError(error);
    return {
      isError: true as const,
      content: [{ type: "text" as const, text: message }],
    };
  }
}

export async function handleViewResult<T>(
  fn: () => Promise<{ data: T; viewMeta: Record<string, unknown> }>,
): Promise<HandledResult> {
  let viewMeta: Record<string, unknown> | undefined;
  const result = await handleError(async () => {
    const output = await fn();
    viewMeta = output.viewMeta;
    return output.data;
  });
  return viewMeta && !result.isError ? { ...result, _meta: viewMeta } : result;
}
