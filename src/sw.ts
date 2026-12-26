/// <reference lib="webworker" />
// ===========================================================================
// Service worker source — bundled by vite-plugin-pwa's `injectManifest`
// strategy (see vite.config.ts) into the real public/sw.js served in
// production. This file owns exactly three things on top of the stock
// Workbox precache/offline-navigation setup:
//   1. push       -> show a notification (feature_9_notification_system)
//   2. notificationclick -> focus/open the right in-app route
//   3. precaching + an offline SPA-navigation fallback, which replaces the
//      `workbox.navigateFallbackDenylist` option this project used to get
//      "for free" from the `generateSW` strategy before Phase 3.
//
// The actual decision logic (how to read a push payload, which route a
// category opens) lives in src/lib/pushPayload.ts, a plain module Vitest can
// import directly — nothing meaningful is left untested in this file.
//
// registerType is 'autoUpdate' (vite.config.ts), so this worker always
// activates immediately rather than waiting for a prompt.
// ===========================================================================

import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { buildNotification, parsePushPayload } from './lib/pushPayload';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

self.skipWaiting();
clientsClaim();

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Serve the cached app shell for any unmatched navigation (offline SPA
// support), except Netlify function routes — those must always hit the
// network, never the cached index.html.
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [/^\/netlify\//],
  }),
);

self.addEventListener('push', (event: PushEvent) => {
  const payload = parsePushPayload(event.data?.text());
  const built = buildNotification(payload);
  event.waitUntil(self.registration.showNotification(built.title, built.options));
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const url = (event.notification.data?.url as string | undefined) ?? '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientsList) => {
      for (const client of clientsList as WindowClient[]) {
        if ('focus' in client) {
          client.postMessage({ type: 'life-manager-notification-click', url });
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
