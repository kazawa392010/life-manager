// ===========================================================================
// Pure helpers for turning a Web Push payload into a `showNotification()`
// call. Kept out of src/sw.ts (which only runs inside a ServiceWorker global
// scope that Vitest cannot easily instantiate) so this logic — "what will the
// user actually see" — is unit-testable like everything else in this app.
// src/sw.ts imports these functions directly; it owns only the two
// `self.addEventListener` calls themselves (push, notificationclick), which
// have nothing left to get wrong once this part is tested.
//
// Payload shape sent by netlify/functions/notify-scheduled.ts — keep both in
// sync (there is intentionally only one place, this file, that defines it).
// ===========================================================================

export interface PushNotificationPayload {
  title: string;
  body: string;
  category: string;
  relatedEntityId: string | null;
  notificationId: string | null;
}

export interface BuiltNotification {
  title: string;
  options: {
    body: string;
    icon: string;
    badge: string;
    tag: string;
    data: { url: string; notificationId: string | null };
  };
}

const ICON = '/icons/icon-192.svg';

/** Maps a notification category to the in-app route it should open —
 * mirrors the routes in src/router.tsx. Unknown categories fall back to the
 * home page rather than throwing, since a stale/older client payload must
 * never crash the service worker. */
export function routeForCategory(category: string): string {
  switch (category) {
    case 'upcoming_task':
    case 'overdue_task':
    case 'unconfirmed_tasks':
      return '/tasks';
    case 'daily_review':
      return '/checkins';
    case 'wake_up':
      return '/';
    case 'goal_reminder':
    case 'goal_deadline':
      return '/goals';
    case 'weekly_summary':
      return '/analytics';
    case 'ai_suggestion':
      return '/assistant';
    default:
      return '/';
  }
}

/** Parses the raw string delivered by the PushEvent. Never throws — a push
 * payload is attacker-adjacent (anything that can reach the endpoint can
 * send bytes), so a malformed payload degrades to a generic notification
 * instead of crashing the service worker or silently showing nothing. */
export function parsePushPayload(raw: string | undefined | null): PushNotificationPayload {
  const fallback: PushNotificationPayload = {
    title: 'Hành Trình',
    body: 'Bạn có một thông báo mới.',
    category: 'unknown',
    relatedEntityId: null,
    notificationId: null,
  };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : fallback.title,
      body: typeof parsed.body === 'string' && parsed.body.trim() ? parsed.body : fallback.body,
      category: typeof parsed.category === 'string' ? parsed.category : fallback.category,
      relatedEntityId: typeof parsed.relatedEntityId === 'string' ? parsed.relatedEntityId : null,
      notificationId: typeof parsed.notificationId === 'string' ? parsed.notificationId : null,
    };
  } catch {
    return fallback;
  }
}

export function buildNotification(payload: PushNotificationPayload): BuiltNotification {
  return {
    title: payload.title,
    options: {
      body: payload.body,
      icon: ICON,
      badge: ICON,
      tag: payload.notificationId ?? payload.category,
      data: { url: routeForCategory(payload.category), notificationId: payload.notificationId },
    },
  };
}
