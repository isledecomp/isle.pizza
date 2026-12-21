// Cloud sync for save files and config
import { queueSync, setSyncStatus } from './sync-status.js';
import { applyCloudConfig, readIni, settingsReady } from './settings.js';
import { authSession } from './auth.js';
import { API_URL } from './config.js';
import { readStoredFile, writeBinaryFile, getOpfsRoot } from './opfs.js';
import { PLAYERS_FILE, HISTORY_FILE, getSaveFileName } from './savegame/constants.js';
import { clearPlayersCache } from './savegame/index.js';
import { savesVersion } from '../stores.js';

// All save files we sync
const SAVE_FILES = [
    ...Array.from({ length: 10 }, (_, i) => getSaveFileName(i)),
    PLAYERS_FILE,
    HISTORY_FILE,
];

let currentSession; // undefined while checking the session, null when signed out
let pendingConfig = null;
let configRevision = 0;

// --- Sync state (localStorage) ---

const SYNC_STATE_KEY = 'isle-cloud-sync';

function loadSyncState() {
    try {
        const raw = localStorage.getItem(SYNC_STATE_KEY);
        if (raw) {
            const state = JSON.parse(raw);
            return { synced: state.synced || {}, dirty: new Set(state.dirty || []), configOwner: state.configOwner };
        }
    } catch {}
    return { synced: {}, dirty: new Set() };
}

function saveSyncState(state) {
    try {
        localStorage.setItem(SYNC_STATE_KEY, JSON.stringify({
            synced: state.synced,
            configOwner: state.configOwner,
            dirty: [...state.dirty],
        }));
    } catch {}
}

let syncState = loadSyncState();

function markDirty(filename) {
    syncState.dirty.add(filename);
    saveSyncState(syncState);
}

function markClean(filename, hash) {
    syncState.dirty.delete(filename);
    syncState.synced[filename] = hash;
    saveSyncState(syncState);
}

function trackWrite(filename) {
    markDirty(filename);
    if (currentSession) {
        pendingFiles.add(filename);
        scheduleSaveUpload();
    }
}

function markConfigDirty() {
    syncState.configOwner = currentSession.user.id;
    saveSyncState(syncState);
}

// --- Hashing ---

async function hashBuffer(buffer) {
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

// --- Init ---

export async function initCloudSync() {
    // Configure can accept edits before the session lookup completes. Keep
    // those edits for this lookup only, never for a later sign-in.
    window.addEventListener('opfs-config-written', (e) => {
        if (currentSession === null) return;
        pendingConfig = e.detail.iniText;
        configRevision++;
        if (currentSession) {
            markConfigDirty();
            queueSync('settings', uploadConfig);
        }
    });

    await settingsReady;
    const opfsAvailable = !!(await getOpfsRoot());
    if (!opfsAvailable) return;

    authSession.subscribe(session => {
        if (session === undefined) return;
        const wasLoggedIn = !!currentSession;
        const nowLoggedIn = !!session;
        currentSession = session;
        if (!session) pendingConfig = null;
        if (wasLoggedIn === nowLoggedIn) return;
        if (nowLoggedIn) {
            if (pendingConfig !== null) markConfigDirty();
            retryCloudSync();
        } else {
            // On logout, cancel pending uploads and clear sync state
            if (uploadTimer) clearTimeout(uploadTimer);
            uploadTimer = null;
            pendingFiles.clear();
            syncState = { synced: {}, dirty: new Set() };
            saveSyncState(syncState);
        }
    });

    window.addEventListener('opfs-save-slot-written', (e) => {
        trackWrite(getSaveFileName(e.detail.slot));
        trackWrite(HISTORY_FILE);
        trackWrite(PLAYERS_FILE);
    });

    window.addEventListener('opfs-save-state-changed', () => {
        for (const f of SAVE_FILES) trackWrite(f);
    });

    window.addEventListener('opfs-save-file-written', (e) => {
        trackWrite(e.detail.filename);
    });
}

export function retryCloudSync() {
    if (!currentSession) return;
    return Promise.all([
        queueSync('saves', syncSaves),
        queueSync('settings', pendingConfig === null ? syncConfig : uploadConfig)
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

    for (const filename of SAVE_FILES) {
        const file = await readStoredFile(root, filename);
        const data = await file?.arrayBuffer();
        const localHash = data ? await hashBuffer(data) : null;
        const syncedHash = syncState.synced[filename] || null;
        const isDirty = localHash !== null && (localHash !== syncedHash || syncState.dirty.has(filename));

        files.push({
            filename,
            data: isDirty ? arrayBufferToBase64(data) : null,
            hash: localHash,
        });
    }

    if (owner !== currentSession) return;
    const res = await fetch(`${API_URL}/api/cloud/saves/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ files }),
    });

    if (!res.ok) throw new Error('Cloud request failed');

    const { files: responseFiles } = await res.json();
    if (!Array.isArray(responseFiles)) throw new Error('Missing saves response');

    // A server may accept only some slots. Keep the others dirty for retry
    // without blocking unrelated restores or replacing unconfirmed edits.
    let unconfirmed = false;
    let wroteAnyFile = false;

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
            // Server sent data — write to OPFS
            try {
                const buffer = base64ToArrayBuffer(serverFile.data);
                if (!await writeBinaryFile(serverFile.filename, buffer, true)) {
                    throw new Error('Device storage unavailable');
                }
                if (serverFile.filename === PLAYERS_FILE) clearPlayersCache();
                markClean(serverFile.filename, serverFile.hash);
                wroteAnyFile = true;
            } catch (e) {
                throw new Error('Unable to store ' + serverFile.filename, { cause: e });
            }
        } else if (serverFile.hash) {
            // Server accepted our data or confirmed same content
            markClean(serverFile.filename, serverFile.hash);
        }
    }

    if (wroteAnyFile) {
        savesVersion.update(n => n + 1);
    }
    if (unconfirmed) throw new Error('Some saves were not acknowledged');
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
    const root = await getOpfsRoot();
    for (const filename of filenames) {
        const file = await readStoredFile(root, filename);
        const data = await file?.arrayBuffer();
        if (data) {
            saves.push({ filename, data: arrayBufferToBase64(data) });
        }
    }

    if (saves.length === 0 || owner !== currentSession) return;
    const res = await fetch(`${API_URL}/api/cloud/saves`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ saves }),
    });
    if (!res.ok) throw new Error('Save upload failed');
    const { hashes, ok } = await res.json();
    if (ok !== true || !Array.isArray(hashes)) throw new Error('Save upload not confirmed');
    if (owner !== currentSession) return;
    let unconfirmed = false;
    for (const { filename } of saves) {
        const hash = hashes.find(entry => entry.filename === filename)?.hash;
        if (!hash) unconfirmed = true;
        else if (!pendingFiles.has(filename)) markClean(filename, hash);
    }
    if (unconfirmed) throw new Error('Some saves were not acknowledged');
}

// --- Config sync ---

async function syncConfig() {
    const revision = configRevision;
    const owner = currentSession;
    // A previous launch can leave a room and relay in the local INI.
    const localConfig = (await readIni(await getOpfsRoot()))?.split('[multiplayer]')[0];

    if (owner !== currentSession || configRevision !== revision) return;
    // A refresh while offline must not replace pending edits with an older
    // server copy. Recover the text from the local file for the same user.
    if (syncState.configOwner && syncState.configOwner === owner.user.id) {
        if (!localConfig) throw new Error('Cannot read pending settings');
        pendingConfig = localConfig;
        return uploadConfig();
    }
    const res = await fetch(`${API_URL}/api/cloud/config/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ config: localConfig || '' }),
    });

    if (!res.ok) throw new Error('Cloud request failed');

    const { config: serverConfig } = await res.json();
    if (serverConfig !== null && typeof serverConfig !== 'string') throw new Error('Missing settings response');
    if (serverConfig) {
        await applyCloudConfig(serverConfig, () => owner === currentSession && configRevision === revision);
    }
}

async function uploadConfig() {
    const iniText = pendingConfig;
    if (iniText === null) return;
    const owner = currentSession;
    const res = await fetch(`${API_URL}/api/cloud/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ config: iniText }),
    });
    if (!res.ok || (await res.json())?.ok !== true) throw new Error('Settings upload failed');
    if (owner === currentSession && pendingConfig === iniText) {
        pendingConfig = null;
        delete syncState.configOwner;
        saveSyncState(syncState);
    }
}
