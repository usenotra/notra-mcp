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
