importScripts('/workbox/workbox-sw.js');

workbox.setConfig({
    modulePathPrefix: '/workbox/'
});

const { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } = workbox.precaching;
const { registerRoute, NavigationRoute } = workbox.routing;
const { Strategy } = workbox.strategies;
const { CacheableResponsePlugin } = workbox.cacheableResponse;
const { RangeRequestsPlugin } = workbox.rangeRequests;

const precacheManifest = self.__WB_MANIFEST;
precacheAndRoute(precacheManifest);
cleanupOutdatedCaches();

registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    allowlist: [/^\/(read-me|configure|free-stuff|save-editor|multiplayer)$/],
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
    'bth1chst', 'bth2chst', 'cheker01', 'doctor', 'flowers', 'fruit', 'jfrnt', 'mamachst', 'mech',
    'pebblesx', 'polkadot', 'rockx', 'sandredx', 'vest', 'water2x', 'wnbars'
];
const textureFiles = [
    ...revisedTextures,
    'bank01', 'banner', 'beach', 'bowtie', 'brela_01', 'capch', 'capdb', 'capjs', 'capmd', 'caprc',
    'cave_24x', 'caverocx', 'caverokx', 'checkdn', 'construct', 'copchest', 'donut', 'duncovr', 'e',
    'finish', 'g', 'gasroad', 'grassx', 'info0000', 'infochst', 'jailpad', 'jsfrnt3', 'jsfrnt4', 'jside',
    'jswnsh5', 'jswnsh6', 'l', 'mamamap', 'medic01', 'mitesx', 'nickchst', 'nickmap', 'norachst', 'noramap',
    'nwcurve', 'o', 'octan01', 'octsq01', 'papachst', 'papamap', 'pepperha', 'peppizza', 'peppmap',
    'peprchst', 'pianokys', 'pizcurve', 'pizza', 'pizza01', 'polbar01', 'polbar02', 'polbla01', 'polwhi01',
    'post', 'postchst', 'question', 'rac1chst', 'rac2chst', 'radar', 'raddis01', 'rc-butn', 'rcfrnt5',
    'rcfrnt6', 'rcfrnt7', 'rcside1', 'rcside2', 'rcside3', 'redskul', 'relrel01', 'road1way', 'road3wa2',
    'road3wa3', 'road3way', 'road4way', 'roadstr8', 'rock', 'rock07', 'rock08', 'rockrd3', 'rockrd3b',
    'rockrd4', 'roofpiz', 'rope2', 'se_curve', 'shftchst', 'shift000', 'shldwn02', 'skull', 'supr2_01',
    'tightcrv', 'towrtop', 'unkchst', 'val_02', 'w_curve'
].map(texturePath);

// Version only the offline copies that changed under the same filename.
const revisedArtwork = new Set([
    ...revisedTextures.map(texturePath),
    '/LEGO/extra/widescreen.si'
]);
const offlinePath = path => revisedArtwork.has(path) ? `${path}?v=6dd22d8b` : path;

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

async function checkCacheStatus(language, hdTextures, siFiles, client) {
    const cacheName = getLanguageCacheName(language);
    const cache = await caches.open(cacheName);
    const requests = await cache.keys();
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

    client.postMessage({
        action: 'cache_status',
        isInstalled: missingFiles.length === 0,
        missingFiles: missingFiles,
        language: language
    });
}

registerRoute(
    ({ url }) => url.pathname.startsWith('/LEGO/'),
    new LegoCacheStrategy()
);

self.addEventListener('install', event => {
    event.waitUntil(retainPreviousGameFiles());
    self.skipWaiting();
});

self.addEventListener('activate', () => {
    self.clients.claim();
});

self.addEventListener('message', (event) => {
    if (event.data && event.data.action) {
        switch (event.data.action) {
            case 'uninstall_language_pack':
                uninstallLanguagePack(event.data.language, event.source);
                break;
            case 'check_cache_status':
                checkCacheStatus(event.data.language, event.data.hdTextures, event.data.siFiles, event.source);
                break;
        }
    }
});
