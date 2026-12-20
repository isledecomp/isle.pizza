<script>
    import { onMount } from 'svelte';
    import Icon from './Icon.svelte';
    import Intro from './Intro.svelte';
    import Home from './Home.svelte';
    import qrImage from './images/isle-pizza-qr.svg';
    import { findScenario, outro } from './scenarios.js';
    import { bootGame, startGame } from './game.js';

    const OUTRO_SECONDS = 15;
    const TOUCH_HINT_MS = 7000;
    const ERROR_SECONDS = 8;
    const LOAD_TIMEOUT = 120000;
    const SETUP_TIMEOUT = 90000;
    const TIMER_WARNING = 15000;

    const NEXT_KEY = 'kiosk-next';
    const requested = sessionStorage.getItem(NEXT_KEY) || new URLSearchParams(window.location.search).get('scenario');
    sessionStorage.removeItem(NEXT_KEY);
    if (window.location.search) {
        history.replaceState(null, '', window.location.pathname);
    }
    const scenario = findScenario(requested);
    let leaving = false;

    let canvas = $state();
    let gameRect = $state();
    let screen = $state(scenario ? 'intro' : 'home');
    let ready = $state(false);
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
    let now = $state(Date.now());
    let home = $state();
    const touch = window.matchMedia('(pointer: coarse)').matches;

    let finale = $derived(!!scenario && scenario.finale.includes(phase));
    let phaseText = $derived(scenario?.phases[phase] || '');
    let remaining = $derived(
        timeLimit > 0 && playingAt ? Math.max(0, timeLimit * 1000 - ((finale ? finaleAt : now) - playingAt)) : 0
    );
    let warning = $derived(remaining > 0 && remaining <= TIMER_WARNING);
    let idleLeft = $derived(idleDeadline ? Math.max(0, Math.ceil((idleDeadline - now) / 1000)) : 0);
    let outroLeft = $derived(outroAt ? Math.max(0, OUTRO_SECONDS * 1000 - (now - outroAt)) : 0);

    function showTouchHint(phaseId) {
        if (touch && !hintAt && scenario.touchHintPhases?.includes(phaseId)) {
            hintAt = Date.now();
        }
    }

    function navigate(scenarioId) {
        if (leaving) {
            return;
        }
        leaving = true;
        if (scenarioId) {
            sessionStorage.setItem(NEXT_KEY, scenarioId);
        }
        window.location.replace(window.location.pathname);
    }

    function resumeAudio() {
        const context = window.Module?.SDL3?.audioContext;
        if (context && context.state !== 'running') {
            context.resume();
        }
    }

    function start() {
        if (screen !== 'intro' || !ready) {
            return;
        }
        screen = 'starting';
        resumeAudio();
        startGame();
        canvas?.focus();
    }

    function fail(reason) {
        if (screen === 'error') {
            return;
        }
        console.warn('[Kiosk] ' + reason);
        screen = 'error';
        errorAt = Date.now();
    }

    function handleEvent(event) {
        switch (event.type) {
            case 'ready':
                ready = true;
                timeLimit = event.timeLimit;
                break;
            case 'starting':
                if (screen === 'intro') {
                    screen = 'starting';
                }
                break;
            case 'playing':
                timeLimit = event.timeLimit;
                playingAt = Date.now();
                phase = event.phase;
                screen = 'playing';
                canvas?.focus();
                showTouchHint(event.phase);
                break;
            case 'phase':
                phase = event.phase;
                showTouchHint(event.phase);
                if (scenario.finale.includes(event.phase)) {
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
                ending = outro(scenario, event);
                idleDeadline = 0;
                outroAt = Date.now();
                screen = 'outro';
                break;
        }
    }

    function handleProgress(progress) {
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
        }
    }

    function onKeydown(event) {
        if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) {
            return;
        }
        if (event.key === 'Escape') {
            back();
        } else if (event.key === 'Enter' || event.key === ' ') {
            if (screen === 'playing' || screen === 'starting') {
                return;
            }
            if (event.repeat) {
                event.preventDefault();
                return;
            }
            if (event.target.closest?.('button, input, select, textarea, a, [contenteditable]')) {
                return;
            }
            confirm();
        } else {
            return;
        }
        event.preventDefault();
    }

    let pads = new Map();

    function pollGamepads() {
        for (const pad of navigator.getGamepads?.() || []) {
            if (!pad) {
                continue;
            }
            const previous = pads.get(pad.index) || { buttons: [], axis: 0, vertical: 0 };
            const pressed = pad.buttons.map((button) => button.pressed);
            const axis = pad.axes[0] || 0;
            const vertical = pad.axes[1] || 0;
            pads.set(pad.index, { buttons: pressed, axis, vertical });
            const down = (index) => pressed[index] && !previous.buttons[index];

            if (screen === 'home' && (down(15) || (axis > 0.6 && previous.axis <= 0.6))) {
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

    onMount(() => {
        const bootedAt = Date.now();
        const gestures = ['pointerup', 'touchend', 'click', 'keydown'];
        for (const type of gestures) {
            window.addEventListener(type, resumeAudio, true);
        }
        const onPageShow = (event) => event.persisted && window.location.reload();
        window.addEventListener('pageshow', onPageShow);
        if (scenario) {
            bootGame(canvas, scenario.id, { onEvent: handleEvent, onProgress: handleProgress, onError: fail });
        }

        let frame = 0;
        const loop = () => {
            now = Date.now();
            pollGamepads();

            if (screen === 'intro' && !ready && now - bootedAt > LOAD_TIMEOUT) {
                fail('The game did not finish loading');
            } else if (screen === 'starting' && now - bootedAt > LOAD_TIMEOUT + SETUP_TIMEOUT) {
                fail('The scenario did not start');
            } else if (screen === 'outro' && outroLeft === 0) {
                navigate(null);
            } else if (screen === 'error' && now - errorAt > ERROR_SECONDS * 1000) {
                navigate(null);
            }

            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);

        return () => {
            cancelAnimationFrame(frame);
            for (const type of gestures) {
                window.removeEventListener(type, resumeAudio, true);
            }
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

<div class="layer" style:--brick={scenario?.brick.color} style:--ink={scenario?.brick.ink}>
    <div class="announcement" role="status">
        {#if screen === 'playing' && !finale}
            {phaseText}
        {:else if screen === 'outro'}
            {ending.headline} {ending.message}
        {/if}
    </div>
    {#if screen === 'home'}
        <Home bind:this={home} {navigate} {touch} />
    {:else if screen === 'intro' || screen === 'starting'}
        <Intro {scenario} {touch} {ready} {texturesLoaded} {start} {back} starting={screen === 'starting'} />
    {:else if screen === 'playing'}
        <div class="play" style:--inset={`${gameRect?.y || 0}px`}>
            {#if !finale && (phaseText || remaining)}
                <div class="hud" class:warning>
                    {#if phaseText}
                        <span class="hud-phase">{phaseText}</span>
                    {/if}
                    {#if remaining}
                        <span class="hud-time" role="timer" aria-label="Time left">
                            <Icon name={warning ? 'warning' : 'clock'} />{formatTime(remaining)}
                        </span>
                    {/if}
                </div>
            {/if}
            {#if idleLeft > 0}
                <div class="idle">
                    <div role="alert">
                        <h2>Still there?</h2>
                        <p>{touch ? 'Tap the game' : 'Press an arrow key'} to keep playing.</p>
                    </div>
                    <span class="idle-count" role="timer">{idleLeft}</span>
                </div>
            {:else if !finale && hintAt && now - hintAt < TOUCH_HINT_MS && scenario.touchHintPhases?.includes(phase)}
                <div class="touch-hint"><Icon name="slide" />Slide up and hold to move</div>
            {/if}
        </div>
    {:else if screen === 'outro'}
        <main class="screen centered">
            <img class="backdrop" src={scenario.image} alt="" />
            <div class="message-card">
                {#if ending.badge}
                    <div class="badge" style="--badge: {ending.badge.color}">
                        <span class="badge-brick"></span>
                        <span class="badge-label">{ending.badge.label}</span>
                    </div>
                {/if}
                <h1>{ending.headline}</h1>
                <p>{ending.message}</p>
                <div class="actions">
                    <button class="start" onclick={() => navigate(scenario.id)}>Play again</button>
                    <button class="secondary" onclick={() => navigate(null)}>All games</button>
                </div>
                <div class="countdown">
                    <span class="countdown-bar" style="transform: scaleX({outroLeft / (OUTRO_SECONDS * 1000)})"></span>
                </div>
                <div class="take-home">
                    <img class="qr" src={qrImage} alt="" />
                    <p>
                        Want more? The whole game is free to play at <strong>isle.pizza</strong>, on your phone, tablet
                        or computer.
                    </p>
                </div>
            </div>
        </main>
    {:else if screen === 'error'}
        <main class="screen centered">
            <div class="message-card">
                <h1>Oops!</h1>
                <p>Something went wrong on the island. Back to the start in a moment…</p>
            </div>
        </main>
    {/if}
</div>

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

    h1 {
        font-family: var(--display-font);
    }

    .badge-brick::before {
        content: '';
        position: absolute;
        left: 10px;
        right: 10px;
        top: -13px;
        height: 14px;
        background: linear-gradient(to bottom, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 70%), var(--brick);
        mask: var(--studs) 0 0 / 40px 14px space no-repeat;
    }

    .backdrop {
        position: fixed;
        inset: -60px;
        width: calc(100% + 120px);
        height: calc(100% + 120px);
        object-fit: cover;
        filter: blur(30px) brightness(0.32) saturate(1.3);
    }

    h1 {
        margin: 0;
        color: #ffffff;
        font-size: clamp(2.2rem, 4.2vw, 4.6rem);
        line-height: 1.05;
    }

    .centered {
        display: grid;
        padding: 6vh 8vw;
    }

    .message-card {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2.5vh;
        max-width: 1000px;
        margin: auto;
        text-align: center;
    }

    .message-card h1 {
        font-size: clamp(2.8rem, 6.5vw, 6.5rem);
    }

    .message-card h2 {
        margin: 0;
        font-size: clamp(2rem, 4vw, 4rem);
    }

    .message-card p {
        margin: 0;
        font-size: clamp(1.2rem, 2.1vw, 2.2rem);
        line-height: 1.45;
    }

    .take-home {
        display: flex;
        align-items: center;
        gap: 1.1em;
        max-width: 34em;
        margin-top: 1vh;
        padding: 0.8em 1.1em;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 14px;
        background: rgba(0, 0, 0, 0.35);
        text-align: left;
    }

    .message-card .take-home p {
        font-size: clamp(0.95rem, 1.35vw, 1.35rem);
        line-height: 1.4;
        color: var(--text-muted);
    }

    .take-home strong {
        color: #ffd23f;
    }

    .qr {
        flex: none;
        width: clamp(64px, 11vh, 120px);
        height: auto;
        padding: 6px;
        border-radius: 8px;
        background: #ffffff;
    }

    .badge {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.6vh;
        --brick: var(--badge);
    }

    .badge-brick {
        position: relative;
        width: 130px;
        height: 78px;
        margin-top: 14px;
        border-radius: 12px;
        background: var(--badge);
        box-shadow:
            inset 0 -9px 0 rgba(0, 0, 0, 0.22),
            inset 0 3px 0 rgba(255, 255, 255, 0.3),
            0 12px 30px rgba(0, 0, 0, 0.6);
        animation: drop 0.6s cubic-bezier(0.3, 1.6, 0.5, 1) both;
    }

    .badge-brick::before {
        left: 15px;
        right: 15px;
        top: -15px;
        height: 16px;
        mask-size: 50px 16px;
    }

    .badge-label {
        font-family: var(--display-font);
        font-size: clamp(1.1rem, 1.6vw, 1.7rem);
        color: var(--badge);
    }

    @keyframes drop {
        from {
            opacity: 0;
            transform: translateY(-60px) rotate(-8deg);
        }
    }

    .actions {
        display: flex;
        gap: 1.5vw;
        margin-top: 1vh;
    }

    .countdown {
        width: min(420px, 60vw);
        height: 6px;
        border-radius: 3px;
        background: rgba(255, 255, 255, 0.15);
        overflow: hidden;
    }

    .countdown-bar {
        display: block;
        height: 100%;
        background: var(--brick);
        transform-origin: left;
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
        font: bold max(18px, min(3.15vw, 2.95dvh))/1.2 var(--display-font);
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
    }

    .hud-phase::before {
        content: '';
        width: .65em;
        height: .65em;
        background: var(--brick);
        border-radius: 50%;
        box-shadow: 0 0 0 .06em #ffffff77;
    }

    .hud-time {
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
</style>
