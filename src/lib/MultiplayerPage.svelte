<script module>
    import { showToast } from '../core/toast.js';

    export const preloadImages = ['images/multi.webp'];

    const BROWSER_GRACE_MS = 300;
    const browserGraceStart = performance.now();

    // Check if we were reloaded after a room-full rejection
    if (sessionStorage.getItem('mp-rejected')) {
        sessionStorage.removeItem('mp-rejected');
        setTimeout(() => showToast('Island is full', { error: true, duration: 3000 }), 0);
    }
</script>

<script>
    import { onMount, onDestroy } from 'svelte';
    import { flip } from 'svelte/animate';
    import BackButton from './BackButton.svelte';
    import OpfsDisabledBanner from './OpfsDisabledBanner.svelte';
    import MultiplayerDisabledBanner from './MultiplayerDisabledBanner.svelte';
    import PanningImage from './PanningImage.svelte';
    import ActorPicker from './ActorPicker.svelte';
    import { multiplayerRoom, currentPage, gameRunning, opfsDisabled, multiplayerDisabled } from '../stores.js';
    import { navigateToRoom } from '../core/navigation.js';
    import { generateRoomName } from '../core/room-names.js';
    import { launchGame } from '../core/emscripten.js';
    import { getOpfsRoot } from '../core/opfs.js';
    import { ActorInfoInit } from '../core/savegame/actorConstants.js';
    import ShareLinkButton from './ShareLinkButton.svelte';

    const RELAY_URL = __RELAY_URL__;
    const RELAY_HTTP = RELAY_URL.replace('wss://', 'https://').replace('ws://', 'http://');

    const maxPlayers = 16;
    let creating = false;
    let isPrivate = false;

    let selectedActorIndex = Number(sessionStorage.getItem('mp-actor')) || 0;

    // Server browser state
    const BROWSER_ROWS = 5;
    const placeholderMessages = [
        'It\'s one pretty island.',
        'It\'s a lovely day for a bike ride.',
        'I\'m about to pop a brick!',
        'The fun is in the doing, not the winning.',
        'Come on back sometime and build on that.',
    ];
    let publicRooms = [];
    let roomInfo = null;
    let joining = false;
    let checking = false;
    let failed = false;
    let createError = false;
    let pollTimer;
    let request;
    let visit = 0;

    let browserInitialized = false;
    // Reserve the list space but avoid flashing quotes before a fast first response.
    const graceLeft = BROWSER_GRACE_MS - (performance.now() - browserGraceStart);
    let graceElapsed = graceLeft <= 0;
    const graceTimer = !graceElapsed && setTimeout(() => { graceElapsed = true; }, graceLeft);

    onMount(async () => {
        const root = await getOpfsRoot();
        if (!root) {
            opfsDisabled.set(true);
        }
    });

    $: roomName = $multiplayerRoom;
    $: hasRoom = roomName !== null && roomName !== '';
    $: browserRows = (() => {
        const rows = publicRooms.map(r => ({ ...r, id: r.roomId, placeholder: false }));
        for (let i = rows.length; i < BROWSER_ROWS; i++) {
            rows.push({ id: `_empty_${i}`, placeholder: true, message: placeholderMessages[i] });
        }
        return rows;
    })();

    $: roomShareUrl = `${window.location.origin}/#r/${roomName}`;
    $: roomFull = roomInfo && roomInfo.players >= roomInfo.maxPlayers;
    $: canJoin = hasRoom && !failed && !roomFull && !joining && !$opfsDisabled;

    // Each visit starts a fresh connection check. Late responses must not
    // update another room or redirect someone who already left the lobby.
    $: resetPolling(roomName, $currentPage === 'multiplayer' && !$gameRunning);

    function stopPolling() {
        visit++;
        clearTimeout(pollTimer);
        request?.abort();
    }

    function resetPolling(room, active) {
        stopPolling();
        if (!active) return;
        // Keep the last counts on return. A different island can use its
        // public listing until the room-specific check finishes.
        if (room && room !== roomInfo?.roomId) {
            roomInfo = publicRooms.find(row => row.roomId === room);
        }
        failed = false;
        creating = false;
        createError = false;
        multiplayerDisabled.set(false);
        checkRelay(room);
    }

    async function checkRelay(room) {
        const current = visit;
        clearTimeout(pollTimer);
        const controller = new AbortController();
        request = controller;
        const timeout = setTimeout(() => controller.abort(), 8000);
        checking = true;
        try {
            const path = room ? `room/${room}` : 'rooms';
            const res = await fetch(`${RELAY_HTTP}/${path}`, { signal: controller.signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (current !== visit) return;
            if (room) {
                if (!Number.isInteger(data.players) || !(data.maxPlayers > 0)) throw new Error('Invalid room');
                roomInfo = { ...data, roomId: room };
            } else {
                if (!Array.isArray(data.rooms)) throw new Error('Invalid room listing');
                publicRooms = data.rooms;
                if (roomInfo) roomInfo = publicRooms.find(row => row.roomId === roomInfo.roomId) ?? roomInfo;
            }
            failed = false;
        } catch {
            if (current !== visit) return;
            failed = true;
            if (room) roomInfo = null;
            else publicRooms = [];
        } finally {
            clearTimeout(timeout);
            if (current === visit) {
                if (!room) browserInitialized = true;
                checking = false;
                multiplayerDisabled.set(failed);
                if (!failed) pollTimer = setTimeout(() => checkRelay(room), room ? 5000 : 3000);
            }
        }
    }

    async function handleCreateRoom() {
        const current = visit;
        creating = true;
        createError = false;
        const name = generateRoomName();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
            const res = await fetch(`${RELAY_HTTP}/room/${name}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ maxPlayers, isPublic: !isPrivate }),
                signal: controller.signal
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            if (current === visit) {
                navigateToRoom(name);
            }
        } catch {
            if (current === visit) createError = true;
        } finally {
            clearTimeout(timeout);
            if (current === visit) creating = false;
        }
    }

    async function handleRunGame() {
        if (!canJoin) return;
        joining = true;
        try {
            await launchGame({ room: roomName, relayUrl: RELAY_URL, actor: ActorInfoInit[selectedActorIndex].name });
        } finally {
            joining = false;
        }
    }

    onDestroy(() => {
        stopPolling();
        clearTimeout(graceTimer);
    });
</script>

<div id="multiplayer-page" class="page-content">
    <BackButton />
    <OpfsDisabledBanner />
    <div class="page-inner-content config-layout">
        <div class="config-art-panel">
            <PanningImage src="images/multi.webp" alt="LEGO Island Multiplayer" duration={45} />
        </div>
        <div class="config-main">
            <h1 class="mp-title">Multiplayer
                <span class="mp-badge">
                    <svg class="mp-badge-icon" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M9 3L12 14L15 3"/><path d="M6 3H18"/><path d="M5 21H19L17 8H7L5 21Z"/>
                    </svg>
                    Experimental
                </span>
            </h1>

            <p class="mp-description">Explore LEGO Island together with other players. Create an island and share the link to get started.</p>

            {#if !hasRoom}
                <div class="mp-directory">
                    <div class="mp-panel" class:mp-panel-disabled={$multiplayerDisabled} inert={$multiplayerDisabled}>
                        <div class="mp-action-bar">
                            <button class="preset-btn mp-create-main" onclick={handleCreateRoom} disabled={creating || $opfsDisabled}>
                                {#if isPrivate}
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                                    </svg>
                                {:else}
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>
                                        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                                    </svg>
                                {/if}
                                {creating ? 'Creating...' : isPrivate ? 'Create Private Island' : 'Create Public Island'}
                            </button>
                            <button class="preset-btn mp-create-toggle" aria-label={isPrivate ? 'Switch to public island' : 'Switch to private island'} onclick={() => { isPrivate = !isPrivate; }} disabled={creating || $opfsDisabled} title={isPrivate ? 'Switch to public (listed in browser)' : 'Switch to private (link only)'}>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="mp-chevron" class:mp-chevron-up={isPrivate}>
                                    <polyline points="6 9 12 15 18 9"/>
                                </svg>
                            </button>
                        </div>

                        {#if createError}
                            <p class="mp-full-msg mp-error" role="alert">We couldn’t create your island. Give it another try in a moment.</p>
                        {/if}
                        <div class="mp-browser-section">
                            <div class="mp-browser-header">
                                <span class="mp-browser-title">
                                    {#if !browserInitialized}
                                        <span class="mp-browser-spinner"></span>
                                    {:else}
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                            <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>
                                            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                                        </svg>
                                    {/if}
                                    Public Islands
                                </span>
                                {#if publicRooms.length > 0}
                                    <span class="mp-browser-count">{publicRooms.length >= BROWSER_ROWS ? `${BROWSER_ROWS}+` : publicRooms.length} available</span>
                                {/if}
                            </div>
                            <div class="mp-browser-list" class:mp-browser-hidden={!browserInitialized && !graceElapsed} aria-busy={!browserInitialized}>
                                {#each browserRows as row (row.id)}
                                    <button class="mp-browser-room" class:mp-browser-placeholder={row.placeholder} disabled={row.placeholder} aria-hidden={row.placeholder} animate:flip={{ duration: 250 }} onclick={() => !row.placeholder && navigateToRoom(row.roomId)}>
                                        {#if row.placeholder}
                                            <span class="mp-placeholder-text">{row.message}</span>
                                        {:else}
                                            <span class="mp-browser-room-name">{row.roomId}</span>
                                            <span class="mp-browser-room-players">
                                                <span class="mp-player-bar-wrap">
                                                    <span class="mp-player-bar" style="width: {row.maxPlayers > 0 ? (row.players / row.maxPlayers * 100) : 0}%"></span>
                                                </span>
                                                <span class="mp-player-count"><span class="mp-count-num">{row.players}</span>/<span class="mp-count-num">{row.maxPlayers}</span></span>
                                            </span>
                                        {/if}
                                    </button>
                                {/each}
                            </div>
                        </div>
                    </div>

                    {#if $multiplayerDisabled}
                        <div class="mp-directory-error">
                            <MultiplayerDisabledBanner retry={() => checkRelay(roomName)} {checking} />
                        </div>
                    {/if}
                </div>

                <div class="mp-feature-grid">
                    <div class="mp-feature">
                        <div class="mp-feature-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>
                            </svg>
                        </div>
                        <div class="mp-feature-text">
                            <strong>Third-person camera</strong>
                            <span>Toggle a camera behind your character to see yourself walking and performing emotes.</span>
                        </div>
                    </div>
                    <div class="mp-feature">
                        <div class="mp-feature-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/><line x1="17" y1="17" x2="22" y2="17"/>
                            </svg>
                        </div>
                        <div class="mp-feature-text">
                            <strong><a href="/#memories" class="mp-feature-link">Nick Brick's Memories</a></strong>
                            <span>Trigger 300+ original animations together. Fill actor roles and watch scenes play out.</span>
                        </div>
                    </div>
                    <div class="mp-feature">
                        <div class="mp-feature-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                            </svg>
                        </div>
                        <div class="mp-feature-text">
                            <strong>Emotes and interactions</strong>
                            <span>Wave, tip your hat, cycle colors and moods, and pick different walk and idle styles.</span>
                        </div>
                    </div>
                    <div class="mp-feature">
                        <div class="mp-feature-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>
                                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                            </svg>
                        </div>
                        <div class="mp-feature-text">
                            <strong>Shared world*</strong>
                            <span>See other players on the island. Plants, buildings, and their states are synchronized.</span>
                        </div>
                    </div>
                </div>
                <p class="mp-footer-note">*Missions, vehicles, and other game systems are not shared between players.</p>
            {:else}
                <div class="mp-section">
                    <div class="mp-room-bar">
                        <span class="mp-room-bar-info">
                            <span class="mp-room-name">{roomName}</span>
                            <span class="mp-room-sep">&middot;</span>
                            <span class="mp-room-players">
                                {#if !roomInfo}
                                    {failed ? '?' : '...'}
                                {:else}
                                    <span class="mp-player-bar-wrap">
                                        <span class="mp-player-bar" style="width: {roomInfo.maxPlayers > 0 ? (roomInfo.players / roomInfo.maxPlayers * 100) : 0}%"></span>
                                    </span>
                                    <span class="mp-player-count">{roomInfo.players}/{roomInfo.maxPlayers}</span>
                                {/if}
                            </span>
                        </span>
                        <ShareLinkButton url={roomShareUrl} shareText="Let's play LEGO Island together!" compact />
                    </div>

                    {#if !$gameRunning && $currentPage === 'multiplayer'}
                        <ActorPicker
                            selectedIndex={selectedActorIndex}
                            onSelect={(idx) => { selectedActorIndex = idx; sessionStorage.setItem('mp-actor', idx); }}
                        />
                    {/if}

                    {#if $multiplayerDisabled}
                        <MultiplayerDisabledBanner retry={() => checkRelay(roomName)} {checking} />
                    {:else if roomFull}
                        <p class="mp-full-msg">Island is full. Wait for a player to leave or create a new island.</p>
                    {:else}
                        <button class="preset-btn mp-run-btn" onclick={handleRunGame} disabled={!canJoin}>{joining ? 'Joining…' : 'Run Game'}</button>
                    {/if}
                </div>
            {/if}
        </div>
    </div>
</div>

<style>
    .mp-title {
        color: var(--color-text-light);
        font-size: 19px;
        margin: 0 0 6px 0;
    }

    .mp-badge {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-size: 11px;
        font-weight: bold;
        text-transform: uppercase;
        padding: 2px 6px;
        border-radius: 4px;
        background: var(--color-primary);
        color: #000;
        vertical-align: middle;
        margin-left: 4px;
    }

    .mp-badge-icon {
        flex-shrink: 0;
    }

    .mp-description {
        color: var(--color-text-medium);
        font-size: 14px;
        line-height: 1.5;
        margin: 0 0 10px 0;
    }

    /* Unified panel for no-room state */
    .mp-directory { display: grid; }
    .mp-directory > * { grid-area: 1 / 1; min-width: 0; }
    .mp-directory-error { align-self: center; z-index: 1; margin: 48px 12px 0; }
    .mp-panel-disabled .mp-browser-list { visibility: hidden; }

    .mp-panel {
        background: var(--gradient-panel);
        border: 1px solid var(--color-bg-panel);
        border-radius: 8px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }

    .mp-panel-disabled {
        opacity: 0.3;
        pointer-events: none;
    }

    .mp-action-bar {
        display: flex;
        padding: 12px;
        border-bottom: 1px solid var(--color-border-dark);
    }

    .mp-create-main,
    .mp-create-toggle {
        display: flex;
        align-items: center;
        justify-content: center;
        border-color: var(--color-primary);
        color: var(--color-primary);
    }

    .mp-create-main {
        flex: 1;
        gap: 6px;
        border-radius: 6px 0 0 6px;
        border-right: none;
    }

    .mp-create-toggle {
        flex: 0 0 36px;
        width: 36px;
        padding-inline: 0;
        border-radius: 0 6px 6px 0;
        border-left: 1px solid var(--color-border-dark);
    }

    .mp-chevron {
        transition: transform 0.2s ease;
    }

    .mp-chevron-up {
        transform: rotate(180deg);
    }

    /* Shared section card for lobby */
    .mp-section {
        background: var(--gradient-panel);
        border: 1px solid var(--color-bg-panel);
        border-radius: 8px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    /* Room info bar */
    .mp-room-bar {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: 6px;
        background: rgba(0, 0, 0, 0.2);
        border-radius: 6px;
        padding: 6px 10px;
    }

    .mp-room-bar-info {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
    }

    .mp-room-name {
        font-size: 0.85em;
    }

    .mp-room-sep {
        color: var(--color-text-muted);
        font-size: 0.75em;
    }

    .mp-room-players {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 0.75em;
        white-space: nowrap;
    }

    .mp-player-bar-wrap {
        width: 36px;
        height: 6px;
        border-radius: 3px;
        background: var(--color-border-medium);
        overflow: hidden;
    }

    .mp-player-bar {
        display: block;
        height: 100%;
        border-radius: 3px;
        background: var(--color-primary);
        transition: width 0.3s ease;
    }

    .mp-player-count {
        color: var(--color-text-muted);
        display: inline-flex;
        justify-content: flex-end;
        min-width: 38px;
    }

    .mp-count-num {
        display: inline-block;
        min-width: 14px;
        text-align: right;
    }

    .mp-run-btn {
        width: 100%;
    }

    .mp-full-msg {
        color: var(--color-text-muted);
        font-size: 13px;
        margin: 0;
        text-align: center;
    }

    .mp-error {
        color: #ff6b6b;
        margin: 6px;
    }

    /* Features grid */
    .mp-feature-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 7px;
        margin-top: 9px;
    }

    .mp-feature {
        display: flex;
        gap: 8px;
        padding: 9px;
        background: var(--gradient-panel);
        border: 1px solid var(--color-bg-panel);
        border-radius: 8px;
    }

    .mp-feature-icon {
        flex-shrink: 0;
        width: 22px;
        height: 22px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 5px;
        background: rgba(255, 215, 0, 0.1);
        color: var(--color-primary);
    }

    .mp-feature-text {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
    }

    .mp-feature-text strong {
        color: var(--color-text-light);
        font-size: 14px;
    }

    .mp-feature-link {
        color: var(--color-primary);
        text-decoration: none;
    }

    .mp-feature-link:hover {
        text-decoration: underline;
    }

    .mp-feature-text span {
        color: var(--color-text-muted);
        font-size: 13px;
        line-height: 1.35;
    }

    .mp-footer-note {
        color: var(--color-text-muted);
        font-size: 12px;
        text-align: center;
        margin: 6px 0 0 0;
    }

    /* Server browser */
    .mp-browser-section {
        display: flex;
        flex-direction: column;
    }

    .mp-browser-spinner {
        width: 12px;
        height: 12px;
        box-sizing: border-box;
        border-radius: 50%;
        border: 2px solid var(--color-border-dark);
        border-top-color: var(--color-primary);
        animation: spin 0.6s linear infinite;
    }

    .mp-browser-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        border-bottom: 1px solid var(--color-border-dark);
    }

    .mp-browser-title {
        display: flex;
        align-items: center;
        gap: 5px;
        color: var(--color-text-light);
        font-size: 13px;
        font-weight: bold;
    }

    .mp-browser-count {
        color: var(--color-text-muted);
        font-size: 12px;
    }

    .mp-browser-list {
        scrollbar-width: thin;
        scrollbar-color: var(--color-border-medium) transparent;
    }

    .mp-browser-hidden {
        visibility: hidden;
    }

    .mp-browser-room:not(.mp-browser-placeholder) {
        animation: mp-room-enter 0.25s ease both;
    }

    @keyframes mp-room-enter {
        from { opacity: 0; transform: translateY(-4px); }
        to { opacity: 1; transform: translateY(0); }
    }

    .mp-browser-list::-webkit-scrollbar {
        width: 4px;
    }

    .mp-browser-list::-webkit-scrollbar-track {
        background: transparent;
    }

    .mp-browser-list::-webkit-scrollbar-thumb {
        background: var(--color-border-medium);
        border-radius: 2px;
    }

    .mp-browser-room {
        width: 100%;
        font: inherit;
        background: none;
        border: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 7px 12px;
        border-bottom: 1px solid var(--color-surface-subtle);
        color: var(--color-text-medium);
        cursor: pointer;
        font-size: 13px;
        transition: background 0.15s ease;
        overflow: hidden;
    }

    .mp-browser-room:focus-visible {
        outline-offset: -2px;
    }

    .mp-browser-room:not(.mp-browser-placeholder):hover {
        background: var(--color-surface-hover);
    }

    .mp-browser-room:last-child {
        border-bottom: none;
    }

    .mp-room-name,
    .mp-browser-room-name {
        color: var(--color-primary);
        font-weight: bold;
        overflow-wrap: anywhere;
        text-align: left;
    }

    .mp-browser-room-players {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
    }

    .mp-browser-placeholder {
        cursor: default;
    }

    .mp-placeholder-text {
        color: #999;
        font-style: italic;
    }

    @media (max-width: 600px) {
        .mp-feature-grid {
            grid-template-columns: 1fr;
        }
    }

    @media (max-width: 480px) {
        .mp-browser-room {
            padding: 10px 12px;
        }

        .mp-player-bar-wrap {
            display: none;
        }
    }

    @media (max-width: 390px) {
        .mp-room-bar-info {
            flex-direction: column;
            align-items: flex-start;
            gap: 3px;
        }

        .mp-room-sep { display: none; }
        .mp-room-players .mp-player-count { min-width: 0; }
    }

    @media (max-width: 360px) {
        .mp-action-bar {
            padding-inline: 6px;
        }

        .mp-create-main {
            padding-inline: 6px;
        }
    }
</style>
