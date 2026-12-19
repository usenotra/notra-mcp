import { readFileSync } from "node:fs";
import { toolSchemasSnapshotFile } from "../constants/build-snapshots.js";
import type { ToolSchemaSnapshot, ToolSchemas } from "../types/json-schema.js";
import { convertedJsonSchemas, seedJsonSchemas } from "./json-schema-cache.js";

const snapshots = new Map<boolean, ToolSchemaSnapshot | undefined>();
const registered = new Map<string, ToolSchemas>();

function readSnapshot(outreachEnabled: boolean): ToolSchemaSnapshot | undefined {
  if (snapshots.has(outreachEnabled)) return snapshots.get(outreachEnabled);
  let snapshot: ToolSchemaSnapshot | undefined;
  try {
    const url = new URL(`../${toolSchemasSnapshotFile(outreachEnabled)}`, import.meta.url);
    snapshot = JSON.parse(readFileSync(url, "utf8")) as ToolSchemaSnapshot;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  snapshots.set(outreachEnabled, snapshot);
  return snapshot;
}

export function primeToolSchemas(definition: ToolSchemas, outreachEnabled: boolean): void {
  registered.set(definition.name, definition);
  const entry = readSnapshot(outreachEnabled)?.[definition.name];
  if (!entry) return;
  seedJsonSchemas(definition.inputSchema, entry.input);
  seedJsonSchemas(definition.outputSchema, entry.output);
}

export function captureToolSchemas(): ToolSchemaSnapshot {
  return Object.fromEntries(
    [...registered.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ name, inputSchema, outputSchema }) => [
        name,
        { input: convertedJsonSchemas(inputSchema), output: convertedJsonSchemas(outputSchema) },
      ]),
  );
}
