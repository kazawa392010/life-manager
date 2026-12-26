import { LocalDataClient } from './local';
import { createSupabaseClient, SupabaseDataClient } from './supabase';
import type { DataClient } from './types';
import { wrapDataClientWithSyncStatus } from '../syncStatus';

export type { DataClient } from './types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let client: DataClient | null = null;

/** Single shared data client for the whole app. Local demo mode unless the
 * two VITE_SUPABASE_* variables are set at build time. */
export function getDataClient(): DataClient {
  if (client) return client;
  if (isSupabaseConfigured) {
    const supabase = createSupabaseClient(SUPABASE_URL as string, SUPABASE_ANON_KEY as string);
    // Local-demo mode's "data" is just this browser's localStorage — its
    // sync story is already unambiguous (see DemoBanner), so the detailed
    // syncing/saved/pending/failed badge (Phase 4) only wraps the Supabase
    // client, which has a real network + backend to report on.
    client = wrapDataClientWithSyncStatus(new SupabaseDataClient(supabase));
  } else {
    client = new LocalDataClient();
  }
  return client;
}
