// Chocoloom Admin Panel Progressive Web App (PWA) Service Worker
const CACHE_NAME = 'chocoloom-admin-v1.0.0';
const PRECACHE_ASSETS = [
    './',
    './index.html',
    './admin_styles.css',
    './admin.js',
    './data.js',
    './pwa.js',
    './manifest.json',
    './assets/logo.png',
    './assets/favicon.png',
    './assets/icons/icon-192x192.png',
    './assets/icons/icon-512x512.png',
    './assets/icons/apple-touch-icon.png'
];

// Install Event - Pre-cache core Admin shell assets
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(PRECACHE_ASSETS).catch((err) => {
                console.warn('[Admin SW] Pre-caching partial fail (will fetch on demand):', err);
            });
        }).then(() => self.skipWaiting())
    );
});

// Activate Event - Clean up outdated caches
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keyList) => {
            return Promise.all(
                keyList.map((key) => {
                    if (key !== CACHE_NAME) {
                        console.log('[Admin SW] Removing old cache:', key);
                        return caches.delete(key);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

// Fetch Event - Network-first for HTML & JS, Stale-while-revalidate for static assets
self.addEventListener('fetch', (event) => {
    const request = event.request;

    // Only handle GET requests
    if (request.method !== 'GET') return;

    const url = new URL(request.url);

    // Bypass API / database sync requests from caching
    if (url.pathname.includes('/save_catalog') ||
        url.pathname.includes('/api/') ||
        url.pathname.includes('/wp-json/') ||
        url.hostname.includes('supabase.co') ||
        url.hostname.includes('neon.tech')) {
        return;
    }

    // HTML Navigation requests: Network first, fall back to cached Admin shell
    if (request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')) {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    if (response.status === 200) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return response;
                })
                .catch(() => {
                    return caches.match(request).then((cachedResponse) => {
                        return cachedResponse || caches.match('./index.html') || caches.match('./admin.html') || caches.match('./');
                    });
                })
        );
        return;
    }

    // Static Assets (CSS, JS, Images, Fonts): Stale-while-revalidate
    event.respondWith(
        caches.match(request).then((cachedResponse) => {
            const fetchPromise = fetch(request).then((networkResponse) => {
                if (networkResponse && networkResponse.status === 200 && request.url.startsWith(self.location.origin)) {
                    const copy = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                }
                return networkResponse;
            }).catch(() => cachedResponse);

            return cachedResponse || fetchPromise;
        })
    );
});

// Handle notification click: focus existing Admin App/Tab or open it
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if ('focus' in client) {
                    return client.focus();
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow('./?mode=orders');
            }
        })
    );
});
