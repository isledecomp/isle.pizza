const files = import.meta.glob('./images/*.webp', { eager: true, query: '?url', import: 'default' });

export function picture(art) {
    return files[`./images/${art}.webp`];
}
