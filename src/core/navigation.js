// Navigation utilities
import { get } from 'svelte/store';
import { currentPage, canGoBack, pageSearch, multiplayerRoom, scenePlayerEventId, scenePlayerData, SECTION_PAGES } from '../stores.js';
import { toUrlSafeBase64 } from './base64.js';

export function pageUrl(page, room = null) {
    if (room) return '/#r/' + room;
    if (page === 'main') return '/';
    if (page === 'latest-memories') return '/memories';
    if (SECTION_PAGES.includes(page)) return '/' + page;
    return '/#' + page;
}

function pushPage(state, title, url) {
    history.replaceState({ ...history.state, scrollY: window.scrollY }, '');
    history.pushState(state, title, url);
    canGoBack.set(true);
    if (state.page !== 'multiplayer') multiplayerRoom.set(null);
    pageSearch.set(location.search);
}

export function navigateTo(page, search = '') {
    if (page === 'multiplayer') return navigateToMultiplayer();
    if (get(currentPage) === page && get(pageSearch) === search) return;
    currentPage.set(page);
    pushPage({ page, fromApp: true }, '', pageUrl(page) + search);
}

export function navigateToRoom(name) {
    if (get(currentPage) === 'multiplayer' && get(multiplayerRoom) === name) return;
    multiplayerRoom.set(name);
    currentPage.set('multiplayer');
    pushPage({ page: 'multiplayer', room: name, fromApp: true }, '', pageUrl('multiplayer', name));
}

export function navigateToMultiplayer() {
    if (get(currentPage) === 'multiplayer' && get(multiplayerRoom) === null) return;
    multiplayerRoom.set(null);
    currentPage.set('multiplayer');
    pushPage({ page: 'multiplayer', fromApp: true }, '', pageUrl('multiplayer'));
}

export function navigateToMemory(eventId) {
    scenePlayerEventId.set(eventId);
    scenePlayerData.set(null);
    currentPage.set('scene-player');
    pushPage({ page: 'scene-player', eventId, fromApp: true }, '', '/memory/' + eventId);
}

export function navigateToScene(animIndex, participants, language = null, timestamp = null) {
    const data = buildSceneData(animIndex, participants, language, timestamp);
    const encoded = toUrlSafeBase64(JSON.stringify(data));
    scenePlayerEventId.set(null);
    scenePlayerData.set(data);
    currentPage.set('scene-player');
    pushPage({ page: 'scene-player', sceneData: encoded, fromApp: true }, '', '/scene/' + encoded);
}

/**
 * Build the compact short-key data object for a /scene/ URL.
 */
function buildSceneData(animIndex, participants, language, timestamp) {
    const data = { a: animIndex, p: participants.map(p => ({ n: p.displayName ?? p.n, c: p.charIndex ?? p.c })) };
    if (language && language !== 'en') data.l = language;
    if (timestamp) data.t = timestamp;
    return data;
}

/**
 * Encode scene data into a compact URL-safe base64 string for use in /scene/ URLs.
 * Uses short keys (a/p/n/c/l/t) to minimize encoded URL length.
 * @returns {string} URL-safe base64-encoded JSON string
 */
export function encodeSceneData(animIndex, participants, language = null, timestamp = null) {
    return toUrlSafeBase64(JSON.stringify(buildSceneData(animIndex, participants, language, timestamp)));
}

/**
 * Format a unix timestamp (seconds) into a localized date/time string.
 * @param {number} timestamp - Unix timestamp in seconds
 * @returns {string} Formatted string like "Mar 29, 2026 · 3:45 PM"
 */
export function formatDateTime(timestamp) {
    if (!timestamp) return '';
    const d = new Date(timestamp * 1000);
    const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return `${date} \u00b7 ${time}`;
}
