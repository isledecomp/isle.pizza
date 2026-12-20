import { modes, getMode } from './modes.js';

const BASE = new URL(import.meta.env.BASE_URL, window.location.origin);
const CACHE = 'kiosk-offline';
const SETTING = 'kiosk-offline';
const CHUNK = 8 * 1024 * 1024;
const DOWNLOADS = 2;
const PROBES = 6;
const RETRY_DELAY = 60000;
const PAUSE_POLL = 1000;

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
    const headers = { Range: `bytes=${start}-${end}` };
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
    await Promise.all(
        Array.from({ length: Math.min(count, queue.length) }, async () => {
            while (queue.length > 0) {
                await task(queue.shift());
            }
        })
    );
}

async function sizeOf(cache, file) {
    const saved = await cache.match(dataKey(file, 0));
    if (saved) {
        return Number(saved.headers.get('X-Kiosk-Size'));
    }
    const response = await request(file, 0, 0);
    const range = response.status === 206 && totalSize(response);
    if (range || response.status === 404) {
        await response.arrayBuffer();
    } else {
        await response.body?.cancel();
    }
    if (!range && response.status === 404 && file.optional) {
        await cache.put(dataKey(file, 0), new Response(null, { status: 404, headers: { 'X-Kiosk-Size': '0' } }));
        return 0;
    }
    if (!range) {
        throw new Error(`No size for ${file.path} (${response.status})`);
    }
    return range.size;
}

async function saveChunk(cache, file, index, size) {
    const start = index * CHUNK;
    const end = Math.min(size, start + CHUNK) - 1;
    const response = await request(file, start, end);
    const range = response.status === 206 && totalSize(response);
    if (!range || range.start !== start || range.end !== end || range.size !== size) {
        await response.body?.cancel();
        throw new Error(`Unexpected answer for ${file.path} chunk ${index} (${response.status})`);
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
                'X-Kiosk-Size': String(size)
            }
        })
    );
    return body.size;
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
    const saved = new Set((await cache.keys()).map((entry) => entry.url));
    const sizes = new Map();
    await inParallel(files, PROBES, async (file) => sizes.set(file, await sizeOf(cache, file)));

    let total = 0;
    let done = 0;
    const missing = [];
    for (const file of files) {
        const size = sizes.get(file);
        total += size;
        for (let index = 0; index * CHUNK < size; index++) {
            const length = Math.min(CHUNK, size - index * CHUNK);
            if (saved.has(dataKey(file, index))) {
                done += length;
            } else {
                missing.push({ file, index, size });
            }
        }
    }

    if (missing.length === 0) {
        return 'ready';
    }

    const estimate = await navigator.storage?.estimate?.();
    if (estimate && estimate.quota - estimate.usage < total - done) {
        console.warn(`[Kiosk] Not enough storage for the offline copy: need ${total - done} bytes, have ${estimate.quota - estimate.usage}`);
        onStatus({ state: 'noSpace' });
        return 'noSpace';
    }
    await navigator.storage?.persist?.().catch(() => false);

    console.info(`[Kiosk] Saving ${missing.length} parts (${total - done} bytes) for offline play`);
    onStatus({ state: 'saving', percent: Math.floor((done * 100) / total) });
    await inParallel(missing, DOWNLOADS, async ({ file, index, size }) => {
        await waitUntilActive(active);
        done += await saveChunk(cache, file, index, size);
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
    console.info('[Kiosk] Offline play is off and the saved copy is removed');
}

export function startOffline({ setting, active, onStatus }) {
    const on = wanted(setting);
    if (!('serviceWorker' in navigator) || !window.caches) {
        if (on) {
            console.warn('[Kiosk] Offline play is not available in this browser');
        }
        return;
    }
    if (!on) {
        if (setting !== null) {
            removeOffline().catch((error) => console.warn('[Kiosk] Could not remove the offline copy: ' + error));
        }
        return;
    }

    navigator.serviceWorker
        .register(new URL('sw.js', BASE).pathname, { scope: BASE.pathname })
        .catch((error) => console.warn('[Kiosk] Could not set up offline play: ' + error));

    const run = async () => {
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
            onStatus({ state: 'ready', fresh: true });
        } else if (result === 'ready') {
            onStatus({ state: 'ready', fresh: false });
        }
    };

    if (navigator.locks) {
        navigator.locks.request('kiosk-offline', { ifAvailable: true }, (lock) => (lock ? run() : null));
    } else {
        run();
    }
}
