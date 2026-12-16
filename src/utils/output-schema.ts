import * as z from "zod";
import type { JSONSchema } from "zod/v4/core";
import { API_RESPONSE_SCHEMAS, type ApiOperationId } from "../schemas/api-responses.js";

const cache = new Map<string, z.ZodType>();

const compactSchemas = new WeakMap<object, JSONSchema.BaseSchema>();

export function compactOutputSchema(schema: Record<string, unknown>) {
  const cached = compactSchemas.get(schema);
  if (cached) return cached;
  const json = JSON.stringify(schema, (key, value) =>
    key === "description" && typeof value === "string" ? undefined : value,
  );
  const shape: JSONSchema.BaseSchema = JSON.parse(json);
  const compact: JSONSchema.BaseSchema =
    json.length <= 1024
      ? shape
      : {
          type: "object",
          required: shape.required,
          properties: Object.fromEntries(
            Object.entries(shape.properties ?? {}).map(([name, field]) => [
              name,
              typeof field === "object" ? { type: field.type, enum: field.enum } : field,
            ]),
          ),
        };
  compactSchemas.set(schema, compact);
  return compact;
}

function memoize(key: string, build: () => z.ZodType): z.ZodType {
  let schema = cache.get(key);
  if (!schema) {
    schema = build();
    cache.set(key, schema);
  }
  return schema;
}

export function apiOutputSchema(operationId: ApiOperationId): z.ZodType {
  return memoize(operationId, () => z.fromJSONSchema(API_RESPONSE_SCHEMAS[operationId]));
}

export function apiObjectOutputSchema(operationId: ApiOperationId) {
  const schema = apiOutputSchema(operationId);
  if (!(schema instanceof z.ZodObject)) throw new Error(`Expected an object response for ${operationId}`);
  return schema;
}

function apiResponseProperty(operationId: ApiOperationId, ...path: string[]): JSONSchema.BaseSchema {
  let schema: JSONSchema.BaseSchema = API_RESPONSE_SCHEMAS[operationId];
  for (const property of path) {
    const next = schema.properties?.[property];
    if (!next || typeof next !== "object") {
      throw new Error(`Response of ${operationId} has no "${path.join(".")}" property in the OpenAPI spec`);
    }
    schema = next;
  }
  return schema;
}

export function apiResponseDescription(operationId: ApiOperationId, ...path: string[]): string {
  const { description } = apiResponseProperty(operationId, ...path);
  if (!description) throw new Error(`Response of ${operationId} has no description for "${path.join(".")}"`);
  return description;
}

export function apiResponsePropertySchema(operationId: ApiOperationId, ...path: string[]): z.ZodType {
  return memoize(`${operationId}.${path.join(".")}`, () => z.fromJSONSchema(apiResponseProperty(operationId, ...path)));
}
