/* Mama Dish PWA & Web Push Service Worker */
const CACHE_NAME = 'mama-dish-shell-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      ),
    ])
  );
});

// Lightweight pass-through fetch handler so Android Chrome recognizes full PWA installability
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_next/')) return;
});

// Handle server-sent Web Push payloads
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Mama',
    body: "I already picked what you're eating tonight. Just come look.",
    url: '/',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: parsed.title || payload.title,
          body: parsed.body || payload.body,
          url: parsed.url || '/',
        };
      }
    } catch {
      const txt = event.data.text();
      if (txt) payload.body = txt;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-192.png',
      badge: '/favicon.png',
      tag: 'mama-dish-nudge',
      renotify: true,
      vibrate: [180, 100, 180],
      data: { url: payload.url || '/' },
    })
  );
});

// Handle client-triggered scheduled & test Mama nudges via Service Worker registration
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'SHOW_MAMA_NOTIFICATION') return;
  const title = data.title || 'Mama';
  const body = data.body || "Come see tonight's plate before you open a delivery app.";
  const url = data.url || '/';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/favicon.png',
      tag: data.tag || 'mama-dish-nudge',
      renotify: true,
      vibrate: [180, 100, 180],
      data: { url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
