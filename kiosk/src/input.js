export const TOUCH = 'touch';
export const KEYS = 'keys';
export const PAD = 'pad';

const STORAGE_KEY = 'kiosk-input';
const MOUSE_TRAVEL = 8;

export function firstInput() {
    try {
        const stored = sessionStorage.getItem(STORAGE_KEY);
        if ([TOUCH, KEYS, PAD].includes(stored)) {
            return stored;
        }
    } catch {}
    return window.matchMedia('(pointer: coarse)').matches ? TOUCH : KEYS;
}

export function rememberInput(input) {
    try {
        sessionStorage.setItem(STORAGE_KEY, input);
    } catch {}
}

export function watchInput(onInput) {
    let rest = null;
    const onPointer = (event) => {
        if (event.type === 'pointermove') {
            if (event.pointerType !== 'mouse') {
                return;
            }
            rest ||= event;
            if (Math.hypot(event.screenX - rest.screenX, event.screenY - rest.screenY) < MOUSE_TRAVEL) {
                return;
            }
        }
        rest = null;
        onInput(event.pointerType === 'touch' ? TOUCH : KEYS);
    };
    const onKey = () => onInput(KEYS);
    const options = { capture: true, passive: true };
    window.addEventListener('pointerdown', onPointer, options);
    window.addEventListener('pointermove', onPointer, options);
    window.addEventListener('keydown', onKey, options);
    return () => {
        window.removeEventListener('pointerdown', onPointer, options);
        window.removeEventListener('pointermove', onPointer, options);
        window.removeEventListener('keydown', onKey, options);
    };
}
