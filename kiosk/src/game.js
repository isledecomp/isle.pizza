import { CONFIG_PATH, getMode, writeConfig } from './modes.js';

export async function bootGame(canvas, scenarioId, { onEvent, onProgress, onError }) {
    canvas.addEventListener('kiosk', (event) => onEvent(event.detail));
    canvas.addEventListener('extensionProgress', (event) => onProgress(event.detail));

    await writeConfig(getMode());

    window.Module = {
        arguments: ['--ini', CONFIG_PATH, '--scenario', scenarioId, '--wait-for-start'],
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
