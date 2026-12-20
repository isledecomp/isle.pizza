import { CONFIG_PATH, getMode, writeConfig } from './modes.js';

const optionFlags = {
    timeLimit: '--time-limit',
    idleTimeout: '--idle-timeout',
    laps: '--laps',
    buildTime: '--build-time'
};

function scenarioArguments(scenario) {
    const args = ['--scenario', scenario.id];
    for (const [key, flag] of Object.entries(optionFlags)) {
        const value = scenario.options?.[key];
        if (Number.isInteger(value) && value >= 0) {
            args.push(flag, String(value));
        }
    }
    return args;
}

export async function bootGame(canvas, scenario, { onEvent, onProgress, onError }) {
    canvas.addEventListener('kiosk', (event) => onEvent(event.detail));
    canvas.addEventListener('extensionProgress', (event) => onProgress(event.detail));

    if (!(await writeConfig(getMode())) && !(await writeConfig(getMode()))) {
        console.warn('[Kiosk] Playing with the game defaults; the graphics setting could not be saved');
    }

    window.Module = {
        arguments: ['--ini', CONFIG_PATH, ...scenarioArguments(scenario), '--wait-for-start'],
        canvas,
        print: (...text) => console.log(...text),
        printErr: (...text) => console.info(...text),
        onAbort: (what) => onError(String(what || 'Aborted')),
        onExit: (code) => {
            if (code !== 0) {
                onError('Exited with code ' + code);
            }
        }
    };

    window.addEventListener('unhandledrejection', (event) => {
        if (event.reason?.message?.includes('Aborted')) {
            onError(event.reason.message);
        }
    });

    window.addEventListener('error', (event) => {
        if (event.message?.includes('RuntimeError') || event.error instanceof Event) {
            onError(event.message || 'Worker error');
        }
    });

    const script = document.createElement('script');
    script.src = document.querySelector('meta[name="kiosk-game"]').content;
    script.async = true;
    script.onerror = () => onError('Could not load the game');
    document.body.appendChild(script);
}

export function startGame() {
    window.Module?._Kiosk_Start?.();
}
