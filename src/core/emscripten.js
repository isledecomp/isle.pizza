// Emscripten-related functions for game launching and canvas events
import { get } from 'svelte/store';
import { gameRunning, startingGame, launchStatus, debugUIVisible, multiplayerPlayerCount, thirdPersonEnabled, showNameBubbles, allowCustomize, connectionStatus, animationState, gameCrashed } from '../stores.js';
import { recordCompletion } from './memories.js';
import { pauseInstallAudio } from './audio.js';
import { API_URL } from './config.js';
import { readBinaryFile, CONFIG_FILE } from './opfs.js';
import { settings, saveSettings, serializeSettings, SOFTWARE_RENDERER } from './settings.js';

let progressUpdates = 0;

// The launcher renders before the async WebAssembly download finishes.
let notifyReady;
const engineReady = new Promise(resolve => { notifyReady = resolve; });
export function engineLoaded() {
    notifyReady();
}

export async function launchGame(multiplayer = null) {
    if (get(startingGame) || get(gameRunning)) return;
    startingGame.set(true);
    lockGameZoom();
    pauseInstallAudio();
    const wrapper = document.getElementById('canvas-wrapper');
    wrapper.style.display = 'grid';
    let timer;
    try {
        const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Timed out waiting for the game')), 45000);
        });
        const iniData = await Promise.race([prepareLaunchConfig(multiplayer), timeout]);
        if (get(gameCrashed)) return;
        const state = get(settings);
        const config = serializeSettings(state, multiplayer);
        if (!iniData || new TextDecoder().decode(iniData) !== config) {
            if (multiplayer) throw new Error('Could not save the island settings');
            useSessionConfig(config);
        }
        startGame(state);
    } catch (error) {
        console.warn('Launch failed', error);
        gameCrashed.set({ startFailed: true });
    } finally {
        clearTimeout(timer);
        startingGame.set(false);
    }
}

async function prepareLaunchConfig(multiplayer) {
    const write = saveSettings({ silent: true, multiplayer, sync: false }).catch(error => {
        console.warn('Could not save launch settings', error);
        return false;
    });
    const [saved, failure] = await Promise.all([write, engineReady]);
    if (failure) throw new Error(failure);
    // Verify after the engine is ready, in case the file changed while it loaded.
    if (!saved || window.Module.disableOpfs) return null;
    return readBinaryFile(CONFIG_FILE);
}

function useSessionConfig(config) {
    // Without OPFS the engine ignores --ini and reads SDL_GetPrefPath("isledecomp", "isle").
    // Preload the same settings into WasmFS before releasing the game startup dependency.
    const module = window.Module;
    module.arguments.length = 0; // isle.js already holds a reference to this array.
    try {
        const dir = module.FS_createPath('/', 'libsdl/isledecomp/isle', true, true);
        const bytes = new TextEncoder().encode(config);
        module.FS_createDataFile(dir, CONFIG_FILE, bytes, true, true);
    } catch (error) {
        console.warn('Could not preload session settings, using game defaults', error);
    }
}

function startGame(state) {
    const mainContainer = document.getElementById('main-container');
    const canvas = document.getElementById('canvas');

    mainContainer.style.display = 'none';

    document.documentElement.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';

    window.Module["disableOffscreenCanvases"] ||= state['3D Device ID'] === SOFTWARE_RENDERER;

    window.Module["removeRunDependency"]("isle");
    canvas.focus();
    gameRunning.set(true);
}

function lockGameZoom() {
    // A zoomed launcher can leave the canvas cropped with no way to pinch
    // back out. Lock only on Play. Exiting the game reloads the launcher.
    document.querySelector('meta[name="viewport"]').content += ', maximum-scale=1, user-scalable=no';
    document.documentElement.style.touchAction = 'pan-y';
    const canvas = document.getElementById('canvas');
    fitGameViewport(canvas);

    // Prevent browser zoom on trackpad pinch-to-zoom (browsers send wheel events
    // with ctrlKey: true). Only prevent default for pinch-zoom (ctrlKey) or when
    // the target is the canvas — allow normal scrolling in UI overlays.
    document.addEventListener('wheel', function (event) {
        if (event.ctrlKey || event.target === canvas) {
            event.preventDefault();
        }
    }, { passive: false });

    // Safari fires proprietary gesture events for trackpad pinch separately
    document.addEventListener('gesturestart', function (event) {
        event.preventDefault();
    });
    document.addEventListener('gesturechange', function (event) {
        event.preventDefault();
    });
}

// Mobile browsers can retain a pinch zoom across Play, even with the viewport
// locked. Keep the loader, canvas and multiplayer controls in the visible area.
function fitGameViewport(canvas) {
    const viewport = window.visualViewport;
    const app = document.getElementById('app');
    const wrapper = canvas.parentElement;

    function fit() {
        const { scale, offsetLeft, offsetTop } = viewport;
        const zoomed = scale > 1.001;
        app.classList.toggle('game-zoomed', zoomed);
        app.style.transform = zoomed
            ? `translate(${offsetLeft}px, ${offsetTop}px) scale(${1 / scale})`
            : '';
    }
    if (viewport) {
        viewport.addEventListener('resize', fit);
        viewport.addEventListener('scroll', fit);
        fit();
    }

    // WebKit can leave the engine sized for the previous zoom or toolbar
    // height. Fit the game image, excluding its symmetric letterbox padding.
    // A transform leaves the engine's dimensions and input mapping intact.
    let image;
    const observer = new ResizeObserver(entries => {
        for (const entry of entries) {
            if (entry.target === canvas) image = entry.contentRect;
        }
        if (!image?.width || !image.height) return;
        const scale = Math.min(wrapper.clientWidth / image.width, wrapper.clientHeight / image.height);
        canvas.style.scale = Math.abs(scale - 1) > 0.005 ? String(scale) : '';
    });
    observer.observe(canvas);
    observer.observe(wrapper);
}

export function setupCanvasEvents() {
    const canvas = document.getElementById('canvas');
    const loadingGifOverlay = document.getElementById('loading-gif-overlay');

    canvas.addEventListener('presenterProgress', function (event) {
        // Intro animation is ready
        if (event.detail.objectName === 'Lego_Smk' && event.detail.tickleState === 1) {
            loadingGifOverlay.style.display = 'none';
            canvas.style.setProperty('display', 'block', 'important');
            canvas.focus();
            debugUIVisible.set(true);
        }
        else if (progressUpdates < 1003) {
            progressUpdates++;
            const percent = Math.round(progressUpdates / 1003 * 100);
            if (percent !== get(launchStatus).progress) {
                launchStatus.set({ label: 'Loading LEGO® Island', progress: percent });
            }
        }
    });

    canvas.addEventListener('playerCountChanged', function (event) {
        multiplayerPlayerCount.set(event.detail.count);
    });

    canvas.addEventListener('thirdPersonChanged', function (event) {
        thirdPersonEnabled.set(event.detail.enabled);
    });

    canvas.addEventListener('nameBubblesChanged', function (event) {
        showNameBubbles.set(event.detail.enabled);
    });

    canvas.addEventListener('allowCustomizeChanged', function (event) {
        allowCustomize.set(event.detail.enabled);
    });

    const STATUS_MAP = { 0: 'connected', 1: 'reconnecting', 2: 'failed', 3: 'rejected' };
    canvas.addEventListener('connectionStatusChanged', function (event) {
        const status = STATUS_MAP[event.detail.status] || null;
        connectionStatus.set(status);
        if (status === 'rejected') {
            sessionStorage.setItem('mp-rejected', '1');
        }
    });

    canvas.addEventListener('animationsAvailable', function (event) {
        try {
            const data = JSON.parse(event.detail.json);
            animationState.set(data);
        } catch (e) {
            console.error('[Anim] Failed to parse:', e);
            animationState.set(null);
        }
    });

    canvas.addEventListener('animationCompleted', function (event) {
        try {
            const data = JSON.parse(event.detail.json);
            recordCompletion(data.animIndex, data.eventId, data.participants);
        } catch (e) {
            console.error('[Memory] Failed to process completion:', e);
        }
    });

    canvas.addEventListener('extensionProgress', function (event) {
        launchStatus.set({ label: 'Loading ' + event.detail.name, progress: event.detail.progress });
    });

    canvas.addEventListener('saveSlotWritten', function (event) {
        window.dispatchEvent(new CustomEvent('opfs-save-slot-written', {
            detail: { slot: event.detail.slot }
        }));
    });

    canvas.addEventListener('saveStateChanged', function () {
        window.dispatchEvent(new CustomEvent('opfs-save-state-changed'));
    });

    let crashed = false;
    window.addEventListener('game-crash', function (event) {
        if (crashed) return;
        crashed = true;
        const detail = event.detail;
        // Keep the guide and editor usable if a background engine download
        // fails before the player asks to launch.
        if (detail.startFailed && !window.Module.running) notifyReady(detail.stack || 'Engine unavailable');
        if (get(gameRunning) || get(startingGame)) gameCrashed.set({
            stack: detail.stack,
            startFailed: detail.startFailed,
            rendererFailed: !!detail.startFailed && !!detail.consoleTail?.includes('Failed to create a renderer'),
            buildVersion: detail.buildVersion,
            wasmVersion: detail.wasmVersion
        });

        // Send crash report to server (fire-and-forget, survives page unload)
        try {
            fetch(API_URL + '/api/crash', {
                method: 'POST',
                body: JSON.stringify({
                    stack: detail.consoleTail
                        ? detail.stack + '\n--- console tail ---\n' + detail.consoleTail.slice(-8000)
                        : detail.stack,
                    buildVersion: detail.buildVersion,
                    wasmVersion: detail.wasmVersion
                }),
                headers: { 'Content-Type': 'application/json' },
                keepalive: true,
                credentials: 'include'
            }).catch(() => {});
        } catch (e) {}
    });
}
