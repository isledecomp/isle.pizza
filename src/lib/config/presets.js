import { EXTRAS, withLanguage } from '../../core/settings.js';

// Approximate full install sizes, including files a player may already have.
const baseMB = 550;
export const extraMB = {
    'Texture Loader': 87,
    'HD Music': 450,
    'HD Audio': 2,
    'Widescreen Backgrounds': 36,
    'Extended Bad Ending FMV': 20,
    'Rabbits': 3
};

export function offlineMB(settings) {
    return Object.entries(extraMB).reduce((total, [key, size]) => total + (settings[key] ? size : 0), baseMB);
}

export function downloadMB(settings, { missingGroups, missingFiles }, options) {
    // Older service workers only provide the list, and partially cached groups
    // vary too much to estimate from the number of files.
    if (!missingGroups || Object.values(missingGroups).includes('partial')) return null;

    let size = missingGroups.game === 'all' ? baseMB + (settings['HD Audio'] ? extraMB['HD Audio'] : 0) : 0;
    if (missingGroups.textures === 'all') size += extraMB['Texture Loader'];
    const missingPaths = new Set(missingFiles.map(file => file.split('?')[0]));
    for (const option of options) {
        if (option.file && missingPaths.has('/LEGO/extra/' + option.file)) size += extraMB[option.name];
    }
    return size || null;
}

// Classic resets every extra. Modern adds restored audio and the available art and music.
export function presets(assets) {
    const available = file => !assets || assets.includes(file);
    return [
        {
            label: 'Classic',
            values: withLanguage({
                'Original Aspect Ratio': '1',
                'Original Resolution': '1',
                'Island Quality': '2',
                'Island Texture': '1',
                'Max LOD': '3.6',
                'Max Allowed Extras': '20',
                'Lighting Model': '0',
                'Render Style': '1',
                'System Cursors': false,
                ...Object.fromEntries(EXTRAS.map(name => [name, false]))
            }, 'en')
        },
        {
            label: 'Modern',
            values: withLanguage({
                'Original Aspect Ratio': '0',
                'Original Resolution': '0',
                'Island Quality': '2',
                'Island Texture': '1',
                'Max LOD': '6',
                'Max Allowed Extras': '40',
                'Lighting Model': '1',
                'Render Style': '0',
                'System Cursors': true,
                'Texture Loader': available('textures'),
                'HD Music': available('hdmusic.si'),
                'Widescreen Backgrounds': available('widescreen.si')
            }, 'eo')
        }
    ];
}

export function matchesPreset(settings, preset) {
    // A range input supplies numbers, but isle.ini stores strings.
    return Object.entries(preset.values).every(([key, value]) => String(settings[key]) === String(value));
}
