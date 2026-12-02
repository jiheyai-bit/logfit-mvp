'use strict';

const CACHE_NAME = 'logfit-shell-v6';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './scripts/logfit-avatar.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith('logfit-shell-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isBridgeRequest = url.hostname === '127.0.0.1' && url.port === '8787';
  if (isBridgeRequest || url.origin !== self.location.origin) {
    event.respondWith(fetch(request));
    return;
  }

  const isNavigation = request.mode === 'navigate';
  const isUpdateSensitive = isNavigation || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/manifest.webmanifest');
  if (isUpdateSensitive) {
    event.respondWith(
      // no-store skips the browser HTTP cache, so a plain reload always gets the newest page.
      fetch(request.url, { cache: 'no-store' }).then((response) => {
        // iOS는 리다이렉트를 거친 응답으로 내비게이션을 열 수 없으므로 ("has redirections" 오류)
        // 본문만 꺼내 깨끗한 응답으로 다시 만든다.
        const sanitize = response.redirected
          ? response.blob().then((body) => new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers }))
          : Promise.resolve(response);
        return sanitize.then((clean) => {
          if (clean.ok) {
            const copy = clean.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return clean;
        });
      }).catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    }))
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) { payload = { body: event.data ? event.data.text() : '' }; }
  const options = {
    body: payload.body || '오늘의 운동 제안을 확인해 주세요.',
    icon: payload.icon || './assets/icons/icon-192.png',
    badge: payload.badge || './assets/icons/icon-192.png',
    tag: payload.tag || 'logfit-suggestion',
    data: payload.data || {},
    actions: payload.actions || [{ action: 'open-coach', title: '제안 확인' }]
  };
  event.waitUntil(self.registration.showNotification(payload.title || 'LogFit', options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url || './';
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
    const existing = clientList.find((client) => 'focus' in client);
    if (existing) { existing.navigate(target); return existing.focus(); }
    return clients.openWindow(target);
  }));
});
