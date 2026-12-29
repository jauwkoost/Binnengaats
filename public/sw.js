// Alleen voor seintjes; de vloot zelf wordt altijd vers opgehaald.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.titel || 'Binnengaats', { body: d.tekst || '', icon: 'icoon-192.png', badge: 'badge.png', tag: 'schip-' + d.mmsi, renotify: true, data: { mmsi: d.mmsi } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('./' + (e.notification.data && e.notification.data.mmsi ? '#' + e.notification.data.mmsi : '')));
});
