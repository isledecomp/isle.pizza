<script>
    import { onDestroy } from 'svelte';
    import { currentPage, scenePlayerEventId, scenePlayerData, memoryCompletions } from '../stores.js';
    import { AnimationTitles, AnimationObjectIds } from './multiplayer/animationCatalog.js';
    import { ActorDisplayNames } from '../core/savegame/actorConstants.js';
    import { encodeSceneData, formatDateTime } from '../core/navigation.js';
    import { setPageMeta } from '../core/page-meta.js';
    import { pageTitle } from '../core/page-titles.js';
    import { API_URL } from '../core/config.js';
    import { getWdb } from '../core/wdbCache.js';
    import { getSIReader, decodeAnimIndex } from '../core/formats/SIParser.js';
    import { parseComposite } from '../core/formats/SICompositeParser.js';
    import { ScenePlayerRenderer } from '../core/rendering/ScenePlayerRenderer.js';
    import { SceneAudioPlayer } from '../core/sceneAudio.js';
    import { PhonemePlayer } from '../core/rendering/PhonemePlayer.js';
    import BackButton from './BackButton.svelte';
    import ShareLinkButton from './ShareLinkButton.svelte';

    let loading = true;
    let error = null;
    let animIndex = null;
    let participants = [];
    let title = '';
    let sceneLanguage = 'en';
    let sceneTimestamp = null;
    let loadedFromServer = false;

    // Playback state
    let renderer = null;
    let audioPlayer = null;
    let phonemePlayer = null;
    let playing = false;
    let elapsed = 0;
    let duration = 0;
    let muted = false;
    let ready = false;
    let canvasEl;
    let sizeObserver;
    let tickRaf = null;
    let loadGeneration = 0; // guard against stale async callbacks
    let seeking = false;
    let wasPlayingBeforeSeek = false;
    let audioBlocked = false;

    $: if ($currentPage === 'scene-player') {
        loadScene($scenePlayerEventId, $scenePlayerData);
    }

    $: if ($currentPage !== 'scene-player') {
        cleanup();
    }

    onDestroy(cleanup);

    function cleanup() {
        loadGeneration++;
        seeking = false;
        sizeObserver?.disconnect();
        sizeObserver = null;
        if (tickRaf) { cancelAnimationFrame(tickRaf); tickRaf = null; }
        phonemePlayer?.dispose();
        audioPlayer?.dispose();
        if (renderer) {
            renderer.animating = false;
            renderer.dispose();
        }
        renderer = null;
        audioPlayer = null;
        phonemePlayer = null;
        playing = false;
        ready = false;
        elapsed = 0;
        duration = 0;
        sceneLanguage = 'en';
        sceneTimestamp = null;
        loadedFromServer = false;
        audioBlocked = false;
    }

    const invalid = {
        title: 'This replay link is incomplete',
        message: 'Ask the player to share the full link again.'
    };
    const unavailable = {
        title: 'This memory isn’t available',
        message: 'Check the link or ask for a new one.'
    };
    const offline = {
        title: 'Couldn’t load this replay',
        message: 'Check your connection and try again.',
        retry: true
    };

    async function loadScene(eventId, data) {
        cleanup();
        const gen = ++loadGeneration;
        loading = true;
        error = null;
        animIndex = null;
        participants = [];
        title = '';

        try {
            // Step 1: Resolve the completion record
            let record = null;

            loadedFromServer = false;
            if (data) {
                // Support both long keys (legacy) and short keys (new compact format)
                const d = data;
                const rawParts = d.participants ?? d.p ?? [];
                if (!Array.isArray(rawParts) || rawParts.some(p => !p || typeof (p.n ?? p.displayName) !== 'string' || !Number.isInteger(p.c ?? p.charIndex))) {
                    error = invalid;
                    loading = false;
                    return;
                }
                record = {
                    animIndex: d.animIndex ?? d.a,
                    participants: rawParts.map(p => ({
                        displayName: p.displayName ?? p.n,
                        charIndex: p.charIndex ?? p.c
                    })),
                    language: d.language ?? d.l,
                    t: d.t
                };
            } else if (eventId) {
                const local = ($memoryCompletions || []).find(c => c.eventId === eventId);
                if (local) {
                    record = { animIndex: local.animIndex, participants: local.participants, language: local.language, t: local.t };
                } else {
                    const res = await fetch(`${API_URL}/api/memory/${encodeURIComponent(eventId)}`);
                    if (gen !== loadGeneration) return;
                    if (!res.ok) {
                        error = res.status === 404 ? unavailable : res.status === 400 ? invalid : offline;
                        loading = false;
                        return;
                    }
                    const result = await res.json();
                    if (gen !== loadGeneration) return;
                    record = { animIndex: result.animIndex, participants: result.participants, language: result.language, t: result.completedAt };
                    loadedFromServer = true;
                }
            }

            if (!Number.isInteger(record?.animIndex)) {
                error = invalid;
                loading = false;
                return;
            }

            animIndex = record.animIndex;
            participants = record.participants || [];
            sceneLanguage = record.language || record.l || 'en';
            sceneTimestamp = record.t || null;
            const language = sceneLanguage;
            title = AnimationTitles[animIndex] || `Animation #${animIndex}`;

            // Step 2: Derive world slot and objectId
            const { worldSlot } = decodeAnimIndex(animIndex);
            const objectId = AnimationObjectIds[animIndex];
            if (objectId == null) {
                error = invalid;
                loading = false;
                return;
            }

            // Step 3: Load SI and WDB in parallel
            const [siReader, wdbData] = await Promise.all([
                getSIReader(worldSlot, language),
                getWdb(),
            ]);
            if (gen !== loadGeneration) return;

            // Step 4: Read the composite object from SI
            const siObject = await siReader.readObjectWithData(objectId);
            if (gen !== loadGeneration) return;
            if (!siObject) {
                error = offline;
                loading = false;
                return;
            }

            // Step 5: Parse into SceneAnimData
            const sceneData = parseComposite(siObject);
            if (!sceneData) {
                error = offline;
                loading = false;
                return;
            }

            duration = sceneData.duration;

            // Step 6: Wait for canvas layout (loading stays true to keep overlay visible)
            ready = false;

            await new Promise(r => requestAnimationFrame(r));
            await new Promise(r => requestAnimationFrame(r));
            if (gen !== loadGeneration || !canvasEl) return;

            // Step 7: Initialize renderer
            renderer = new ScenePlayerRenderer(canvasEl);
            renderer.loadScene(sceneData, participants, wdbData);
            sizeObserver = new ResizeObserver(([entry]) => {
                if (gen !== loadGeneration || !renderer) return;
                const { width, height } = entry.contentRect;
                if (width < 1 || height < 1) return;
                renderer.resize(Math.round(width), Math.round(height));
                renderer.glRenderer.render({ scene: renderer.scene, camera: renderer.camera });
            });
            sizeObserver.observe(canvasEl.parentElement);

            // Step 8: Initialize audio
            audioPlayer = new SceneAudioPlayer();
            await audioPlayer.init(sceneData.audioTracks);
            if (gen !== loadGeneration) return;

            audioPlayer.muted = muted;

            // Extend duration if audio extends beyond animation
            const audioEnd = audioPlayer.maxEndTime;
            if (audioEnd > duration) {
                duration = audioEnd;
                renderer.duration = duration;
            }

            // Step 9: Initialize phoneme player
            phonemePlayer = new PhonemePlayer();
            phonemePlayer.init(sceneData.phonemeTracks, renderer.actorContainers, renderer.gl);

            ready = true;

            // Step 10: Check if audio is allowed, then auto-play or show overlay
            // Don't call resume() here — without a user gesture the promise hangs.
            // AudioContext.state is 'running' when autoplay is allowed, 'suspended' when blocked.
            loading = false;
            if (audioPlayer.canAutoplay) {
                doPlay();
            } else {
                audioPlayer.blocked = true;
                audioBlocked = true;
            }

        } catch (e) {
            console.error('[ScenePlayer] Load failed:', e);
            if (gen === loadGeneration) {
                error = renderer ? {
                    title: 'Couldn’t display the scene',
                    message: 'Check that this browser supports WebGL and try again.',
                    retry: true
                } : offline;
                loading = false;
            }
        }
    }

    async function doPlay() {
        if (!renderer) return;
        playing = true;
        elapsed = 0;
        renderer.resetPlayback();
        renderer.play();
        const gen = loadGeneration;
        await audioPlayer?.resume();
        if (gen === loadGeneration) startTick();
    }

    function handleOverlayClick() {
        audioBlocked = false;
        doPlay();
    }

    function togglePlay() {
        if (!renderer) return;

        if (playing) {
            playing = false;
            renderer.pause();
            audioPlayer?.pause();
        } else {
            // If finished, restart from beginning
            if (renderer.finished) {
                renderer.resetPlayback();
                elapsed = 0;
                audioPlayer?.stop();
                phonemePlayer?.stop();
            }
            playing = true;
            renderer.play();
            audioPlayer?.resume();
            startTick();
        }
    }

    function startTick() {
        if (tickRaf) return;
        const tick = () => {
            if (!renderer) { tickRaf = null; return; }

            elapsed = renderer.elapsed;

            if (playing) {
                audioPlayer?.tick(elapsed);
                phonemePlayer?.tick(elapsed);

                if (renderer.finished) {
                    playing = false;
                    phonemePlayer?.stop();
                    audioPlayer?.stop();
                }
            }

            tickRaf = requestAnimationFrame(tick);
        };
        tickRaf = requestAnimationFrame(tick);
    }

    function beginSeek() {
        if (!renderer || !ready || seeking) return;
        seeking = true;
        wasPlayingBeforeSeek = playing;
        if (playing) togglePlay();
    }

    function seek(event) {
        if (!renderer || !ready) return;
        elapsed = event.currentTarget.valueAsNumber;
        renderer.seek(elapsed);
        phonemePlayer?.seek(elapsed);
        if (!seeking) audioPlayer?.seek(elapsed);
    }

    function endSeek() {
        if (!seeking) return;
        seeking = false;
        audioPlayer?.seek(elapsed);
        if (wasPlayingBeforeSeek && !renderer.finished) togglePlay();
    }

    function toggleMute() {
        muted = !muted;
        if (audioPlayer) audioPlayer.muted = muted;
    }

    function formatTime(ms) {
        const s = Math.floor(Math.max(0, ms) / 1000);
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return `${m}:${sec.toString().padStart(2, '0')}`;
    }

    // Is this memory confirmed available on the server?
    $: serverAvailable = loadedFromServer ||
        (!!$scenePlayerEventId && ($memoryCompletions || []).some(
            c => c.eventId === $scenePlayerEventId && c.synced
        ));

    $: shareUrl = animIndex != null
        ? (serverAvailable && $scenePlayerEventId
            ? `${window.location.origin}/memory/${$scenePlayerEventId}`
            : `${window.location.origin}/scene/${encodeSceneData(animIndex, participants, sceneLanguage, sceneTimestamp)}`)
        : null;

    // Keep URL bar in sync with the shareable URL
    $: if ($currentPage === 'scene-player' && shareUrl && !error && !loading) {
        const targetPath = new URL(shareUrl).pathname;
        if (window.location.pathname !== targetPath) {
            const newState = { page: 'scene-player', fromApp: history.state?.fromApp };
            if (serverAvailable && $scenePlayerEventId) {
                newState.eventId = $scenePlayerEventId;
            } else {
                newState.sceneData = encodeSceneData(animIndex, participants, sceneLanguage, sceneTimestamp);
            }
            history.replaceState(newState, '', targetPath);
        }
    }

    // Keep canonical / OG meta in sync so native share uses the correct URL
    $: if ($currentPage === 'scene-player') {
        setPageMeta(shareUrl ? pageTitle(title) : __HOME_TITLE__, shareUrl || window.location.origin + window.location.pathname);
    }
</script>

<svelte:window onpointerup={endSeek} onpointercancel={endSeek} />

<div class="page-content">
    <BackButton />
    <div class="page-inner-content scene-player-inner">
    {#if !error}
    <div class="scene-title-area">
        <h1 class="scene-title">{title || '\u00A0'}</h1>
        <div class="scene-participants">
            {#if participants.length > 0}
                {#each participants as p, idx}
                    {#if idx > 0}<span class="sep">&middot;</span>{/if}
                    <span class="participant">{p.displayName}
                        <span class="char-name">as {ActorDisplayNames[p.charIndex] || `#${p.charIndex}`}</span>
                    </span>
                {/each}
                {#if sceneTimestamp}
                    <span class="sep">&middot;</span>
                    <span class="scene-timestamp">{formatDateTime(sceneTimestamp)}</span>
                {/if}
            {:else}
                &nbsp;
            {/if}
        </div>
    </div>
    {/if}

    <div class="scene-canvas-area" class:has-error={error}>
        {#if error}
            <div class="scene-error">
                <img src="images/callfail.webp" alt="" class="scene-error-image" />
                <h1 class="scene-error-title">{error.title}</h1>
                <p class="scene-error-message">{error.message}</p>
                {#if error.retry}
                    <button class="retry" onclick={() => loadScene($scenePlayerEventId, $scenePlayerData)}>Retry</button>
                {/if}
                <a href="/memories" class="scene-error-back">Browse memories</a>
            </div>
        {:else if $currentPage === 'scene-player'}
            <canvas bind:this={canvasEl} class="scene-canvas" class:dimmed={loading || audioBlocked}></canvas>
            {#if audioBlocked}
                <button class="scene-overlay clickable" onclick={handleOverlayClick} aria-label="Play scene">
                    <span class="play-overlay-btn">
                        <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor" style="margin-left: 3px"><polygon points="5,3 19,12 5,21"/></svg>
                    </span>
                </button>
            {:else if loading}
                <div class="scene-overlay" role="status" aria-label="Loading scene"><div class="spinner"></div></div>
            {/if}
        {/if}
    </div>

    {#if !error}
    <div class="scene-controls" class:disabled={!ready || audioBlocked} inert={!ready || audioBlocked}>
        <button class="ctrl-btn" onclick={togglePlay} title={playing ? 'Pause' : 'Play'}>
            {#if playing}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
            {:else}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>
            {/if}
        </button>

        <div class="progress-track" class:seeking>
            <div class="progress-fill" style="width: {duration > 0 ? Math.min(elapsed / duration * 100, 100) : 0}%"></div>
            <input class="progress-bar" type="range" aria-label="Seek" aria-valuetext={formatTime(elapsed)}
                min="0" max={duration} step="any" value={elapsed}
                onpointerdown={beginSeek} oninput={seek} onchange={endSeek} onblur={endSeek} />
        </div>

        <span class="time-display">{formatTime(elapsed)} / {formatTime(duration)}</span>

        <button class="ctrl-btn" aria-pressed={muted} onclick={toggleMute} title={muted ? 'Unmute' : 'Mute'}>
            {#if muted}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11,5 6,9 2,9 2,15 6,15 11,19" fill="currentColor"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
            {:else}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11,5 6,9 2,9 2,15 6,15 11,19" fill="currentColor"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
            {/if}
        </button>

        {#if shareUrl}
            <span class="controls-spacer"></span>
            <ShareLinkButton url={shareUrl} />
        {/if}
    </div>
    {/if}
    </div>
</div>

<style>
    .scene-player-inner {
        text-align: left;
    }

    .scene-title-area {
        margin-bottom: 1rem;
    }

    .scene-player-inner .scene-title {
        font-size: clamp(21px, 4vw, 26px);
        font-weight: 700;
        margin: 0;
        color: #e0e0e0;
        line-height: 1.3;
    }

    .scene-participants {
        font-size: 14px;
        overflow-wrap: anywhere;
        color: #ddd;
        margin-top: 0.25rem;
    }

    .scene-participants .sep {
        margin: 0 0.3em;
    }

    .scene-participants .char-name {
        color: #aaa;
        font-style: italic;
    }

    .scene-timestamp {
        color: #aaa;
    }

    .scene-canvas-area {
        position: relative;
        width: 100%;
        aspect-ratio: 16 / 9;
        max-height: max(128px, calc(100dvh - 218px));
        background: #111;
        border-radius: 8px;
        overflow: hidden;
    }

    .scene-canvas-area.has-error {
        aspect-ratio: auto;
        max-height: none;
        overflow: visible;
    }

    .scene-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
    }

    .scene-canvas.dimmed {
        opacity: 0.3;
    }

    .scene-overlay {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 2;
    }

    .scene-overlay.clickable {
        width: 100%;
        background: none;
        border: none;
        outline-offset: -4px;
        cursor: pointer;
    }

    .play-overlay-btn {
        width: 68px;
        height: 68px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.12);
        border: 2px solid rgba(255, 255, 255, 0.25);
        display: flex;
        align-items: center;
        justify-content: center;
        color: rgba(255, 255, 255, 0.85);
        transition: all 0.2s ease;
        backdrop-filter: blur(4px);
    }

    .scene-overlay.clickable:hover .play-overlay-btn {
        background: rgba(255, 255, 255, 0.2);
        border-color: rgba(255, 255, 255, 0.4);
        color: #fff;
        transform: scale(1.08);
    }

    .scene-overlay.clickable:active .play-overlay-btn {
        transform: scale(0.95);
    }

    .scene-error {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        padding: 40px 24px;
    }

    .scene-error-image {
        width: 80px;
        height: auto;
        aspect-ratio: 136 / 152;
        border-radius: 10px;
        border: 2px solid var(--color-border-medium);
        box-shadow: var(--shadow-md);
        margin-bottom: 16px;
    }

    .scene-error .scene-error-title {
        color: #ff6b6b;
        font-size: 1.1em;
        font-weight: bold;
        margin: 0 0 8px 0;
    }

    .scene-error .scene-error-message {
        text-align: center;
        color: var(--color-text-muted);
        font-size: 15px;
        line-height: 1.5;
        margin: 0 0 20px 0;
        max-width: 320px;
    }

    .retry, .scene-error a {
        border-radius: 8px;
        padding: 12px 24px;
        font-size: 15px;
        font-weight: bold;
        border: none;
        cursor: pointer;
    }
    .retry { color: #111; background: var(--color-primary); }

    .spinner {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        background:
            radial-gradient(transparent 55%, transparent 56%),
            conic-gradient(var(--color-primary, #FFD700) 0deg 90deg, var(--color-border-dark, #333) 90deg 360deg);
        animation: spin 1s linear infinite;
    }

    .scene-controls {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-top: 0.75rem;
        padding: 0.5rem 0.75rem;
        background: #1a1a1a;
        border-radius: 8px;
    }

    .scene-controls.disabled {
        opacity: 0.35;
        pointer-events: none;
    }

    .ctrl-btn {
        background: none;
        border: none;
        color: #ccc;
        cursor: pointer;
        padding: 4px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 4px;
        transition: background 0.15s;
    }

    .ctrl-btn:hover {
        background: #333;
        color: #fff;
    }

    .progress-track {
        position: relative;
        flex: 1;
        height: 6px;
        background: #333;
        border-radius: 3px;
        overflow: hidden;
        cursor: pointer;
        padding: 6px 0;
        background-clip: content-box;
        touch-action: none;
    }

    /* Keep the compact blue track while using the browser's keyboard and touch controls. */
    input.progress-bar {
        position: absolute;
        inset: 0;
        margin: 0;
        height: 100%;
        cursor: pointer;
        opacity: 0;
        touch-action: none;
    }

    input.progress-bar::-webkit-slider-thumb { width: 1px; border: 0; }
    input.progress-bar::-moz-range-thumb { width: 1px; border: 0; }

    .progress-track:has(:focus-visible) {
        outline: 2px solid var(--color-primary);
        outline-offset: 2px;
    }

    .progress-fill {
        height: 100%;
        background: #6af;
        border-radius: 3px;
        transition: width 0.1s linear;
    }

    .progress-track.seeking .progress-fill {
        transition: none;
    }

    .time-display {
        font-size: 0.75rem;
        color: #888;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        min-width: 5em;
        text-align: center;
    }

    .controls-spacer {
        flex: 0 0 1px;
        height: 16px;
        background: #333;
        margin: 0 0.25rem;
    }

    @media (max-height: 520px) {
        .page-content :global(.page-navigation) { margin-bottom: 3px; }
        .scene-player-inner .scene-title { font-size: 19px; }
        .scene-title-area { margin-bottom: 8px; }
        .scene-canvas-area:not(.has-error) { max-height: max(106px, calc(100dvh - 178px)); }
        .scene-controls { margin-top: 4px; }
        .scene-error { padding: 12px; }
        .scene-error-image { display: none; }
    }
    @media (max-width: 365px) {
        .scene-controls { gap: 4px; padding-inline: 6px; }
        .controls-spacer { margin: 0; }
    }
</style>
