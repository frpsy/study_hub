---
permalink: /sw.js
layout: null
---
const lectures = ["lectures/mind-muscle-health-20240403.html", "lectures/hw4_kLaHOMg.html", "lectures/ENm40KZM1_g.html", "lectures/vNqK0GhTP6s.html", "lectures/ZCty0wvogDo.html", "lectures/2VTv6WW8Kn8.html", "lectures/kLizfh-5vuE.html"];
const files = [
  './', 'index.html', 'assets/reader.css?v=bea838c327fd', 'assets/reader.js?v=bea838c327fd',
  'assets/fonts/pretendard-variable-subset.woff2', ...lectures, ...["assets/reader/0.webp", "assets/reader/1.webp", "assets/reader/2.webp", "assets/reader/3.webp", "assets/reader/4.webp", "assets/reader/5.webp", "assets/reader/6.webp", "assets/reader/book-180.png", "assets/reader/book-192.png", "assets/reader/book-32.png", "assets/reader/book-512.png", "assets/reader/book.svg"]
];
const cacheName = 'study-home-static-reader-bea838c327fd';
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files.map(path => new Request(new URL(path, self.registration.scope), {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('study-home-static-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  url.hash = '';
  if (event.request.mode === 'navigate') url.search = '';
  if (event.request.method !== 'GET' || !files.some(path => new URL(path, self.registration.scope).href === url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(url.href, response.clone());
      return response;
    } catch {
      return cache.match(url.href);
    }
  })());
});
