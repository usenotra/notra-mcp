import type { StandardSchemaWithJSON } from "mcp-use";

export type JsonSchemaConverter = StandardSchemaWithJSON["~standard"]["jsonSchema"];
export type JsonSchemaOptions = Parameters<JsonSchemaConverter["input"]>[0];
export type ConvertedJsonSchemas = Record<string, Record<string, unknown>>;
export type ToolSchemaSnapshot = Record<string, { input?: ConvertedJsonSchemas; output?: ConvertedJsonSchemas }>;
export type ToolSchemas = { name: string; inputSchema?: unknown; outputSchema?: unknown };
