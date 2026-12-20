export const CONFIG_FILE = 'kiosk.ini';
export const CONFIG_PATH = '/config/' + CONFIG_FILE;

const STORAGE_KEY = 'kiosk-mode';

const WEBGL_RENDERER = '0 0x682656f3 0x0 0x0 0x4000000';

export const modes = [
    {
        id: 'original',
        label: 'Original',
        description: 'As it looked in 1997',
        language: 'en',
        isle: {
            'Original Aspect Ratio': '1',
            'Original Resolution': '1',
            'Max LOD': '3.6',
            'Max Allowed Extras': '20',
            'Lighting Model': '0',
            'Render Style': '1'
        },
        extensions: { 'Texture Loader': false },
        siFiles: []
    },
    {
        id: 'modern',
        label: 'Modern',
        description: 'Widescreen, HD textures and remastered sound',
        language: 'eo',
        isle: {
            'Original Aspect Ratio': '0',
            'Original Resolution': '0',
            'Max LOD': '6',
            'Max Allowed Extras': '40',
            'Lighting Model': '1',
            'Render Style': '0'
        },
        extensions: { 'Texture Loader': true },
        siFiles: ['/LEGO/extra/hdmusic.si', '/LEGO/extra/widescreen.si']
    }
];

export function getMode() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        return modes.find((mode) => mode.id === stored) || modes[0];
    } catch {
        return modes[0];
    }
}

export function setMode(id) {
    try {
        localStorage.setItem(STORAGE_KEY, id);
        return true;
    } catch {
        return false;
    }
}

function iniText(mode) {
    const yesNo = (value) => (value ? 'YES' : 'NO');
    const isle = {
        Language: mode.language,
        'Island Quality': '2',
        'Island Texture': '1',
        '3D Device ID': WEBGL_RENDERER,
        'Transition Type': '3',
        ...mode.isle,
        ...(window.matchMedia('(any-pointer: coarse)').matches ? { 'Touch Scheme': '2' } : {}),
        Haptic: 'YES',
        WASD: 'NO',
        Music: 'YES',
        '3DSound': 'YES'
    };

    const lines = ['[isle]', ...Object.entries(isle).map(([key, value]) => `${key}=${value}`)];
    lines.push('[extensions]');
    for (const [key, value] of Object.entries(mode.extensions)) {
        lines.push(`${key}=${yesNo(value)}`);
    }
    lines.push('Multiplayer=NO', 'Third Person Camera=NO');

    if (mode.siFiles.length > 0) {
        lines.push('SI Loader=YES', '[si loader]', `files=${mode.siFiles.join(',')}`);
    }

    return lines.join('\n') + '\n';
}

const writerSource = `
    self.onmessage = async (event) => {
        try {
            const root = await navigator.storage.getDirectory();
            const handle = await root.getFileHandle(event.data.name, { create: true });
            const access = await handle.createSyncAccessHandle();
            access.truncate(0);
            access.write(new TextEncoder().encode(event.data.text), { at: 0 });
            access.flush();
            access.close();
            self.postMessage(true);
        } catch (error) {
            self.postMessage(String(error));
        }
    };
`;

export function writeConfig(mode) {
    let url;
    let worker;
    try {
        url = URL.createObjectURL(new Blob([writerSource], { type: 'text/javascript' }));
        worker = new Worker(url);
    } catch (error) {
        console.warn('[Kiosk] Could not write ' + CONFIG_FILE + ': ' + error);
        return Promise.resolve(false);
    }

    return new Promise((resolve) => {
        const finish = (result) => {
            worker.terminate();
            URL.revokeObjectURL(url);
            if (result !== true) {
                console.warn('[Kiosk] Could not write ' + CONFIG_FILE + ': ' + result);
            }
            resolve(result === true);
        };
        worker.onmessage = (event) => finish(event.data);
        worker.onerror = (event) => finish(event.message || 'worker error');
        worker.postMessage({ name: CONFIG_FILE, text: iniText(mode) });
    });
}
