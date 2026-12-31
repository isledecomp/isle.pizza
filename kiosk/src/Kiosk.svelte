<script>
    import { onMount } from 'svelte';
    import { fade } from 'svelte/transition';
    import Icon from './Icon.svelte';
    import Intro from './Intro.svelte';
    import Home from './Home.svelte';
    import Ending from './Ending.svelte';
    import Leave from './Leave.svelte';
    import { findScenario, nextScenario, outro } from './scenarios.js';
    import { audioContext, bootGame, startGame, stopGame } from './game.js';
    import { picture } from './art.js';
    import { getMode } from './modes.js';
    import { firstInput, rememberInput, watchInput, KEYS, PAD, TOUCH } from './input.js';
    import { logVisit } from './log.js';
    import OfflineStatus from './OfflineStatus.svelte';
    import { offlineStatus, startOffline } from './offline.js';

    const OUTRO_SECONDS = 25;
    const IDLE_OUTRO_SECONDS = 8;
    const LEAVE_MS = 8000;
    const AUDIO_WAIT = 500;
    const TOUCH_HINT_MS = 7000;
    const ERROR_SECONDS = 8;
    const LOAD_TIMEOUT = 120000;
    const LOAD_LIMIT = 300000;
    const SETUP_TIMEOUT = 90000;
    const TIMER_WARNING = 15000;
    const INTRO_IDLE = 60000;
    const PLAY_GRACE = 20000;
    const FINALE_TIMEOUT = 120000;

    const NEXT_KEY = 'kiosk-next';
    const pageAt = Date.now();
    let next = null;
    try {
        next = sessionStorage.getItem(NEXT_KEY);
        sessionStorage.removeItem(NEXT_KEY);
    } catch {}
    const params = new URLSearchParams(window.location.search);
    const requested = next || params.get('scenario');
    const offlineSetting = params.get('offline');
    if (window.location.search) {
        history.replaceState(null, '', window.location.pathname);
    }
    const chosen = findScenario(requested);
    let scenario = $state(chosen);
    let leaving = $state(false);
    let bootedAt = 0;

    let canvas = $state();
    let gameRect = $state();
    let screen = $state(chosen ? 'intro' : 'home');
    let ready = $state(false);
    let queued = $state(false);
    let leaveAt = $state(0);
    let leavePanel = $state();
    let texturesLoaded = $state(-1);
    let phase = $state('');
    let timeLimit = $state(0);
    let playingAt = $state(0);
    let finaleAt = $state(0);
    let idleDeadline = $state(0);
    let ending = $state(null);
    let outroAt = $state(0);
    let hintAt = $state(0);
    let errorAt = $state(0);
    let readyAt = 0;
    let startedAt = 0;
    let inputAt = 0;
    let progressAt = 0;
    let finale = $state(false);
    let now = $state(Date.now());
    let home = $state();
    let offline = $state(offlineStatus(offlineSetting));
    let input = $state(firstInput());
    let touch = $derived(input === TOUCH);
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)').matches;

    let phaseText = $derived(scenario?.phases[phase] || '');
    let scene = $derived(finale ? null : scenario?.scenes?.[phase] || null);
    let canLeave = $derived(screen === 'playing' && !scene && !finale);
    let remaining = $derived(
        timeLimit > 0 && playingAt ? Math.max(0, timeLimit * 1000 - ((finale ? finaleAt : now) - playingAt)) : 0
    );
    let warning = $derived(remaining > 0 && remaining <= TIMER_WARNING);
    let idleLeft = $derived(idleDeadline ? Math.max(0, Math.ceil((idleDeadline - now) / 1000)) : 0);
    let outroSeconds = $derived(ending?.short ? IDLE_OUTRO_SECONDS : OUTRO_SECONDS);
    let outroLeft = $derived(outroAt ? Math.max(0, outroSeconds * 1000 - (now - outroAt)) : 0);

    function showTouchHint(phaseId) {
        if (touch && !hintAt && scenario.touchHintPhases?.includes(phaseId)) {
            hintAt = Date.now();
        }
    }

    function boot() {
        bootedAt = Date.now();
        bootGame(canvas, scenario, { onEvent: handleEvent, onProgress: handleProgress, onError: fail });
    }

    function navigate(scenarioId) {
        if (leaving) {
            return;
        }
        const choice = screen === 'home' && !bootedAt ? findScenario(scenarioId) : null;
        if (choice) {
            scenario = choice;
            screen = 'intro';
            boot();
            return;
        }
        leaving = true;
        let target = window.location.pathname;
        if (scenarioId) {
            try {
                sessionStorage.setItem(NEXT_KEY, scenarioId);
            } catch {
                target += '?scenario=' + encodeURIComponent(scenarioId);
            }
        }
        window.location.replace(target);
    }

    function resumeAudio() {
        if (screen === 'error' || leaving) {
            return;
        }
        const context = audioContext();
        if (context && context.state !== 'running') {
            return context.resume();
        }
    }

    function start() {
        if (screen !== 'intro' || leaving) {
            return;
        }
        if (!ready) {
            queued = true;
            return;
        }
        queued = false;
        screen = 'starting';
        startedAt = Date.now();
        resumeAudio();
        startGame();
        canvas?.focus();
    }

    function fail(reason) {
        if (screen === 'error' || leaving) {
            return;
        }
        console.warn('[Kiosk] ' + reason);
        screen = 'error';
        errorAt = Date.now();
        stopGame();
        logVisit({
            scenario: scenario?.id,
            reason: 'error',
            phase,
            detail: reason,
            pageMs: Date.now() - (bootedAt || pageAt),
            playedMs: playingAt ? Date.now() - playingAt : 0
        });
    }

    function handleEvent(event) {
        if (screen === 'error' || leaving) {
            return;
        }
        switch (event.type) {
            case 'ready':
                ready = true;
                readyAt = Date.now();
                timeLimit = event.timeLimit;
                startQueued();
                break;
            case 'starting':
                if (screen === 'intro') {
                    screen = 'starting';
                    startedAt = Date.now();
                }
                break;
            case 'playing':
                timeLimit = event.timeLimit;
                playingAt = Date.now();
                finale = false;
                phase = event.phase;
                screen = 'playing';
                canvas?.focus();
                showTouchHint(event.phase);
                break;
            case 'phase':
                phase = event.phase;
                showTouchHint(event.phase);
                if (!finale && (event.finale || scenario.finale?.includes(event.phase))) {
                    finale = true;
                    finaleAt = Date.now();
                    idleDeadline = 0;
                }
                break;
            case 'idleWarning':
                idleDeadline = Date.now() + event.secondsLeft * 1000;
                break;
            case 'active':
                idleDeadline = 0;
                break;
            case 'end':
                if (event.reason === 'error') {
                    fail('The scenario could not start (' + JSON.stringify(event.result || {}) + ')');
                    break;
                }
                logVisit({
                    scenario: scenario.id,
                    reason: event.reason,
                    phase,
                    pageMs: Date.now() - (bootedAt || pageAt),
                    playedMs: event.playedMs,
                    result: event.result
                });
                ending = { ...outro(scenario, event), short: event.reason === 'idle' };
                leaveAt = 0;
                idleDeadline = 0;
                outroAt = Date.now();
                screen = 'outro';
                break;
        }
    }

    function handleProgress(progress) {
        progressAt = Date.now();
        if (progress.name === 'HD Textures') {
            texturesLoaded = progress.progress;
        }
    }

    function formatTime(ms) {
        const seconds = Math.ceil(ms / 1000);
        return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    }

    function confirm() {
        if (screen === 'home') {
            home.confirm();
        } else if (screen === 'intro') {
            start();
        } else if (screen === 'outro') {
            navigate(scenario.id);
        }
    }

    function back() {
        if (screen === 'intro' || screen === 'outro') {
            navigate(null);
        } else if (leaveAt) {
            stay();
        } else if (canLeave) {
            leaveAt = Date.now();
        }
    }

    async function startQueued() {
        if (!queued) {
            return;
        }
        await Promise.race([resumeAudio(), new Promise((resolve) => setTimeout(resolve, AUDIO_WAIT))]);
        const context = audioContext();
        if (context && context.state !== 'running') {
            queued = false;
            return;
        }
        start();
    }

    function stay() {
        leaveAt = 0;
        canvas?.focus();
    }

    function leave() {
        if (screen !== 'playing' || leaving) {
            return;
        }
        logVisit({
            scenario: scenario.id,
            reason: 'left',
            phase,
            pageMs: Date.now() - (bootedAt || pageAt),
            playedMs: Date.now() - playingAt
        });
        audioContext()?.suspend();
        navigate(null);
    }

    function setInput(value) {
        if (value !== input) {
            input = value;
            rememberInput(value);
        }
    }

    function interceptKeys(event) {
        if (!leaveAt || event.altKey || event.metaKey || event.ctrlKey) {
            return;
        }
        if (event.key.startsWith('Arrow') || event.key === 'Tab') {
            leavePanel?.toggle();
            leaveAt = Date.now();
        } else if (event.key === 'Escape') {
            stay();
        } else if (event.key !== 'Enter' && event.key !== ' ') {
            return;
        } else if (!event.repeat) {
            leavePanel?.confirm();
        }
        event.preventDefault();
        event.stopImmediatePropagation();
    }

    function onKeydown(event) {
        if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) {
            return;
        }
        const activate = event.key === 'Enter' || event.key === ' ';
        if (activate && event.repeat && screen !== 'playing' && screen !== 'starting') {
            event.preventDefault();
            return;
        }
        if (event.target.closest?.('button, input, select, textarea, a, [contenteditable]')) {
            return;
        }
        if (event.key === 'Escape') {
            back();
        } else if (activate && screen !== 'playing' && screen !== 'starting') {
            confirm();
        } else {
            return;
        }
        event.preventDefault();
    }

    let pads = new Map();
    let gamepads = true;

    function connectedGamepads() {
        if (!gamepads) {
            return [];
        }
        try {
            return navigator.getGamepads?.() || [];
        } catch (error) {
            console.warn('[Kiosk] Controllers are unavailable: ' + error);
            gamepads = false;
            return [];
        }
    }

    function pollGamepads() {
        for (const pad of connectedGamepads()) {
            if (!pad) {
                continue;
            }
            const previous = pads.get(pad.index) || { buttons: [], axis: 0, vertical: 0 };
            const pressed = pad.buttons.map((button) => button.pressed);
            const axis = pad.axes[0] || 0;
            const vertical = pad.axes[1] || 0;
            pads.set(pad.index, { buttons: pressed, axis, vertical });
            const down = (index) => pressed[index] && !previous.buttons[index];
            const pushed = (value, before) => Math.abs(value) > 0.6 && Math.abs(before) <= 0.6;
            if (
                pressed.some((value, index) => value && !previous.buttons[index]) ||
                pushed(axis, previous.axis) ||
                pushed(vertical, previous.vertical)
            ) {
                noteInput();
                setInput(PAD);
            }

            const sideways = down(14) || down(15) || pushed(axis, previous.axis);
            if (leaveAt) {
                if (sideways) {
                    leavePanel?.toggle();
                    leaveAt = Date.now();
                } else if (down(0)) {
                    leavePanel?.confirm();
                } else if (down(1) || down(8) || down(9)) {
                    stay();
                }
            } else if (screen === 'playing') {
                if (down(8) || down(9)) {
                    back();
                }
            } else if (screen === 'home' && (down(15) || (axis > 0.6 && previous.axis <= 0.6))) {
                home.move('ArrowRight');
            } else if (screen === 'home' && (down(14) || (axis < -0.6 && previous.axis >= -0.6))) {
                home.move('ArrowLeft');
            } else if (screen === 'home' && (down(13) || (vertical > 0.6 && previous.vertical <= 0.6))) {
                home.move('ArrowDown');
            } else if (screen === 'home' && (down(12) || (vertical < -0.6 && previous.vertical >= -0.6))) {
                home.move('ArrowUp');
            } else if (down(0) || down(9)) {
                confirm();
            } else if (down(1)) {
                back();
            }
        }
    }

    function noteInput() {
        inputAt = Date.now();
    }

    onMount(() => {
        const gestures = ['pointerup', 'touchend', 'click', 'keydown'];
        for (const type of gestures) {
            window.addEventListener(type, resumeAudio, true);
        }
        const inputs = ['pointerdown', 'touchstart', 'keydown', 'wheel'];
        for (const type of inputs) {
            window.addEventListener(type, noteInput, { capture: true, passive: true });
        }
        const stopWatching = watchInput(setInput);
        window.addEventListener('keydown', interceptKeys, true);
        const onPageShow = (event) => event.persisted && window.location.reload();
        window.addEventListener('pageshow', onPageShow);
        if (scenario) {
            boot();
        }
        startOffline({
            setting: offlineSetting,
            active: () => screen === 'home' && !leaving,
            onStatus: (status) => {
                offline = status;
            }
        });

        let frame = 0;
        const loop = () => {
            frame = requestAnimationFrame(loop);
            now = Date.now();
            pollGamepads();

            if (leaveAt && (!canLeave || now - leaveAt > LEAVE_MS)) {
                leaveAt = 0;
            }

            if (screen === 'intro' && !ready && now - Math.max(bootedAt, progressAt) > LOAD_TIMEOUT) {
                fail('The game did not finish loading');
            } else if (screen === 'intro' && !ready && now - bootedAt > LOAD_LIMIT) {
                fail('The game took too long to load');
            } else if (screen === 'intro' && ready && !leaving && now - Math.max(readyAt, inputAt) > INTRO_IDLE) {
                logVisit({ scenario: scenario.id, reason: 'walkedAway', phase: 'intro', pageMs: now - (bootedAt || pageAt) });
                navigate(null);
            } else if (screen === 'starting' && now - startedAt > SETUP_TIMEOUT) {
                fail('The scenario did not start');
            } else if (screen === 'playing' && finale && now - finaleAt > FINALE_TIMEOUT) {
                fail('The ending scene did not finish');
            } else if (
                screen === 'playing' &&
                !finale &&
                timeLimit > 0 &&
                now - playingAt > timeLimit * 1000 + PLAY_GRACE
            ) {
                fail('The game did not end on time');
            } else if (screen === 'playing' && idleDeadline && now > idleDeadline + PLAY_GRACE) {
                fail('The game did not end after the idle warning');
            } else if (screen === 'outro' && outroLeft === 0) {
                navigate(null);
            } else if (screen === 'error' && now - errorAt > ERROR_SECONDS * 1000) {
                navigate(null);
            }
        };
        frame = requestAnimationFrame(loop);

        return () => {
            cancelAnimationFrame(frame);
            for (const type of gestures) {
                window.removeEventListener(type, resumeAudio, true);
            }
            for (const type of inputs) {
                window.removeEventListener(type, noteInput, { capture: true });
            }
            stopWatching();
            window.removeEventListener('keydown', interceptKeys, true);
            window.removeEventListener('pageshow', onPageShow);
        };
    });
</script>

<svelte:window onkeydown={onKeydown} />

<canvas
    id="canvas"
    bind:this={canvas}
    bind:contentRect={gameRect}
    aria-label={scenario?.title}
    tabindex="-1"
    oncontextmenu={(event) => event.preventDefault()}
></canvas>

<div class="layer" class:pointerless={input !== KEYS} style:--brick={scenario?.brick.color}>
    <div class="announcement" role="status">
        {#if screen === 'playing' && !finale}
            {phaseText}
        {:else if screen === 'outro'}
            {ending.headline} {ending.message}
        {/if}
    </div>
    {#if screen === 'home'}
        <Home bind:this={home} {navigate} {input} />
        {#if offline}
            <OfflineStatus status={offline} />
        {/if}
    {:else if screen === 'intro' || screen === 'starting'}
        <Intro {scenario} {input} {ready} {queued} {texturesLoaded} {start} {back} starting={screen === 'starting'} />
    {:else if screen === 'playing'}
        <div class="play" style:--inset={`${gameRect?.y || 0}px`}>
            {#if scene}
                <div class="scene" transition:fade={{ duration: motion ? 250 : 0 }}>
                    <img src={picture({ art: scene }, getMode())} alt="" />
                    <p><span class="spinner"></span>{phaseText}</p>
                </div>
            {:else if !finale && (phaseText || remaining)}
                <div class="hud" class:warning>
                    {#if phaseText}
                        {#key phase}
                            <span class="hud-phase">{phaseText}</span>
                        {/key}
                    {/if}
                    {#if remaining}
                        <span class="hud-time" role="timer" aria-label="Time left">
                            <Icon name={warning ? 'warning' : 'clock'} />{formatTime(remaining)}
                        </span>
                    {/if}
                </div>
            {/if}
            {#if canLeave && !leaveAt}
                <button class="exit" aria-label="All games" onclick={back}><Icon name="back" /><span>All games</span></button>
            {/if}
            {#if leaveAt}
                <Leave bind:this={leavePanel} ring={!touch} {stay} {leave} />
            {:else if idleLeft > 0}
                <div class="idle">
                    <div role="alert">
                        <h2>Still there?</h2>
                        <p>{touch ? 'Tap the game' : input === KEYS ? 'Press an arrow key' : 'Press a button'} to keep playing.</p>
                    </div>
                    <span class="idle-count" role="timer">{idleLeft}</span>
                </div>
            {:else if !finale && hintAt && now - hintAt < TOUCH_HINT_MS && scenario.touchHintPhases?.includes(phase)}
                <div class="touch-hint"><Icon name="slide" />Slide up and hold to move</div>
            {/if}
        </div>
    {:else if screen === 'outro'}
        <Ending
            {ending}
            remaining={outroLeft}
            seconds={outroSeconds}
            next={nextScenario(scenario)}
            play={navigate}
            replay={() => navigate(scenario.id)}
            {back}
        />
    {:else if screen === 'error'}
        <Ending remaining={Math.max(0, ERROR_SECONDS * 1000 - (now - errorAt))} seconds={ERROR_SECONDS} />
    {/if}
</div>

{#if leaving}
    <div class="leaving" aria-hidden="true"></div>
{/if}

<style>
    canvas {
        position: fixed;
        top: 0;
        left: 0;
        display: block;
        background: linear-gradient(#05172b9e, #05172b9e), var(--plate) !important;
        outline: none;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
    }

    .layer {
        display: block !important;
        position: fixed;
        inset: 0;
        z-index: 10;
        pointer-events: none;
    }

    .announcement {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
    }

    .play {
        --margin: max(1.8dvh, calc(var(--inset) / 2 - 1.25em));
        display: flex;
        flex-direction: column;
        align-items: center;
        height: 100%;
        color: white;
        font: bold max(18px, min(3.15dvw, 2.95dvh))/1.2 var(--display-font);
    }

    .pointerless :global(*) {
        cursor: none;
    }

    .hud,
    .idle,
    .touch-hint {
        display: flex;
        align-items: center;
        background: var(--navy);
        border-radius: 2em;
        box-shadow: 0 0 0 max(1px, .06em) #ffffff80, 0 .16em .5em #03112455;
    }

    .hud {
        margin-top: var(--margin);
        max-width: 92%;
        gap: .8em;
        padding: .25em;
    }

    .hud-phase,
    .hud-time {
        display: flex;
        align-items: center;
        gap: .42em;
    }

    .hud-phase {
        padding-inline: .6em .15em;
        text-wrap: balance;
    }

    .hud-phase::before {
        content: '';
        flex-shrink: 0;
        width: .65em;
        height: .65em;
        background: var(--brick);
        border-radius: 50%;
        box-shadow: 0 0 0 .06em #ffffff77;
    }

    .hud-time {
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
        color: var(--gold);
        background: #1a3758;
        padding: .29em .65em;
        border-radius: 1em;
    }

    .warning .hud-time {
        background: var(--gold);
        color: var(--navy);
    }

    .exit {
        position: absolute;
        top: max(1.8dvh, env(safe-area-inset-top));
        left: max(1.8dvh, env(safe-area-inset-left));
        display: flex;
        align-items: center;
        gap: .45em;
        min-height: max(44px, 2.5em);
        padding: 0 1em 0 .8em;
        border-radius: 2em;
        pointer-events: auto;
        font-size: .78em;
        font-weight: bold;
        color: white;
        background: #071931cc;
        box-shadow: 0 0 0 max(1px, .06em) #ffffff59;
    }

    .touch-hint {
        position: absolute;
        bottom: max(3dvh, var(--margin));
        gap: .55em;
        padding: .56em 1em;
    }

    .touch-hint :global(svg) {
        color: var(--gold);
        font-size: 1.3em;
    }

    .idle {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        flex-direction: column;
        gap: .85em;
        padding: 1.2em 2em;
        border-radius: 1em;
        text-align: center;
    }

    .idle h2 {
        margin: 0;
        font-size: 1.8em;
    }

    .idle p {
        margin: .45em 0 0;
        font-family: Arial, sans-serif;
        font-weight: normal;
    }

    .idle-count {
        font-size: 2em;
        font-variant-numeric: tabular-nums;
        color: var(--gold);
    }

    .scene {
        position: fixed;
        inset: 0;
        display: grid;
        place-content: center;
        justify-items: center;
        gap: 4dvh;
        background: radial-gradient(ellipse at center, #103563ce, transparent 83%), var(--plate);
        color: var(--text);
        font-family: var(--display-font);
        font-size: max(22px, min(4.5vw, 6dvh));
    }

    .scene img {
        width: min(70vw, 60dvh);
        aspect-ratio: 4 / 3;
        object-fit: cover;
        border: max(6px, 1vmin) solid var(--brick);
        border-radius: max(10px, 1.6vmin);
        box-shadow: 0 1.2vmin 3vmin #00000059;
    }

    .scene p {
        display: flex;
        align-items: center;
        gap: .6em;
        margin: 0;
    }

    .spinner {
        width: .8em;
        height: .8em;
        border: .14em solid #ffffff40;
        border-top-color: var(--gold);
        border-radius: 50%;
    }

    .leaving {
        position: fixed;
        inset: 0;
        z-index: 10;
        background: radial-gradient(ellipse at center, #103563ce, transparent 83%), var(--plate);
    }

    @media (prefers-reduced-motion: no-preference) {
        .spinner {
            animation: spin 1.2s linear infinite;
        }

        .leaving {
            animation: cover .15s ease-out;
        }

        .hud-phase {
            animation: goal .7s ease-out;
        }

        @keyframes goal {
            0% { transform: scale(.85); opacity: 0; }
            35% { transform: scale(1.09); opacity: 1; color: var(--gold); }
            70% { transform: none; color: var(--gold); }
        }

        @keyframes spin {
            to {
                transform: rotate(360deg);
            }
        }

        @keyframes cover {
            from {
                opacity: 0;
            }
        }
    }

    @media (max-width: 1100px), (max-height: 600px) {
        .exit {
            justify-content: center;
            width: max(44px, 2.5em);
            padding: 0;
        }

        .exit span { display: none; }
    }

    @media (orientation: portrait) {
        .exit {
            top: auto;
            bottom: max(1.8dvh, env(safe-area-inset-bottom));
        }
    }

    @media (max-width: 600px), (max-height: 480px) {
        .play { font-size: clamp(14px, 4.1dvmin, 18px); }
        .hud { gap: .45em; }
        .hud-phase { padding-inline: .45em 0; }
        .hud-time { padding: .25em .5em; }

        .touch-hint {
            bottom: max(9px, var(--margin));
            padding: .38em .75em;
        }

        .idle {
            box-sizing: border-box;
            flex-direction: row;
            max-width: 91%;
            text-align: left;
            padding: 1em 1.2em;
        }

        .idle h2 { font-size: 1.5em; }
        .idle p { text-wrap: balance; }
        .idle-count { min-width: 1.25em; text-align: center; }
    }
</style>
