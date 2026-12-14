/** Clean up what was typed in the search box. Returns null when there is nothing worth searching for. */
export function normalizeQuery(raw: string | undefined | null): string | null {
  const q = (raw ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  return q.length >= 2 ? q : null;
}

/** A case-insensitive "contains" pattern; %, _ and \ in the query are matched literally. */
export function ilikePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
