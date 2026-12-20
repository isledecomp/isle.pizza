const LOG_KEY = 'kiosk-log';
const LOG_SIZE = 100;

export function readLog() {
    try {
        return JSON.parse(localStorage.getItem(LOG_KEY)) || [];
    } catch {
        return [];
    }
}

export function logVisit(entry) {
    try {
        const log = readLog();
        log.push({ at: new Date().toISOString(), ...entry });
        localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(-LOG_SIZE)));
    } catch {
        return;
    }
}
