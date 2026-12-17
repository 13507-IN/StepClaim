'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/apiClient';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function usePushNotifications() {
  const [isSupported, setIsSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncSubscriptionState = useCallback(async () => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      setIsSupported(false);
      return;
    }

    setIsSupported(true);
    setPermission(Notification.permission);

    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (!reg) {
        setIsSubscribed(false);
        return;
      }
      const existing = await reg.pushManager.getSubscription();
      setIsSubscribed(Boolean(existing));
    } catch {
      setIsSubscribed(false);
    }
  }, []);

  useEffect(() => {
    void syncSubscriptionState();
  }, [syncSubscriptionState]);

  const subscribe = useCallback(async (): Promise<boolean> => {
    setError(null);
    setLoading(true);
    try {
      if (
        typeof window === 'undefined' ||
        !('Notification' in window) ||
        !('serviceWorker' in navigator) ||
        !('PushManager' in window)
      ) {
        setError('Push notifications are not supported on this browser.');
        return false;
      }

      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        setError('Notification permission was denied.');
        return false;
      }

      let reg = await navigator.serviceWorker.getRegistration('/');
      if (!reg) {
        reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      }
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const keyRes = await apiClient.get<{ success: boolean; data: { publicKey: string } }>(
          '/notifications/vapid-public-key',
        );
        const publicKey = keyRes.data?.data?.publicKey;
        if (!publicKey) {
          throw new Error('Could not retrieve push server key.');
        }

        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const json = sub.toJSON();
      await apiClient.post('/notifications/subscribe', {
        endpoint: json.endpoint,
        keys: json.keys,
      });

      setIsSubscribed(true);
      return true;
    } catch (err: any) {
      console.error('Push subscription error:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to enable push alerts.');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const unsubscribe = useCallback(async (): Promise<void> => {
    setError(null);
    setLoading(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe();
        await apiClient.delete('/notifications/subscribe', { data: { endpoint } }).catch(() => {});
      }
      setIsSubscribed(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to disable push alerts.');
    } finally {
      setLoading(false);
    }
  }, []);

  const sendTestPush = useCallback(async (): Promise<boolean> => {
    setError(null);
    setLoading(true);
    try {
      await apiClient.post('/notifications/test');
      return true;
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to send test alert.');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    isSupported,
    permission,
    isSubscribed,
    loading,
    error,
    subscribe,
    unsubscribe,
    sendTestPush,
    refresh: syncSubscriptionState,
  };
}
