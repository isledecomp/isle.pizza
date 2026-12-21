// Game settings: the values written to isle.ini, loaded from OPFS at startup.
// The Configure page is a view of this store; everything else reads from it.
import { writable, get } from 'svelte/store';
import { gameRunning, opfsDisabled, startingGame } from '../stores.js';
import { getOpfsRoot, readStoredFile, writeTextFile, CONFIG_FILE } from './opfs.js';
import { getMsaaSamples, getMaxAnisotropy } from './webgl.js';

export const SOFTWARE_RENDERER = '0 0x682656f3 0x0 0x0 0x2000000';
export const WEBGL_RENDERER = '0 0x682656f3 0x0 0x0 0x4000000';

const LANGUAGES = ['da', 'el', 'en', 'eo', 'fr', 'de', 'it', 'jp', 'ko', 'pt', 'ru', 'es'];

export const EXTRAS = [
    'Texture Loader',
    'HD Music',
    'HD Audio',
    'Widescreen Backgrounds',
    'Outro FMV',
    'Extended Bad Ending FMV',
    'Rabbits',
    'Third Person Camera'
];

export const settings = writable(null);
export const settingsReadable = writable(false);

// Versions of the game the dev server has files for (written by prepare:assets);
// null means every version, as on isle.pizza.
export const gameLanguages = writable(null);

// The extra assets this server has (written by prepare:assets);
// null means every extra, as on isle.pizza.
export const extraAssets = writable(null);

let fields = null;
let resolveReady;
export let settingsLoaded = false;
export const settingsReady = new Promise(resolve => { resolveReady = resolve; });

function anisotropyOptions(maxAnisotropy) {
    const options = ['1'];
    for (let i = 2; i <= maxAnisotropy; i *= 2) {
        options.push(String(i));
    }
    return options;
}

function anisotropyDefault(maxAnisotropy) {
    const preferred = String(Math.min(maxAnisotropy, 16));
    return anisotropyOptions(maxAnisotropy).includes(preferred) ? preferred : '1';
}

// The isle.ini keys in the order they are written.
export function getFields() {
    if (!fields) {
        const msaa = getMsaaSamples();
        const anisotropy = getMaxAnisotropy();
        const touch = window.matchMedia('(any-pointer: coarse)').matches;
        fields = [
            { name: 'Language', kind: 'choice', options: LANGUAGES, initial: 'en' },
            { name: 'Original Aspect Ratio', kind: 'choice', options: ['1', '0'], initial: '1' },
            { name: 'Original Resolution', kind: 'choice', options: ['1', '0'], initial: '1' },
            { name: 'Island Quality', kind: 'choice', options: ['0', '1', '2'], initial: '2' },
            { name: 'Island Texture', kind: 'choice', options: ['0', '1'], initial: '1' },
            { name: 'Max LOD', kind: 'range', min: 0, max: 6, step: 0.1, decimals: 1, initial: '3.6' },
            { name: 'Max Allowed Extras', kind: 'range', min: 5, max: 40, step: 1, decimals: 0, initial: '20' },
            { name: '3D Device ID', kind: 'choice', options: [SOFTWARE_RENDERER, WEBGL_RENDERER], initial: WEBGL_RENDERER },
            { name: 'Transition Type', kind: 'choice', options: ['1', '2', '3', '4', '5'], initial: '3' },
            { name: 'Lighting Model', kind: 'choice', options: ['0', '1'], initial: '0' },
            { name: 'Render Style', kind: 'choice', options: ['0', '1'], initial: '1' },
            msaa && { name: 'MSAA', kind: 'choice', options: ['1', ...msaa.map(String)], initial: '1' },
            anisotropy && { name: 'Anisotropic', kind: 'choice', options: anisotropyOptions(anisotropy), initial: anisotropyDefault(anisotropy) },
            touch && { name: 'Touch Scheme', kind: 'choice', options: ['0', '1', '2'], initial: '2' },
            { name: 'Haptic', kind: 'checkbox', initial: true },
            { name: 'WASD', kind: 'checkbox', initial: false },
            { name: 'Active in Background', kind: 'checkbox', initial: false },
            { name: 'System Cursors', kind: 'checkbox', initial: false },
            { name: 'Music', kind: 'checkbox', initial: true },
            { name: '3DSound', kind: 'checkbox', initial: true }
        ].filter(Boolean);
    }
    return fields;
}

function defaultSettings() {
    const state = {};
    for (const field of getFields()) {
        state[field.name] = field.initial;
    }
    for (const name of EXTRAS) {
        state[name] = false;
    }
    return state;
}

// A value from isle.ini that the Configure page could not show keeps the
// current setting; ranges are clamped and rounded to their step.
function normalize(field, current, value) {
    switch (field.kind) {
        case 'checkbox':
            return value === 'YES';
        case 'choice':
            return field.options.includes(value) ? value : current;
        case 'range': {
            const number = value === '' ? NaN : Number(value);
            if (!Number.isFinite(number)) return current;
            const clamped = Math.min(field.max, Math.max(field.min, number));
            const stepped = field.min + Math.round((clamped - field.min) / field.step) * field.step;
            return String(Number(stepped.toFixed(field.decimals)));
        }
    }
    return current;
}

function parseIni(text) {
    const config = {};
    for (const line of text.split('\n')) {
        if (line.startsWith('[') || !line.includes('=')) continue;
        const [key, ...valueParts] = line.split('=');
        config[key.trim()] = valueParts.join('=').trim();
    }
    return config;
}

function applyIni(state, text) {
    // An empty SI Loader section is omitted when the last extra is turned off.
    // A synced file without these entries must clear the previous choices.
    const config = { files: '', directives: '', ...parseIni(text) };
    const next = { ...state };
    const byName = Object.fromEntries(getFields().map(field => [field.name, field]));

    for (const key in config) {
        const value = config[key];

        if (key === 'files') {
            next['HD Music'] = value.includes('hdmusic.si');
            next['Widescreen Backgrounds'] = value.includes('widescreen.si');
            next['Extended Bad Ending FMV'] = value.includes('badend.si');
            next['Rabbits'] = value.includes('rabbits.si');
            continue;
        }

        if (key === 'directives') {
            next['Outro FMV'] = value.includes('intro:3');
            continue;
        }

        if (key === 'Language') {
            next['HD Audio'] = value === 'eo';
        }

        if (byName[key]) {
            next[key] = normalize(byName[key], next[key], value);
        } else if (EXTRAS.includes(key)) {
            next[key] = value === 'YES';
        }
    }

    return next;
}

// Switches to a version of the game; one the server doesn't have becomes the server's own.
export function withLanguage(state, language) {
    const languages = get(gameLanguages);
    const Language = !languages || languages.available.includes(language) ? language : languages.base;
    return { ...state, Language, 'HD Audio': Language === 'eo' };
}

async function loadGameLanguages() {
    if (!import.meta.env.DEV) return null;
    try {
        const response = await fetch('/LEGO/languages.json');
        return response.ok ? await response.json() : null;
    } catch {
        return null;
    }
}

async function loadExtraAssets() {
    if (!import.meta.env.DEV) return null;
    try {
        const response = await fetch('/LEGO/extras.json');
        return response.ok ? await response.json() : null;
    } catch {
        return null;
    }
}

function fitLanguage() {
    const state = get(settings);
    const next = withLanguage(state, state.Language);
    if (next.Language === state.Language) return false;
    console.warn(`This server doesn't have the game files for Language=${state.Language}, using ${next.Language} instead.`);
    settings.set(next);
    return true;
}

export function getSiFiles(state) {
    const siFiles = [];
    if (state['HD Music']) siFiles.push('/LEGO/extra/hdmusic.si');
    if (state['Widescreen Backgrounds']) siFiles.push('/LEGO/extra/widescreen.si');
    if (state['Extended Bad Ending FMV']) siFiles.push('/LEGO/extra/badend.si');
    if (state['Rabbits']) siFiles.push('/LEGO/extra/rabbits.si');
    return siFiles;
}

export function serializeSettings(state, multiplayer = null) {
    let iniContent = '[isle]\n';

    for (const field of getFields()) {
        const value = state[field.name];
        const text = field.kind === 'checkbox' ? (value ? 'YES' : 'NO') : value;
        iniContent += `${field.name}=${text}\n`;
    }

    iniContent += '[extensions]\n';
    iniContent += `Texture Loader=${state['Texture Loader'] ? 'YES' : 'NO'}\n`;
    iniContent += `Multiplayer=${multiplayer ? 'YES' : 'NO'}\n`;
    iniContent += `Third Person Camera=${state['Third Person Camera'] ? 'YES' : 'NO'}\n`;

    const siFiles = getSiFiles(state);
    const outroFmv = state['Outro FMV'];

    if (siFiles.length > 0 || outroFmv) {
        iniContent += 'SI Loader=YES\n';
        iniContent += '[si loader]\n';
    }

    if (siFiles.length > 0) {
        iniContent += `files=${siFiles.join(',')}\n`;
    }

    if (outroFmv) {
        const directives = [
            'FullScreenMovie:\\lego\\scripts\\intro:3',
            'Disable3d:\\lego\\scripts\\credits:499',
            'Prepend:\\lego\\scripts\\intro:3:\\lego\\scripts\\credits:499',
            'RemoveWith:\\lego\\scripts\\credits:499:\\lego\\scripts\\intro:3'
        ];
        iniContent += `directives=${directives.join(',\\\n')}\n`;
    }

    if (multiplayer) {
        iniContent += '[multiplayer]\n';
        iniContent += `relay url=${multiplayer.relayUrl}\n`;
        iniContent += `room=${multiplayer.room}\n`;
        if (multiplayer.actor) {
            iniContent += `actor=${multiplayer.actor}\n`;
        }
    }

    return iniContent;
}

export async function readIni(root) {
    const file = await readStoredFile(root, CONFIG_FILE);
    return (await file?.text()) || null;
}

// A new device can have different defaults and may not even expose all the
// same controls (touch, MSAA, etc.). Overlay only the options the user edited.
export function mergeConfigEdits(text, edits) {
    const state = { ...applyIni(defaultSettings(), text), ...edits };
    const [updated, extensions] = serializeSettings(state).split('[extensions]');
    const [original, previousExtensions] = text.split('[extensions]');
    const values = parseIni(original);
    const edited = parseIni(updated);
    for (const key of Object.keys(edits)) {
        if (key in edited) values[key] = edited[key];
    }
    let result = '[isle]\n';
    for (const [key, value] of Object.entries(values)) result += `${key}=${value}\n`;
    // SI Loader files and directives represent multiple independent toggles.
    const extrasChanged = EXTRAS.some(name => name !== 'HD Audio' && name in edits);
    return result + '[extensions]' + (extrasChanged || !previousExtensions ? extensions : previousExtensions);
}

let savedSettings;
// A preset explicitly selects every field it controls, even if some values
// already match this device's defaults. Keep those fields through a retry.
const pendingPresetFields = new Set();

async function writeSettings(silent, multiplayer, sync = false) {
    const state = { ...get(settings) };
    const iniContent = serializeSettings(state, multiplayer);
    const result = await writeTextFile(CONFIG_FILE, iniContent, silent);
    // Initial defaults and room-specific launch files aren't preference edits.
    if (result && sync) {
        const changes = Object.fromEntries(Object.entries(state).filter(([key, value]) =>
            pendingPresetFields.has(key) || savedSettings[key] !== value
        ));
        pendingPresetFields.clear();
        savedSettings = state;
        window.dispatchEvent(new CustomEvent('opfs-config-written', {
            detail: { iniText: iniContent, changes }
        }));
    }
    return result;
}

// The OPFS sync handle is exclusive. Serialize edits, cloud downloads and launch.
let lastWrite = settingsReady;

function queueWrite(task) {
    lastWrite = lastWrite.then(task, task);
    return lastWrite;
}

// Keep a multi-file restore together. Play can wait for local writes already
// in progress, but never waits for the session lookup or the cloud request.
let restoring;
export async function restoreBeforeLaunch(task) {
    if (get(startingGame) || get(gameRunning)) return false;
    restoring = task();
    try {
        await restoring;
    } finally {
        restoring = null;
    }
}

export function saveSettings({ silent = false, multiplayer = null, sync = true, presetFields = [] } = {}) {
    return queueWrite(async () => {
        for (const field of presetFields) pendingPresetFields.add(field);
        if (restoring) await restoring.catch(() => {});
        if (!get(settingsReadable)) {
            await reloadSettings();
            if (!get(settingsReadable)) return false;
        }
        return writeSettings(silent, multiplayer, sync);
    });
}

export function applyCloudConfig(text, isCurrent) {
    const write = queueWrite(async () => {
        // Sign-in can finish after Play. Keep the config the engine is about to
        // read (including the selected island) until the next page load.
        if (!isCurrent() || get(startingGame) || get(gameRunning)) return;
        if (!await writeTextFile(CONFIG_FILE, text, true)) throw new Error('Could not store settings');
        // A queued edit or launch already has newer settings in the store.
        if (lastWrite === write && isCurrent()) {
            settings.update(state => applyIni(state, text));
            savedSettings = { ...get(settings) };
            settingsReadable.set(true);
            return true;
        }
    });
    return write;
}

// A different tab may have changed isle.ini. Do not replace an unsaved edit,
// or apply a stale read after the user has already made another change.
export async function refreshSettings() {
    if (!get(settingsReadable) || get(startingGame) || get(gameRunning)) return;
    const pending = lastWrite;
    if (await pending.catch(() => false) === false || pending !== lastWrite) return;
    await reloadSettings();
}

export async function reloadSettings() {
    const revision = lastWrite;
    try {
        const text = await readIni(await getOpfsRoot());
        if (revision !== lastWrite) return;
        if (text) settings.update(state => applyIni(state, text));
        fitLanguage();
        savedSettings = { ...get(settings) };
        settingsReadable.set(true);
    } catch (e) {
        if (revision !== lastWrite) return;
        settingsReadable.set(false);
        console.error('Config read failed, keeping existing data:', e);
    }
}

export async function initSettings() {
    settings.set(defaultSettings());
    gameLanguages.set(await loadGameLanguages());
    extraAssets.set(await loadExtraAssets());

    const root = await getOpfsRoot();
    if (!root) {
        opfsDisabled.set(true);
        fitLanguage();
    } else {
        try {
            const text = await readIni(root);
            if (text) settings.update(state => applyIni(state, text));
            const languageChanged = fitLanguage();
            savedSettings = { ...get(settings) };
            settingsReadable.set(true);
            if (!text || languageChanged) await writeSettings(true, null);
        } catch (e) {
            // Read error — do NOT overwrite config with defaults
            console.error('Config read failed, keeping existing data:', e);
        }
    }

    settingsLoaded = true;
    resolveReady();
}
