<script>
    import { onMount } from 'svelte';
    import { scenarios, findScenario, phaseLabel, finalePhases, outro } from './scenarios.js';
    import { gameArguments, bootGame, startGame } from './game.js';

    const OUTRO_SECONDS = 15;
    const ERROR_SECONDS = 8;
    const LOAD_TIMEOUT = 120000;
    const SETUP_TIMEOUT = 90000;
    const TIMER_WARNING = 15000;

    const params = new URLSearchParams(window.location.search);
    const scenario = findScenario(params.get('scenario'));
    const station = params.get('station') === '1';

    let canvas = $state();
    let screen = $state(scenario ? 'intro' : 'home');
    let ready = $state(false);
    let phase = $state('');
    let timeLimit = $state(0);
    let playingAt = $state(0);
    let finaleAt = $state(0);
    let idleDeadline = $state(0);
    let ending = $state(null);
    let outroAt = $state(0);
    let errorAt = $state(0);
    let now = $state(Date.now());
    let selected = $state(0);

    let finale = $derived(finalePhases.has(phase));
    let remaining = $derived(
        timeLimit > 0 && playingAt ? Math.max(0, timeLimit * 1000 - ((finale ? finaleAt : now) - playingAt)) : 0
    );
    let idleLeft = $derived(idleDeadline ? Math.max(0, Math.ceil((idleDeadline - now) / 1000)) : 0);
    let outroLeft = $derived(outroAt ? Math.max(0, Math.ceil((outroAt + OUTRO_SECONDS * 1000 - now) / 1000)) : 0);

    function navigate(scenarioId) {
        const next = new URLSearchParams(params);
        if (scenarioId) {
            next.set('scenario', scenarioId);
        } else {
            next.delete('scenario');
        }
        const query = next.toString();
        window.location.href = window.location.pathname + (query ? '?' + query : '');
    }

    function finish() {
        if (station) {
            window.location.reload();
        } else {
            navigate(null);
        }
    }

    function start() {
        if (screen !== 'intro' || !ready) {
            return;
        }
        screen = 'starting';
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
                break;
            case 'phase':
                phase = event.phase;
                if (finalePhases.has(event.phase)) {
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
                ending = outro(event);
                idleDeadline = 0;
                outroAt = Date.now();
                screen = 'outro';
                break;
        }
    }

    function formatTime(ms) {
        const seconds = Math.ceil(ms / 1000);
        return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    }

    function onKeydown(event) {
        if (screen === 'home') {
            if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                selected = (selected + 1) % scenarios.length;
            } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                selected = (selected + scenarios.length - 1) % scenarios.length;
            } else if (event.key === 'Enter' || event.key === ' ') {
                navigate(scenarios[selected].id);
            } else {
                return;
            }
            event.preventDefault();
        } else if (screen === 'intro' && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            start();
        } else if (screen === 'outro' && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            finish();
        }
    }

    let pads = new Map();

    function pollGamepads() {
        for (const pad of navigator.getGamepads?.() || []) {
            if (!pad) {
                continue;
            }
            const previous = pads.get(pad.index) || [];
            const pressed = pad.buttons.map((button) => button.pressed);
            const down = (index) => pressed[index] && !previous[index];
            pads.set(pad.index, pressed);

            const axis = pad.axes[0] || 0;
            const previousAxis = pads.get('axis' + pad.index) || 0;
            pads.set('axis' + pad.index, axis);
            const right = down(15) || (axis > 0.6 && previousAxis <= 0.6);
            const left = down(14) || (axis < -0.6 && previousAxis >= -0.6);
            const confirm = down(0) || down(9);

            if (screen === 'home') {
                if (right) {
                    selected = (selected + 1) % scenarios.length;
                } else if (left) {
                    selected = (selected + scenarios.length - 1) % scenarios.length;
                } else if (confirm) {
                    navigate(scenarios[selected].id);
                }
            } else if (screen === 'intro' && confirm) {
                start();
            } else if (screen === 'outro' && confirm) {
                finish();
            }
        }
    }

    onMount(() => {
        if (params.get('scenario') && !scenario) {
            navigate(null);
            return;
        }

        const bootedAt = Date.now();
        if (scenario) {
            bootGame(canvas, gameArguments(scenario.id, params), { onEvent: handleEvent, onError: fail });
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
                finish();
            } else if (screen === 'error' && now - errorAt > ERROR_SECONDS * 1000) {
                window.location.reload();
            }

            frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);

        return () => cancelAnimationFrame(frame);
    });
</script>

<svelte:window onkeydown={onKeydown} />

<canvas id="canvas" bind:this={canvas} tabindex="-1" oncontextmenu={(event) => event.preventDefault()}></canvas>

<div class="layer">
    {#if screen === 'home'}
        <main class="screen home">
            <header>
                <h1>LEGO<sup>®</sup> Island</h1>
                <p>Pick a game to play</p>
            </header>
            <div class="cards">
                {#each scenarios as item, index (item.id)}
                    <button
                        class="card"
                        class:selected={index === selected}
                        onclick={() => navigate(item.id)}
                        onmouseenter={() => (selected = index)}
                    >
                        <img src={item.image} alt="" />
                        <span class="card-body">
                            <span class="card-title">{item.title}</span>
                            <span class="card-blurb">{item.blurb}</span>
                            <span class="chip">{item.duration}</span>
                        </span>
                    </button>
                {/each}
            </div>
        </main>
    {:else if screen === 'intro'}
        <main class="screen intro">
            <div class="intro-art">
                <img src={scenario.image} alt="" />
            </div>
            <div class="intro-text">
                <span class="chip">{scenario.duration}</span>
                <h1>{scenario.title}</h1>
                {#each scenario.intro as paragraph, index (index)}
                    <p>{paragraph}</p>
                {/each}
                <ul class="controls">
                    {#each scenario.controls as control (control.action)}
                        <li>
                            <span class="keys">
                                {#each control.keys as key (key)}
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
                    <div class="loading"><span class="spinner"></span>Loading the island…</div>
                {/if}
            </div>
            {#if !station}
                <button class="back" onclick={() => navigate(null)}>← All games</button>
            {/if}
        </main>
    {:else if screen === 'starting'}
        <main class="screen starting">
            <div class="loading big"><span class="spinner"></span>Get ready…</div>
        </main>
    {:else if screen === 'playing'}
        {#if !finale && (phaseLabel(phase) || remaining)}
            <div class="hud" class:warning={remaining > 0 && remaining <= TIMER_WARNING}>
                {#if phaseLabel(phase)}
                    <span class="hud-phase">{phaseLabel(phase)}</span>
                {/if}
                {#if remaining}
                    <span class="hud-time">{formatTime(remaining)}</span>
                {/if}
            </div>
        {/if}
        {#if idleLeft > 0}
            <div class="idle">
                <h2>Still there?</h2>
                <p>Press any key or touch the screen to keep playing.</p>
                <span class="idle-count">{idleLeft}</span>
            </div>
        {/if}
    {:else if screen === 'outro'}
        <main class="screen outro">
            <h1>{ending.headline}</h1>
            <p>{ending.message}</p>
            <button class="start" onclick={finish}>{station ? 'Play again' : 'Back to all games'}</button>
            <span class="countdown">Back to the start in {outroLeft}…</span>
        </main>
    {:else if screen === 'error'}
        <main class="screen outro">
            <h1>Oops!</h1>
            <p>Something went wrong on the island. Restarting…</p>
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

    .screen {
        position: absolute;
        inset: 0;
        box-sizing: border-box;
        pointer-events: auto;
        background: radial-gradient(ellipse at top, #2b2b2b 0%, #0d0d0d 70%);
        color: var(--text);
        overflow: hidden;
    }

    .home {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4vh;
        padding: 4vh 4vw;
    }

    header {
        text-align: center;
    }

    h1 {
        margin: 0;
        color: var(--gold);
        font-size: clamp(2rem, 5vw, 4.5rem);
        line-height: 1.1;
    }

    sup {
        font-size: 0.4em;
    }

    header p {
        margin: 1vh 0 0;
        font-size: clamp(1.1rem, 2vw, 1.8rem);
        color: var(--text-muted);
    }

    .cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
        gap: 2.5vw;
        width: 100%;
        max-width: 1500px;
    }

    .card {
        display: flex;
        flex-direction: column;
        padding: 0;
        border: 3px solid var(--border);
        border-radius: 18px;
        background: var(--panel);
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
        overflow: hidden;
        transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .card.selected {
        border-color: var(--gold);
        box-shadow: 0 0 30px var(--gold-glow);
        transform: translateY(-4px);
    }

    .card img {
        width: 100%;
        aspect-ratio: 4 / 3;
        object-fit: cover;
        display: block;
    }

    .card-body {
        display: flex;
        flex-direction: column;
        gap: 0.7em;
        padding: 1.2em 1.4em 1.5em;
        flex: 1;
    }

    .card-title {
        font-size: clamp(1.2rem, 1.8vw, 1.8rem);
        font-weight: bold;
        color: var(--text);
    }

    .card-blurb {
        font-size: clamp(0.95rem, 1.2vw, 1.2rem);
        color: var(--text-muted);
        line-height: 1.45;
        flex: 1;
    }

    .chip {
        align-self: flex-start;
        padding: 0.35em 0.9em;
        border-radius: 999px;
        background: var(--gold-surface);
        border: 1px solid var(--gold-border);
        color: var(--gold);
        font-size: clamp(0.85rem, 1vw, 1.05rem);
        font-weight: bold;
    }

    .intro {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        align-items: center;
        gap: 4vw;
        padding: 6vh 6vw;
    }

    .intro-art img {
        width: 100%;
        aspect-ratio: 4 / 3;
        object-fit: cover;
        border-radius: 20px;
        border: 3px solid var(--border);
        box-shadow: 0 10px 40px rgba(0, 0, 0, 0.6);
    }

    .intro-text {
        display: flex;
        flex-direction: column;
        gap: 2.2vh;
    }

    .intro-text p {
        margin: 0;
        font-size: clamp(1.05rem, 1.6vw, 1.6rem);
        line-height: 1.5;
        color: var(--text-muted);
    }

    .controls {
        list-style: none;
        margin: 1vh 0;
        padding: 0;
        display: grid;
        gap: 1vh;
    }

    .controls li {
        display: flex;
        align-items: center;
        gap: 1em;
        font-size: clamp(1rem, 1.3vw, 1.3rem);
    }

    .keys {
        display: inline-flex;
        gap: 0.4em;
        min-width: 6.5em;
    }

    kbd {
        display: inline-block;
        min-width: 1.6em;
        padding: 0.2em 0.5em;
        border: 2px solid var(--border-light);
        border-bottom-width: 4px;
        border-radius: 8px;
        background: var(--panel);
        color: var(--text);
        font-family: inherit;
        text-align: center;
    }

    .start {
        align-self: flex-start;
        margin-top: 1vh;
        padding: 0.55em 2.2em;
        border: none;
        border-radius: 999px;
        background: var(--gold);
        color: #1a1a1a;
        font: inherit;
        font-size: clamp(1.4rem, 2.4vw, 2.4rem);
        font-weight: bold;
        cursor: pointer;
        box-shadow: 0 0 0 0 var(--gold-glow);
        animation: pulse 1.8s ease-in-out infinite;
    }

    @keyframes pulse {
        50% {
            box-shadow: 0 0 0 18px rgba(255, 215, 0, 0);
            transform: scale(1.03);
        }
    }

    .loading {
        display: flex;
        align-items: center;
        gap: 0.8em;
        margin-top: 1vh;
        font-size: clamp(1.1rem, 1.6vw, 1.6rem);
        color: var(--text-muted);
    }

    .loading.big {
        font-size: clamp(1.6rem, 3vw, 3rem);
        color: var(--text);
    }

    .spinner {
        width: 1.1em;
        height: 1.1em;
        border: 0.18em solid var(--border-light);
        border-top-color: var(--gold);
        border-radius: 50%;
        animation: spin 0.9s linear infinite;
    }

    @keyframes spin {
        to {
            transform: rotate(360deg);
        }
    }

    .back {
        position: absolute;
        left: 3vw;
        bottom: 3vh;
        padding: 0.5em 1em;
        border: 2px solid var(--border);
        border-radius: 999px;
        background: transparent;
        color: var(--text-muted);
        font: inherit;
        font-size: clamp(0.9rem, 1.1vw, 1.1rem);
        cursor: pointer;
    }

    .starting,
    .outro {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3vh;
        text-align: center;
        padding: 6vh 10vw;
    }

    .outro h1 {
        font-size: clamp(2.6rem, 7vw, 6.5rem);
    }

    .outro p {
        margin: 0;
        max-width: 900px;
        font-size: clamp(1.2rem, 2.2vw, 2.2rem);
        line-height: 1.45;
        color: var(--text);
    }

    .outro .start {
        align-self: center;
    }

    .countdown {
        font-size: clamp(0.95rem, 1.3vw, 1.3rem);
        color: var(--text-muted);
    }

    .hud {
        position: absolute;
        top: 2vh;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 1em;
        padding: 0.45em 1.2em;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.65);
        border: 2px solid rgba(255, 255, 255, 0.15);
        color: var(--text);
        font-size: clamp(1rem, 1.6vw, 1.6rem);
        font-weight: bold;
        white-space: nowrap;
    }

    .hud-time {
        font-variant-numeric: tabular-nums;
        color: var(--gold);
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
        background: rgba(0, 0, 0, 0.82);
        border: 3px solid var(--gold);
        color: var(--text);
        text-align: center;
    }

    .idle h2 {
        margin: 0;
        color: var(--gold);
        font-size: clamp(1.8rem, 3.5vw, 3.5rem);
    }

    .idle p {
        margin: 0;
        font-size: clamp(1rem, 1.6vw, 1.6rem);
    }

    .idle-count {
        font-size: clamp(2.4rem, 5vw, 5rem);
        font-weight: bold;
        font-variant-numeric: tabular-nums;
    }

    @media (max-aspect-ratio: 1 / 1) {
        .intro {
            grid-template-columns: 1fr;
            align-content: center;
        }

        .intro-art {
            max-width: 70vw;
            justify-self: center;
        }
    }
</style>
