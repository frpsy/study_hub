const lectures = /*LECTURES*/;
const files = ['./', 'index.html', 'reader-index.json?v=VERSION', 'assets/reader-leaf.svg', 'assets/reader-hills.svg', 'assets/reader.css?v=VERSION', 'assets/reader.js?v=VERSION',
  'assets/fonts/pretendard-variable-subset.woff2', ...lectures];
const cacheName = 'study-home-static-reader-VERSION';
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
