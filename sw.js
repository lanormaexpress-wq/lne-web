const CACHE_NAME = 'lne-cache-v41';

// Archivos clave para precargar durante la instalación
const PRECACHE_ASSETS = [
    '/index.html',
    '/public-design.css?v=13',
    '/public-orbit.js?v=2',
    '/public-navigation.js?v=4',
    '/style.css?v=3.9',
    '/asistente.js?v=2.4',
  '/normas.js?v=11',
    '/formacion.js?v=2',
    '/legal-visual-renderer.js?v=4',
    '/legal-introduction-renderer.js?v=4',
    '/legal-introduction.css?v=6',
    '/legislacion.js?v=12',
    '/legislacion-explorer.js?v=3',
    '/formacion-ui.js?v=20261209-3',
    '/dynamic-legislation.js?v=3',
    '/seo.js?v=2',
    '/router.js?v=19',
    '/home-search.js?v=11',
    '/manifest.json',
    '/pages/home.html?v=5',
    '/pages/codigo.html',
    '/pages/formacion.html',
    '/pages/curso.html',
    '/assets/iconos/formacion.svg',
    '/assets/imagenes/lne-logotipo.webp?v=2',
    '/assets/imagenes/lne-chat.webp?v=2',
    '/assets/imagenes/lne-favicon.png?v=2',
    '/assets/imagenes/logo4.png',
    '/assets/imagenes/logo5.png'
];

// Instalar: precargar archivos esenciales
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            return cache.addAll(PRECACHE_ASSETS);
        }).then(() => self.skipWaiting())
    );
});

// Activar: limpiar cachés antiguas
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys.map(key => {
                    if (key.startsWith('lne-cache-') && key !== CACHE_NAME) {
                        return caches.delete(key);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

// Interceptar peticiones. Los fragmentos y scripts legales usan Network-First
// para impedir que una versión antigua deje vacío el listado de artículos.
self.addEventListener('fetch', event => {
    // Ignorar peticiones de API (como /api/chat) y esquemas externos no admitidos
    if (!event.request.url.startsWith(self.location.origin) || event.request.url.includes('/api/')) {
        return;
    }

    const requestUrl = new URL(event.request.url);
    // Verification, crawl directives and sitemap must always reflect the server.
    if (/^\/(?:googlea91f2d4ac41a836d\.html|robots\.txt|sitemap\.xml|sitemaps\/)/.test(requestUrl.pathname)) return;
    // El editor privado siempre verifica la sesión en el servidor.
    if (requestUrl.pathname.startsWith('/admin/resumenes/')) return;
    if (event.request.cache === 'no-store') return;
    const versionedAsset = requestUrl.searchParams.has('v')
        && PRECACHE_ASSETS.includes(requestUrl.pathname + requestUrl.search)
        && /\.(?:css|js|png|webp)$/.test(requestUrl.pathname);
    if (versionedAsset) {
        event.respondWith(caches.open(CACHE_NAME).then(cache =>
            cache.match(event.request).then(cached => cached || fetch(event.request))
        ));
        return;
    }
    const isCriticalRequest = event.request.mode === 'navigate'
        || requestUrl.pathname.startsWith('/pages/')
        || requestUrl.pathname.startsWith('/data/')
        || (requestUrl.pathname.endsWith('.js') && requestUrl.pathname !== '/sw.js');

    if (isCriticalRequest) {
        event.respondWith(
            caches.open(CACHE_NAME).then(cache => {
                return fetch(event.request)
                    .then(networkResponse => {
                        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
                            cache.put(event.request, networkResponse.clone());
                        }
                        return networkResponse;
                    })
                    .catch(async () => {
                        const cachedResponse = await cache.match(event.request);
                        if (cachedResponse) return cachedResponse;
                        if (event.request.mode === 'navigate') return cache.match('/index.html');
                        return Response.error();
                    });
            })
        );
        return;
    }

    event.respondWith(
        caches.open(CACHE_NAME).then(cache => {
            return cache.match(event.request).then(cachedResponse => {
                const fetchPromise = fetch(event.request).then(networkResponse => {
                    if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
                        cache.put(event.request, networkResponse.clone());
                    }
                    return networkResponse;
                }).catch(() => {
                    // Silenciar fallos de red en modo offline
                });

                return cachedResponse || fetchPromise;
            });
        })
    );
});
