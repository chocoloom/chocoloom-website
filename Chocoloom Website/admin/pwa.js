/**
 * Chocoloom Admin Panel - Progressive Web App (PWA) Controller
 * Enables using the Admin Panel in TWO ways:
 *   1. Website (browser at /admin)
 *   2. Standalone Installable App (Android, iOS, macOS, Windows)
 * Dedicated exclusively to the Admin Panel for receiving & managing live orders.
 */

(function () {
    'use strict';

    // 1. Ensure mobile-friendly viewport with pinch-to-zoom support
    function ensureZoomEnabled() {
        let metaViewport = document.querySelector('meta[name="viewport"]');
        if (!metaViewport) {
            metaViewport = document.createElement('meta');
            metaViewport.name = 'viewport';
            document.head.appendChild(metaViewport);
        }
        metaViewport.setAttribute(
            'content',
            'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=5.0, user-scalable=yes, viewport-fit=cover'
        );
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ensureZoomEnabled);
    } else {
        ensureZoomEnabled();
    }

    // 2. Service Worker Registration (Production only - bypass on localhost)
    if ('serviceWorker' in navigator) {
        const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname) ||
            window.location.hostname.endsWith('.local') ||
            window.location.protocol === 'file:';

        if (isLocalHost) {
            navigator.serviceWorker.getRegistrations().then((registrations) => {
                for (let reg of registrations) {
                    reg.unregister().then(() => console.log('[Chocoloom Admin PWA] Unregistered dev service worker'));
                }
            }).catch(() => { });
            if ('caches' in window) {
                caches.keys().then((keys) => {
                    keys.forEach((k) => caches.delete(k));
                }).catch(() => { });
            }
        } else {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('./sw.js')
                    .then((registration) => {
                        registration.update();
                        console.log('[Chocoloom Admin PWA] Service Worker registered:', registration.scope);
                    })
                    .catch((error) => {
                        console.warn('[Chocoloom Admin PWA] Service Worker registration failed:', error);
                    });
            });
        }
    }

    // 3. Install Prompt & Standalone App Detection
    let deferredInstallPrompt = null;
    let isAppAlreadyInstalled =
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true ||
        (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());

    function updateInstallButtonsUI() {
        const btns = document.querySelectorAll('.admin-install-app-btn');
        btns.forEach((btn) => {
            if (isAppAlreadyInstalled) {
                btn.classList.add('installed');
                btn.title = 'Running in Chocoloom Admin App Mode';
                const label = btn.querySelector('.install-btn-label');
                if (label) label.textContent = 'App Mode';
            } else if (deferredInstallPrompt) {
                btn.classList.add('ready');
                btn.title = 'Install Chocoloom Admin as a standalone App';
                const label = btn.querySelector('.install-btn-label');
                if (label) label.textContent = 'Install App';
            }
        });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        console.log('[Chocoloom Admin PWA] Captured beforeinstallprompt event!');
        updateInstallButtonsUI();
        window.dispatchEvent(new CustomEvent('chocoloom-admin-install-available'));

        const dismissedTime = localStorage.getItem('chocoloom_admin_pwa_dismissed');
        const now = Date.now();
        const oneDay = 24 * 60 * 60 * 1000;

        if (!dismissedTime || (now - parseInt(dismissedTime, 10)) > oneDay) {
            setTimeout(showInstallBanner, 1800);
        }
    });

    // Global trigger function to install Admin Panel as an App
    window.installChocoloomApp = async function () {
        if (deferredInstallPrompt) {
            deferredInstallPrompt.prompt();
            const { outcome } = await deferredInstallPrompt.userChoice;
            console.log('[Chocoloom Admin PWA] Install prompt outcome:', outcome);
            if (outcome === 'accepted') {
                hideInstallBanner();
            }
            deferredInstallPrompt = null;
            updateInstallButtonsUI();
        } else {
            if (isAppAlreadyInstalled) {
                showToastMessage('Chocoloom Admin is already running as an installed App!');
                return;
            }

            const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
            if (isIOS) {
                showToastMessage('Tap Share (↑) in Safari, then tap "Add to Home Screen" to install Chocoloom Admin App');
            } else {
                showToastMessage('Open browser menu (⋮) and choose "Install Chocoloom Admin" or "Add to Home Screen"');
            }
        }
    };

    window.addEventListener('appinstalled', () => {
        console.log('[Chocoloom Admin PWA] Chocoloom Admin App installed!');
        deferredInstallPrompt = null;
        isAppAlreadyInstalled = true;
        hideInstallBanner();
        updateInstallButtonsUI();
        showToastMessage('Chocoloom Admin App installed! Open it anytime from your Home Screen or Apps.');
    });

    // 4. Admin-Specific Install Banner
    function showInstallBanner() {
        if (isAppAlreadyInstalled || document.getElementById('chocoloomPwaInstallBanner')) return;

        const banner = document.createElement('div');
        banner.id = 'chocoloomPwaInstallBanner';
        banner.className = 'chocoloom-pwa-banner';
        banner.innerHTML = `
            <div class="pwa-banner-content">
                <img src="assets/icons/icon-192x192.png" alt="Chocoloom Admin App" class="pwa-banner-icon">
                <div class="pwa-banner-text">
                    <span class="pwa-banner-title">Install Chocoloom Admin App</span>
                    <span class="pwa-banner-desc">Dedicated Order Receiver with live sound alerts</span>
                </div>
                <div class="pwa-banner-actions">
                    <button type="button" class="pwa-install-btn" id="pwaTriggerInstallBtn">
                        <i class="fa-solid fa-download"></i> Install
                    </button>
                    <button type="button" class="pwa-close-btn" id="pwaDismissBannerBtn" aria-label="Close">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(banner);

        document.getElementById('pwaTriggerInstallBtn').addEventListener('click', () => {
            window.installChocoloomApp();
        });

        document.getElementById('pwaDismissBannerBtn').addEventListener('click', () => {
            hideInstallBanner();
            localStorage.setItem('chocoloom_admin_pwa_dismissed', Date.now().toString());
        });

        setTimeout(() => {
            banner.classList.add('visible');
        }, 50);
    }

    function hideInstallBanner() {
        const banner = document.getElementById('chocoloomPwaInstallBanner');
        if (banner) {
            banner.classList.remove('visible');
            setTimeout(() => banner.remove(), 400);
        }
    }

    function showToastMessage(msg) {
        if (typeof window.showToast === 'function') {
            window.showToast(msg, 'fa-solid fa-mobile-screen-button', '#7c5cfc');
            return;
        }
        let toast = document.getElementById('chocoloomPwaToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'chocoloomPwaToast';
            toast.className = 'chocoloom-pwa-toast';
            document.body.appendChild(toast);
        }
        toast.textContent = msg;
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, 4500);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', updateInstallButtonsUI);
    } else {
        updateInstallButtonsUI();
    }

    window.ChocoloomPWA = {
        install: window.installChocoloomApp,
        isInstalled: () => isAppAlreadyInstalled
    };
})();
