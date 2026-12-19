import { RESULT_PAGE_BYTES } from "../constants/results.js";

/** Pages a full API list, ending a page early so its items stay under RESULT_PAGE_BYTES. */
export function pageByBytes<T>(items: readonly T[], limit: number, cursor: string | undefined) {
  const start = Number(cursor ?? 0);
  const slice: T[] = [];
  let bytes = 0;
  for (const item of items.slice(start, start + limit)) {
    bytes += Buffer.byteLength(JSON.stringify(item)) + 1;
    if (slice.length > 0 && bytes > RESULT_PAGE_BYTES) break;
    slice.push(item);
  }
  const end = start + slice.length;
  return { items: slice, totalCount: items.length, nextCursor: end < items.length ? String(end) : null };
}

/** Replaces result[key] with one page of it and adds totalCount and nextCursor. */
export function pageList<K extends string, R extends Record<K, readonly unknown[]>>(
  result: R,
  key: K,
  limit: number,
  cursor: string | undefined,
) {
  const { items, ...metadata } = pageByBytes(result[key], limit, cursor);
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

export function page(limit: number, cursor: string | undefined, ...lists: readonly unknown[][]) {
  const start = Number(cursor ?? 0);
  const end = start + limit;
  const totalCount = lists.reduce((count, list) => count + list.length, 0);
  return {
    slice: <T>(items: T[]) => items.slice(start, end),
    metadata: { totalCount, nextCursor: lists.some((items) => items.length > end) ? String(end) : null },
  };
}

export function readRecord<
  T extends { id: string; updatedAt: string; content: string; markdown?: string; rawHtml?: string | null },
>(record: T, field: "content" | "markdown" | "raw_html" | "json" | undefined, cursor: string | undefined) {
  const json = JSON.stringify(record);
  if (!field && !cursor && Buffer.byteLength(json) < 24000) return record;
  const value = !field || field === "json" ? json : record[field === "raw_html" ? "rawHtml" : field];
  const characters = Array.from(value ?? "");
  const { slice, metadata } = page(6000, cursor, characters);
  return {
    id: record.id,
    updatedAt: record.updatedAt,
    field: field ?? "json",
    chunk: slice(characters).join(""),
    nextCursor: metadata.nextCursor,
  };
}
