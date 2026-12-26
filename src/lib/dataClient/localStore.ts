// ===========================================================================
// Minimal typed localStorage table helper used by the local (demo/offline)
// data client. Not a real database: no transactions, no RLS — it exists so
// the app is genuinely usable without any backend configured, while keeping
// the exact same shapes the Supabase client will persist.
//
// IMPORTANT: this is single-device, single-browser storage only. It is never
// presented to the user as "saved to the server" — see AuthBanner / SyncBadge.
// ===========================================================================

const PREFIX = 'lifeManager:v1:';

function readTable<T>(table: string): T[] {
  try {
    const raw = localStorage.getItem(PREFIX + table);
    if (!raw) return [];
    return JSON.parse(raw) as T[];
  } catch {
    return [];
  }
}

function writeTable<T>(table: string, rows: T[]): void {
  localStorage.setItem(PREFIX + table, JSON.stringify(rows));
}

export const localTable = {
  all<T>(table: string): T[] {
    return readTable<T>(table);
  },
  replaceAll<T>(table: string, rows: T[]): void {
    writeTable(table, rows);
  },
  upsert<T extends { id: string }>(table: string, row: T): T {
    const rows = readTable<T>(table);
    const idx = rows.findIndex((r) => r.id === row.id);
    if (idx >= 0) rows[idx] = row;
    else rows.push(row);
    writeTable(table, rows);
    return row;
  },
  remove(table: string, id: string): void {
    const rows = readTable<{ id: string }>(table).filter((r) => r.id !== id);
    writeTable(table, rows);
  },
  get<T extends { id: string }>(table: string, id: string): T | undefined {
    return readTable<T>(table).find((r) => r.id === id);
  },
};

export function readSingleton<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + 'singleton:' + key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) } as T;
  } catch {
    return fallback;
  }
}

export function writeSingleton<T>(key: string, value: T): void {
  localStorage.setItem(PREFIX + 'singleton:' + key, JSON.stringify(value));
}

/** Blobs (evidence photos, vision-board images, custom backgrounds) are kept
 * in-memory as object URLs for this tab's session — localStorage can't hold
 * large binary data reliably. They are lost on reload, which the UI explains
 * via the demo-mode banner. Real persistence happens once Supabase Storage
 * is connected (Phase 1 → production config, see DEPLOYMENT.md). */
const blobUrlCache = new Map<string, string>();

export function cacheBlobUrl(key: string, file: File): string {
  const existing = blobUrlCache.get(key);
  if (existing) URL.revokeObjectURL(existing);
  const url = URL.createObjectURL(file);
  blobUrlCache.set(key, url);
  return url;
}

export function getCachedBlobUrl(key: string): string | undefined {
  return blobUrlCache.get(key);
}

/** Revokes and forgets one cached blob (e.g. replacing a custom background). */
export function revokeCachedBlobUrl(key: string): void {
  const existing = blobUrlCache.get(key);
  if (existing) URL.revokeObjectURL(existing);
  blobUrlCache.delete(key);
}

/** Revokes every cached blob. Local-demo mode is single-profile-per-browser,
 * so this is safe to call wholesale on account data deletion (see
 * LocalDataClient.deleteAllUserData) — there is no other user's data in the
 * same cache to accidentally revoke. */
export function revokeAllCachedBlobUrls(): void {
  for (const url of blobUrlCache.values()) URL.revokeObjectURL(url);
  blobUrlCache.clear();
}
