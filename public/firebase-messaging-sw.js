importScripts(
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js'
);

const params = new URLSearchParams(location.search);
if (params.get('apiKey') && params.get('messagingSenderId')) {
  firebase.initializeApp({
    apiKey: params.get('apiKey'),
    authDomain: params.get('authDomain') || undefined,
    projectId: params.get('projectId') || undefined,
    storageBucket: params.get('storageBucket') || undefined,
    messagingSenderId: params.get('messagingSenderId'),
    appId: params.get('appId') || undefined,
  });

  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const title = payload.notification?.title || payload.data?.title || 'MYRKLS';
    const body = payload.notification?.body || payload.data?.body || '';
    const link = payload.data?.link || '/';
    return self.registration.showNotification(title, {
      body,
      icon: '/botanical_leaf_transparent.png',
      badge: '/botanical_leaf_transparent.png',
      data: { link },
    });
  });
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const target = new URL(link, self.location.origin).href;
      const existing = clients.find((client) => client.url.startsWith(self.location.origin));
      if (existing) {
        return existing.navigate(target).then((client) => client?.focus());
      }
      return self.clients.openWindow(target);
    })
  );
});
