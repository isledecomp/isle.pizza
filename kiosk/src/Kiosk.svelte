<script>
    import { onMount } from 'svelte';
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
    let home;
    const touch = window.matchMedia('(pointer: coarse)').matches;

    let finale = $derived(!!scenario && scenario.finale.includes(phase));
    let phaseText = $derived(scenario?.phases[phase] || '');
    let remaining = $derived(
        timeLimit > 0 && playingAt ? Math.max(0, timeLimit * 1000 - ((finale ? finaleAt : now) - playingAt)) : 0
    );
    let idleLeft = $derived(idleDeadline ? Math.max(0, Math.ceil((idleDeadline - now) / 1000)) : 0);
    let outroLeft = $derived(outroAt ? Math.max(0, OUTRO_SECONDS * 1000 - (now - outroAt)) : 0);

    function showTouchHint(phaseId) {
        if (touch && !hintAt && scenario.touchHintPhases?.includes(phaseId)) {
            hintAt = Date.now();
        }
    }

    function brickStyle(item) {
        return `--brick: ${item.brick.color}; --ink: ${item.brick.ink};`;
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

<canvas id="canvas" bind:this={canvas} tabindex="-1" oncontextmenu={(event) => event.preventDefault()}></canvas>

<div class="layer" style={scenario ? brickStyle(scenario) : ''}>
    {#if screen === 'home'}
        <Home bind:this={home} {navigate} {touch} />
    {:else if screen === 'intro'}
        <main class="screen intro">
            <img class="backdrop" src={scenario.image} alt="" />
            <button class="back" onclick={() => navigate(null)}>← All games</button>
            <div class="intro-card">
                <div class="brick-frame"><img src={scenario.image} alt="" /></div>
                <div class="intro-text">
                    <span class="chip">{scenario.duration}</span>
                    <h1>{scenario.title}</h1>
                    {#each scenario.intro as paragraph, index (index)}
                        <p>{paragraph}</p>
                    {/each}
                    {#if touch}
                        <p class="controls-lead">Put a finger anywhere on the game and slide it to move.</p>
                    {/if}
                    <ul class="controls">
                        {#each scenario.controls as control (control.action)}
                            <li>
                                <span class="keys">
                                    {#each touch && control.touch ? control.touch : control.keys as key (key)}
                                        <kbd>{key}</kbd>
                                    {/each}
                                </span>
                                <span>{control.action}</span>
                            </li>
                        {/each}
                    </ul>
                    {#if ready}
                        <button class="start" onclick={start}>Start</button>
                    {:else}
                        <div class="loading">
                            <span class="spinner"></span>
                            {texturesLoaded >= 0 && texturesLoaded < 100
                                ? `Loading HD textures… ${texturesLoaded}%`
                                : 'Loading the island…'}
                        </div>
                    {/if}
                </div>
            </div>
        </main>
    {:else if screen === 'starting'}
        <main class="screen centered">
            <img class="backdrop" src={scenario.image} alt="" />
            <div class="message-card">
                <span class="spinner big"></span>
                <h2>Get ready…</h2>
                <p>{scenario.title}</p>
            </div>
        </main>
    {:else if screen === 'playing'}
        {#if !finale && (phaseText || remaining)}
            <div class="hud" class:warning={remaining > 0 && remaining <= TIMER_WARNING}>
                <span class="hud-dot"></span>
                {#if phaseText}
                    <span class="hud-phase">{phaseText}</span>
                {/if}
                {#if remaining}
                    <span class="hud-time">{formatTime(remaining)}</span>
                {/if}
            </div>
        {/if}
        {#if hintAt && now - hintAt < TOUCH_HINT_MS}
            <div class="touch-hint">Put a finger anywhere and slide it to move</div>
        {/if}
        {#if idleLeft > 0}
            <div class="idle">
                <h2>Still there?</h2>
                <p>Press any key or touch the screen to keep playing.</p>
                <span class="idle-count">{idleLeft}</span>
            </div>
        {/if}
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
        background-color: #000000;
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

    h1,
    h2,
    .hud {
        font-family: var(--display-font);
    }

    .brick-frame {
        position: relative;
        background: var(--brick);
        color: var(--ink);
        border-radius: 12px;
        box-shadow:
            inset 0 -7px 0 rgba(0, 0, 0, 0.22),
            inset 0 2px 0 rgba(255, 255, 255, 0.25),
            0 14px 30px rgba(0, 0, 0, 0.55);
    }

    .brick-frame::before,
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

    .brick-frame img {
        display: block;
        width: 100%;
        aspect-ratio: 4 / 3;
        object-fit: cover;
        border-radius: 7px;
        box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.25);
    }

    .chip {
        align-self: flex-start;
        padding: 0.3em 0.85em;
        border-radius: 999px;
        font-size: clamp(0.8rem, 0.9vw, 1.05rem);
        font-weight: bold;
    }

    .backdrop {
        position: fixed;
        inset: -60px;
        width: calc(100% + 120px);
        height: calc(100% + 120px);
        object-fit: cover;
        filter: blur(30px) brightness(0.32) saturate(1.3);
    }

    .intro {
        display: grid;
        padding: 6vh 5vw;
    }

    .intro-card {
        position: relative;
        display: grid;
        grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
        align-items: center;
        gap: 4vw;
        width: 100%;
        max-width: 1600px;
        margin: auto;
    }

    .brick-frame {
        padding: 14px;
    }

    .brick-frame::before {
        left: 14px;
        right: 14px;
        top: -19px;
        height: 20px;
        mask-size: 58px 20px;
    }

    .intro-text {
        display: flex;
        flex-direction: column;
        gap: 2vh;
    }

    .chip {
        background: var(--brick);
        color: var(--ink);
    }

    h1 {
        margin: 0;
        color: #ffffff;
        font-size: clamp(2.2rem, 4.2vw, 4.6rem);
        line-height: 1.05;
    }

    .intro-text p {
        margin: 0;
        font-size: clamp(1.05rem, 1.5vw, 1.7rem);
        line-height: 1.5;
        color: var(--text);
    }

    .controls-lead {
        margin: 0.5vh 0 0;
        font-size: clamp(0.95rem, 1.2vw, 1.35rem);
        color: var(--text-muted);
    }

    .controls {
        list-style: none;
        margin: 0.5vh 0;
        padding: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 1.2vh 2.2vw;
    }

    .controls li {
        display: flex;
        align-items: center;
        gap: 0.6em;
        font-size: clamp(0.95rem, 1.2vw, 1.35rem);
        color: var(--text-muted);
    }

    .keys {
        display: inline-flex;
        gap: 0.3em;
    }

    kbd {
        display: inline-block;
        min-width: 1.5em;
        padding: 0.15em 0.5em;
        border-radius: 8px;
        background: #ffffff;
        color: #111111;
        box-shadow: inset 0 -4px 0 rgba(0, 0, 0, 0.25);
        font-family: inherit;
        font-weight: bold;
        text-align: center;
    }

    .start,
    .secondary {
        min-width: 9em;
        padding: 0.7em 1.8em;
        border: 1px solid transparent;
        border-radius: 10px;
        font: inherit;
        font-size: clamp(1.05rem, 1.4vw, 1.5rem);
        font-weight: 600;
        letter-spacing: 0.01em;
        cursor: pointer;
        transition:
            background-color 0.15s ease,
            filter 0.15s ease;
    }

    .start {
        align-self: flex-start;
        margin-top: 1vh;
        background: var(--brick);
        color: var(--ink);
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35);
    }

    .start:hover {
        filter: brightness(1.08);
    }

    .secondary {
        background: transparent;
        border-color: rgba(255, 255, 255, 0.35);
        color: #ffffff;
    }

    .secondary:hover {
        background: rgba(255, 255, 255, 0.08);
    }

    .loading {
        display: flex;
        align-items: center;
        gap: 0.8em;
        margin-top: 1vh;
        font-size: clamp(1.1rem, 1.6vw, 1.7rem);
        color: var(--text-muted);
    }

    .spinner {
        width: 1.1em;
        height: 1.1em;
        border: 0.18em solid rgba(255, 255, 255, 0.2);
        border-top-color: var(--brick, #ffffff);
        border-radius: 50%;
        animation: spin 0.9s linear infinite;
    }

    .spinner.big {
        width: 3.2rem;
        height: 3.2rem;
        border-width: 0.4rem;
    }

    @keyframes spin {
        to {
            transform: rotate(360deg);
        }
    }

    .back {
        position: absolute;
        top: 3.5vh;
        left: 3vw;
        z-index: 1;
        padding: 0.55em 1.2em;
        border: none;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.12);
        color: var(--text);
        font: inherit;
        font-size: clamp(0.95rem, 1.1vw, 1.2rem);
        cursor: pointer;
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

    .actions .start {
        align-self: auto;
        margin-top: 0;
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

    .touch-hint {
        position: absolute;
        bottom: 9vh;
        left: 50%;
        padding: 0.6em 1.3em;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.7);
        border: 2px solid rgba(255, 255, 255, 0.18);
        color: var(--text);
        font-size: clamp(1rem, 1.6vw, 1.5rem);
        white-space: nowrap;
        pointer-events: none;
        transform: translateX(-50%);
        animation: touch-hint 7s ease forwards;
    }

    @keyframes touch-hint {
        0% {
            opacity: 0;
        }
        8%,
        85% {
            opacity: 1;
        }
        100% {
            opacity: 0;
        }
    }

    .hud {
        position: absolute;
        top: 2vh;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 0.8em;
        padding: 0.45em 1.2em 0.45em 0.9em;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.7);
        border: 2px solid rgba(255, 255, 255, 0.18);
        color: #ffffff;
        font-size: clamp(1rem, 1.6vw, 1.7rem);
        white-space: nowrap;
    }

    .hud-dot {
        width: 0.75em;
        height: 0.75em;
        border-radius: 50%;
        background: var(--brick);
    }

    .hud-time {
        font-variant-numeric: tabular-nums;
        color: #ffd23f;
    }

    .hud.warning .hud-time {
        color: #ff5a4e;
    }

    .idle {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1vh;
        padding: 3vh 4vw;
        border-radius: 24px;
        background: rgba(0, 0, 0, 0.85);
        border: 3px solid var(--brick);
        color: #ffffff;
        text-align: center;
    }

    .idle h2 {
        margin: 0;
        font-size: clamp(1.8rem, 3.5vw, 3.5rem);
    }

    .idle p {
        margin: 0;
        font-size: clamp(1rem, 1.6vw, 1.6rem);
    }

    .idle-count {
        font-family: var(--display-font);
        font-size: clamp(2.4rem, 5vw, 5rem);
        font-variant-numeric: tabular-nums;
    }

    @media (max-aspect-ratio: 1 / 1) {
        .intro {
            padding-top: 10vh;
        }

        .intro-card {
            grid-template-columns: 1fr;
        }

        .brick-frame {
            max-width: 70vw;
            justify-self: center;
        }
    }
</style>
