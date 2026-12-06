import { derived } from 'svelte/store';
import { currentPage, multiplayerRoom } from '../stores.js';
import { pageUrl } from './navigation.js';
import { SECTION_PAGE_META, LATEST_MEMORIES_META, pageTitle } from './page-titles.js';

export function setPageMeta(title, url) {
    document.title = title;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
    document.querySelector('meta[name="twitter:url"]')?.setAttribute('content', url);
}

function pagePath(page, room) {
    if (page === 'latest-memories') return '/memories';
    return pageUrl(page, room).split('#')[0];
}

function titleForPath(path) {
    if (path === '/memories') return pageTitle(LATEST_MEMORIES_META.title);
    const section = SECTION_PAGE_META[path];
    return section ? pageTitle(section.title) : __HOME_TITLE__;
}

export function initPageMeta() {
    derived([currentPage, multiplayerRoom], (values) => values).subscribe(([page, room]) => {
        if (page === 'scene-player') return;
        const path = pagePath(page, room);
        setPageMeta(titleForPath(path), window.location.origin + path);
    });
}
