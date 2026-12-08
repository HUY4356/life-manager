/* Service Worker cho Life Manager.
 *
 * - Cache app shell (HTML/JS/CSS/icon) để mở app khi mất mạng.
 * - Không cache dữ liệu API trong Cache Storage: client.js lưu phản hồi GET vào
 *   IndexedDB theo từng người dùng, tránh lộ dữ liệu giữa các tài khoản trên cùng
 *   thiết bị và tránh cache các phản hồi 401.
 * - Không can thiệp request ghi (POST/PUT/PATCH/DELETE); các thao tác này do
 *   outbox trong app xử lý và đẩy lên /sync/push khi có mạng.
 */
const VERSION = 'v2';
const SHELL_CACHE = `lm-shell-${VERSION}`;
const SHELL_ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];

/**
 * Cache app shell + các asset được index.html tham chiếu.
 * Nhờ vậy lần đầu cài đặt xong vẫn mở được app khi offline, dù asset có hash của Vite.
 */
async function precacheShell() {
  const cache = await caches.open(SHELL_CACHE);
  await Promise.all(
    SHELL_ASSETS.map(async (url) => {
      try {
        await cache.add(url);
      } catch {
        // Một asset lỗi không được chặn các asset còn lại.
      }
    }),
  );

  try {
    const response = await fetch('/index.html', { cache: 'reload' });
    if (!response.ok) return;
    const html = await response.text();
    const assets = new Set();
    for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
      assets.add(match[1]);
    }
    await Promise.all(
      [...assets].map(async (url) => {
        try {
          await cache.add(url);
        } catch {
          // Bỏ qua asset lỗi.
        }
      }),
    );
  } catch {
    // Lần cài đặt đầu tiên khi đang offline: bỏ qua, các asset sẽ được cache dần.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    precacheShell()
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error('NETWORK_TIMEOUT')), ms);
    }),
  ]);
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await withTimeout(fetch(request), 6000);
    // Chỉ cache phản hồi thành công; lỗi cần trả nguyên trạng cho app xử lý.
    if (response && response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  if (cached) {
    // Cập nhật nền; asset của Vite có hash nên nội dung hiếm khi đổi.
    fetch(request)
      .then((response) => {
        if (response.ok) cache.put(request, response.clone());
      })
      .catch(() => undefined);
    return cached;
  }

  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API do app tự cache trong IndexedDB; service worker không giữ dữ liệu API.
  if (url.pathname.startsWith('/api/')) return;

  // Điều hướng SPA: luôn có index.html dự phòng khi offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      networkFirst(request).catch(async () => {
        const fallback = await caches.match('/index.html');
        return (
          fallback ??
          new Response('Bạn đang offline.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      }),
    );
    return;
  }

  // Tài nguyên tĩnh: cache-first, cập nhật nền.
  event.respondWith(cacheFirst(request));
});
