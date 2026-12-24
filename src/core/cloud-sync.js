// Cloud sync for save files and config
import { postSync, queueSync, setSyncStatus } from './sync-status.js';
import { applyCloudConfig, mergeConfigEdits, readIni, restoreBeforeLaunch, settingsReady } from './settings.js';
import { authSession } from './auth.js';
import { readStoredFile, writeBinaryFile, writeBinaryFiles, getOpfsRoot } from './opfs.js';
import { PLAYERS_FILE, HISTORY_FILE, SAVES_LOCK, getSaveFileName } from './savegame/constants.js';
import { clearPlayersCache } from './savegame/index.js';
import { savesVersion } from '../stores.js';

// LegoGameState::AddPlayer keeps nine players, with slots numbered 0 through 8.
const PLAYER_SLOTS = 9;
const SAVE_FILES = [
    ...Array.from({ length: PLAYER_SLOTS }, (_, i) => getSaveFileName(i)),
    PLAYERS_FILE,
    HISTORY_FILE,
];

let currentSession; // undefined while checking the session, null when signed out
let earlyEdits = null;
let configReady = false;

// --- Sync state (localStorage) ---

const SYNC_STATE_KEY = 'isle-cloud-sync';
const CONFIG_STATE_KEY = 'isle-cloud-config';
const memoryState = new Map();

function readState(key) {
    if (memoryState.has(key)) return memoryState.get(key);
    try {
        return JSON.parse(localStorage.getItem(key)) || {};
    } catch {
        return {};
    }
}

function writeState(key, state) {
    try {
        localStorage.setItem(key, JSON.stringify(state));
        memoryState.delete(key);
    } catch {
        memoryState.set(key, state);
    }
}

function loadSyncState() {
    const { synced, dirty, deleted } = readState(SYNC_STATE_KEY);
    return {
        synced: synced || {},
        dirty: new Set(Array.isArray(dirty) ? dirty : []),
        deleted: new Set(Array.isArray(deleted) ? deleted : [])
    };
}

function saveSyncState(state) {
    writeState(SYNC_STATE_KEY, { synced: state.synced, dirty: [...state.dirty], deleted: [...state.deleted] });
}

function markClean(filename, hash) {
    const state = loadSyncState();
    state.dirty.delete(filename);
    state.synced[filename] = hash;
    saveSyncState(state);
}

// Keep a deletion until the server confirms it, including across reloads.
function trackDelete(filename) {
    const state = loadSyncState();
    // Without a confirmed copy, this account's file isn't ours to delete.
    if (!state.synced[filename]) return;
    state.deleted.add(filename);
    saveSyncState(state);
}

function confirmDeletes(filenames) {
    if (!filenames?.length) return;
    const state = loadSyncState();
    for (const filename of filenames) {
        state.deleted.delete(filename);
        delete state.synced[filename];
    }
    saveSyncState(state);
}

function trackWrite(filename) {
    if (!SAVE_FILES.includes(filename)) return;
    const state = loadSyncState();
    state.dirty.add(filename);
    saveSyncState(state);
    if (currentSession) {
        pendingFiles.add(filename);
        scheduleSaveUpload();
    }
}

function markConfigDirty(changes) {
    const state = readState(CONFIG_STATE_KEY);
    const owner = currentSession.user.id;
    // Before the first successful download, only these fields belong to
    // this device. A previous failed full upload still owns the whole file.
    if (state.configOwner !== owner) state.configEdits = configReady ? null : {};
    if (state.configEdits) Object.assign(state.configEdits, changes);
    state.configOwner = owner;
    state.configVersion = crypto.randomUUID();
    writeState(CONFIG_STATE_KEY, state);
    return state.configVersion;
}

// --- Hashing ---

async function hashBuffer(buffer) {
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

// --- Init ---

export async function initCloudSync() {
    // Save uploads and settings changes can overlap in separate tabs. Keep
    // their keys independent, retaining any outstanding edit from older builds.
    const { configOwner, configEdits, configVersion } = readState(SYNC_STATE_KEY);
    if (configOwner && !readState(CONFIG_STATE_KEY).configVersion) {
        writeState(CONFIG_STATE_KEY, { configOwner, configEdits, configVersion: configVersion || crypto.randomUUID() });
    }

    // Configure can accept edits before the session lookup completes. Keep
    // those edits for this lookup only, never for a later sign-in.
    window.addEventListener('opfs-config-written', (e) => {
        if (currentSession === null) return;
        const { iniText, changes } = e.detail;
        if (!currentSession) {
            earlyEdits = { ...earlyEdits, ...changes };
            return;
        }
        const version = markConfigDirty(changes);
        queueSync('settings', () => syncConfig(iniText, version));
    });

    await settingsReady;
    const opfsAvailable = !!(await getOpfsRoot());
    if (!opfsAvailable) return;

    authSession.subscribe(session => {
        if (session === undefined) return;
        const wasLoggedIn = !!currentSession;
        const nowLoggedIn = !!session;
        currentSession = session;
        if (!session) earlyEdits = null;
        if (wasLoggedIn === nowLoggedIn) return;
        configReady = false;
        if (nowLoggedIn) {
            if (earlyEdits) markConfigDirty(earlyEdits);
            earlyEdits = null;
            retryCloudSync();
        } else {
            // On logout, cancel pending uploads and clear sync state
            if (uploadTimer) clearTimeout(uploadTimer);
            uploadTimer = null;
            pendingFiles.clear();
            saveSyncState({ synced: {}, dirty: new Set(), deleted: new Set() });
            writeState(CONFIG_STATE_KEY, { configVersion: crypto.randomUUID() });
        }
    });

    window.addEventListener('opfs-save-slot-written', (e) => {
        const filename = getSaveFileName(e.detail.slot);
        if (!SAVE_FILES.includes(filename)) return;
        trackWrite(filename);
        trackWrite(HISTORY_FILE);
        trackWrite(PLAYERS_FILE);
    });

    window.addEventListener('opfs-save-state-changed', () => {
        for (const f of SAVE_FILES) trackWrite(f);
    });

    window.addEventListener('opfs-save-file-written', (e) => {
        trackWrite(e.detail.filename);
    });

    window.addEventListener('opfs-save-file-deleted', (e) => {
        trackDelete(e.detail.filename);
    });
}

export function retryCloudSync() {
    if (!currentSession) return;
    return Promise.all([
        queueSync('saves', syncSaves),
        queueSync('settings', syncConfig)
    ]);
}

// --- Helpers ---

function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

function base64ToArrayBuffer(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

// --- Save sync (bidirectional, hash-based) ---

// The player list decides which slots are in use. After a player is deleted,
// the server or another device can still have a save past the end.
function countPlayers(buffer) {
    return buffer?.byteLength >= 2 ? new DataView(buffer).getInt16(0, true) : PLAYER_SLOTS;
}

async function syncSaves() {
    // A full sync includes all edits queued before it starts. Writes made
    // while reading or uploading files still schedule their own upload.
    clearTimeout(uploadTimer);
    uploadTimer = null;
    pendingFiles.clear();
    setSyncStatus('pendingSaves', 'idle');
    const owner = currentSession;
    const files = [];
    const root = await getOpfsRoot();
    const syncState = loadSyncState();
    const readPlayers = async () => (await readStoredFile(root, PLAYERS_FILE))?.arrayBuffer();
    // Deleting every player before signing in must not empty the account.
    const nothingToKeep = !syncState.synced[PLAYERS_FILE] && countPlayers(await readPlayers()) === 0;

    for (const filename of SAVE_FILES) {
        const file = await readStoredFile(root, filename);
        const data = await file?.arrayBuffer();
        const localHash = data ? await hashBuffer(data) : null;
        const syncedHash = syncState.synced[filename] || null;
        const isDirty = localHash !== null && !nothingToKeep &&
            (localHash !== syncedHash || syncState.dirty.has(filename));

        files.push({
            filename,
            data: isDirty ? arrayBufferToBase64(data) : null,
            hash: localHash,
        });
    }

    if (owner !== currentSession) return;
    const deleted = nothingToKeep ? [] : files
        .filter(({ filename, hash }) => hash === null && syncState.deleted.has(filename))
        .map(({ filename }) => filename);
    const { files: responseFiles, deleted: confirmed } = await postSync('cloud/saves/sync', { files, deleted });
    if (!Array.isArray(responseFiles)) throw new Error('Missing saves response');
    if (owner !== currentSession) return;
    confirmDeletes(confirmed);

    // A server may accept only some slots. Keep the others dirty for retry
    // without blocking unrelated restores or replacing unconfirmed edits.
    let unconfirmed = false;
    const downloads = [];
    const remotePlayers = !pendingFiles.has(PLAYERS_FILE) &&
        responseFiles.find(file => file.filename === PLAYERS_FILE)?.data;
    const playerCount = countPlayers(remotePlayers ? base64ToArrayBuffer(remotePlayers) : await readPlayers());
    const unusedSlots = SAVE_FILES.slice(playerCount, PLAYER_SLOTS);

    for (const local of files) {
        if (owner !== currentSession) return;
        if (pendingFiles.has(local.filename)) continue;
        const serverFile = responseFiles.find(file => file.filename === local.filename);
        if (local.data && serverFile?.hash !== local.hash) {
            unconfirmed = true;
            continue;
        }
        if (!serverFile) continue;
        if (serverFile.data) {
            if (unusedSlots.includes(serverFile.filename)) continue;
            downloads.push(serverFile);
        } else if (serverFile.hash) {
            // Server accepted our data or confirmed same content
            markClean(serverFile.filename, serverFile.hash);
        }
    }

    let restored;
    if (downloads.length) {
        restored = await restoreBeforeLaunch(() => navigator.locks.request(SAVES_LOCK, async () => {
            for (const { filename, data, hash } of downloads) {
                if (owner !== currentSession) return;
                if (pendingFiles.has(filename)) continue;
                if (!await writeBinaryFile(filename, base64ToArrayBuffer(data), true)) {
                    throw new Error('Unable to store ' + filename);
                }
                if (filename === PLAYERS_FILE) clearPlayersCache();
                markClean(filename, hash);
            }
            // A player deleted on another device leaves their last slot here.
            if (remotePlayers && !pendingFiles.has(PLAYERS_FILE)) {
                await writeBinaryFiles(unusedSlots.map(filename => ({ filename, data: null })));
            }
            savesVersion.update(n => n + 1);
        }));
    }
    if (unconfirmed) throw new Error('Some saves were not acknowledged');
    return restored;
}

// --- Debounced incremental upload ---

const pendingFiles = new Set();
let uploadTimer = null;
const UPLOAD_DEBOUNCE_MS = 3000;

function scheduleSaveUpload() {
    if (uploadTimer) clearTimeout(uploadTimer);
    setSyncStatus('pendingSaves', 'pending');
    uploadTimer = setTimeout(() => queueSync('saves', flushSaveUpload, syncSaves), UPLOAD_DEBOUNCE_MS);
}

async function flushSaveUpload() {
    if (uploadTimer) clearTimeout(uploadTimer);
    uploadTimer = null;
    if (!currentSession) {
        pendingFiles.clear();
        return;
    }
    const owner = currentSession;
    setSyncStatus('pendingSaves', 'idle');
    const filenames = [...pendingFiles];
    pendingFiles.clear();
    if (filenames.length === 0) return;

    const saves = [];
    const deleted = [];
    const syncState = loadSyncState();
    const root = await getOpfsRoot();
    for (const filename of filenames) {
        const file = await readStoredFile(root, filename);
        const data = await file?.arrayBuffer();
        if (data) {
            saves.push({ filename, data: arrayBufferToBase64(data) });
        } else if (syncState.deleted.has(filename)) {
            deleted.push(filename);
        }
    }

    if (saves.length === 0 || owner !== currentSession) return;
    const { hashes, ok, deleted: confirmed } = await postSync('cloud/saves', { saves, deleted });
    if (ok !== true || !Array.isArray(hashes)) throw new Error('Save upload not confirmed');
    if (owner !== currentSession) return;
    confirmDeletes(confirmed);
    let unconfirmed = false;
    for (const { filename } of saves) {
        const hash = hashes.find(entry => entry.filename === filename)?.hash;
        if (!hash) unconfirmed = true;
        else if (!pendingFiles.has(filename)) markClean(filename, hash);
    }
    if (unconfirmed) throw new Error('Some saves were not acknowledged');
}

// --- Config sync ---

async function syncConfig(iniText, editVersion) {
    const owner = currentSession;
    const { configOwner, configEdits, configVersion } = readState(CONFIG_STATE_KEY);
    // Skip edits superseded in the queue, including writes in another tab.
    if (editVersion && editVersion !== configVersion) return;
    const isCurrent = () => owner === currentSession && configVersion === readState(CONFIG_STATE_KEY).configVersion;
    const dirty = configOwner === owner.user.id;

    // A previous launch can leave a room and relay in the local INI.
    let config = iniText ?? (await readIni(await getOpfsRoot()))?.split('[multiplayer]')[0];
    if (!isCurrent()) return;
    if (dirty && !config) throw new Error('Cannot read pending settings');

    // A failed full upload owns the local file. An edit made before account
    // settings arrived owns only the changed keys, even after an offline reload.
    let upload = dirty;
    if (!dirty || configEdits) {
        const { config: remote } = await postSync('cloud/config/sync', { config: config || '' });
        if (!isCurrent()) return;
        if (remote !== null && typeof remote !== 'string') throw new Error('Missing settings response');
        if (remote) {
            config = dirty ? mergeConfigEdits(remote, configEdits) : remote;
            if (!await applyCloudConfig(config, isCurrent)) return false;
        } else if (remote === null) {
            // The server had no configuration and accepted our local file.
            upload = false;
        }
    }
    if (!isCurrent()) return;
    if (upload) {
        const result = await postSync('cloud/config', { config });
        if (result?.ok !== true) throw new Error('Settings upload failed');
        if (!isCurrent()) return;
    }
    configReady = true;
    if (dirty) {
        // Keep the version so an older request in another tab stays stale.
        writeState(CONFIG_STATE_KEY, { configVersion });
    }
}
