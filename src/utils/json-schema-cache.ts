import type { StandardSchemaWithJSON } from "mcp-use";
import type { ConvertedJsonSchemas, JsonSchemaConverter, JsonSchemaOptions } from "../types/json-schema.js";
import { deepFreeze } from "./deep-freeze.js";

const wrappers = new WeakMap<object, StandardSchemaWithJSON>();
const conversions = new WeakMap<object, Map<string, Record<string, unknown>>>();

// zod emits a ~130-token leap-year regex next to `format: "date"` (and similar
// for date-time). The format already tells the model the shape and zod still
// validates, so the regex only costs context. Patterns on other formats stay.
const SELF_DESCRIBING_FORMATS = new Set(["date", "date-time"]);

function stripFormatPatterns(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripFormatPatterns);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  const record = node as Record<string, unknown>;
  for (const [key, value] of Object.entries(record)) {
    if (key === "pattern" && SELF_DESCRIBING_FORMATS.has(record.format as string)) continue;
    out[key] = stripFormatPatterns(value);
  }
  return out;
}

/**
 * The SDK converts a tool's zod schema to JSON Schema on every registration and
 * every `tools/list`, and HTTP builds a server per request. Tool schemas are
 * module-level constants, so each one gets a single process-wide wrapper whose
 * conversion result is memoized. The original schema is never modified — the
 * wrapper delegates validation to it and only intercepts `jsonSchema`. The
 * converted result is frozen because every server shares it, and `$schema` is
 * dropped because MCP already defaults tool schemas to draft 2020-12.
 */
export function shareJsonSchema<S extends StandardSchemaWithJSON>(schema: S): S {
  const existing = wrappers.get(schema);
  if (existing) {
    return existing as S;
  }

  const standard = schema["~standard"];
  const converted = new Map<string, Record<string, unknown>>();
  const convert =
    (io: keyof JsonSchemaConverter) =>
    (options?: JsonSchemaOptions): Record<string, unknown> => {
      // zod defaults a missing target to draft 2020-12; normalize so both call
      // shapes share one cache entry (the SDK always asks for 2020-12 anyway).
      const resolved = options ?? { target: "draft-2020-12" };
      const key = `${io}:${resolved.target}`;
      let json = converted.get(key);
      if (!json) {
        const { $schema: _, ...rest } = standard.jsonSchema[io](resolved);
        json = deepFreeze(stripFormatPatterns(rest) as Record<string, unknown>);
        converted.set(key, json);
      }
      return json;
    };

  const wrapped: StandardSchemaWithJSON = {
    "~standard": {
      ...standard,
      validate: (data: unknown) => standard.validate(data),
      jsonSchema: { input: convert("input"), output: convert("output") },
    },
  } as StandardSchemaWithJSON;
  wrappers.set(schema, wrapped);
  conversions.set(wrapped, converted);
  return wrapped as S;
}

export function seedJsonSchemas(schema: unknown, seeds: ConvertedJsonSchemas | undefined): void {
  const converted = typeof schema === "object" && schema !== null ? conversions.get(schema) : undefined;
  if (!converted || !seeds) return;
  for (const [key, json] of Object.entries(seeds)) {
    if (!converted.has(key)) converted.set(key, deepFreeze(json));
  }
}

export function convertedJsonSchemas(schema: unknown): ConvertedJsonSchemas | undefined {
  const converted = typeof schema === "object" && schema !== null ? conversions.get(schema) : undefined;
  return converted?.size ? Object.fromEntries(converted) : undefined;
}
