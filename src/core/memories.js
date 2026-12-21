// IndexedDB-based memory persistence for animation completions
import { queueSync } from './sync-status.js';
import { memoryUnlocks, memoryCompletions } from '../stores.js';
import { authSession } from './auth.js';
import { API_URL } from './config.js';
import { showToast } from './toast.js';
import { getConfigLanguage } from './opfs.js';

const DB_NAME = 'isle-pizza-memories';
const DB_VERSION = 1;
const STORE_NAME = 'completions';

let db = null;
let currentSession = null;

export async function initMemories() {
    try {
        db = await new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (e) => {
                const database = e.target.result;
                const store = database.createObjectStore(STORE_NAME, { autoIncrement: true });
                store.createIndex('animIndex', 'animIndex', { unique: false });
                store.createIndex('eventId', 'eventId', { unique: true });
            };
            req.onsuccess = (e) => resolve(e.target.result);
            req.onerror = (e) => reject(e.target.error);
        });
        await rebuildStores();

        authSession.subscribe(session => {
            if (session === undefined) return;

            const wasLoggedIn = !!currentSession;
            const nowLoggedIn = !!session;
            currentSession = session;

            if (wasLoggedIn === nowLoggedIn) return;
            if (nowLoggedIn) retryMemorySync();
            else clearLocalMemories();
        });
    } catch (e) {
        memoryCompletions.set([]);
        memoryUnlocks.set(new Set());
        console.error('[Memory] Failed to open IndexedDB:', e);
        showToast('Memories can’t be saved in this browser. Enable site storage and reload.', { error: true, duration: 6000 });
    }
}

export async function recordCompletion(animIndex, eventId, participants) {
    if (!db) return;
    try {
        const language = await getConfigLanguage();
        let wasDuplicate = false;
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const req = tx.objectStore(STORE_NAME).add({
                animIndex,
                eventId,
                t: Math.floor(Date.now() / 1000),
                participants,
                language,
                synced: false
            });
            req.onerror = (e) => {
                if (req.error?.name === 'ConstraintError') {
                    e.preventDefault();
                    wasDuplicate = true;
                }
            };
            tx.oncomplete = () => resolve();
            tx.onerror = (e) => reject(e.target.error);
        });

        if (wasDuplicate) return;

        await rebuildStores();

        if (currentSession && participants.length > 0) {
            queueSync('memories', () => reportToServer({ animIndex, eventId, participants, language }), syncWithServer);
        }
    } catch (e) {
        console.error('[Memory] Failed to record completion:', e);
    }
}

/**
 * Read all completions from IndexedDB, rebuild the Svelte stores,
 * and return the records array.
 */
async function rebuildStores() {
    if (!db) return [];
    const records = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = (e) => resolve(e.target.result);
        req.onerror = (e) => reject(e.target.error);
    });
    memoryUnlocks.set(new Set(records.map(r => r.animIndex)));
    memoryCompletions.set(records);
    return records;
}

/**
 * Mark completions as synced to server by eventId.
 */
async function markAsSynced(confirmed) {
    if (!db || confirmed.size === 0) return;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.openCursor();
    req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (!cursor) return;
        if (confirmed.has(cursor.value.eventId) && !cursor.value.synced) {
            cursor.update({ ...cursor.value, synced: true });
        }
        cursor.continue();
    };
    await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = (e) => reject(e.target.error);
    });
}

/**
 * Clear all completions from IndexedDB and reset both stores.
 */
export async function clearLocalMemories() {
    if (!db) {
        memoryUnlocks.set(new Set());
        memoryCompletions.set([]);
        return;
    }
    try {
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = (e) => reject(e.target.error);
        });
        memoryUnlocks.set(new Set());
        memoryCompletions.set([]);
    } catch (e) {
        console.error('[Memory] Failed to clear local memories:', e);
    }
}

// --- Server sync ---

export function retryMemorySync() {
    if (currentSession) return queueSync('memories', syncWithServer);
}

async function reportToServer(record) {
    const owner = currentSession;
    const res = await fetch(`${API_URL}/api/memories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(record)
    });
    if (!res.ok || (await res.json())?.ok !== true) throw new Error('Could not save memory');
    if (owner !== currentSession) return;
    await markAsSynced(new Set([record.eventId]));
    await rebuildStores();
}

async function syncWithServer() {
    const owner = currentSession;
    const localCompletions = await rebuildStores();

    const res = await fetch(`${API_URL}/api/memories/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
            completions: localCompletions.map(({ animIndex, eventId, t, participants, language }) => ({
                animIndex, eventId, t, participants, language: language || 'en'
            }))
        })
    });

    if (!res.ok) throw new Error('Memory sync failed');

    const { completions: serverCompletions } = await res.json();
    if (owner !== currentSession) return;
    if (!Array.isArray(serverCompletions)) throw new Error('Missing memories');

    // Merge server-only completions into IndexedDB
    const localEventIds = new Set(localCompletions.map(c => c.eventId));
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    for (const sc of serverCompletions) {
        if (!localEventIds.has(sc.event_id)) {
            store.add({
                animIndex: sc.anim_index,
                eventId: sc.event_id,
                t: sc.completed_at,
                participants: JSON.parse(sc.participants || '[]'),
                language: sc.language || 'en',
                synced: true
            });
        }
    }

    await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = (e) => reject(e.target.error);
    });

    const confirmed = new Set(serverCompletions.map(c => c.event_id));
    await markAsSynced(confirmed);
    await rebuildStores();
    if (localCompletions.some(c => !confirmed.has(c.eventId))) throw new Error('Some memories were not accepted');
}
