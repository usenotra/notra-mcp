import * as z from "zod";
import type { StandardSchemaWithJSON } from "mcp-use";
import type { JsonSchemaOptions } from "../types/json-schema.js";
import { API_RESPONSE_SCHEMAS, type ApiOperationId } from "../schemas/api-responses.js";

const cache = new Map<string, z.ZodType>();
const lazySchemas = new Map<ApiOperationId, StandardSchemaWithJSON>();

function memoize(key: string, build: () => z.ZodType): z.ZodType {
  let schema = cache.get(key);
  if (!schema) {
    schema = build();
    cache.set(key, schema);
  }
  return schema;
}

function apiZodOutputSchema(operationId: ApiOperationId): z.ZodType {
  return memoize(operationId, () => z.fromJSONSchema(API_RESPONSE_SCHEMAS[operationId]));
}

export function apiOutputSchema(operationId: ApiOperationId): StandardSchemaWithJSON {
  let schema = lazySchemas.get(operationId);
  if (!schema) {
    const standard = () => apiZodOutputSchema(operationId)["~standard"] as StandardSchemaWithJSON["~standard"];
    schema = {
      "~standard": {
        version: 1,
        vendor: "zod",
        validate: (data: unknown) => standard().validate(data),
        jsonSchema: {
          input: (options: JsonSchemaOptions) => standard().jsonSchema.input(options),
          output: (options: JsonSchemaOptions) => standard().jsonSchema.output(options),
        },
      },
    } as StandardSchemaWithJSON;
    lazySchemas.set(operationId, schema);
  }
  return schema;
}

export function apiObjectOutputSchema(operationId: ApiOperationId) {
  const schema = apiZodOutputSchema(operationId);
  if (!(schema instanceof z.ZodObject)) throw new Error(`Expected an object response for ${operationId}`);
  return schema;
}

function apiResponseProperty(operationId: ApiOperationId, ...path: string[]): z.core.JSONSchema.BaseSchema {
  let schema: z.core.JSONSchema.BaseSchema = API_RESPONSE_SCHEMAS[operationId];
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
