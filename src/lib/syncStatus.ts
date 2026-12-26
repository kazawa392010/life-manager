// ===========================================================================
// Detailed offline/sync status (Phase 4 — "offline/sync badge chi tiết:
// đang đồng bộ / đã lưu / đang chờ / thất bại"). Local-demo mode already has
// an unambiguous, always-true story ("chưa lưu server" — see DemoBanner), so
// this only matters, and is only wired up, for the Supabase client — see
// wrapDataClientWithSyncStatus() below and src/lib/dataClient/index.ts.
//
// Pure pub/sub, no React here by design (this file lives in src/lib — see
// README "Cấu trúc dự án"). The React-facing hook is
// src/features/sync/useSyncStatus.ts.
// ===========================================================================

export type SyncState = 'idle' | 'syncing' | 'saved' | 'pending' | 'error';

export interface SyncStatusSnapshot {
  state: SyncState;
  /** Human-readable detail, set for 'pending' and 'error' only. */
  message: string | null;
  updatedAt: number; // Date.now()
}

const IDLE_RESET_MS = 2500;

let snapshot: SyncStatusSnapshot = { state: 'idle', message: null, updatedAt: Date.now() };
const listeners = new Set<(s: SyncStatusSnapshot) => void>();
let generation = 0;

export function getSyncStatus(): SyncStatusSnapshot {
  return snapshot;
}

export function subscribeSyncStatus(listener: (s: SyncStatusSnapshot) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setSyncStatus(next: Omit<SyncStatusSnapshot, 'updatedAt'>): void {
  snapshot = { ...next, updatedAt: Date.now() };
  for (const listener of listeners) listener(snapshot);
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Wraps every method of a DataClient-shaped object so each call reports
 * syncing -> saved/error (or, while the browser is offline, 'pending'
 * immediately) through the shared sync-status store. Non-function
 * properties (e.g. the readonly `mode` field) pass through untouched. Only
 * meant to wrap the Supabase client — see dataClient/index.ts. */
export function wrapDataClientWithSyncStatus<T extends object>(client: T): T {
  return new Proxy(client, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function') return value;

      return async function wrapped(...args: unknown[]) {
        const myGeneration = ++generation;
        if (isOffline()) {
          setSyncStatus({ state: 'pending', message: 'Đang chờ kết nối mạng để đồng bộ…' });
        } else {
          setSyncStatus({ state: 'syncing', message: null });
        }
        try {
          const result = await (value as (...a: unknown[]) => unknown).apply(target, args);
          setSyncStatus({ state: 'saved', message: null });
          setTimeout(() => {
            if (generation === myGeneration) setSyncStatus({ state: 'idle', message: null });
          }, IDLE_RESET_MS);
          return result;
        } catch (err) {
          setSyncStatus({ state: 'error', message: err instanceof Error ? err.message : String(err) });
          throw err;
        }
      };
    },
  }) as T;
}

/** Test-only reset so suites don't leak state into one another. */
export function __resetSyncStatusForTests(): void {
  snapshot = { state: 'idle', message: null, updatedAt: Date.now() };
  generation = 0;
}
