const CACHE_NAME = 'sitebzz-v9';
const APP_SHELL_URLS = ['./', './index.html', './manifest.json', './icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isViteInternalPath(url) {
  const path = url.pathname;
  return (
    path.startsWith('/@') ||
    path.startsWith('/src/') ||
    path.startsWith('/node_modules/') ||
    url.searchParams.has('t') ||
    url.searchParams.has('import') ||
    url.searchParams.has('v')
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Skip non-http(s), Google OAuth / Drive APIs, external URLs, and Vite dev-server module paths
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (
    url.hostname === 'accounts.google.com' ||
    url.hostname === 'googleapis.com' ||
    url.hostname.endsWith('.googleapis.com')
  ) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (isViteInternalPath(url)) return;

  // Navigation requests: Network-first with offline cache fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copyReq = response.clone();
            const copyIndex = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => {
                cache.put(request, copyReq).catch(() => {});
                cache.put('./index.html', copyIndex).catch(() => {});
              })
              .catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match('./index.html') || caches.match('./'))
        )
    );
    return;
  }

  // Same-origin static assets: Stale-while-revalidate for fast offline jobsite loading
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const networkFetch = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || networkFetch;
    })
  );
});
