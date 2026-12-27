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
let inFlightRequests = 0;
let batchError: string | null = null;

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
        generation += 1; // invalidate any pending idle reset when new work starts
        if (inFlightRequests === 0) batchError = null;
        inFlightRequests += 1;
        if (isOffline()) {
          setSyncStatus({ state: 'pending', message: 'Đang chờ kết nối mạng để đồng bộ…' });
        } else {
          setSyncStatus({ state: 'syncing', message: null });
        }
        try {
          return await (value as (...a: unknown[]) => unknown).apply(target, args);
        } catch (err) {
          batchError = err instanceof Error ? err.message : String(err);
          throw err;
        } finally {
          inFlightRequests = Math.max(0, inFlightRequests - 1);
          // Only publish a terminal state after every overlapping request has
          // settled. Otherwise an older request can overwrite a newer state
          // and leave the badge stuck on "saved" indefinitely.
          if (inFlightRequests === 0) {
            const error = batchError;
            setSyncStatus(
              error
                ? { state: 'error', message: error }
                : { state: 'saved', message: null },
            );
            const resetGeneration = ++generation;
            setTimeout(() => {
              if (generation === resetGeneration && inFlightRequests === 0) {
                setSyncStatus({ state: 'idle', message: null });
              }
            }, IDLE_RESET_MS);
          }
        }
      };
    },
  }) as T;
}

/** Test-only reset so suites don't leak state into one another. */
export function __resetSyncStatusForTests(): void {
  snapshot = { state: 'idle', message: null, updatedAt: Date.now() };
  generation = 0;
  inFlightRequests = 0;
  batchError = null;
}
