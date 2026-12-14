import type { StandardSchemaWithJSON } from "mcp-use";

type JsonNode = Record<string, unknown>;

const wrappers = new WeakMap<object, StandardSchemaWithJSON>();

const CAMEL_CASE_NAME = /\b[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*\b/g;
const OUTPUT_SENTENCE = /\bReturns?\b/;
const OUTPUT_REFERENCE = /^\s+(?:from|returned|that|on)\b/;

function toCamelCase(key: string): string {
  return key.replace(/_+([a-z0-9])/g, (_, char: string) => char.toUpperCase());
}

function toSnakeCase(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

function collectPropertyNames(node: unknown, names: Set<string>): Set<string> {
  if (Array.isArray(node)) {
    for (const entry of node) collectPropertyNames(entry, names);
  } else if (isPlainObject(node)) {
    if (isPlainObject(node.properties)) for (const name of Object.keys(node.properties)) names.add(name);
    for (const value of Object.values(node)) collectPropertyNames(value, names);
  }
  return names;
}

function renameInputMentions(text: string, names: ReadonlySet<string>): string {
  return text.replace(CAMEL_CASE_NAME, (name, offset: number) =>
    names.has(name) && !OUTPUT_REFERENCE.test(text.slice(offset + name.length)) ? toSnakeCase(name) : name,
  );
}

function renameDescriptionMentions(
  text: string,
  ownNames: ReadonlySet<string>,
  otherNames: ReadonlySet<string>,
): string {
  const rename = (sentence: string) =>
    sentence.replace(CAMEL_CASE_NAME, (name, offset: number) => {
      const own = ownNames.has(name);
      if (!own && !otherNames.has(name)) return name;
      if (OUTPUT_REFERENCE.test(sentence.slice(offset + name.length))) return name;
      if (!own && sentence[offset - 1] === ".") return name;
      return toSnakeCase(name);
    });
  return text
    .split(/(?<=\.)(?=\s)/)
    .map((sentence) => (OUTPUT_SENTENCE.test(sentence) ? sentence : rename(sentence)))
    .join("");
}

function snakeCaseSchema(node: unknown, names: ReadonlySet<string>, inPropertyMap = false): unknown {
  if (Array.isArray(node)) return node.map((entry) => snakeCaseSchema(entry, names));
  if (!isPlainObject(node)) return node;
  const output: JsonNode = {};
  for (const [key, value] of Object.entries(node)) {
    if (inPropertyMap) {
      output[toSnakeCase(key)] = snakeCaseSchema(value, names);
    } else if (key === "properties" && isPlainObject(value)) {
      output[key] = snakeCaseSchema(value, names, true);
    } else if (key === "required" && Array.isArray(value)) {
      output[key] = value.map((name) => (typeof name === "string" ? toSnakeCase(name) : name));
    } else if (key === "description" && typeof value === "string") {
      output[key] = renameInputMentions(value, names);
    } else {
      output[key] = snakeCaseSchema(value, names);
    }
  }
  return output;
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

function snakeCaseIssues<R>(result: R): R {
  const issues = (result as { issues?: ReadonlyArray<{ path?: ReadonlyArray<unknown> }> }).issues;
  if (!issues) return result;
  return {
    ...result,
    issues: issues.map((issue) => ({
      ...issue,
      path: issue.path?.map((segment) => {
        if (typeof segment === "string") return toSnakeCase(segment);
        if (isPlainObject(segment) && typeof segment.key === "string")
          return { ...segment, key: toSnakeCase(segment.key) };
        return segment;
      }),
    })),
  };
}

type ToolDefinition = { description?: string; inputSchema?: unknown; outputSchema?: unknown };

function jsonSchemaOf(schema: unknown, io: "input" | "output"): unknown {
  if (!isPlainObject(schema)) return undefined;
  const standard = (schema as unknown as StandardSchemaWithJSON)["~standard"];
  return standard?.jsonSchema?.[io]?.({ target: "draft-2020-12" }) ?? schema;
}

export function inputNames(definition: ToolDefinition): Set<string> {
  return collectPropertyNames(jsonSchemaOf(definition.inputSchema, "input"), new Set());
}

export function snakeCaseTool<D extends ToolDefinition>(definition: D, allInputNames: ReadonlySet<string>): D {
  const schema = definition.inputSchema;
  if (!isPlainObject(schema)) return definition;
  const standard = (schema as unknown as StandardSchemaWithJSON)["~standard"];
  if (!standard?.jsonSchema?.input) return definition;

  const camelInput = standard.jsonSchema.input({ target: "draft-2020-12" }) as JsonNode;
  const names = collectPropertyNames(camelInput, new Set());
  const outputs = collectPropertyNames(jsonSchemaOf(definition.outputSchema, "output"), new Set());
  const otherNames = new Set([...allInputNames].filter((name) => !names.has(name) && !outputs.has(name)));

  const wrapped =
    wrappers.get(schema) ??
    ({
      "~standard": {
        ...standard,
        jsonSchema: {
          ...standard.jsonSchema,
          input: (options: Parameters<typeof standard.jsonSchema.input>[0]) =>
            snakeCaseSchema(standard.jsonSchema.input(options), names) as Record<string, unknown>,
        },
        validate: async (data: unknown) =>
          snakeCaseIssues(await standard.validate(normalize(data, camelInput, camelInput))),
      },
    } as StandardSchemaWithJSON);
  wrappers.set(schema, wrapped);

  return {
    ...definition,
    inputSchema: wrapped,
    ...(definition.description !== undefined && {
      description: renameDescriptionMentions(definition.description, names, otherNames),
    }),
  };
}
