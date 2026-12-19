export function replaceOnce(text, search, replacement, name) {
    const parts = text.split(search);
    if (parts.length !== 2) {
        throw new Error(`Expected exactly one ${search} in ${name}, found ${parts.length - 1}`);
    }
    return parts.join(replacement);
}

export function kioskGameScript(text) {
    return replaceOnce(text, 'getFileHandle("isle.ini")', 'getFileHandle("kiosk.ini")', 'isle.js');
}
