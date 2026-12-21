// Independent channels can overlap. An upload succeeding on one channel
// must never hide a failure on another.
import { get, writable } from 'svelte/store';
import { authSession } from './auth.js';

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
            await run();
            if (session === owner && queues.get(channel) === next) setSyncStatus(channel, 'done');
        } catch (error) {
            console.warn('Could not sync ' + channel, error);
            if (session === owner) setSyncStatus(channel, 'failed');
        }
    });
    queues.set(channel, next);
    return next;
}
