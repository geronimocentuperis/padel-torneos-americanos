'use strict';

const CACHE_NAME = 'padel-pro-cache-v18';
const LOCAL_ASSETS = [
    './',
    './index.html',
    './css/styles.css',
    './manifest.webmanifest',
    './icons/icon.svg',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './js/config.js',
    './js/logic.js',
    './js/storage.js',
    './js/cloud.js',
    './js/individual.js',
    './js/doubles.js',
    './js/excel.js',
    './js/app.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(LOCAL_ASSETS)).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

    const isSameOrigin = url.origin === self.location.origin;

    if (isSameOrigin) {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)));
                    }
                    return res;
                })
                .catch(() =>
                    caches.match(req).then((cached) => {
                        if (cached) return cached;
                        if (req.mode === 'navigate') {
                            return caches.match('./index.html').then((doc) => doc || Response.error());
                        }
                        return Response.error();
                    })
                )
        );
        return;
    }

    // Recursos externos (Font Awesome, Google Fonts, ExcelJS):
    // Cache-first seguro: nunca devuelve undefined ni cachea respuestas opaque/fallidas.
    event.respondWith(
        caches.match(req).then((cached) => {
            const networkFetch = fetch(req)
                .then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)));
                    }
                    return res;
                })
                .catch(() => cached || Response.error());

            if (cached) {
                event.waitUntil(networkFetch);
                return cached;
            }
            return networkFetch;
        })
    );
});
