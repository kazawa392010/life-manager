import { useEffect } from 'react';

/**
 * Re-fetch shared Supabase data while the app is open on more than one device.
 * The app currently has no Supabase Realtime publication, so this uses a
 * lightweight foreground poll and an immediate refresh when a tab is focused.
 */
export function useAutoRefresh(refresh: () => Promise<void>, intervalMs = 60_000): void {
  useEffect(() => {
    let inFlight = false;

    const run = () => {
      if (document.visibilityState !== 'visible' || inFlight) return;
      inFlight = true;
      void refresh()
        .catch(() => undefined)
        .finally(() => {
          inFlight = false;
        });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') run();
    };

    window.addEventListener('focus', run);
    document.addEventListener('visibilitychange', handleVisibility);
    const timer = window.setInterval(run, intervalMs);

    return () => {
      window.removeEventListener('focus', run);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(timer);
    };
  }, [refresh, intervalMs]);
}
