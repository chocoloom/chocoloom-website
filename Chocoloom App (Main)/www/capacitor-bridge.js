/**
 * Chocoloom Android Native Bridge
 * Handles hardware back button, external intents (WhatsApp, phone, maps),
 * status bar styling, automatic device safe-area detection (notch & bottom nav),
 * and native app UX optimizations across all Android mobile phone devices.
 */
(function() {
    'use strict';

    console.log('[Chocoloom Native Bridge] Initialized.');

    // 1. Automatic Safe Area Insets Updater (Called from Native Android or Web probe)
    window.updateDeviceSafeAreas = function(top, bottom, left, right) {
        top = Math.max(0, parseInt(top, 10) || 0);
        bottom = Math.max(0, parseInt(bottom, 10) || 0);
        left = Math.max(0, parseInt(left, 10) || 0);
        right = Math.max(0, parseInt(right, 10) || 0);

        var root = document.documentElement;
        if (!root) return;

        root.style.setProperty('--safe-area-inset-top', top + 'px');
        root.style.setProperty('--safe-area-inset-bottom', bottom + 'px');
        root.style.setProperty('--safe-area-inset-left', left + 'px');
        root.style.setProperty('--safe-area-inset-right', right + 'px');
        root.style.setProperty('--device-bottom-nav-height', bottom + 'px');

        // Flag phones with 3-button navigation bar (typically >= 28px)
        var hasNavButtons = bottom >= 28;
        root.classList.toggle('has-nav-buttons', hasNavButtons);
        if (document.body) document.body.classList.toggle('has-nav-buttons', hasNavButtons);

        // Flag phones with notch / cutout (typically >= 28px)
        var hasNotch = top >= 28;
        root.classList.toggle('has-notch', hasNotch);
        if (document.body) document.body.classList.toggle('has-notch', hasNotch);

        console.log('[SafeAreas] Insets updated -> Top:', top, 'Bottom:', bottom, 'Left:', left, 'Right:', right, 'Buttons:', hasNavButtons);
    };

    // 2. Continuous Automatic Insets Verification (Fallback Engine)
    function autoDetectSafeAreas() {
        // Read exact native Android insets if exposed by MainActivity
        if (window.ChocoloomNativeInsets && typeof window.ChocoloomNativeInsets.getInsets === 'function') {
            try {
                var raw = window.ChocoloomNativeInsets.getInsets();
                if (raw) {
                    var parts = String(raw).split(',');
                    if (parts.length === 4) {
                        window.updateDeviceSafeAreas(parts[0], parts[1], parts[2], parts[3]);
                        return;
                    }
                }
            } catch (e) {}
        }

        var envTop = 0;
        var envBottom = 0;

        // Probe CSS env() values
        try {
            var probe = document.createElement('div');
            probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);';
            document.body.appendChild(probe);
            var cs = window.getComputedStyle(probe);
            envTop = parseInt(cs.paddingTop, 10) || 0;
            envBottom = parseInt(cs.paddingBottom, 10) || 0;
            document.body.removeChild(probe);
        } catch (e) {}

        var top = envTop;
        var bottom = envBottom;

        // If bottom is 0 on mobile, detect screen height vs innerHeight difference
        if (bottom === 0 && window.screen && window.screen.height) {
            var diff = Math.round(window.screen.height - window.innerHeight);
            // On Android with 3-button navigation, diff is ~48px (or 32px - 120px)
            if (diff >= 32 && diff <= 120) {
                bottom = diff;
            }
        }

        // On Capacitor native Android, default minimum status bar is 24px
        var isNative = document.documentElement.classList.contains('capacitor-native-app') || 
                       (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
        if (isNative && top < 24) {
            top = 28; // Standard Android status bar fallback
        }

        window.updateDeviceSafeAreas(top, bottom, 0, 0);
    }

    // Add native app class for CSS adjustments
    function applyNativeAppClass() {
        var isNative = (window.Capacitor && (typeof window.Capacitor.isNativePlatform === 'function' ? window.Capacitor.isNativePlatform() : true)) ||
                       window.location.protocol === 'capacitor:' ||
                       (window.location.hostname === 'localhost' && window.location.protocol === 'https:');
        if (isNative) {
            document.documentElement.classList.add('capacitor-native-app');
            if (document.body) {
                document.body.classList.add('capacitor-native-app');
            }
        }
    }
    applyNativeAppClass();

    // Inject permanent Capacitor mobile layout & safe-area overrides (survives styles.css updates)
    (function injectCapacitorLayoutStyles() {
        if (document.getElementById('chocoloomCapacitorLayoutStyles')) return;
        var style = document.createElement('style');
        style.id = 'chocoloomCapacitorLayoutStyles';
        style.textContent = [
            '@media (max-width: 850px) {',
            '  html.capacitor-native-app .navbar,',
            '  body.capacitor-native-app .navbar {',
            '    min-height: calc(134px + max(var(--safe-area-inset-top, 0px), env(safe-area-inset-top, 0px))) !important;',
            '    padding-top: calc(16px + max(var(--safe-area-inset-top, 0px), env(safe-area-inset-top, 0px))) !important;',
            '  }',
            '  html.capacitor-native-app .navbar:has(.header-order-notice-pill),',
            '  body.capacitor-native-app .navbar:has(.header-order-notice-pill) {',
            '    min-height: calc(208px + max(var(--safe-area-inset-top, 0px), env(safe-area-inset-top, 0px))) !important;',
            '    padding-top: calc(20px + max(var(--safe-area-inset-top, 0px), env(safe-area-inset-top, 0px))) !important;',
            '  }',
            '  html.capacitor-native-app .navbar.scrolled,',
            '  body.capacitor-native-app .navbar.scrolled {',
            '    min-height: calc(134px + max(var(--safe-area-inset-top, 0px), env(safe-area-inset-top, 0px))) !important;',
            '  }',
            '  body:not(.category-view-active):has(.hero-ad-section) .navbar,',
            '  body.has-hero-ad:not(.category-view-active) .navbar {',
            '    position: fixed !important;',
            '    top: 0 !important; left: 0 !important; right: 0 !important; width: 100% !important;',
            '  }',
            '  body:has(.hero-ad-section) .hero-ad-section.full-bleed,',
            '  body.has-hero-ad .hero-ad-section.full-bleed,',
            '  .hero-ad-section.full-bleed {',
            '    margin-top: 0 !important; padding-top: 0 !important;',
            '  }',
            '  html.capacitor-native-app .chocoloom-bottom-dock,',
            '  body.capacitor-native-app .chocoloom-bottom-dock {',
            '    bottom: calc(12px + max(var(--safe-area-inset-bottom, 0px), env(safe-area-inset-bottom, 0px))) !important;',
            '    left: 50% !important;',
            '    transform: translateX(-50%) !important;',
            '    gap: 6px !important;',
            '    max-width: calc(100vw - 12px) !important;',
            '  }',
            '  html.capacitor-native-app .dock-main-pill,',
            '  body.capacitor-native-app .dock-main-pill {',
            '    height: 58px !important;',
            '    padding: 4px !important;',
            '    gap: 2px !important;',
            '    flex: 0 1 auto !important;',
            '    min-width: 0 !important;',
            '  }',
            '  html.capacitor-native-app .dock-slider-thumb,',
            '  body.capacitor-native-app .dock-slider-thumb {',
            '    height: 48px !important;',
            '    top: 4px !important;',
            '    bottom: 4px !important;',
            '  }',
            '  html.capacitor-native-app .dock-tab-btn,',
            '  body.capacitor-native-app .dock-tab-btn {',
            '    height: 48px !important;',
            '    padding: 0 11px !important;',
            '    gap: 5px !important;',
            '    font-size: 12px !important;',
            '  }',
            '  html.capacitor-native-app .dock-tab-icon,',
            '  body.capacitor-native-app .dock-tab-icon,',
            '  html.capacitor-native-app .dock-tab-icon svg,',
            '  body.capacitor-native-app .dock-tab-icon svg {',
            '    width: 18px !important;',
            '    height: 18px !important;',
            '  }',
            '  html.capacitor-native-app .dock-dining-pill,',
            '  html.capacitor-native-app .dock-uni-pill,',
            '  body.capacitor-native-app .dock-dining-pill,',
            '  body.capacitor-native-app .dock-uni-pill {',
            '    height: 58px !important;',
            '    min-width: 64px !important;',
            '    max-width: 76px !important;',
            '    padding: 0 12px !important;',
            '  }',
            '  html.capacitor-native-app .dock-one-logo,',
            '  body.capacitor-native-app .dock-one-logo {',
            '    height: 24px !important;',
            '    max-height: 24px !important;',
            '    max-width: 48px !important;',
            '  }',
            '  html.capacitor-native-app body,',
            '  body.capacitor-native-app {',
            '    padding-bottom: calc(82px + max(var(--safe-area-inset-bottom, 0px), env(safe-area-inset-bottom, 0px))) !important;',
            '  }',
            '}',
            '@media (max-width: 380px) {',
            '  html.capacitor-native-app .dock-tab-btn,',
            '  body.capacitor-native-app .dock-tab-btn {',
            '    padding: 0 8px !important;',
            '    gap: 4px !important;',
            '    font-size: 11.5px !important;',
            '  }',
            '  html.capacitor-native-app .dock-uni-pill,',
            '  body.capacitor-native-app .dock-uni-pill {',
            '    min-width: 58px !important;',
            '    max-width: 68px !important;',
            '    padding: 0 10px !important;',
            '  }',
            '}',
            '@media (max-width: 768px) {',
            '  .hero-ad-slide.hero-ad-graphic-slide.hero-ad-roadtrip-slide {',
            '    min-height: calc(100vw + 60px + max(var(--safe-area-inset-top, 0px), env(safe-area-inset-top, 0px))) !important;',
            '  }',
            '}'
        ].join('\n');
        (document.head || document.documentElement).appendChild(style);
    })();

    // Patch window.getAppUrl permanently for Capacitor html5mode (.html required)
    (function patchGetAppUrlForCapacitor() {
        var isNative = document.documentElement.classList.contains('capacitor-native-app') ||
                       (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
        if (!isNative) return;
        window.getAppUrl = function(target) {
            if (!target || typeof target !== 'string') return target;
            if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target) || target.startsWith('#')) return target;
            var cleanTarget = target.split('?')[0].split('#')[0].replace(/^\/+/, '');
            var idx = target.indexOf(cleanTarget);
            var queryAndHash = target.slice(cleanTarget.length + (idx > -1 ? idx : 0));
            if (cleanTarget === 'order.html' || cleanTarget === 'order' || cleanTarget === 'index.html' || cleanTarget === '') {
                var qh = queryAndHash ? (queryAndHash.startsWith('?') || queryAndHash.startsWith('#') ? queryAndHash : '?' + queryAndHash) : '';
                return 'order.html' + qh;
            }
            if (cleanTarget.endsWith('/')) {
                return cleanTarget + 'index.html' + queryAndHash;
            }
            var cleanNoExt = cleanTarget.replace(/\.html$/, '');
            return cleanNoExt + '.html' + queryAndHash;
        };
    })();

    document.addEventListener('DOMContentLoaded', function() {
        applyNativeAppClass();
        autoDetectSafeAreas();
    });

    window.addEventListener('resize', autoDetectSafeAreas);
    window.addEventListener('orientationchange', function() {
        setTimeout(autoDetectSafeAreas, 200);
    });

    // Hardware Back Button Handler
    document.addEventListener('ionBackButton', handleBackButton);
    window.addEventListener('popstate', function() {
        console.log('[Chocoloom] URL popstate event');
    });

    function handleBackButton(ev) {
        if (ev && ev.detail && ev.detail.register) {
            ev.detail.register(10, function() {
                processBackAction();
            });
        }
    }

    function processBackAction() {
        // 0. Close native Rapido/Swiggy-style alert sheet if open
        const activeAlertOverlay = document.getElementById('chocoloomNativeAlertOverlay');
        if (activeAlertOverlay && activeAlertOverlay.classList.contains('is-open')) {
            if (typeof window.__dismissChocoloomNativeAlert === 'function') {
                window.__dismissChocoloomNativeAlert();
                return;
            }
        }

        // 1. Close any open modals / bottom sheets / overlays first
        const openModalCloseBtn = document.querySelector('.modal.show .btn-close, .modal.active .btn-close, .cart-sheet.open .close-btn, .mobile-menu.open .close-btn, [data-dismiss="modal"]');
        if (openModalCloseBtn) {
            openModalCloseBtn.click();
            return;
        }

        // 2. If a category filter is currently active, return to all menu
        const categoryBackBtn = document.querySelector('.kids-back-btn, [onclick*="resetCategoryFilter"]');
        if (categoryBackBtn && typeof window.resetCategoryFilter === 'function') {
            window.resetCategoryFilter();
            return;
        }

        // 3. If search input is active, clear search
        const searchInput = document.querySelector('#searchInput, #headerSearchInput');
        if (searchInput && searchInput.value) {
            searchInput.value = '';
            searchInput.blur();
            if (typeof window.filterProducts === 'function') {
                window.filterProducts('');
            }
            return;
        }

        // 4. If browser has history, go back
        if (window.history.length > 1 && window.location.pathname !== '/' && !window.location.pathname.endsWith('index.html')) {
            window.history.back();
            return;
        }

        // 5. If on home page, exit/minimize
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
            window.Capacitor.Plugins.App.exitApp();
        }
    }

    // Intercept clicks on external protocol links and clean-URL internal links in Capacitor
    document.addEventListener('click', function(e) {
        const link = e.target.closest('a');
        if (!link) return;

        const href = link.getAttribute('href') || '';
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

        if (href.startsWith('tel:') || href.startsWith('mailto:') || href.includes('wa.me') || href.includes('whatsapp://')) {
            console.log('[Chocoloom Native Bridge] Opening external intent:', href);
            return;
        }

        // In Capacitor html5mode, clean URLs without .html fall back to index.html.
        // Rewrite internal clean links (e.g. "uni-chocoloom", "login?redirect=order") to ".html".
        if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href)) {
            const qIndex = href.indexOf('?');
            const hIndex = href.indexOf('#');
            let splitAt = href.length;
            if (qIndex !== -1 && hIndex !== -1) splitAt = Math.min(qIndex, hIndex);
            else if (qIndex !== -1) splitAt = qIndex;
            else if (hIndex !== -1) splitAt = hIndex;

            const pathPart = href.slice(0, splitAt).replace(/^\/+/, '');
            const suffix = href.slice(splitAt);
            if (pathPart && pathPart.endsWith('/')) {
                e.preventDefault();
                window.location.href = pathPart + 'index.html' + suffix;
            } else if (pathPart && !pathPart.includes('.')) {
                e.preventDefault();
                window.location.href = pathPart + '.html' + suffix;
            }
        }
    }, true);

    // If Capacitor App plugin is available, register native back button listener
    document.addEventListener('DOMContentLoaded', function() {
        if (window.Capacitor && window.Capacitor.Plugins) {
            const { App, StatusBar, SplashScreen } = window.Capacitor.Plugins;

            if (StatusBar) {
                try {
                    StatusBar.setOverlaysWebView({ overlay: true });
                    StatusBar.setStyle({ style: 'DARK' }); // Light icons/text on dark ad background
                } catch(e) {}
            }

            if (SplashScreen) {
                try {
                    setTimeout(() => SplashScreen.hide({ fadeOutDuration: 400 }), 500);
                } catch(e) {}
            }

            if (App) {
                App.addListener('backButton', function() {
                    processBackAction();
                });
            }
        }
    });

    // 3. Rapido / Swiggy Partner Style Bottom-Sheet Alert (Replaces ugly Android system alert)
    (function initNativeStyledAlert() {
        var alertQueue = [];
        var isShowing = false;

        function ensureAlertStyles() {
            if (document.getElementById('chocoloomNativeAlertStyles')) return;
            var style = document.createElement('style');
            style.id = 'chocoloomNativeAlertStyles';
            style.textContent = [
                '#chocoloomNativeAlertOverlay {',
                '  position: fixed; inset: 0; z-index: 2147483646;',
                '  background: rgba(15, 23, 42, 0.56);',
                '  backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);',
                '  display: flex; align-items: flex-end; justify-content: center;',
                '  opacity: 0; visibility: hidden; pointer-events: none;',
                '  transition: opacity 0.22s ease, visibility 0.22s ease;',
                '}',
                '#chocoloomNativeAlertOverlay.is-open {',
                '  opacity: 1; visibility: visible; pointer-events: auto;',
                '}',
                '.cl-partner-alert-sheet {',
                '  width: 100%; max-width: 520px;',
                '  background: #ffffff;',
                '  border-radius: 24px 24px 0 0;',
                '  padding: 12px 20px calc(22px + max(var(--safe-area-inset-bottom, 0px), env(safe-area-inset-bottom, 0px)));',
                '  box-shadow: 0 -12px 40px rgba(0, 0, 0, 0.22);',
                '  transform: translateY(100%);',
                '  transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);',
                '  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;',
                '  box-sizing: border-box;',
                '}',
                '#chocoloomNativeAlertOverlay.is-open .cl-partner-alert-sheet {',
                '  transform: translateY(0);',
                '}',
                '.cl-partner-alert-handle {',
                '  width: 40px; height: 4px; border-radius: 999px;',
                '  background: #e2e8f0; margin: 0 auto 16px;',
                '}',
                '.cl-partner-alert-head {',
                '  display: flex; align-items: center; gap: 12px; margin-bottom: 10px;',
                '}',
                '.cl-partner-alert-icon {',
                '  width: 42px; height: 42px; border-radius: 14px;',
                '  display: flex; align-items: center; justify-content: center;',
                '  font-size: 19px; flex-shrink: 0;',
                '}',
                '.cl-partner-alert-icon.is-warn { background: #fff7ed; color: #ea580c; border: 1px solid #fed7aa; }',
                '.cl-partner-alert-icon.is-success { background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0; }',
                '.cl-partner-alert-icon.is-info { background: #f5f3ff; color: #7c3aed; border: 1px solid #ddd6fe; }',
                '.cl-partner-alert-title {',
                '  font-size: 17px; font-weight: 800; color: #0f172a; margin: 0; line-height: 1.25;',
                '}',
                '.cl-partner-alert-msg {',
                '  font-size: 14.5px; font-weight: 500; color: #475569; line-height: 1.55;',
                '  margin: 0 0 20px 0; word-break: break-word;',
                '}',
                '.cl-partner-alert-btn {',
                '  width: 100%; height: 48px; border: none; border-radius: 14px;',
                '  background: #111827; color: #ffffff;',
                '  font-size: 15px; font-weight: 700; letter-spacing: 0.2px;',
                '  cursor: pointer; transition: transform 0.14s ease, opacity 0.14s ease;',
                '}',
                '.cl-partner-alert-btn:active { transform: scale(0.98); opacity: 0.92; }'
            ].join('\n');
            (document.head || document.documentElement).appendChild(style);
        }

        function classifyAlert(msg) {
            var lower = String(msg || '').toLowerCase();
            if (lower.includes('saved') || lower.includes('success') || msg.indexOf('✅') !== -1) {
                return { cls: 'is-success', icon: 'fa-solid fa-circle-check', title: 'Confirmed' };
            }
            if (lower.includes('closed') || lower.includes('not completed') || lower.includes('cancelled') || lower.includes('please ') || lower.includes('error') || lower.includes('failed')) {
                return { cls: 'is-warn', icon: 'fa-solid fa-circle-exclamation', title: 'Attention' };
            }
            return { cls: 'is-info', icon: 'fa-solid fa-bell', title: 'Chocoloom Notice' };
        }

        function showNextAlert() {
            if (isShowing || alertQueue.length === 0) return;
            if (!document.body) {
                document.addEventListener('DOMContentLoaded', showNextAlert, { once: true });
                return;
            }
            isShowing = true;
            ensureAlertStyles();

            var rawMsg = alertQueue.shift();
            var cleanMsg = String(rawMsg == null ? '' : rawMsg).replace(/^✅\s*/, '').trim();
            var meta = classifyAlert(rawMsg);

            var overlay = document.getElementById('chocoloomNativeAlertOverlay');
            if (!overlay) {
                overlay = document.createElement('div');
                overlay.id = 'chocoloomNativeAlertOverlay';
                overlay.setAttribute('role', 'alertdialog');
                overlay.setAttribute('aria-modal', 'true');
                overlay.innerHTML =
                    '<div class="cl-partner-alert-sheet">' +
                        '<div class="cl-partner-alert-handle"></div>' +
                        '<div class="cl-partner-alert-head">' +
                            '<div class="cl-partner-alert-icon" id="clAlertIcon"><i id="clAlertIconI"></i></div>' +
                            '<h3 class="cl-partner-alert-title" id="clAlertTitle"></h3>' +
                        '</div>' +
                        '<p class="cl-partner-alert-msg" id="clAlertMsg"></p>' +
                        '<button type="button" class="cl-partner-alert-btn" id="clAlertOkBtn">Got it</button>' +
                    '</div>';
                document.body.appendChild(overlay);
                overlay.addEventListener('click', function(ev) {
                    if (ev.target === overlay) dismissCurrentAlert();
                });
                var okBtn = document.getElementById('clAlertOkBtn');
                if (okBtn) okBtn.addEventListener('click', dismissCurrentAlert);
            }

            var iconWrap = document.getElementById('clAlertIcon');
            var iconI = document.getElementById('clAlertIconI');
            var titleEl = document.getElementById('clAlertTitle');
            var msgEl = document.getElementById('clAlertMsg');

            if (iconWrap) iconWrap.className = 'cl-partner-alert-icon ' + meta.cls;
            if (iconI) iconI.className = meta.icon;
            if (titleEl) titleEl.textContent = meta.title;
            if (msgEl) msgEl.textContent = cleanMsg;

            requestAnimationFrame(function() {
                overlay.classList.add('is-open');
            });
        }

        function dismissCurrentAlert() {
            var overlay = document.getElementById('chocoloomNativeAlertOverlay');
            if (overlay) overlay.classList.remove('is-open');
            isShowing = false;
            if (alertQueue.length > 0) {
                setTimeout(showNextAlert, 240);
            }
        }

        window.__dismissChocoloomNativeAlert = dismissCurrentAlert;
        window.alert = function(message) {
            alertQueue.push(message);
            showNextAlert();
        };
    })();

    // 7. Self-Hosted Cloudflare R2 OTA Live Updater (@capgo/capacitor-updater)
    (function initChocoloomOTAUpdater() {
        var cap = window.Capacitor;
        var Updater = cap && cap.Plugins && cap.Plugins.CapacitorUpdater;
        if (!Updater) return;

        try {
            if (typeof Updater.notifyAppReady === 'function') {
                Updater.notifyAppReady().catch(function() {});
            }
        } catch (e) {}

        var OTA_MANIFEST_URL = 'https://pub-8dca8280b2e84668a16a3c8b3042a731.r2.dev/ota-version.json';

        function checkForR2Update() {
            fetch(OTA_MANIFEST_URL + '?t=' + Date.now(), { cache: 'no-store' })
                .then(function(res) { return res.ok ? res.json() : null; })
                .then(function(remote) {
                    if (!remote || !remote.version || !remote.url) return;
                    return Updater.current().then(function(cur) {
                        var currentVer = (cur && cur.bundle && cur.bundle.version) || localStorage.getItem('chocoloom_ota_version') || '';
                        var pendingVer = localStorage.getItem('chocoloom_ota_pending') || '';
                        if (remote.version === currentVer || remote.version === pendingVer) return;

                        console.log('[Chocoloom OTA] Downloading update:', remote.version);
                        return Updater.download({ url: remote.url, version: remote.version }).then(function(bundle) {
                            if (bundle && bundle.id && typeof Updater.next === 'function') {
                                localStorage.setItem('chocoloom_ota_pending', remote.version);
                                localStorage.setItem('chocoloom_ota_version', remote.version);
                                return Updater.next({ id: bundle.id }).then(function() {
                                    console.log('[Chocoloom OTA] Update staged for next launch:', remote.version);
                                });
                            }
                        });
                    });
                })
                .catch(function(err) {
                    console.warn('[Chocoloom OTA] Check skipped:', err && err.message ? err.message : err);
                });
        }

        setTimeout(checkForR2Update, 2500);
    })();
})();
