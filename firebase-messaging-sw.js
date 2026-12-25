// Gchat service worker: shows a notification when a message arrives while the app is closed or in the background.
// The push is sent by the Cloud Function in functions/index.js (data only, so the text is drawn here, once).

const HOME = '/Gchat/';

// The account signed in on this browser, as index.html stored it (null = signed out or unknown).
const currentUid = () => new Promise(resolve => {
  try {
    const open = indexedDB.open('gchat-push', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => resolve(null);
    open.onsuccess = () => {
      try {
        const get = open.result.transaction('kv').objectStore('kv').get('uid');
        get.onsuccess = () => { open.result.close(); resolve(get.result || null); };
        get.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    };
  } catch (e) { resolve(null); }
});

self.addEventListener('push', event => {
  let d = {};
  try { d = (event.data && event.data.json().data) || {}; } catch (e) { /* not ours: show the default text */ }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // The app is on screen: it already shows its own in-app alert.
    if (windows.some(c => c.visibilityState === 'visible' && c.url.includes(HOME))) return;
    // Details only when the push names its account and that account is signed in here. Otherwise
    // (also a push queued by the old server): no name, no text, no link to the chat.
    const uid = await currentUid();
    if (!d.recipientUid || !uid || d.recipientUid !== uid) d = {};
    await self.registration.showNotification(d.title || 'Gchat', {
      body: d.body || 'رسالة جديدة',
      icon: HOME + 'icons/icon-192.png',
      tag: d.chatId || 'gchat',   // one notification per chat, updated by newer messages
      renotify: true,
      vibrate: [200, 100, 200],
      dir: 'auto',
      data: { chatId: d.chatId || '', senderId: d.senderId || '' }
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const { chatId, senderId } = event.notification.data || {};
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = windows.find(c => c.url.includes(HOME));
    if (open) {
      if (chatId) open.postMessage({ type: 'open-chat', chatId, senderId });
      return open.focus();
    }
    const q = chatId ? '?chat=' + encodeURIComponent(chatId) + '&from=' + encodeURIComponent(senderId) : '';
    return self.clients.openWindow(HOME + q);
  })());
});

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
