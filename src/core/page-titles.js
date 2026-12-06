export const SECTION_PAGE_META = {
    '/read-me': {
        title: 'Read Me',
        description: 'How LEGO Island ended up in your browser, what you need to play, answers to common questions and the original game manual.',
    },
    '/configure': {
        title: 'Configure',
        description: 'Set up LEGO Island your way: language, resolution, widescreen, controls, sound and offline play.',
    },
    '/free-stuff': {
        title: 'Free Stuff',
        description: 'The making-of documentary, the soundtrack, the original poster, fan projects and more for LEGO Island fans.',
    },
    '/save-editor': {
        title: 'Save Editor',
        description: 'Open your LEGO Island save and change your name, high scores, vehicles, plants, buildings and the color of the sky.',
    },
    '/multiplayer': {
        title: 'Multiplayer',
        description: 'Visit LEGO Island with friends. Start your own island, invite people over and act out scenes from the game together.',
    },
};

export const LATEST_MEMORIES_META = {
    title: 'Latest Memories',
    description: 'The latest scenes players have acted out together on their islands.',
};

export function pageTitle(title) {
    return `${title} — LEGO® Island`;
}
