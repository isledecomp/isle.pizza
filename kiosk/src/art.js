import { modes } from './modes.js';

const files = import.meta.glob('./images/*.webp', { eager: true, query: '?url', import: 'default' });

export function picture(scenario, mode) {
    return files[`./images/${scenario.art}-${mode.id}.webp`] || files[`./images/${scenario.art}.webp`];
}

export function preloadPictures(scenarios) {
    return scenarios.flatMap((scenario) =>
        modes.map((mode) => {
            const image = new Image();
            image.src = picture(scenario, mode);
            return image;
        })
    );
}
