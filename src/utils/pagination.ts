import { createHash } from "node:crypto";
import {
  FIELD_CHUNK_LENGTH,
  INLINE_RECORD_BYTES,
  MAX_ITEM_BYTES,
  MAX_ITEM_BYTES_WITH_TEXT,
  RECORD_CHUNK_LENGTH,
  RESULT_PAGE_BYTES,
} from "../constants/results.js";
import { isShortTextRequested } from "./request-scope.js";

/** The leading items that fit in maxBytes, by default in one result for this client. Always at least one. */
export function takeBytes<T>(
  items: readonly T[],
  maxBytes = isShortTextRequested() ? MAX_ITEM_BYTES : MAX_ITEM_BYTES_WITH_TEXT,
): T[] {
  const taken: T[] = [];
  let bytes = 0;
  for (const item of items) {
    bytes += Buffer.byteLength(JSON.stringify(item)) + 1;
    if (taken.length > 0 && bytes > maxBytes) break;
    taken.push(item);
  }
  return taken;
}

export function pageStart(cursor: string | undefined, length: number) {
  const start = Number(cursor ?? 0);
  if (start > 0 && start >= length) throw new Error("Stale cursor. Restart without a cursor using the same filters.");
  return start;
}

/** Pages a full API list, ending a page early so its items stay under RESULT_PAGE_BYTES. */
export function pageByBytes<T>(
  items: readonly T[],
  limit: number,
  cursor: string | undefined,
  maxBytes = RESULT_PAGE_BYTES,
) {
  const start = pageStart(cursor, items.length);
  const slice = takeBytes(items.slice(start, start + limit), maxBytes);
  const end = start + slice.length;
  return { items: slice, totalCount: items.length, nextCursor: end < items.length ? String(end) : null };
}

/** Replaces result[key] with one page of it and adds totalCount and nextCursor. */
export function pageList<K extends string, R extends Record<K, readonly unknown[]>>(
  result: R,
  key: K,
  limit: number,
  cursor: string | undefined,
  maxBytes = RESULT_PAGE_BYTES,
) {
  const { items, ...metadata } = pageByBytes(result[key], limit, cursor, maxBytes);
  return { ...result, [key]: items, ...metadata };
}

/** Pages schedules or triggers and keeps only the repositoryMap labels the page refers to. */
export function pageTargets<
  K extends string,
  R extends Record<K, readonly { targets: { repositoryIds: readonly string[] } }[]> & {
    repositoryMap: Record<string, string>;
  },
>(result: R, key: K, limit: number, cursor: string | undefined) {
  const paged = pageList(result, key, limit, cursor);
  const ids = new Set(paged[key].flatMap(({ targets }) => targets.repositoryIds));
  const repositoryMap = Object.fromEntries(Object.entries(result.repositoryMap).filter(([id]) => ids.has(id)));
  return { ...paged, repositoryMap };
}

/** Keep the same cursor across lists, counting the combined bytes of each row index. */
export function pageListsByBytes(limit: number, cursor: string | undefined, ...lists: readonly unknown[][]) {
  const start = pageStart(cursor, Math.max(...lists.map((list) => list.length)));
  let bytes = 0;
  for (let offset = 0; offset < limit; offset++) {
    const index = start + offset;
    if (lists.every((list) => index >= list.length)) break;
    for (const list of lists) {
      if (index < list.length) bytes += Buffer.byteLength(JSON.stringify(list[index])) + 1;
    }
    if (bytes > RESULT_PAGE_BYTES) return page(Math.max(1, offset), cursor, ...lists);
  }
  return page(limit, cursor, ...lists);
}

export function page(limit: number, cursor: string | undefined, ...lists: readonly unknown[][]) {
  const start = Number(cursor ?? 0);
  const end = start + limit;
  const totalCount = lists.reduce((count, list) => count + list.length, 0);
  return {
    slice: <T>(items: T[]) => items.slice(start, end),
    metadata: { totalCount, nextCursor: lists.some((items) => items.length > end) ? String(end) : null },
  };
}

/** Bytes a chunk adds to a result: the text copy is JSON inside JSON, so quotes and line breaks are escaped twice. */
function chunkBytes(chunk: string) {
  const json = JSON.stringify(chunk);
  return Buffer.byteLength(json) + (isShortTextRequested() ? 0 : Buffer.byteLength(JSON.stringify(json)));
}

function readChunk(value: string, cursor: string | undefined, length: number) {
  const characters = /[\u{10000}-\u{10FFFF}]/u.test(value) ? Array.from(value) : value;
  const start = Number(cursor ?? 0);
  while (true) {
    const end = start + length;
    const part = characters.slice(start, end);
    const chunk = typeof part === "string" ? part : part.join("");
    if (chunkBytes(chunk) <= MAX_ITEM_BYTES) {
      return { chunk, nextCursor: end < characters.length ? String(end) : null };
    }
    length = Math.ceil(length / 2);
  }
}

export function readWorkflowDefinition(definition: unknown, cursor: string | undefined) {
  const json = JSON.stringify(definition);
  if (!cursor && Buffer.byteLength(json) < INLINE_RECORD_BYTES) return definition;
  const version = createHash("sha256").update(json).digest("hex");
  const [expected, offset] = cursor?.split(":") ?? [];
  if (cursor && expected !== version) throw new Error("Workflow changed. Restart without a cursor.");
  const { chunk, nextCursor } = readChunk(json, offset, RECORD_CHUNK_LENGTH);
  return { chunk, nextCursor: nextCursor && `${version}:${nextCursor}` };
}

export function readRecord<
  T extends { id: string; updatedAt: string; content: string; markdown?: string; rawHtml?: string | null },
>(record: T, field: "content" | "markdown" | "raw_html" | "json" | undefined, cursor: string | undefined) {
  const asJson = !field || field === "json";
  const value = asJson ? JSON.stringify(record) : (record[field === "raw_html" ? "rawHtml" : field] ?? "");
  if (!field && !cursor && Buffer.byteLength(value) < INLINE_RECORD_BYTES) return record;
  return {
    id: record.id,
    updatedAt: record.updatedAt,
    field: field ?? "json",
    ...readChunk(value, cursor, asJson ? RECORD_CHUNK_LENGTH : FIELD_CHUNK_LENGTH),
  };
}
