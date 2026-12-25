// Chocoloom Progressive Web App (PWA) Service Worker
const CACHE_NAME = 'chocoloom-cache-v1.8.53';
const PRECACHE_ASSETS = [
    './',
    './order.html',
    './index.html',
    './uni-chocoloom.html',
    './about.html',
    './product.html',
    './reference-photo.html',
    './styles.css',
    './app.js',
    './data.js',
    './manifest.json',
    './assets/sweet-surprise.mp3',
    './assets/logo.png',
    './assets/offline-dog.png',
    './assets/delivery-completed.png',
    './assets/categories/bento_ref_cake.webp',
    './assets/categories/bento_step_cake.webp',
    './assets/categories/bento_wave_box.webp',
    './assets/categories/bento_curated_cake.webp',
    './assets/diwali_poster_banner.jpg',
    './assets/craft_happy_moments.jpg',
    './assets/workshop_hero_banner.jpg',
    './assets/xmas_banner_bg.jpg',
    './assets/icons/icon-192x192.png',
    './assets/icons/icon-512x512.png',
    './assets/icons/apple-touch-icon.png'
];

// Install Event - Pre-cache core shell assets
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(PRECACHE_ASSETS).catch((err) => {
                console.warn('[ServiceWorker] Pre-caching partial fail (will fetch on demand):', err);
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
                        console.log('[ServiceWorker] Removing old cache:', key);
                        return caches.delete(key);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

// Fetch Event - Stale-while-revalidate for assets, Network-first for navigation
self.addEventListener('fetch', (event) => {
    const request = event.request;

    // Only handle GET requests
    if (request.method !== 'GET') return;

    const url = new URL(request.url);

    // Bypass Vercel Security Checkpoint, edge challenge paths, ping probes, and API/database sync requests
    if (url.pathname.startsWith('/_vercel/') ||
        url.pathname.startsWith('/.well-known/') ||
        url.pathname.startsWith('/cdn-cgi/') ||
        url.searchParams.has('ping') ||
        url.pathname.includes('/save_catalog') ||
        url.pathname.includes('/api/') ||
        (url.hostname.includes('supabase.co') && !url.pathname.includes('/storage/v1/object/public/')) ||
        url.hostname.includes('neon.tech')) {
        return;
    }

    // Bypass Range requests and video files so browser streaming/autoplay works natively (206 Partial Content)
    if (request.headers.has('range') || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url.pathname)) {
        return;
    }

    // HTML Navigation requests: Network first (bypass HTTP cache), fall back to cached HTML
    if (request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')) {
        event.respondWith(
            fetch(request, { cache: 'no-store' })
                .then((response) => {
                    if (response.status === 200) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return response;
                })
                .catch(() => {
                    return caches.match(request).then((cachedResponse) => {
                        return cachedResponse || caches.match('./order.html') || caches.match('./index.html');
                    });
                })
        );
        return;
    }

    // Core Stylesheets & Scripts: Network first (bypass HTTP cache) so UI/logic updates show immediately, cache fallback offline
    if (url.pathname.endsWith('.css') || url.pathname.endsWith('.js')) {
        event.respondWith(
            fetch(request, { cache: 'no-store' })
                .then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200 && request.url.startsWith(self.location.origin)) {
                        const copy = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return networkResponse;
                })
                .catch(() => caches.match(request))
        );
        return;
    }

    // Immutable Product Images (Cloudflare R2 & legacy Supabase Storage): Strict Cache-First (no background re-fetch)
    if (url.hostname.endsWith('.r2.dev') ||
        url.hostname === 'chocoloom-images-upload.chocoloom.workers.dev' ||
        (url.hostname.includes('supabase.co') && url.pathname.includes('/storage/v1/object/public/'))) {
        event.respondWith(
            caches.match(request).then((cachedResponse) => {
                if (cachedResponse) return cachedResponse;
                return fetch(request).then((networkResponse) => {
                    if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
                        const copy = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return networkResponse;
                }).catch(() => new Response('Resource offline', { status: 503, statusText: 'Offline' }));
            })
        );
        return;
    }

    // Static Media/Images/Fonts: Cache first with background revalidation
    event.respondWith(
        caches.match(request).then((cachedResponse) => {
            if (cachedResponse) {
                // Fetch in background to update cache (stale-while-revalidate)
                fetch(request).then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200) {
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, networkResponse));
                    }
                }).catch(() => {/* offline, ignore */ });
                return cachedResponse;
            }

            return fetch(request).then((networkResponse) => {
                if (networkResponse && networkResponse.status === 200 && request.url.startsWith(self.location.origin)) {
                    const copy = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                }
                return networkResponse;
            }).catch(() => {
                // Asset offline fallback
                return new Response('Resource offline', { status: 503, statusText: 'Offline' });
            });
        })
    );
});

// Handle Mobile Notification Tap - Focus existing app window or open store
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if ('focus' in client) return client.focus();
            }
            if (clients.openWindow) return clients.openWindow('./order.html');
        })
    );
});
