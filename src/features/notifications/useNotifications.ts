// ===========================================================================
// feature_9_notification_system — in-app notification center + the
// foreground part of browser notifications (while this tab/PWA is open).
//
// This hook periodically calls the pure `buildDueNotifications` engine
// (src/lib/notificationEngine.ts) with whatever the app already has loaded,
// writes any newly-due ones through `DataClient.createNotificationIfAbsent`
// (which is a no-op for anything already surfaced — see that method's
// docstring), and — only for the ones that were genuinely new — shows a
// native `Notification` if the user has granted permission.
//
// What this hook does NOT do: deliver anything while the tab is closed.
// That requires a real Web Push subscription (./usePushSubscription.ts) and
// the Cloudflare Pages Function `functions/api/notify-scheduled.ts` with real VAPID
// keys configured — see src/features/notifications/README.md for exactly
// what is real vs. what needs deployment to activate.
// ===========================================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useGoals } from '../goals/useGoals';
import { useTaskBoard } from '../tasks/useTaskBoard';
import type { AppNotification } from '../../types';
import { buildDueNotifications } from '../../lib/notificationEngine';
import { todayISODate } from '../../lib/dates';
import { useAutoRefresh } from '../../lib/useAutoRefresh';

const POLL_INTERVAL_MS = 60_000;

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

function getBrowserPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export function useNotifications() {
  const { dataClient, user, preferences } = useApp();
  // Narrow windows are enough: upcoming/overdue notifications only look a
  // couple of weeks either side of today (src/lib/notificationEngine.ts).
  const { tasks, occurrences } = useTaskBoard(14, 1);
  const { goals } = useGoals();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [permission, setPermission] = useState<BrowserNotificationPermission>(getBrowserPermission());
  const scanningRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      setNotifications(await dataClient.listNotifications(user.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [dataClient, user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useAutoRefresh(refresh);

  // Computes what SHOULD be notified right now and writes any new ones.
  const scanForDueNotifications = useCallback(async () => {
    if (!user || !preferences || scanningRef.current) return;
    scanningRef.current = true;
    try {
      const today = todayISODate(preferences.timezone);
      const wakeUpLog = await dataClient.getWakeUpLogForDate(user.id, today);
      const candidates = buildDueNotifications({
        now: new Date(),
        timezone: preferences.timezone,
        prefs: preferences.notificationPrefs,
        dailyReviewTime: preferences.dailyReviewTime,
        wakeUp: {
          enabled: preferences.wakeUp.enabled,
          expectedTime: preferences.wakeUp.expectedTime,
          confirmedToday: Boolean(wakeUpLog?.confirmedAt),
        },
        tasks,
        occurrences,
        goals,
      });

      const created: AppNotification[] = [];
      for (const c of candidates) {
        const result = await dataClient.createNotificationIfAbsent({
          userId: user.id,
          category: c.category,
          title: c.title,
          body: c.body,
          relatedEntityId: c.relatedEntityId,
          deliveryStatus: 'pending',
          dedupeKey: c.dedupeKey,
        });
        if (result) created.push(result);
      }

      if (created.length > 0) {
        await refresh();
        if (getBrowserPermission() === 'granted') {
          for (const n of created) {
            try {
              // eslint-disable-next-line no-new -- fire-and-forget foreground notification
              new Notification(n.title, { body: n.body, tag: n.id });
            } catch {
              // Some mobile browsers require the service-worker notification API
              // even when the page-level Notification constructor is available.
              try {
                if ('serviceWorker' in navigator) {
                  const registration = await navigator.serviceWorker.ready;
                  await registration.showNotification(n.title, { body: n.body, tag: n.id });
                }
              } catch {
                // The notification remains available in the in-app center.
              }
            }
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      scanningRef.current = false;
    }
  }, [dataClient, user, preferences, tasks, occurrences, goals, refresh]);

  useEffect(() => {
    void scanForDueNotifications();
    const id = window.setInterval(() => void scanForDueNotifications(), POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [scanForDueNotifications]);

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported' as const;
    const result = await Notification.requestPermission();
    setPermission(result);
    return result;
  }, []);

  const markRead = useCallback(
    async (id: string) => {
      await dataClient.markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    },
    [dataClient],
  );

  const markAllRead = useCallback(async () => {
    if (!user) return;
    await dataClient.markAllNotificationsRead(user.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }, [dataClient, user]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return {
    notifications,
    unreadCount,
    loading,
    error,
    permission,
    requestPermission,
    markRead,
    markAllRead,
    refresh,
  };
}
