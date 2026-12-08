const STATIC_CACHE = 'edulink-static-v4';
const PAGE_CACHE = 'edulink-pages-v4';
const ALLOWED_CACHES = [STATIC_CACHE, PAGE_CACHE];
const PRECACHE_URLS = ['/portal', '/manifest.webmanifest'];
const PORTAL_NETWORK_TIMEOUT_MS = 3500;

const IS_LOCAL_DEV_HOST =
  self.location.hostname === 'localhost' ||
  self.location.hostname === '127.0.0.1' ||
  self.location.hostname.endsWith('.localhost') ||
  self.location.hostname.endsWith('.trycloudflare.com') ||
  self.location.hostname.endsWith('.ngrok-free.app');

function fetchWithTimeout(request, timeoutMs) {
  if (typeof AbortController === 'undefined') {
    return fetch(request);
  }
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(request, { signal: controller.signal }).finally(() => clearTimeout(timerId));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PAGE_CACHE).then((cache) =>
      Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          fetchWithTimeout(new Request(url, { cache: 'reload' }), PORTAL_NETWORK_TIMEOUT_MS).then(
            (response) => {
              if (response && response.ok) {
                return cache.put(url, response);
              }
              return undefined;
            }
          )
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ALLOWED_CACHES.includes(key))
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(pathname) {
  return (
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/icons/') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/favicon.ico'
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Ignora pedidos cross-origin, APIs autenticadas, HMR e rotas administrativas
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/ops') ||
    url.pathname.startsWith('/_next/webpack-hmr')
  ) {
    return;
  }

  // 1. Assets estáticos do Next.js e ícones:
  // Em dev/túnel, usa Network-First com fallback; em produção usa Cache-First para rapidez em 3G/4G.
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) => {
        if (IS_LOCAL_DEV_HOST) {
          return fetchWithTimeout(request, PORTAL_NETWORK_TIMEOUT_MS)
            .then((response) => {
              if (response && response.ok && response.type === 'basic') {
                cache.put(request, response.clone());
              }
              return response;
            })
            .catch(() => cache.match(request));
        }
        return cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request).then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone());
            }
            return response;
          });
        });
      })
    );
    return;
  }

  // 2. Navegação do Portal PWA (/portal): Network-First com timeout curto (3,5s) para evitar bloqueio em 3G lento ("lie-fi")
  if (request.mode === 'navigate' && url.pathname.startsWith('/portal')) {
    event.respondWith(
      fetchWithTimeout(request, PORTAL_NETWORK_TIMEOUT_MS)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(PAGE_CACHE).then((cache) => cache.put('/portal', copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('/portal'))
        )
    );
  }
});
