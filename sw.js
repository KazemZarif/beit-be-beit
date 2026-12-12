const CACHE_NAME = 'beit-be-beit-v7';
const APP_FILES = ['./', './index.html', './manifest.webmanifest', './app-icon.svg', './assets/santur-concertino.mp3'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;

  const audioUrl = new URL('./assets/santur-concertino.mp3', self.location).href;
  if (requestUrl.href === audioUrl) {
    event.respondWith(caches.open(CACHE_NAME).then(async cache => {
      const audio = await cache.match(audioUrl);
      if (!audio) return fetch(event.request);
      const range = event.request.headers.get('range');
      if (!range) return audio;
      const bytes = await audio.arrayBuffer();
      const match = range.match(/bytes=(\d*)-(\d*)/);
      if (!match) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.byteLength}` } });
      const start = match[1] ? Number(match[1]) : Math.max(0, bytes.byteLength - Number(match[2] || bytes.byteLength));
      const end = match[1] ? Math.min(Number(match[2] || bytes.byteLength - 1), bytes.byteLength - 1) : bytes.byteLength - 1;
      if (start >= bytes.byteLength || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.byteLength}` } });
      return new Response(bytes.slice(start, end + 1), { status: 206, headers: { 'Content-Type': audio.headers.get('Content-Type') || 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${bytes.byteLength}`, 'Content-Length': String(end - start + 1) } });
    }));
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()));
      return response;
    }).catch(() => caches.match(event.request).then(cached => cached || caches.match('./index.html'))));
    return;
  }

  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()));
    return response;
  })));
});
