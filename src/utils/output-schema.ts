import * as z from "zod";
import type { StandardSchemaWithJSON } from "mcp-use";
import type { JsonSchemaOptions } from "../types/json-schema.js";
import { writeReceipt } from "../schemas/tool-result.js";
import { shareJsonSchema } from "./json-schema-cache.js";
import { API_RESPONSE_SCHEMAS, type ApiOperationId } from "../schemas/api-responses.js";

const cache = new Map<string, z.ZodType>();
const lazySchemas = new Map<ApiOperationId, StandardSchemaWithJSON>();

const compactSchemas = new WeakMap<object, z.core.JSONSchema.BaseSchema>();

export function withWriteReceipt(schema: StandardSchemaWithJSON): StandardSchemaWithJSON {
  const standard = schema["~standard"];
  const receipt = shareJsonSchema(writeReceipt)["~standard"];
  return {
    "~standard": {
      ...standard,
      validate: (data: unknown) => {
        if (
          data &&
          typeof data === "object" &&
          "truncated" in data &&
          data.truncated === true &&
          "completed" in data &&
          data.completed === true
        ) {
          return receipt.validate(data);
        }
        return standard.validate(data);
      },
      jsonSchema: {
        ...standard.jsonSchema,
        output: (options: Parameters<typeof standard.jsonSchema.output>[0]) => ({
          type: "object",
          anyOf: [standard.jsonSchema.output(options), receipt.jsonSchema.output(options)],
        }),
      },
    },
  };
}

/** Output of a tool whose result has one of several shapes, such as one per action. */
export function anyOfOutputSchema(...schemas: StandardSchemaWithJSON[]): StandardSchemaWithJSON {
  const convert =
    (io: "input" | "output") =>
    (options: JsonSchemaOptions): Record<string, unknown> => {
      const branches = [
        ...new Map(
          schemas.map((schema) => {
            const json = schema["~standard"].jsonSchema[io](options);
            return [JSON.stringify(json), json] as const;
          }),
        ).values(),
      ];
      return branches.length === 1 ? branches[0] : { type: "object", anyOf: branches };
    };
  return shareJsonSchema({
    "~standard": {
      version: 1,
      vendor: "notra",
      validate: async (data: unknown) => {
        let failure: Awaited<ReturnType<StandardSchemaWithJSON["~standard"]["validate"]>> | undefined;
        for (const schema of schemas) {
          const result = await schema["~standard"].validate(data);
          if (!result.issues) return result;
          failure ??= result;
        }
        return failure!;
      },
      jsonSchema: { input: convert("input"), output: convert("output") },
    },
  } as StandardSchemaWithJSON);
}

export function compactOutputSchema(schema: Record<string, unknown>) {
  const cached = compactSchemas.get(schema);
  if (cached) return cached;
  if (Array.isArray(schema.anyOf)) {
    return {
      type: "object" as const,
      anyOf: schema.anyOf.map((branch): z.core.JSONSchema.BaseSchema => compactOutputSchema(branch)),
    };
  }
  const json = JSON.stringify(schema, (key, value) =>
    key === "description" && typeof value === "string" ? undefined : value,
  );
  const shape: z.core.JSONSchema.BaseSchema = JSON.parse(json);
  const compact: z.core.JSONSchema.BaseSchema =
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
