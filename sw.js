// 靜態資源離線快取（Service Worker）
// - HTML 頁面（index.html / meeting-report.html）：網路優先（確保新版立即生效，斷網時才退回快取）
// - 帶版本號之靜態程式與樣式（js/*.js、css/*.css、manifest.json）：本機快取優先（重整 0ms 秒開）
// - 絕不攔截 Firebase、Cloudflare Worker 或任何跨網域與 POST 請求
const CACHE_NAME = 'work-static-20270101r';

// 鎖定精確版本號之不可變第三方 SDK（安全長期快取，重整 0ms 秒讀免等跨網域連線）
const isPinnedImmutableCdn = (url) => (
    (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/11.6.1/')) ||
    (url.hostname === 'unpkg.com' && url.pathname.startsWith('/lucide@0.468.0/'))
);

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(
            keys.filter((k) => k.startsWith('work-static-') && k !== CACHE_NAME).map((k) => caches.delete(k))
        )).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);

    // 0. 鎖定版本號的 Firebase SDK 與 Lucide 圖示庫：快取優先（省下 ~750KB 跨網域下載）
    if (isPinnedImmutableCdn(url)) {
        event.respondWith(
            caches.match(req).then((cached) => {
                if (cached) return cached;
                return fetch(req).then((resp) => {
                    if (resp && resp.ok) {
                        const copy = resp.clone();
                        caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
                    }
                    return resp;
                });
            })
        );
        return;
    }

    if (url.origin !== self.location.origin) return;

    // 1. HTML 與版本檢查請求：網路優先（保留 _ver= 檢查不進快取）
    const isHtml = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
    if (isHtml) {
        if (url.searchParams.has('_ver')) return;
        event.respondWith(
            fetch(req).then((resp) => {
                if (resp && resp.ok && resp.type === 'basic') {
                    const copy = resp.clone();
                    caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
                }
                return resp;
            }).catch(() => caches.match(req))
        );
        return;
    }

    // 2. 同網域靜態程式／樣式／manifest：快取優先（帶 ?v= 版本號，有新版自動抓新網址）
    const isStaticAsset = /\.(?:js|css|json|svg|png|ico|webp)$/i.test(url.pathname);
    if (!isStaticAsset) return;

    event.respondWith(
        caches.match(req).then((cached) => {
            if (cached) return cached;
            return fetch(req).then((resp) => {
                if (resp && resp.ok && resp.type === 'basic') {
                    const copy = resp.clone();
                    caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
                }
                return resp;
            });
        })
    );
});
