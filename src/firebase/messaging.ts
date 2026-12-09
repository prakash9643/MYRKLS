import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getToken as getAppCheckToken,
  initializeAppCheck,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import { getMessaging, getToken, onMessage, type Messaging } from 'firebase/messaging';
import { getFirebaseWebConfig } from './config';

let firebaseApp: FirebaseApp | null = null;
let appCheck: AppCheck | null = null;
let messaging: Messaging | null = null;

const getApiUrl = (): string =>
  (import.meta.env.VITE_NOTIFICATION_API_URL as string | undefined)?.replace(/\/$/, '') ??
  'https://myrkls-admin.vercel.app';

const getFunctionsUrl = (): string | null => {
  const override = import.meta.env.VITE_FIREBASE_FUNCTIONS_BASE_URL as string | undefined;
  if (override?.trim()) return override.replace(/\/$/, '');
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
  return projectId ? `https://us-central1-${projectId}.cloudfunctions.net` : null;
};

const getAppCheck = (): AppCheck => {
  const siteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY as string | undefined;
  if (!firebaseApp || !siteKey) {
    throw new Error('Firebase App Check is not configured for notification requests.');
  }
  appCheck ??= initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaV3Provider(siteKey),
    isTokenAutoRefreshEnabled: true,
  });
  return appCheck;
};

const getFunctionHeaders = async (): Promise<Record<string, string>> => {
  const token = await getAppCheckToken(getAppCheck());
  return {
    'Content-Type': 'application/json',
    'X-Firebase-AppCheck': token.token,
  };
};

export const isPushSupported = (): boolean =>
  typeof window !== 'undefined' &&
  'Notification' in window &&
  'serviceWorker' in navigator &&
  'PushManager' in window;

export const initializeFirebaseMessaging = async (): Promise<string | null> => {
  const config = getFirebaseWebConfig();
  if (!config || !isPushSupported()) return null;

  firebaseApp ??= initializeApp({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    storageBucket: config.storageBucket,
    messagingSenderId: config.messagingSenderId,
    appId: config.appId,
  });
  const siteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY as string | undefined;
  if (siteKey) getAppCheck();
  messaging ??= getMessaging(firebaseApp);

  const workerParams = new URLSearchParams({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    storageBucket: config.storageBucket,
    messagingSenderId: config.messagingSenderId,
    appId: config.appId,
  });
  const registration = await navigator.serviceWorker.register(
    `/firebase-messaging-sw.js?${workerParams.toString()}`,
  );
  const token = await getToken(messaging, {
    vapidKey: config.vapidKey,
    serviceWorkerRegistration: registration,
  });
  return token;
};

export const registerPushSubscription = async (
  token: string,
  preferences: { transactional: boolean; marketing: boolean } = {
    transactional: true,
    marketing: true,
  },
): Promise<void> => {
  const sessionId = getOrCreateAnonymousId();
  const legacyResponse = await fetch(`${getApiUrl()}/api/notifications/subscriptions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token,
      platform: 'web',
      anonymousId: sessionId,
      preferences,
    }),
  });
  if (!legacyResponse.ok) throw new Error(`Push subscription failed: ${legacyResponse.status}`);

  const functionsUrl = getFunctionsUrl();
  if (functionsUrl) {
    const response = await fetch(`${functionsUrl}/registerPushSubscription`, {
      method: 'POST',
      headers: await getFunctionHeaders(),
      body: JSON.stringify({ token, sessionId }),
    });
    if (!response.ok) throw new Error(`Firebase subscription failed: ${response.status}`);
    const result = (await response.json()) as { subscriptionId?: string };
    if (!result.subscriptionId) throw new Error('Firebase returned no push subscription reference.');
    localStorage.setItem('myrkls_fcm_subscription_id', result.subscriptionId);
  }
};

export const removePushSubscription = async (token: string): Promise<void> => {
  const response = await fetch(`${getApiUrl()}/api/notifications/subscriptions`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (!response.ok) throw new Error(`Push unsubscribe failed: ${response.status}`);
  const functionsUrl = getFunctionsUrl();
  const subscriptionId = localStorage.getItem('myrkls_fcm_subscription_id');
  if (functionsUrl && subscriptionId) {
    const response = await fetch(`${functionsUrl}/updateAbandonedCartPreference`, {
      method: 'POST',
      headers: await getFunctionHeaders(),
      body: JSON.stringify({ subscriptionId, enabled: false }),
    });
    if (!response.ok) throw new Error(`Abandoned-cart opt-out failed: ${response.status}`);
  }
};

export const setAbandonedCartPreference = async (enabled: boolean): Promise<void> => {
  const functionsUrl = getFunctionsUrl();
  const subscriptionId = localStorage.getItem('myrkls_fcm_subscription_id');
  if (!functionsUrl || !subscriptionId) {
    throw new Error('Firebase push notifications are not configured for this storefront.');
  }
  const response = await fetch(`${functionsUrl}/updateAbandonedCartPreference`, {
    method: 'POST',
    headers: await getFunctionHeaders(),
    body: JSON.stringify({ subscriptionId, enabled }),
  });
  if (!response.ok) throw new Error(`Abandoned-cart preference update failed: ${response.status}`);
  localStorage.setItem('myrkls_abandoned_cart_opted_out', enabled ? 'false' : 'true');
};

export const requestPushPermission = async (): Promise<'granted' | 'denied' | 'default'> => {
  if (!isPushSupported()) return 'denied';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission;
  const token = await initializeFirebaseMessaging();
  if (token) await registerPushSubscription(token);
  return permission;
};

export const onForegroundNotification = (
  listener: (payload: { title?: string; body?: string; data?: Record<string, string> }) => void,
): (() => void) => {
  if (!messaging) return () => undefined;
  return onMessage(messaging, listener);
};

export const trackAbandonedCartActivity = async (
  cart: {
    cartId: string;
    items: Array<{
      productHandle: string;
      title: string;
      variant: string | null;
      quantity: number;
      unitPrice: string;
      currency: string;
      imageUrl: string | null;
    }>;
  },
): Promise<void> => {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const functionsUrl = getFunctionsUrl();
  if (!functionsUrl) return;

  let subscriptionId = localStorage.getItem('myrkls_fcm_subscription_id');
  if (!subscriptionId) {
    const token = await initializeFirebaseMessaging();
    if (!token) return;
    await registerPushSubscription(token);
    subscriptionId = localStorage.getItem('myrkls_fcm_subscription_id');
  }
  if (!subscriptionId) return;

  const response = await fetch(`${functionsUrl}/trackAbandonedCartActivity`, {
    method: 'POST',
    headers: await getFunctionHeaders(),
    body: JSON.stringify({
      event: cart.items.length > 0 ? 'activity' : 'clear',
      cartId: cart.cartId,
      sessionId: getOrCreateAnonymousId(),
      subscriptionId,
      items: cart.items,
    }),
  });
  if (!response.ok) {
    throw new Error(`Abandoned-cart tracking failed: ${response.status}`);
  }
};

const getOrCreateAnonymousId = (): string => {
  const key = 'myrkls_push_anonymous_id';
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem(key, id);
  return id;
};
