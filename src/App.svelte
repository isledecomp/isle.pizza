<script>
    import { onMount, tick } from 'svelte';
    import { autoUpdate, computePosition, flip, shift, offset } from '@floating-ui/dom';
    import { currentPage, canGoBack, pageSearch, startingGame, gameCrashed, debugEnabled, gameRunning, multiplayerRoom, opfsDisabled, scenePlayerEventId, scenePlayerData, matchPathRoute, parseRoute, isHashRoute, pageForLink, tryDecodeSceneData, initialInvalidRoom } from './stores.js';
    import { navigateTo, pageUrl } from './core/navigation.js';
    import { showToast } from './core/toast.js';
    import { registerServiceWorker, requestPersistentStorage } from './core/service-worker.js';
    import { setupCanvasEvents } from './core/emscripten.js';
    import { initMemories } from './core/memories.js';
    import { initCloudSync } from './core/cloud-sync.js';
    import { initAuth } from './core/auth.js';
    import { initThumbnails } from './core/thumbnails.js';
    import { initPageMeta } from './core/page-meta.js';
    import { initSettings, refreshSettings } from './core/settings.js';
    import { characterIcons, loadCharacterIcons } from './core/character-icons.js';
    import TopContent from './lib/TopContent.svelte';
    import AccountIndicator, { preloadImages as menuImages } from './lib/AccountIndicator.svelte';
    import MemoriesPage, { preloadImages as memoriesImages } from './lib/MemoriesPage.svelte';
    import Controls from './lib/Controls.svelte';
    import ReadMePage, { preloadImages as readMeImages } from './lib/ReadMePage.svelte';
    import ConfigurePage, { preloadImages as configureImages } from './lib/ConfigurePage.svelte';
    import FreeStuffPage, { preloadImages as freeStuffImages } from './lib/FreeStuffPage.svelte';
    import SaveEditorPage, { preloadImages as saveEditorImages } from './lib/SaveEditorPage.svelte';
    import MultiplayerPage, { preloadImages as multiplayerImages } from './lib/MultiplayerPage.svelte';
    import UpdatePopup from './lib/UpdatePopup.svelte';
    import GoodbyePopup from './lib/GoodbyePopup.svelte';
    import ConfigToast from './lib/ConfigToast.svelte';
    import DebugPanel from './lib/DebugPanel.svelte';
    import ScenePlayerPage from './lib/ScenePlayerPage.svelte';
    import LatestMemoriesPage, { preloadImages as latestMemoriesImages } from './lib/LatestMemoriesPage.svelte';
    import MultiplayerOverlay from './lib/multiplayer/MultiplayerOverlay.svelte';
    import CanvasWrapper from './lib/CanvasWrapper.svelte';
    import CrashOverlay from './lib/CrashOverlay.svelte';

    function setupTooltips() {
        let active, stopPositioning;
        let pinned = false;
        let count = 0;

        function close() {
            stopPositioning?.();
            active?.classList.remove('active');
            active?.setAttribute('aria-expanded', 'false');
            active = null;
            pinned = false;
        }

        function show(trigger, persist) {
            const tooltip = trigger.querySelector('.tooltip-content');
            if (!tooltip) return;
            close();
            active = trigger;
            pinned = persist;
            tooltip.id ||= 'tip-' + ++count;
            trigger.setAttribute('aria-describedby', tooltip.id);
            trigger.setAttribute('aria-expanded', 'true');
            trigger.classList.add('active');
            stopPositioning = autoUpdate(trigger, tooltip, async () => {
                const { x, y } = await computePosition(trigger, tooltip, {
                    strategy: 'fixed', placement: 'top',
                    middleware: [offset(8), flip(), shift({ padding: 8 })]
                });
                tooltip.style.left = x + 'px';
                tooltip.style.top = y + 'px';
            });
        }

        document.addEventListener('click', e => {
            const trigger = e.target.closest?.('.tooltip-trigger');
            if (!trigger || (pinned && active === trigger)) return close();
            e.preventDefault();
            show(trigger, true);
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') close();
        });
        document.addEventListener('focusin', e => {
            if (active && !active.contains(e.target)) close();
        });
        document.addEventListener('pointerover', e => {
            const trigger = e.target.closest?.('.tooltip-trigger');
            if (trigger && e.pointerType === 'mouse' && !pinned) show(trigger, false);
        });
        document.addEventListener('pointerout', e => {
            if (active && !pinned && !active.contains(e.relatedTarget)) close();
        });
        window.addEventListener('popstate', close);
    }

    function setupInternalLinks() {
        document.addEventListener('click', (e) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const link = e.target.closest?.('a[href]');
            if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
            const url = new URL(link.href);
            if (url.origin !== window.location.origin) return;
            const page = pageForLink(url);
            if (!page) return;
            e.preventDefault();
            const samePageLink = page === $currentPage && url.search !== $pageSearch;
            navigateTo(page, url.search);
            // Explicit links between tabs should reveal the destination.
            // Switching tabs in place still keeps the current scroll position.
            if (samePageLink) focusPage();
        });
    }

    let settingsReady = false;
    let loadedIcons = false;
    let startedThumbnails = false;
    function prepareEditor() {
        if (!settingsReady || $opfsDisabled || loadedIcons) return;
        loadedIcons = true;
        loadCharacterIcons().catch(error => {
            loadedIcons = false;
            characterIcons.set(null);
            console.warn('Character icons unavailable', error);
        });
    }
    $: if (settingsReady && $currentPage === 'save-editor') prepareEditor();
    $: if (!startedThumbnails && ['memories', 'latest-memories'].includes($currentPage)) {
        startedThumbnails = true;
        initThumbnails();
    }

    initSettings().then(() => {
        settingsReady = true;
    });
    $: if ($currentPage === 'configure') refreshSettings();

    const preloadedImages = new Map();
    function warmImage(src) {
        if (src.startsWith('data:') && preloadedImages.has(src)) return;
        const image = new Image();
        image.src = src;
        preloadedImages.set(src, image);
        return image.decode().catch(() => {});
    }

    // WebKit can need an extra frame to decode even inline icons on a direct
    // /read-me visit. Only these bundled thumbnails affect the first paint.
    let readMeReady = false;
    Promise.all(readMeImages.map(warmImage)).then(() => { readMeReady = true; });
    $: waitingForReadMe = $currentPage === 'read-me' && !readMeReady;

    let openedPages = new Set([$currentPage]);
    $: if (!openedPages.has($currentPage)) openedPages = new Set(openedPages).add($currentPage);

    onMount(async () => {
        const pageImages = new Set([
            ...menuImages,
            'images/later.webp',
            'images/bonus.webp',
            ...configureImages,
            ...freeStuffImages,
            ...saveEditorImages,
            ...multiplayerImages,
            ...memoriesImages,
            ...latestMemoriesImages,
            'images/ogel.webp',
            'images/infoface.webp',
            'images/infosign.webp'
        ]);
        function warmImages() {
            pageImages.forEach(warmImage);
        }
        warmImages();

        // Disable browser's automatic scroll restoration
        if ('scrollRestoration' in history) {
            history.scrollRestoration = 'manual';
        }

        // Chromium switches image caches when the first worker takes control.
        registerServiceWorker(warmImages);

        // Request persistent storage to protect OPFS data from browser eviction
        requestPersistentStorage();

        // Setup canvas events
        setupCanvasEvents();

        // Initialize memory persistence (IndexedDB), cloud sync, auth, and building thumbnails
        initMemories();
        initCloudSync();
        initAuth();

        // Setup global tooltip positioning
        setupTooltips();

        // Keep same-site page links inside the app
        setupInternalLinks();

        // Initialize history state based on current page
        const initialPath = window.location.pathname;
        const initialHash = window.location.hash;
        const state = { page: $currentPage };
        const hashRoute = isHashRoute(initialHash);
        const pathRoute = hashRoute ? null : matchPathRoute(initialPath);

        if (pathRoute) {
            Object.assign(state, pathRoute);
        } else if (initialHash.startsWith('#r/') && $multiplayerRoom) {
            state.room = $multiplayerRoom;
        }

        if (initialInvalidRoom) {
            history.replaceState(state, '', pageUrl('multiplayer'));
        } else if (pathRoute) {
            history.replaceState(state, '', initialPath + location.search);
        } else if (hashRoute) {
            history.replaceState({ page: 'main' }, '', '/');
            history.pushState({ ...state, fromApp: true }, '', pageUrl(state.page, state.room));
        } else if (initialHash) {
            history.replaceState({ page: 'main' }, '', window.location.pathname);
            history.pushState({ ...state, fromApp: true }, '', initialHash);
        } else {
            history.replaceState(state, '', window.location.pathname);
        }

        canGoBack.set(!!history.state?.fromApp);
        initPageMeta();

        // Show error toast if initial URL had an invalid room
        if (initialInvalidRoom) {
            showToast('Invalid island URL', { error: true, duration: 3000 });
        }

        // Handle browser back/forward
        window.addEventListener('popstate', (e) => {
            // Once Play starts the engine owns the session until reload.
            // Changing the hidden lobby would remove the active room controls.
            if ($startingGame || $gameRunning) return;
            canGoBack.set(!!e.state?.fromApp);
            if (e.state?.page !== 'multiplayer') multiplayerRoom.set(null);
            pageSearch.set(location.search);
            const restoreY = e.state?.scrollY || 0;
            tick().then(() => requestAnimationFrame(() => window.scrollTo(0, restoreY)));
            if (e.state?.page === 'multiplayer') {
                multiplayerRoom.set(e.state.room || null);
                currentPage.set('multiplayer');
            } else if (e.state && e.state.page === 'scene-player') {
                scenePlayerEventId.set(e.state.eventId || null);
                scenePlayerData.set(tryDecodeSceneData(e.state.sceneData));
                currentPage.set('scene-player');
            } else if (e.state && e.state.page && e.state.page !== 'main') {
                currentPage.set(e.state.page);
            } else {
                // No state (e.g. URL pasted in address bar) — parse route from URL
                const result = parseRoute();
                multiplayerRoom.set(result.room);
                if (result.eventId) scenePlayerEventId.set(result.eventId);
                scenePlayerData.set(tryDecodeSceneData(result.sceneData));
                currentPage.set(result.page);
                if (result.invalidRoom) {
                    showToast('Invalid island URL', { error: true, duration: 3000 });
                }
            }
        });
    });

    let previousPage = $currentPage;
    $: if (previousPage !== $currentPage && !waitingForReadMe) {
        previousPage = $currentPage;
        focusPage();
    }

    function focusPage() {
        window.scrollTo(0, 0);
        tick().then(() => {
            const page = document.querySelector('.page-wrapper.active');
            const heading = page?.querySelector('h1');
            if (heading) heading.tabIndex = -1;
            (heading || page?.querySelector('.page-back-button, #run-game-btn'))?.focus({ preventScroll: true });
        });
    }
</script>

<svelte:window onfocus={refreshSettings} />

<!-- Audio element outside page routing so it persists across navigation -->
<audio id="install-audio" loop preload="none">
    <source src="audio/install.mp3" type="audio/mpeg">
</audio>

<GoodbyePopup />
<UpdatePopup />
<ConfigToast />

{#if !$gameRunning && !$startingGame && !$gameCrashed}
    <AccountIndicator {prepareEditor} />
{/if}

<main id="main-container" inert={$startingGame || !!$gameCrashed} class:hidden={waitingForReadMe}>
    <div class="page-wrapper" class:active={$currentPage === 'main'}>
        <TopContent />
        <Controls />
    </div>
    <div class="page-wrapper" class:active={$currentPage === 'read-me'}>
        {#if openedPages.has('read-me') && readMeReady}
            <ReadMePage />
        {/if}
    </div>
    <div class="page-wrapper" class:active={$currentPage === 'configure'}>
        {#if openedPages.has('configure')}
            <ConfigurePage />
        {/if}
    </div>
    <div class="page-wrapper" class:active={$currentPage === 'free-stuff'}>
        {#if openedPages.has('free-stuff')}
            <FreeStuffPage />
        {/if}
    </div>
    <div class="page-wrapper" class:active={$currentPage === 'save-editor'}>
        {#if openedPages.has('save-editor')}
            <SaveEditorPage />
        {/if}
    </div>
    <div class="page-wrapper" class:active={$currentPage === 'multiplayer'}>
        {#if openedPages.has('multiplayer')}
            <MultiplayerPage />
        {/if}
    </div>
    <div class="page-wrapper" class:active={$currentPage === 'memories'}>
        {#if openedPages.has('memories')}
            <MemoriesPage />
        {/if}
    </div>
    <div class="page-wrapper" class:active={$currentPage === 'latest-memories'}>
        {#if openedPages.has('latest-memories')}
            <LatestMemoriesPage />
        {/if}
    </div>
    <div class="page-wrapper" data-nosnippet class:active={$currentPage === 'scene-player'}>
        <ScenePlayerPage />
    </div>
    <div class="footer-disclaimer">
        <p>LEGO® and LEGO Island™ are trademarks of The LEGO Group.</p>
        <p>This is an unofficial fan project and is not affiliated with or endorsed by The LEGO Group.</p>
    </div>

    <div class="app-footer" data-nosnippet>
        {#if __BUILD_TIME__}
            <p>Last updated: {__BUILD_TIME__}{#if __BUILD_VERSION__}&nbsp;({__BUILD_VERSION__}){/if}</p>
        {:else}
            <p><strong>DEVELOPMENT MODE</strong></p>
        {/if}
    </div>
</main>

<CanvasWrapper />
<CrashOverlay />

{#if !$gameCrashed}<MultiplayerOverlay />{/if}

{#if $debugEnabled}
    <DebugPanel />
{/if}
