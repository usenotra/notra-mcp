export function page(limit: number, cursor: string | undefined, ...lists: readonly unknown[][]) {
  const start = Number(cursor ?? 0);
  const end = start + limit;
  const totalCount = lists.reduce((count, list) => count + list.length, 0);
  return {
    slice: <T>(items: T[]) => items.slice(start, end),
    metadata: { totalCount, nextCursor: lists.some((items) => items.length > end) ? String(end) : null },
  };
}
