// ===========================================================================
// feature_9_notification_system — subscribing this browser to real Web Push
// (delivery while the tab/PWA is closed). This is the part that genuinely
// needs a deployed backend to do anything: without
//   1. a VAPID key pair configured (VITE_VAPID_PUBLIC_KEY on the client,
//      VAPID_PRIVATE_KEY/VAPID_SUBJECT on the Cloudflare Pages Function — see
//      .env.example and DEPLOYMENT.md), and
//   2. functions/api/notify-scheduled.ts actually deployed and running
//      on its schedule (Cloudflare Cron Worker),
// `subscribe()` below will still succeed (the browser can always create a
// push subscription against any valid VAPID key), the subscription will
// still be saved — but nothing will ever arrive, because nothing is sending.
// Settings surfaces this honestly rather than implying push "works" the
// moment the user flips a toggle in local/demo mode.
// ===========================================================================

import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';

export type PushSubscriptionState = 'unsupported' | 'no-key-configured' | 'unsubscribed' | 'subscribed';

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normalized);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function isPushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;
}

export function usePushSubscription() {
  const { dataClient, user } = useApp();
  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  const [state, setState] = useState<PushSubscriptionState>('unsubscribed');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshState = useCallback(async () => {
    if (!isPushSupported()) {
      setState('unsupported');
      return;
    }
    if (!vapidPublicKey) {
      setState('no-key-configured');
      return;
    }
    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      setState(existing ? 'subscribed' : 'unsubscribed');
    } catch {
      setState('unsubscribed');
    }
  }, [vapidPublicKey]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  const subscribe = useCallback(async () => {
    if (!user || !vapidPublicKey || !isPushSupported()) return;
    setBusy(true);
    setError(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as unknown as BufferSource,
      });
      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('Trình duyệt trả về đăng ký không hợp lệ.');
      }
      await dataClient.savePushSubscription(user.id, {
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      });
      setState('subscribed');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [dataClient, user, vapidPublicKey]);

  const unsubscribe = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        const endpoint = existing.endpoint;
        await existing.unsubscribe();
        await dataClient.removePushSubscription(endpoint);
      }
      setState('unsubscribed');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [dataClient]);

  return { state, error, busy, subscribe, unsubscribe };
}
