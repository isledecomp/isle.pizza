importScripts('/workbox/workbox-sw.js');

workbox.setConfig({
    modulePathPrefix: '/workbox/'
});

const { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } = workbox.precaching;
const { registerRoute, NavigationRoute } = workbox.routing;
const { Strategy, CacheFirst } = workbox.strategies;
const { RangeRequestsPlugin } = workbox.rangeRequests;

const precacheManifest = self.__WB_MANIFEST;
// Keep the editor bundle revisioned, but only download it on demand or
// when installing for offline use. The launcher never needs this file.
const editorFile = precacheManifest.find(entry => entry.url === 'save-editor.bin');
const editorCachePrefix = 'isle-editor-';
const editorCacheName = editorCachePrefix + editorFile?.revision;
const validEditorResponse = response =>
    response.status === 200 && !response.headers.get('content-type')?.includes('text/html');
precacheAndRoute(precacheManifest.filter(entry => entry !== editorFile));
registerRoute(
    ({ url }) => url.origin === self.location.origin && url.pathname === '/save-editor.bin',
    new CacheFirst({
        cacheName: editorCacheName,
        plugins: [{ cacheWillUpdate: async ({ response }) => validEditorResponse(response) ? response : null }]
    })
);
cleanupOutdatedCaches();

registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    allowlist: [/^\/(read-me|configure|free-stuff|save-editor|multiplayer)(?:\?.*)?$/],
}));

const retiredGameFilesCacheName = 'isle-retired-game-files';
const gameBuildFile = /^\/isle(\.[0-9a-f]{12})?\.(js|wasm)$/;

async function retainPreviousGameFiles() {
    const current = new Set(precacheManifest.map(entry => new URL(entry.url, self.location.origin).pathname));
    await caches.delete(retiredGameFilesCacheName);
    const retired = await caches.open(retiredGameFilesCacheName);
    for (const cacheName of await caches.keys()) {
        if (!cacheName.includes('-precache-')) continue;
        const cache = await caches.open(cacheName);
        for (const request of await cache.keys()) {
            const url = new URL(request.url);
            if (!gameBuildFile.test(url.pathname) || current.has(url.pathname)) continue;
            const response = await cache.match(request);
            if (response) {
                await retired.put(url.origin + url.pathname, response);
            }
        }
    }
}

registerRoute(
    ({ url }) => url.origin === self.location.origin && gameBuildFile.test(url.pathname),
    async ({ request, url }) => {
        const retired = await caches.open(retiredGameFilesCacheName);
        return (await retired.match(url.origin + url.pathname)) || fetch(request);
    }
);

const gameFiles = [
    "/LEGO/Scripts/CREDITS.SI", "/LEGO/Scripts/INTRO.SI", "/LEGO/Scripts/NOCD.SI", "/LEGO/Scripts/SNDANIM.SI",
    "/LEGO/Scripts/Act2/ACT2MAIN.SI", "/LEGO/Scripts/Act3/ACT3.SI", "/LEGO/Scripts/Build/COPTER.SI",
    "/LEGO/Scripts/Build/DUNECAR.SI", "/LEGO/Scripts/Build/JETSKI.SI", "/LEGO/Scripts/Build/RACECAR.SI",
    "/LEGO/Scripts/Garage/GARAGE.SI", "/LEGO/Scripts/Hospital/HOSPITAL.SI", "/LEGO/Scripts/Infocntr/ELEVBOTT.SI",
    "/LEGO/Scripts/Infocntr/HISTBOOK.SI", "/LEGO/Scripts/Infocntr/INFODOOR.SI", "/LEGO/Scripts/Infocntr/INFOMAIN.SI",
    "/LEGO/Scripts/Infocntr/INFOSCOR.SI", "/LEGO/Scripts/Infocntr/REGBOOK.SI", "/LEGO/Scripts/Isle/ISLE.SI",
    "/LEGO/Scripts/Isle/JUKEBOX.SI", "/LEGO/Scripts/Isle/JUKEBOXW.SI", "/LEGO/Scripts/Police/POLICE.SI",
    "/LEGO/Scripts/Race/CARRACE.SI", "/LEGO/Scripts/Race/CARRACER.SI", "/LEGO/Scripts/Race/JETRACE.SI",
    "/LEGO/Scripts/Race/JETRACER.SI", "/LEGO/data/WORLD.WDB"
];

const texturePath = name => `/LEGO/textures/${name}.gif.bmp`;
const revisedTextures = [
    'bowtie', 'cave_24x', 'caverocx', 'caverokx', 'construct', 'e', 'g', 'gasroad', 'grassx',
    'jfrnt', 'jside', 'l', 'mamamap', 'mitesx', 'nickmap', 'noramap', 'nwcurve', 'o', 'papamap',
    'pebblesx', 'peppmap', 'pizcurve', 'relrel01', 'road1way', 'road3wa2', 'road3wa3', 'road3way',
    'road4way', 'roadstr8', 'rock', 'rock07', 'rock08', 'rockrd3', 'rockrd3b', 'rockrd4', 'rockx',
    'sandredx', 'se_curve', 'shftchst', 'tightcrv', 'vest', 'w_curve', 'water2x'
];
const previousTextures = [
    'bth1chst', 'bth2chst', 'cheker01', 'doctor', 'flowers', 'fruit', 'mamachst', 'mech', 'polkadot',
    'wnbars'
];
const textureFiles = [
    ...revisedTextures,
    ...previousTextures,
    'bank01', 'banner', 'beach', 'brela_01', 'capch', 'capdb', 'capjs', 'capmd', 'caprc', 'checkdn',
    'copchest', 'donut', 'duncovr', 'finish', 'info0000', 'infochst', 'jailpad', 'jsfrnt3',
    'jsfrnt4', 'jswnsh5', 'jswnsh6', 'medic01', 'nickchst', 'norachst', 'octan01', 'octsq01',
    'papachst', 'pepperha', 'peppizza', 'peprchst', 'pianokys', 'pizza', 'pizza01', 'polbar01',
    'polbar02', 'polbla01', 'polwhi01', 'post', 'postchst', 'question', 'rac1chst', 'rac2chst',
    'radar', 'raddis01', 'rc-butn', 'rcfrnt5', 'rcfrnt6', 'rcfrnt7', 'rcside1', 'rcside2', 'rcside3',
    'redskul', 'roofpiz', 'rope2', 'shift000', 'shldwn02', 'skull', 'supr2_01', 'towrtop', 'unkchst',
    'val_02'
].map(texturePath);

// Keep existing cache keys for unchanged artwork so an update only downloads new files.
const artworkVersions = new Map([
    ...revisedTextures.map(name => [texturePath(name), 'a5cac5e8']),
    ...previousTextures.map(name => [texturePath(name), '6dd22d8b']),
    ['/LEGO/extra/widescreen.si', '6dd22d8b']
]);
const offlinePath = path => {
    const version = artworkVersions.get(path);
    return version ? `${path}?v=${version}` : path;
};

const rangeRequestsPlugin = new RangeRequestsPlugin();
const normalizePathPlugin = {
    cacheKeyWillBeUsed: async ({ request }) => {
        const url = new URL(request.url);
        const normalizedPath = url.pathname.replace(/\/{2,}/g, '/');
        const normalizedUrl = url.origin + offlinePath(normalizedPath);
        if (request.url === normalizedUrl) {
            return request;
        }
        return new Request(normalizedUrl, {
            headers: request.headers, method: request.method,
            credentials: request.credentials, redirect: request.redirect,
            referrer: request.referrer, body: request.body,
        });
    },
};

class LegoCacheStrategy extends Strategy {
    async _handle(request, handler) {
        const cacheKeyRequest = await normalizePathPlugin.cacheKeyWillBeUsed({ request });
        let cachedResponse = await caches.match(cacheKeyRequest);
        // Keep the previous install playable until the user downloads the refresh.
        // The installer's versioned requests must always miss the old entries.
        if (!cachedResponse && cacheKeyRequest.url.includes('?') && !request.url.includes('?')) {
            cachedResponse = await caches.match(cacheKeyRequest, { ignoreSearch: true });
        }

        if (cachedResponse) {
            return await rangeRequestsPlugin.cachedResponseWillBeUsed({
                request: cacheKeyRequest,
                cachedResponse: cachedResponse,
            });
        }

        return handler.fetch(request);
    }
}

const getLanguageCacheName = (language) => `game-assets-${language}`;

async function uninstallLanguagePack(language, client) {
    const cacheName = getLanguageCacheName(language);
    try {
        const deleted = await caches.delete(cacheName);
        if (deleted) {
            console.log(`Cache ${cacheName} deleted successfully.`);
        }
        client.postMessage({ action: 'uninstall_complete', success: deleted, language: language });
    } catch (error) {
        console.error('Error during language pack uninstallation:', error);
        client.postMessage({ action: 'uninstall_complete', success: false, language: language, error: error.message });
    }
}

async function checkCacheStatus(language, hdTextures, siFiles, client, requestId) {
    const cacheName = getLanguageCacheName(language);
    const requests = await caches.has(cacheName) ? await (await caches.open(cacheName)).keys() : [];
    const cachedUrls = new Set(requests.map(req => {
        const url = new URL(req.url);
        return url.pathname + url.search;
    }));
    let requiredFiles = gameFiles;
    if (hdTextures) {
        requiredFiles = requiredFiles.concat(textureFiles);
    }
    if (siFiles.length > 0) {
        requiredFiles = requiredFiles.concat(siFiles);
    }
    const missingFiles = requiredFiles.map(offlinePath).filter(file => !cachedUrls.has(file));

    // Only entire groups have size estimates. File counts aren't proportional
    // to bytes, particularly for game scripts with embedded audio and video.
    function missingGroup(files) {
        const count = files.filter(file => missingFiles.includes(offlinePath(file))).length;
        if (count === 0) return 'none';
        return count === files.length ? 'all' : 'partial';
    }

    client.postMessage({
        action: 'cache_status',
        requestId,
        isInstalled: missingFiles.length === 0,
        missingFiles,
        missingGroups: { game: missingGroup(gameFiles), textures: missingGroup(textureFiles) },
        language
    });
}

registerRoute(
    ({ url }) => url.pathname.startsWith('/LEGO/'),
    new LegoCacheStrategy()
);

self.addEventListener('install', event => {
    event.waitUntil(retainPreviousGameFiles());
    // Preserve offline editor access when upgrading an existing installation.
    event.waitUntil((async () => {
        const installed = await caches.match('/LEGO/data/WORLD.WDB', { ignoreVary: true });
        if (installed && editorFile) {
            const cache = await caches.open(editorCacheName);
            if (!await cache.match('/save-editor.bin')) {
                const response = await fetch('/save-editor.bin');
                if (!validEditorResponse(response)) throw new Error('Save editor unavailable');
                await cache.put('/save-editor.bin', response);
            }
        }
    })());
    self.skipWaiting();
});

self.addEventListener('activate', event => {
    // Firefox can wait on a blocked game worker when claiming clients.
    // Keep that promise out of waitUntil so it cannot stall page requests.
    self.clients.claim();
    event.waitUntil((async () => {
        for (const name of await caches.keys()) {
            if (name.startsWith(editorCachePrefix) && name !== editorCacheName) await caches.delete(name);
        }
    })());
});

self.addEventListener('message', (event) => {
    if (event.data && event.data.action) {
        switch (event.data.action) {
            case 'uninstall_language_pack':
                event.waitUntil(uninstallLanguagePack(event.data.language, event.source));
                break;
            case 'check_cache_status':
                event.waitUntil(checkCacheStatus(event.data.language, event.data.hdTextures, event.data.siFiles, event.source, event.data.requestId));
                break;
        }
    }
});
