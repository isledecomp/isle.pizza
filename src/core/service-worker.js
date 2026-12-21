// Service Worker registration and messaging
import { get } from 'svelte/store';
import { showUpdatePopup, installState, swRegistration } from '../stores.js';
import { settings, getSiFiles } from './settings.js';

let downloaderWorker = null;
let cacheRequestId = 0;

function offlineFiles(state) {
    return {
        language: state.Language,
        hdTextures: state['Texture Loader'],
        siFiles: getSiFiles(state)
    };
}

export async function registerServiceWorker(onFirstControl) {
    if (import.meta.env.DEV || !('serviceWorker' in navigator)) {
        swRegistration.set(null);
        return null;
    }

    try {
        // An installed update may still be waiting for the previous worker.
        // Offer Reload only once the new worker can serve the new page.
        let controller = navigator.serviceWorker.controller;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            const next = navigator.serviceWorker.controller;
            if (!controller && next) onFirstControl?.();
            if (controller && next && next !== controller) showUpdatePopup.set(true);
            controller = next;
            if (get(swRegistration)) checkCacheStatus();
        });

        const registration = await navigator.serviceWorker.register('/sw.js');
        // ready never rejects, even if a failed precache discards the worker.
        // The first controllerchange starts the file check on a new install.
        if (!registration.active) {
            const worker = registration.installing || registration.waiting;
            if (!worker) throw new Error('Offline installation failed');
            const checkInstall = () => {
                if (worker.state === 'redundant' && !registration.active) swRegistration.set(null);
                if (worker.state === 'redundant' || worker.state === 'activated') {
                    worker.removeEventListener('statechange', checkInstall);
                }
            };
            worker.addEventListener('statechange', checkInstall);
        }
        swRegistration.set(registration);

        navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);

        // Both local changes and a cloud config refresh can change the files
        // needed for offline play. Unrelated options shouldn't reset progress.
        let lastFiles;
        settings.subscribe(state => {
            const files = JSON.stringify(offlineFiles(state));
            if (files === lastFiles) return;
            lastFiles = files;
            if (!get(installState).installing) checkCacheStatus();
        });

        return registration;
    } catch (error) {
        console.error('Service worker registration failed:', error);
        swRegistration.set(null);
        return null;
    }
}

function handleServiceWorkerMessage(event) {
    const { action, language, requestId, isInstalled, success, missingFiles, missingGroups } = event.data;
    const state = get(settings);
    if (language && state && language !== state.Language) return;

    switch (action) {
        case 'cache_status':
            if (requestId != null && requestId !== cacheRequestId) return;
            installState.update(state => ({
                ...state,
                installed: isInstalled,
                missingFiles: missingFiles || [],
                missingGroups
            }));
            break;
        case 'uninstall_complete':
            installState.update(state => ({
                ...state,
                installed: !success,
                installing: false
            }));
            checkCacheStatus();
            break;
        default:
            console.warn('Unknown service worker action:', action);
            break;
    }
}

function checkCacheStatus(error = null) {
    if (!navigator.serviceWorker?.controller) return;

    installState.update(previous => ({
        ...previous, installed: false, missingFiles: [], missingGroups: null, error
    }));

    navigator.serviceWorker.controller.postMessage({
        action: 'check_cache_status',
        requestId: ++cacheRequestId,
        ...offlineFiles(get(settings))
    });
}

export async function startInstall(missingFiles, language) {
    if (get(installState).installing || !missingFiles.length) return;
    installState.update(state => ({ ...state, installing: true, progress: 0, error: null }));

    try {
        await requestPersistentStorage();
        // A service-worker route caches editor assets independently of language.
        const editor = await fetch('/save-editor.bin');
        if (!editor.ok || editor.headers.get('content-type')?.includes('text/html')) {
            throw new Error('Could not download the save editor');
        }
        await editor.arrayBuffer();
        downloaderWorker = new Worker(new URL('./downloader.worker.js', import.meta.url));
        downloaderWorker.onmessage = handleWorkerMessage;
        downloaderWorker.onerror = () => failInstall();
        downloaderWorker.postMessage({ action: 'install', missingFiles, language });
    } catch (error) {
        failInstall(error.name);
    }
}

function failInstall(reason) {
    let error = 'Download stopped. Check your connection and available storage.';
    if (reason === 'QuotaExceededError') {
        error = 'Storage is full. Free up space or turn off some extras.';
    } else if (reason === 'CacheWriteError') {
        error = 'This browser couldn’t keep the offline files. Check site storage and try again.';
    }
    downloaderWorker?.terminate();
    downloaderWorker = null;
    installState.update(state => ({ ...state, installing: false, error }));
    // A failed installation can still leave complete files in the cache.
    // Recheck before offering Retry so we only request what's missing.
    checkCacheStatus(error);
}

export function startUninstall(language) {
    navigator.serviceWorker.controller.postMessage({
        action: 'uninstall_language_pack',
        language
    });
}

export async function requestPersistentStorage() {
    try {
        if (navigator.storage && navigator.storage.persist) {
            const isPersisted = await navigator.storage.persisted();
            if (!isPersisted) {
                await navigator.storage.persist();
            }
        }
    } catch (e) {
        console.warn('Failed to request persistent storage:', e);
    }
}

function handleWorkerMessage(event) {
    const { action, progress, reason } = event.data;

    switch (action) {
        case 'install_progress':
            installState.update(state => ({
                ...state,
                installing: true,
                progress
            }));
            break;
        case 'install_complete':
            downloaderWorker?.terminate();
            downloaderWorker = null;
            installState.update(state => ({ ...state, installing: false }));
            // Settings may have changed during the download. Verify the
            // currently selected files before showing "Ready to play".
            checkCacheStatus();
            break;
        case 'install_failed':
            failInstall(reason);
            break;
        default:
            console.warn('Unknown worker action:', action);
            break;
    }
}
