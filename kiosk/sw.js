const VERSION = '__KIOSK_VERSION__';
const FILES = __KIOSK_FILES__;
const APP_CACHE = 'kiosk-app-' + VERSION;
const DATA_CACHE = 'kiosk-offline';
const CHUNK = 8 * 1024 * 1024;
const scope = new URL(self.registration.scope);
const indexUrl = new URL('index.html', scope).href;
const iconUrl = new URL('/favicon.png', scope).href;

function dataKey(path, language, index) {
    const folder = path.startsWith('/LEGO/Scripts/') ? language : 'any';
    return new URL(`offline/${folder}${path}?chunk=${index}`, scope).href;
}

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        (async () => {
            const cache = await caches.open(APP_CACHE);
            await Promise.all(
                FILES.map(async (name) => {
                    const url = new URL(name, scope).href;
                    const response = await fetch(url, { cache: 'reload' });
                    if (!response.ok) {
                        throw new Error(`Could not save ${name}: ${response.status}`);
                    }
                    await cache.put(url, response);
                })
            );
            try {
                const icon = await fetch(iconUrl, { cache: 'reload' });
                if (icon.ok) {
                    await cache.put(iconUrl, icon);
                }
            } catch {}
        })()
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            for (const name of await caches.keys()) {
                if (name.startsWith('kiosk-app-') && name !== APP_CACHE) {
                    await caches.delete(name);
                }
            }
            await self.clients.claim();
        })()
    );
});

self.addEventListener('message', (event) => {
    if (event.data === 'claim') {
        event.waitUntil(self.clients.claim());
    }
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') {
        return;
    }
    const url = new URL(request.url);
    if (url.origin !== scope.origin) {
        return;
    }
    const path = url.pathname.replace(/\/{2,}/g, '/');
    if (request.mode === 'navigate') {
        if (path.startsWith(scope.pathname)) {
            event.respondWith(fromApp(indexUrl, request));
        }
    } else if (path.startsWith('/LEGO/')) {
        if (!request.headers.has('X-Kiosk-Save')) {
            event.respondWith(fromData(path, request));
        }
    } else if (path.startsWith(scope.pathname) || url.href === iconUrl) {
        event.respondWith(fromApp(url.origin + path, request));
    }
});

async function fromApp(key, request) {
    const cache = await caches.open(APP_CACHE);
    return (await cache.match(key, { ignoreSearch: true })) || fetch(request);
}

async function fromData(path, request) {
    try {
        const saved = await fromChunks(path, request);
        if (saved) {
            return saved;
        }
    } catch (error) {
        console.warn('[Kiosk] Could not read the offline copy of ' + path + ': ' + error);
    }
    return fetch(request);
}

async function fromChunks(path, request) {
    const language = (request.headers.get('Accept-Language') || 'en').split(/[,;]/)[0].trim().toLowerCase();
    const cache = await caches.open(DATA_CACHE);
    const first = await cache.match(dataKey(path, language, 0));
    if (!first) {
        return null;
    }
    if (first.status === 404) {
        return new Response(null, { status: 404, statusText: 'Not Found' });
    }
    const size = Number(first.headers.get('X-Kiosk-Size'));
    if (!Number.isSafeInteger(size) || size <= 0) {
        return null;
    }

    let start = 0;
    let end = size - 1;
    const range = request.headers.get('Range');
    if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
        if (!match || (!match[1] && !match[2])) {
            return null;
        }
        if (match[1]) {
            start = Number(match[1]);
            end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
        } else {
            start = Math.max(0, size - Number(match[2]));
        }
        if (start > end) {
            return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
        }
    }

    const parts = [];
    for (let index = Math.floor(start / CHUNK); index <= Math.floor(end / CHUNK); index++) {
        const chunk = index === 0 ? first : await cache.match(dataKey(path, language, index));
        if (!chunk) {
            return null;
        }
        const blob = await chunk.blob();
        parts.push(blob.slice(Math.max(0, start - index * CHUNK), end - index * CHUNK + 1));
    }

    const body = new Blob(parts);
    if (body.size !== end - start + 1) {
        return null;
    }
    const headers = {
        'Content-Type': first.headers.get('Content-Type') || 'application/octet-stream',
        'Content-Length': String(body.size),
        'Accept-Ranges': 'bytes'
    };
    if (!range) {
        return new Response(body, { headers });
    }
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    return new Response(body, { status: 206, statusText: 'Partial Content', headers });
}
