import { formatCurrencyAmount, getCountryById } from './countries';

interface NudgeMessage {
  title: string;
  body: string;
}

const LAST_NUDGE_KEY = 'mama_web_last_nudge_slot_v1';
const WEB_ENDPOINT_KEY = 'mama_web_push_id_v1';
let previewCursor = 0;
let swRegPromise: Promise<ServiceWorkerRegistration | null> | null = null;

function getLocalDeliveryApp(countryId: string): string {
  switch ((countryId || '').toUpperCase()) {
    case 'NG':
      return 'Chowdeck';
    case 'GB':
    case 'UK':
      return 'Deliveroo';
    case 'US':
    case 'CA':
      return 'DoorDash';
    case 'GH':
      return 'Bolt Food';
    case 'KE':
      return 'Glovo';
    case 'ZA':
      return 'Mr D';
    default:
      return 'Uber Eats';
  }
}

export function buildMamaNudgePool(
  countryId: string,
  remainingBudget: number,
  stapleItem = 'eggs'
): NudgeMessage[] {
  const country = getCountryById(countryId);
  const item1 = stapleItem.toLowerCase();
  const budgetLeft = formatCurrencyAmount(remainingBudget, country.id);
  const hasBudget = remainingBudget > 0;

  const countryCoach: NudgeMessage =
    country.id === 'NG'
      ? {
          title: 'Mama',
          body: hasBudget
            ? `Cooking with your ${item1} in 12 mins or ordering out tonight? Tap in to keep your goal & ${budgetLeft} on track.`
            : `Abeg come see the 12-minute plate I picked with your ${item1} — or snap whatever you order tonight.`,
        }
      : country.id === 'GH'
      ? {
          title: 'Mama',
          body: `Chale, cooking with your ${item1} or grabbing food outside tonight? Come keep your streak moving.`,
        }
      : {
          title: 'Mama',
          body: hasBudget
            ? `Cooking with your ${item1} in 14 mins or ordering out tonight? Both count — you've got ${budgetLeft} left this week.`
            : `Cooking fast with your ${item1} or ordering delivery tonight? Snap your plate in 3 seconds to keep your streak.`,
        };

  return [
    {
      title: 'Mama',
      body: "I already picked what you're eating tonight — cook fast or order smart. Come look.",
    },
    countryCoach,
    {
      title: 'Mama',
      body: "It's lunch time. Coffee is not lunch — grab a 12-minute plate or snap what you bought.",
    },
    {
      title: 'Mama',
      body: "Closing the fridge and reopening it won't spawn new food. Tap here.",
    },
    {
      title: 'Mama',
      body: hasBudget
        ? `You still have ${budgetLeft} left in your week — let Mama pick tonight's dinner in 5 seconds.`
        : 'Busy evening? Open Mama Dish for a 1-tap Smart Order guide or a 12-minute skillet meal.',
    },
  ];
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function getOrCreateBrowserPushId(): string {
  try {
    const existing = localStorage.getItem(WEB_ENDPOINT_KEY);
    if (existing) return existing;
    const created = `web:${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(WEB_ENDPOINT_KEY, created);
    return created;
  } catch {
    return `web:${Date.now()}`;
  }
}

export function registerMamaServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegPromise) {
    swRegPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => null);
  }
  return swRegPromise;
}

export function isWebNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function showMamaWebNotification(title: string, body: string): Promise<boolean> {
  if (!isWebNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }
  try {
    const reg = await registerMamaServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/favicon.png',
        tag: 'mama-dish-nudge',
      });
      return true;
    }
  } catch {
    // fallback to standard Notification API
  }
  try {
    new Notification(title, {
      body,
      icon: '/icon-192.png',
    });
    return true;
  } catch {
    return false;
  }
}

export async function enableWebNotifications(countryId: string): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!isWebNotificationSupported()) return 'unsupported';

  let permission = Notification.permission;
  if (permission !== 'granted') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return 'denied';
    }
  }
  if (permission !== 'granted') return 'denied';

  const reg = await registerMamaServiceWorker();
  let endpoint = getOrCreateBrowserPushId();
  let keys: { p256dh?: string; auth?: string } | undefined;

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (reg && 'pushManager' in reg && vapidPublicKey) {
    try {
      const existingSub = await reg.pushManager.getSubscription();
      const sub =
        existingSub ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
        }));
      const json = sub.toJSON();
      if (json.endpoint) endpoint = json.endpoint;
      if (json.keys) keys = json.keys;
    } catch {
      // Browser doesn't have VAPID push configured yet; local SW notifications still work
    }
  }

  fetch('/api/push/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'register',
      endpoint,
      keys,
      country: countryId,
    }),
  }).catch(() => {});

  return 'granted';
}

export async function disableWebNotifications(countryId: string): Promise<void> {
  const endpoint = getOrCreateBrowserPushId();
  try {
    const reg = await registerMamaServiceWorker();
    const existingSub = await reg?.pushManager?.getSubscription();
    if (existingSub) {
      await existingSub.unsubscribe().catch(() => {});
    }
  } catch {
    // ignore
  }
  fetch('/api/push/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'unregister',
      endpoint,
      country: countryId,
    }),
  }).catch(() => {});
}

export async function sendTestWebNudge(
  countryId: string,
  remainingBudget: number,
  stapleItem?: string
): Promise<'sent' | 'denied' | 'unsupported'> {
  const res = await enableWebNotifications(countryId);
  if (res !== 'granted') return res;

  const pool = buildMamaNudgePool(countryId, remainingBudget, stapleItem || 'eggs');
  const pick = pool[previewCursor % pool.length];
  previewCursor += 1;

  const ok = await showMamaWebNotification(pick.title, pick.body);
  return ok ? 'sent' : 'denied';
}

/**
 * Checks meal-time windows (Lunch 12:15–14:15 & Dinner 18:45–21:30) while notifications are enabled
 * so web/PWA users get timely Mama meal nudges without duplicates on the same slot.
 */
export function checkAndFireScheduledWebNudge(opts: {
  enabled: boolean;
  countryId: string;
  remainingBudget: number;
  stapleItem?: string;
  todayPct: number;
}): void {
  if (!opts.enabled || !isWebNotificationSupported() || Notification.permission !== 'granted') {
    return;
  }
  const now = new Date();
  const hm = now.getHours() * 60 + now.getMinutes();
  const isLunchWindow = hm >= 12 * 60 + 25 && hm <= 14 * 60 + 15;
  const isDinnerWindow = hm >= 19 * 60 + 10 && hm <= 21 * 60 + 30;
  if (!isLunchWindow && !isDinnerWindow) return;
  if (opts.todayPct >= 100) return;

  const slotKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${
    isLunchWindow ? 'lunch' : 'dinner'
  }`;
  try {
    if (localStorage.getItem(LAST_NUDGE_KEY) === slotKey) return;
    localStorage.setItem(LAST_NUDGE_KEY, slotKey);
  } catch {
    return;
  }

  const pool = buildMamaNudgePool(opts.countryId, opts.remainingBudget, opts.stapleItem);
  const pick = isLunchWindow ? pool[2] : pool[(now.getDay() + 1) % pool.length];
  void showMamaWebNotification(pick.title, pick.body);
}
