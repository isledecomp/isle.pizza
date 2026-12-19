const OVERRIDES = [
    ['time', '--time-limit'],
    ['idle', '--idle-timeout'],
    ['laps', '--laps'],
    ['build', '--build-time']
];

export function gameArguments(scenarioId, params) {
    const args = ['--scenario', scenarioId, '--wait-for-start'];
    for (const [param, flag] of OVERRIDES) {
        const value = params.get(param);
        if (value !== null && /^\d+$/.test(value)) {
            args.push(flag, value);
        }
    }
    return args;
}

export function bootGame(canvas, args, { onEvent, onError }) {
    canvas.addEventListener('kiosk', (event) => onEvent(event.detail));

    window.Module = {
        arguments: args,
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

export function abortGame() {
    window.Module?._Kiosk_Abort?.();
}
