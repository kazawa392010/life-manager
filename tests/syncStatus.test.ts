import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetSyncStatusForTests,
  getSyncStatus,
  subscribeSyncStatus,
  wrapDataClientWithSyncStatus,
} from '../src/lib/syncStatus';

function fakeClient() {
  return {
    mode: 'supabase' as const,
    async succeed(): Promise<string> {
      return 'ok';
    },
    async fail(): Promise<never> {
      throw new Error('boom');
    },
  };
}

describe('wrapDataClientWithSyncStatus', () => {
  beforeEach(() => {
    __resetSyncStatusForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('passes non-function properties through untouched', () => {
    const wrapped = wrapDataClientWithSyncStatus(fakeClient());
    expect(wrapped.mode).toBe('supabase');
  });

  it('goes syncing -> saved on a successful call, then idle after the reset delay', async () => {
    vi.useFakeTimers();
    const wrapped = wrapDataClientWithSyncStatus(fakeClient());

    const callPromise = wrapped.succeed();
    // The state flips to 'syncing' synchronously, before the call resolves.
    expect(getSyncStatus().state).toBe('syncing');

    const result = await callPromise;
    expect(result).toBe('ok');
    expect(getSyncStatus().state).toBe('saved');

    await vi.advanceTimersByTimeAsync(3000);
    expect(getSyncStatus().state).toBe('idle');
  });

  it('goes syncing -> error with the error message on a failed call, and rethrows', async () => {
    const wrapped = wrapDataClientWithSyncStatus(fakeClient());
    await expect(wrapped.fail()).rejects.toThrow('boom');
    expect(getSyncStatus().state).toBe('error');
    expect(getSyncStatus().message).toBe('boom');
  });

  it('a newer call cancels the older call\'s pending reset-to-idle', async () => {
    vi.useFakeTimers();
    const wrapped = wrapDataClientWithSyncStatus(fakeClient());

    await wrapped.succeed();
    expect(getSyncStatus().state).toBe('saved');

    // Before the first reset fires, start (and finish) a second call.
    await vi.advanceTimersByTimeAsync(1000);
    await wrapped.succeed();
    expect(getSyncStatus().state).toBe('saved');

    // The first call's reset timer would fire around t=2500ms from its own
    // start; make sure it didn't blank out the second call's 'saved' state.
    await vi.advanceTimersByTimeAsync(1600);
    expect(getSyncStatus().state).toBe('saved');

    await vi.advanceTimersByTimeAsync(1000);
    expect(getSyncStatus().state).toBe('idle');
  });

  it('waits for all overlapping requests before showing the terminal state', async () => {
    vi.useFakeTimers();
    let resolveFirst!: (value: string) => void;
    let resolveSecond!: (value: string) => void;
    const client = {
      mode: 'supabase' as const,
      first: () => new Promise<string>((resolve) => { resolveFirst = resolve; }),
      second: () => new Promise<string>((resolve) => { resolveSecond = resolve; }),
    };
    const wrapped = wrapDataClientWithSyncStatus(client);

    const first = wrapped.first();
    const second = wrapped.second();
    expect(getSyncStatus().state).toBe('syncing');

    resolveSecond('second');
    await second;
    expect(getSyncStatus().state).toBe('syncing');

    resolveFirst('first');
    await first;
    expect(getSyncStatus().state).toBe('saved');

    await vi.advanceTimersByTimeAsync(2600);
    expect(getSyncStatus().state).toBe('idle');
  });

  it('does not leave a stale saved state when an older request completes last', async () => {
    vi.useFakeTimers();
    let resolveSlow!: (value: string) => void;
    const client = {
      mode: 'supabase' as const,
      slow: () => new Promise<string>((resolve) => { resolveSlow = resolve; }),
      async fast(): Promise<string> { return 'fast'; },
    };
    const wrapped = wrapDataClientWithSyncStatus(client);

    const slow = wrapped.slow();
    await wrapped.fast();
    expect(getSyncStatus().state).toBe('syncing');

    resolveSlow('slow');
    await slow;
    expect(getSyncStatus().state).toBe('saved');

    await vi.advanceTimersByTimeAsync(2600);
    expect(getSyncStatus().state).toBe('idle');
  });

  it('notifies subscribers on every transition', async () => {
    const wrapped = wrapDataClientWithSyncStatus(fakeClient());
    const seen: string[] = [];
    const unsubscribe = subscribeSyncStatus((s) => seen.push(s.state));

    await wrapped.succeed();
    unsubscribe();

    expect(seen).toEqual(['syncing', 'saved']);
  });
});
