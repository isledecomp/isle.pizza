// Independent channels can overlap. An upload succeeding on one channel
// must never hide a failure on another.
import { get, writable } from 'svelte/store';
import { authSession } from './auth.js';
import { API_URL } from './config.js';

// A stalled connection or response body must not block later edits and Retry.
export async function postSync(path, body) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        const res = await fetch(`${API_URL}/api/${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(body),
            signal: controller.signal
        });
        if (!res.ok) throw new Error(`${path} failed (${res.status})`);
        return await res.json();
    } finally {
        clearTimeout(timeout);
    }
}

export const syncStatus = writable({});
let session;
authSession.subscribe(value => {
    session = value;
    syncStatus.set({});
});

export function setSyncStatus(channel, state) {
    syncStatus.update(status => ({ ...status, [channel]: { state, time: Date.now() } }));
}

const queues = new Map();
export function queueSync(channel, task, recover = task) {
    const owner = session;
    if (!owner) return;
    const next = Promise.resolve(queues.get(channel)).then(async () => {
        if (session !== owner) return;
        // Decide after the preceding request finishes. A partial upload
        // cannot confirm that earlier, unrelated records reached the server.
        const run = get(syncStatus)[channel]?.state === 'failed' ? recover : task;
        setSyncStatus(channel, 'busy');
        try {
            // A restore deferred until the next launch is still pending.
            const result = await run();
            if (session === owner && queues.get(channel) === next) {
                setSyncStatus(channel, result === false ? 'pending' : 'done');
            }
        } catch (error) {
            console.warn('Could not sync ' + channel, error);
            if (session === owner) setSyncStatus(channel, 'failed');
        }
    });
    queues.set(channel, next);
    return next;
}
