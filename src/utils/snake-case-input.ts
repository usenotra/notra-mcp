import type { StandardSchemaWithJSON } from "mcp-use";

type JsonNode = Record<string, unknown>;

const wrappers = new WeakMap<object, StandardSchemaWithJSON>();

function toCamelCase(key: string): string {
  return key.replace(/_+([a-z0-9])/g, (_, char: string) => char.toUpperCase());
}

function isPlainObject(value: unknown): value is JsonNode {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function resolve(node: unknown, root: JsonNode): JsonNode | undefined {
  if (!isPlainObject(node)) return undefined;
  const ref = node.$ref;
  if (typeof ref !== "string" || !ref.startsWith("#/")) return node;
  let target: unknown = root;
  for (const part of ref.slice(2).split("/")) {
    target = isPlainObject(target) ? target[part.replace(/~1/g, "/").replace(/~0/g, "~")] : undefined;
  }
  return isPlainObject(target) ? target : undefined;
}

function branches(node: JsonNode, root: JsonNode, seen = new Set<JsonNode>()): JsonNode[] {
  if (seen.has(node)) return [];
  seen.add(node);
  const result = [node];
  for (const key of ["anyOf", "oneOf", "allOf"]) {
    const list = node[key];
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      const resolved = resolve(entry, root);
      if (resolved) result.push(...branches(resolved, root, seen));
    }
  }
  return result;
}

function normalize(value: unknown, schema: unknown, root: JsonNode): unknown {
  const node = resolve(schema, root);
  if (!node) return value;
  const variants = branches(node, root);

  if (Array.isArray(value)) {
    const itemSchemas = variants.map((variant) => variant.items).filter((items) => items !== undefined);
    if (itemSchemas.length === 0) return value;
    const items = itemSchemas.length === 1 ? itemSchemas[0] : { anyOf: itemSchemas };
    return value.map((item) => normalize(item, items, root));
  }

  if (!isPlainObject(value)) return value;

  const properties = new Map<string, unknown[]>();
  for (const variant of variants) {
    if (!isPlainObject(variant.properties)) continue;
    for (const [name, propertySchema] of Object.entries(variant.properties)) {
      properties.set(name, [...(properties.get(name) ?? []), propertySchema]);
    }
  }
  if (properties.size === 0) return value;

  const output: JsonNode = {};
  for (const [key, entry] of Object.entries(value)) {
    let name = key;
    if (!properties.has(key) && key.includes("_")) {
      const camel = toCamelCase(key);
      if (properties.has(camel) && !(camel in value)) name = camel;
    }
    const schemas = properties.get(name);
    output[name] = schemas ? normalize(entry, schemas.length === 1 ? schemas[0] : { anyOf: schemas }, root) : entry;
  }
  return output;
}

export function acceptSnakeCaseInput<S>(schema: S): S {
  if (!isPlainObject(schema)) return schema;
  const existing = wrappers.get(schema);
  if (existing) return existing as S;

  const standard = (schema as unknown as StandardSchemaWithJSON)["~standard"];
  if (!standard?.jsonSchema?.input) return schema;

  let inputJson: JsonNode | undefined;
  const wrapped = {
    "~standard": {
      ...standard,
      validate: (data: unknown) => {
        inputJson ??= standard.jsonSchema.input({ target: "draft-2020-12" }) as JsonNode;
        return standard.validate(normalize(data, inputJson, inputJson));
      },
    },
  } as StandardSchemaWithJSON;
  wrappers.set(schema, wrapped);
  return wrapped as S;
}
