// Character icons for the Save Editor, loaded when the editor is first opened.
import { writable } from 'svelte/store';
import { fetchBitmapAsURL } from './assetLoader.js';
import { Actor } from './savegame/constants.js';

export const characterIcons = writable({});

const iconNames = ['pepper', 'mama', 'papa', 'nick', 'laura'];
const loadedImages = [];

export async function loadCharacterIcons() {
    const urls = await Promise.all(iconNames.flatMap(name => [
        fetchBitmapAsURL(name),
        fetchBitmapAsURL(`${name}-selected`)
    ]));

    await Promise.all(urls.map(async url => {
        if (!url) return;
        const image = new Image();
        image.src = url;
        loadedImages.push(image);
        await image.decode().catch(() => {});
    }));

    characterIcons.set({
        [Actor.PEPPER]: { normal: urls[0], selected: urls[1] },
        [Actor.MAMA]: { normal: urls[2], selected: urls[3] },
        [Actor.PAPA]: { normal: urls[4], selected: urls[5] },
        [Actor.NICK]: { normal: urls[6], selected: urls[7] },
        [Actor.LAURA]: { normal: urls[8], selected: urls[9] }
    });
}
