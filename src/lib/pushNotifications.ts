import { deleteToken, getToken, onMessage, type MessagePayload } from 'firebase/messaging';
import { getFirebaseMessaging } from './firebase';
import { registerDeviceToken, deleteDeviceToken } from './endpoints';

export type PushReadinessReason = 'ready' | 'unsupported' | 'needs_install' | 'denied' | 'missing_public_key';

export interface PushReadinessInput {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  permission: NotificationPermission;
  publicKey?: string;
  /** iPhone/iPad browser tab (not the installed Home Screen app). iOS only exposes push to installed web apps. */
  needsInstall?: boolean;
}

export interface PushReadiness {
  ready: boolean;
  reason: PushReadinessReason;
  message?: string;
}

export interface DeviceTokenBody {
  token: string;
  platform: 'web';
}

export interface RegisterPushResult {
  token: string;
  permission: NotificationPermission;
}

const env = (import.meta as ImportMeta & { env?: ImportMetaEnv }).env;
// FCM "Web Push certificate" public key (Firebase console → Cloud Messaging → Web Push
// certificates). This is the PUBLIC half of the VAPID key pair — safe to ship in the
// client, exactly like the firebaseConfig in ./firebase.ts. Hardcoded as the default so
// push still works when the env var is unset; override per-deploy via VITE_WEB_PUSH_PUBLIC_KEY.
const DEFAULT_PUSH_PUBLIC_KEY =
  'BCaooAEmAU05cZSrZucGK9K79lCrnAWRrjhOc5MZcK8rxYnUuYkmC3bzuP1XwQdj91JQ7kcyj5m7sytCiPWAHdo';
export const PUSH_PUBLIC_KEY: string =
  env?.VITE_WEB_PUSH_PUBLIC_KEY?.trim() || DEFAULT_PUSH_PUBLIC_KEY;
const SERVICE_WORKER_PATH = '/firebase-messaging-sw.js';
const DEVICE_TOKEN_KEY = 'md_fcm_token';

export function getPushReadiness(input: PushReadinessInput): PushReadiness {
  if (input.needsInstall && (!input.hasPushManager || !input.hasNotification)) {
    return {
      ready: false,
      reason: 'needs_install',
      message: 'On iPhone, push only works from the installed app. Tap Share, then "Add to Home Screen", open Meal Direct Rider from your Home Screen, and turn Push on there.',
    };
  }

  if (!input.hasServiceWorker || !input.hasPushManager || !input.hasNotification) {
    return {
      ready: false,
      reason: 'unsupported',
      message: 'Push notifications are not supported by this browser.',
    };
  }

  if (input.permission === 'denied') {
    return {
      ready: false,
      reason: 'denied',
      message: 'Notifications are blocked for this browser. Enable them in browser settings first.',
    };
  }

  if (!input.publicKey?.trim()) {
    return {
      ready: false,
      reason: 'missing_public_key',
      message: 'Push notifications are not configured for this deployment.',
    };
  }

  return { ready: true, reason: 'ready' };
}

export function getBrowserPushReadiness(publicKey = PUSH_PUBLIC_KEY): PushReadiness {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      ready: false,
      reason: 'unsupported',
      message: 'Push notifications are only available in the browser.',
    };
  }

  return getPushReadiness({
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPushManager: 'PushManager' in window,
    hasNotification: 'Notification' in window,
    permission: 'Notification' in window ? Notification.permission : 'denied',
    publicKey,
    needsInstall: isIosBrowserTab(),
  });
}

/** True on iOS/iPadOS when running in a normal Safari tab rather than the installed Home Screen app. */
export function isIosBrowserTab(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
    || window.matchMedia?.('(display-mode: standalone)').matches === true;
  return ios && !standalone;
}

/** Turn a raw Firebase/browser failure into something a rider can act on. */
export function describePushError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? '';
  const message = error instanceof Error ? error.message : '';
  if (code === 'messaging/permission-blocked' || /blocked/i.test(message)) {
    return 'Notifications are blocked for this site. Open your browser settings, allow notifications for this site, then try again.';
  }
  if (code === 'messaging/token-subscribe-failed' || code === 'messaging/token-unsubscribe-failed') {
    return 'Your browser could not connect to the push service. Check your internet connection, turn off any VPN or data saver, and try again.';
  }
  if (code === 'messaging/failed-service-worker-registration' || code === 'messaging/sw-registration-expected') {
    return 'Push could not start its background worker. Close other tabs of this app, reload the page, and try again.';
  }
  if (code === 'messaging/unsupported-browser') {
    return 'This browser does not support push notifications. Try Chrome on Android or the installed app on iPhone.';
  }
  return message || 'Could not turn on push notifications.';
}

export function buildDeviceTokenBody(token: string): DeviceTokenBody {
  return { token, platform: 'web' };
}

function storeToken(token: string): void {
  try {
    localStorage.setItem(DEVICE_TOKEN_KEY, token);
  } catch {
    /* storage unavailable (private mode / SSR) — token still registered server-side */
  }
}

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(DEVICE_TOKEN_KEY);
  } catch {
    return null;
  }
}

function clearStoredToken(): void {
  try {
    localStorage.removeItem(DEVICE_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_PATH);
  return existing ?? navigator.serviceWorker.register(SERVICE_WORKER_PATH);
}

export async function enablePushNotifications(publicKey = PUSH_PUBLIC_KEY): Promise<RegisterPushResult> {
  const readiness = getBrowserPushReadiness(publicKey);
  if (!readiness.ready) throw new Error(readiness.message);

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(permission === 'denied'
      ? 'Notifications are blocked for this browser.'
      : 'Notification permission was not granted.');
  }

  const messaging = await getFirebaseMessaging();
  if (!messaging) throw new Error('Push notifications are not supported by this browser.');

  const registration = await getServiceWorkerRegistration();
  const token = await getToken(messaging, {
    vapidKey: publicKey,
    serviceWorkerRegistration: registration,
  });
  if (!token) throw new Error('Could not obtain a device token for push notifications.');

  await registerDeviceToken(token);
  storeToken(token);

  return { token, permission };
}

/** Re-register is needed when the account wants push, the browser already allows it, and
 *  push is supported. Never prompts: only a granted permission qualifies. */
export function shouldResyncPush(pushEnabled: boolean | undefined, readiness: PushReadiness): boolean {
  return Boolean(pushEnabled) && readiness.ready && typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

/**
 * Logout deletes this device's token but the account keeps pushEnabled=true on the server,
 * so after the next login Settings shows push ON while nothing is registered. Call this once
 * per login to put a fresh token on the backend (tokens also rotate on their own).
 */
export async function syncPushRegistration(pushEnabled: boolean | undefined): Promise<boolean> {
  if (!shouldResyncPush(pushEnabled, getBrowserPushReadiness())) return false;
  try {
    await enablePushNotifications();
    return true;
  } catch {
    return false;
  }
}

export async function disablePushNotifications(): Promise<void> {
  const token = readStoredToken();
  try {
    if (token) await deleteDeviceToken(token);
  } finally {
    const messaging = await getFirebaseMessaging();
    if (messaging) {
      await deleteToken(messaging).catch(() => {
        /* token may already be gone — clearing local state below is enough */
      });
    }
    clearStoredToken();
  }
}

/** Subscribe to foreground pushes (tab focused). Returns an unsubscribe fn. */
export function initForegroundMessaging(handler: (payload: MessagePayload) => void): () => void {
  let unsubscribe = () => {};
  let cancelled = false;

  getFirebaseMessaging().then((messaging) => {
    if (!messaging || cancelled) return;
    unsubscribe = onMessage(messaging, handler);
  });

  return () => {
    cancelled = true;
    unsubscribe();
  };
}

/** Display foreground FCM messages in the operating system notification tray too.
 * Browsers do not show foreground messages automatically; they only reach onMessage. */
export async function showForegroundSystemNotification(payload: MessagePayload): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;

  const data = (payload.data ?? {}) as Record<string, string>;
  const title = payload.notification?.title || data.title || 'Meal Direct';
  const body = payload.notification?.body || data.body || 'You have a new rider update.';
  const registration = await navigator.serviceWorker.ready;
  await registration.showNotification(title, {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || data.aggregateId || 'meal-direct-rider',
    data: { url: data.linkPath || data.url || '/?view=notifications' },
  });
}
