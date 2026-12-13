/** Paging cursor: the last story's (last_updated, id), so stories sharing a timestamp are never skipped. */
export type Cursor = { lastUpdated: string; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeCursor(lastUpdated: string, id: string): string {
  return `${new Date(lastUpdated).toISOString()}|${id}`;
}

export function decodeCursor(raw: string | undefined | null): Cursor | null {
  if (!raw) return null;
  const [time, id] = raw.split("|");
  if (!time || !id || !UUID.test(id) || Number.isNaN(Date.parse(time))) return null;
  return { lastUpdated: new Date(time).toISOString(), id };
}

/** PostgREST `or` filter for "older than the cursor", newest-first by (last_updated, id). */
export function cursorFilter(c: Cursor): string {
  return `last_updated.lt.${c.lastUpdated},and(last_updated.eq.${c.lastUpdated},id.lt.${c.id})`;
}
