import { modes, getMode } from './modes.js';

const BASE = new URL(import.meta.env.BASE_URL, window.location.origin);
const WORKER = new URL('sw.js', BASE);
const CACHE = 'kiosk-offline';
const SETTING = 'kiosk-offline';
const CHUNK = 8 * 1024 * 1024;
const DOWNLOADS = 2;
const PROBES = 6;
const RETRY_DELAY = 60000;
const PAUSE_POLL = 1000;
const CHECKED = 'kiosk-offline-checked';
const STATUS = 'kiosk-offline-status';
const CHECK_INTERVAL = 24 * 60 * 60 * 1000;
const supported = 'serviceWorker' in navigator && 'caches' in window;

const scripts = [
    'CREDITS.SI', 'INTRO.SI', 'NOCD.SI', 'SNDANIM.SI', 'Act2/ACT2MAIN.SI', 'Act3/ACT3.SI', 'Build/COPTER.SI',
    'Build/DUNECAR.SI', 'Build/JETSKI.SI', 'Build/RACECAR.SI', 'Garage/GARAGE.SI', 'Hospital/HOSPITAL.SI',
    'Infocntr/ELEVBOTT.SI', 'Infocntr/HISTBOOK.SI', 'Infocntr/INFODOOR.SI', 'Infocntr/INFOMAIN.SI',
    'Infocntr/INFOSCOR.SI', 'Infocntr/REGBOOK.SI', 'Isle/ISLE.SI', 'Isle/JUKEBOX.SI', 'Isle/JUKEBOXW.SI',
    'Police/POLICE.SI', 'Race/CARRACE.SI', 'Race/CARRACER.SI', 'Race/JETRACE.SI', 'Race/JETRACER.SI'
].map((name) => '/LEGO/Scripts/' + name);

const textures = [
    'bank01', 'beach', 'black', 'bowtie', 'brela_01', 'bth1chst', 'bth2chst', 'capch', 'capdb', 'capjs', 'capmd',
    'caprc', 'cave_24x', 'caverocx', 'caverokx', 'cheker01', 'construct', 'copchest', 'dbfrfn', 'doctor', 'dogface',
    'dummy', 'e', 'flowers', 'fruit', 'gasroad', 'gdface', 'g', 'grassx', 'infochst', 'infoface', 'jailpad',
    'jfrnt', 'jsfrnt4', 'jsfrnt', 'jside', 'jswnsh5', 'jswnsh', 'l6', 'l', 'mamachst', 'mamaface', 'mamamap',
    'mech', 'medic01', 'mitesx', 'mustache', 'nickchst', 'nickface', 'nickmap', 'nopizza', 'norachst', 'noraface',
    'noramap', 'nwcurve', 'octan01', 'octsq01', 'o', 'papachst', 'papaface', 'papamap', 'pebblesx', 'pepperha',
    'peppizza', 'peppmap', 'peprchst', 'peprface', 'pianokys', 'pizcurve', 'pizza01', 'pizza', 'polbar01',
    'polbla01', 'polkadot', 'polwhi01', 'postchst', 'post', 'rac1chst', 'rac2chst', 'radar', 'raddis01', 'rcback',
    'rc-butn', 'rcfrnt5', 'rcfrnt6', 'rcfrnt7', 'rcfrnt', 'rcside1', 'rcside2', 'rcside3', 'rctail', 'redskul',
    'relrel01', 'road1way', 'road3wa2', 'road3wa3', 'road3way', 'road4way', 'roadstr8', 'rockx', 'roofpiz',
    'sandredx', 'se_curve', 'shftchst', 'shftface2', 'shftface', 'shldwn02', 'skull', 'smile', 'smileshd',
    'supr2_01', 'tightcrv', 'unkchst', 'val_02', 'vest', 'water2x', 'w_curve', 'wnbars', 'woman', 'womanshd'
].map((name) => `/LEGO/textures/${name}.gif.bmp`);

function filesFor(mode) {
    return [
        ...scripts.map((path) => ({ path, language: mode.language })),
        ...['/LEGO/data/WORLD.WDB', ...mode.siFiles].map((path) => ({ path, language: 'any' })),
        ...(mode.extensions['Texture Loader'] ? textures : []).map((path) => ({ path, language: 'any', optional: true }))
    ];
}

function dataKey(file, index) {
    const folder = file.path.startsWith('/LEGO/Scripts/') ? file.language : 'any';
    return new URL(`offline/${folder}${file.path}?chunk=${index}`, BASE).href;
}

function request(file, start, end) {
    const headers = { Range: `bytes=${start}-${end}`, 'X-Kiosk-Save': '1' };
    if (file.language !== 'any') {
        headers['Accept-Language'] = file.language;
    }
    return fetch(file.path, { headers, cache: 'no-store' });
}

function totalSize(response) {
    const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('Content-Range') || '');
    return match ? { start: Number(match[1]), end: Number(match[2]), size: Number(match[3]) } : null;
}

async function inParallel(items, count, task) {
    const queue = [...items];
    let failure = null;
    await Promise.all(
        Array.from({ length: Math.min(count, queue.length) }, async () => {
            while (queue.length > 0 && !failure) {
                try {
                    await task(queue.shift());
                } catch (error) {
                    failure = error;
                }
            }
        })
    );
    if (failure) {
        throw failure;
    }
}

async function probe(file) {
    const response = await request(file, 0, 0);
    const range = response.status === 206 && totalSize(response);
    if (range || response.status === 404) {
        await response.arrayBuffer();
    } else {
        await response.body?.cancel();
    }
    if (range) {
        return { size: range.size, etag: response.headers.get('ETag') || '', missing: false };
    }
    if (response.status === 404) {
        return { size: 0, etag: '', missing: true };
    }
    throw new Error(`No size for ${file.path} (${response.status})`);
}

async function savedInfo(cache, file) {
    const saved = await cache.match(dataKey(file, 0));
    if (!saved) {
        return null;
    }
    return {
        size: Number(saved.headers.get('X-Kiosk-Size')),
        etag: saved.headers.get('X-Kiosk-ETag') || '',
        missing: saved.status === 404
    };
}

function sameVersion(entry, info) {
    const etag = entry.headers.get('X-Kiosk-ETag') || '';
    return Number(entry.headers.get('X-Kiosk-Size')) === info.size && (!info.etag || !etag || etag === info.etag);
}

async function forget(cache, file, size) {
    for (let index = 0; index === 0 || index * CHUNK < size; index++) {
        await cache.delete(dataKey(file, index));
    }
}

async function infoFor(cache, file) {
    const saved = await savedInfo(cache, file);
    if (saved) {
        return saved;
    }
    const info = await probe(file);
    if (info.missing) {
        if (!file.optional) {
            throw new Error(`${file.path} is missing on the server`);
        }
        await cache.put(dataKey(file, 0), new Response(null, { status: 404, headers: { 'X-Kiosk-Size': '0' } }));
    }
    return info;
}

async function plan(cache, files, infos) {
    const saved = new Set((await cache.keys()).map((entry) => entry.url));
    let total = 0;
    let done = 0;
    const missing = [];
    for (const file of files) {
        const info = infos.get(file);
        total += info.size;
        for (let index = 0; index * CHUNK < info.size; index++) {
            const key = dataKey(file, index);
            const entry = saved.has(key) ? await cache.match(key) : null;
            if (entry && sameVersion(entry, info)) {
                done += Math.min(CHUNK, info.size - index * CHUNK);
            } else {
                missing.push({ file, index, info });
            }
        }
    }
    return { total, done, missing };
}

async function saveChunk(cache, file, index, info) {
    const start = index * CHUNK;
    const end = Math.min(info.size, start + CHUNK) - 1;
    const response = await request(file, start, end);
    const range = response.status === 206 && totalSize(response);
    if (!range || range.start !== start || range.end !== end || range.size !== info.size) {
        await response.body?.cancel();
        throw new Error(`Unexpected answer for ${file.path} chunk ${index} (${response.status})`);
    }
    const etag = response.headers.get('ETag') || '';
    if (info.etag && etag && etag !== info.etag) {
        await response.body?.cancel();
        await forget(cache, file, info.size);
        throw new Error(`${file.path} changed on the server while saving`);
    }
    const body = await response.blob();
    if (body.size !== end - start + 1) {
        throw new Error(`Short chunk ${index} of ${file.path}`);
    }
    await cache.put(
        dataKey(file, index),
        new Response(body, {
            headers: {
                'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
                'X-Kiosk-Size': String(info.size),
                'X-Kiosk-ETag': etag
            }
        })
    );
    return body.size;
}

async function revalidate(cache, files) {
    let checked = 0;
    try {
        checked = Number(localStorage.getItem(CHECKED)) || 0;
    } catch {}
    if (Date.now() - checked < CHECK_INTERVAL || !navigator.onLine) {
        return;
    }
    let changed = 0;
    try {
        await inParallel(files, PROBES, async (file) => {
            const saved = await savedInfo(cache, file);
            if (!saved) {
                return;
            }
            const info = await probe(file);
            const outdated =
                !info.missing &&
                (saved.missing || info.size !== saved.size || (saved.etag && info.etag && saved.etag !== info.etag));
            if (outdated) {
                changed++;
                await forget(cache, file, saved.size);
            }
        });
    } catch (error) {
        console.warn('[Kiosk] Could not check the offline copy for updates: ' + error);
        return;
    }
    try {
        localStorage.setItem(CHECKED, String(Date.now()));
    } catch {}
    if (changed > 0) {
        console.info(`[Kiosk] ${changed} saved files changed on the server and will be saved again`);
    }
}

async function waitUntilActive(active) {
    while (!active()) {
        await new Promise((resolve) => setTimeout(resolve, PAUSE_POLL));
    }
}

async function prepare(active, onStatus) {
    const current = getMode();
    const files = [];
    const seen = new Set();
    for (const mode of [current, ...modes.filter((mode) => mode.id !== current.id)]) {
        for (const file of filesFor(mode)) {
            const key = dataKey(file, 0);
            if (!seen.has(key)) {
                seen.add(key);
                files.push(file);
            }
        }
    }

    const cache = await caches.open(CACHE);
    const known = new Map();
    for (const file of files) {
        const info = await savedInfo(cache, file);
        if (info) {
            known.set(file, info);
        }
    }
    if (known.size === files.length && (await plan(cache, files, known)).missing.length === 0) {
        onStatus({ state: 'ready' });
    } else {
        onStatus({ state: 'saving', percent: null });
    }

    await revalidate(cache, files);
    const infos = new Map();
    await inParallel(files, PROBES, async (file) => infos.set(file, await infoFor(cache, file)));
    const { total, done: saved, missing } = await plan(cache, files, infos);
    if (missing.length === 0) {
        return 'ready';
    }

    const estimate = await navigator.storage?.estimate?.();
    if (estimate && estimate.quota - estimate.usage < total - saved) {
        console.warn(`[Kiosk] Not enough storage for the offline copy: need ${total - saved} bytes, have ${estimate.quota - estimate.usage}`);
        onStatus({ state: 'noSpace' });
        return 'noSpace';
    }
    await navigator.storage?.persist?.().catch(() => false);

    console.info(`[Kiosk] Saving ${missing.length} parts (${total - saved} bytes) for offline play`);
    let done = saved;
    onStatus({ state: 'saving', percent: Math.floor((done * 100) / total) });
    await inParallel(missing, DOWNLOADS, async ({ file, index, info }) => {
        await waitUntilActive(active);
        const size = await saveChunk(cache, file, index, info);
        done += size;
        onStatus({ state: 'saving', percent: Math.min(99, Math.floor((done * 100) / total)) });
    });
    return 'saved';
}

function wanted(setting) {
    try {
        if (setting !== null) {
            if (/^(0|no|off|false)$/i.test(setting)) {
                localStorage.removeItem(SETTING);
            } else {
                localStorage.setItem(SETTING, 'on');
            }
        }
        return localStorage.getItem(SETTING) === 'on';
    } catch {
        return false;
    }
}

async function removeOffline() {
    for (const registration of await navigator.serviceWorker.getRegistrations()) {
        if (registration.scope === BASE.href) {
            await registration.unregister();
        }
    }
    for (const name of await caches.keys()) {
        if (name === CACHE || name.startsWith('kiosk-app-')) {
            await caches.delete(name);
        }
    }
    try {
        localStorage.removeItem(CHECKED);
        localStorage.removeItem(STATUS);
    } catch {}
    console.info('[Kiosk] Offline play is off and the saved copy is removed');
}

async function controlled(registration) {
    while (navigator.serviceWorker.controller?.scriptURL !== WORKER.href) {
        registration.active?.postMessage('claim');
        await new Promise((resolve) => setTimeout(resolve, PAUSE_POLL));
    }
}

function lastStatus() {
    try {
        const status = JSON.parse(localStorage.getItem(STATUS));
        if (status?.state) {
            return status;
        }
    } catch {}
    return { state: 'saving', percent: null };
}

export function offlineStatus(setting) {
    if (!wanted(setting)) {
        return null;
    }
    return supported ? lastStatus() : { state: 'unavailable' };
}

export function startOffline({ setting, active, onStatus: show }) {
    if (!wanted(setting)) {
        if (setting !== null && supported) {
            removeOffline().catch((error) => console.warn('[Kiosk] Could not remove the offline copy: ' + error));
        }
        return;
    }
    let shown = lastStatus();
    const onStatus = (status) => {
        if (status.state === 'saving' && status.percent === null && shown.state === 'saving') {
            return;
        }
        shown = status;
        try {
            localStorage.setItem(STATUS, JSON.stringify(status));
        } catch {}
        show(status);
    };
    const unavailable = (reason) => {
        console.warn('[Kiosk] Offline play is not available in this browser: ' + reason);
        onStatus({ state: 'unavailable' });
    };
    if (!supported) {
        unavailable('no service worker support');
        return;
    }

    const run = async (registration) => {
        await controlled(registration);
        let result;
        while (!result) {
            try {
                result = await prepare(active, onStatus);
            } catch (error) {
                console.warn('[Kiosk] Offline copy incomplete, trying again later: ' + error);
                await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
            }
        }
        if (result === 'saved') {
            console.info('[Kiosk] The game is saved for offline play');
        }
        if (result !== 'noSpace') {
            onStatus({ state: 'ready' });
        }
    };

    navigator.serviceWorker.register(WORKER.pathname, { scope: BASE.pathname }).then(
        (registration) => {
            if (!navigator.locks) {
                run(registration);
                return;
            }
            navigator.locks.request('kiosk-offline', { ifAvailable: true }, (lock) => {
                if (lock) {
                    return run(registration);
                }
                navigator.locks.request('kiosk-offline', () => run(registration));
            });
        },
        (error) => unavailable(String(error))
    );
}
