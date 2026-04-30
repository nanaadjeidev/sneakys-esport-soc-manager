// Service Worker for Web Push notifications

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data = {};
  try { data = event.data.json(); } catch { data = { title: 'New notification', body: event.data.text() }; }

  const options = {
    body: data.body || '',
    icon: '/favicon.jpg',
    badge: '/favicon.jpg',
    data: { url: data.url || '/' },
    vibrate: [100, 50, 100],
    // Action buttons shown on the notification (Chromium desktop + Android Chrome)
    actions: [
      { action: 'view', title: 'View' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Esports Uni Hub', options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  // Dismiss action - just close, no navigation
  if (event.action === 'dismiss') return;

  // 'view' action or clicking the notification body - navigate to the URL
  const url = event.notification.data?.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // Focus an existing tab if one is open on this origin
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      // Otherwise open a new tab
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});
