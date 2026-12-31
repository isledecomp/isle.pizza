<script>
    import Controls from './Controls.svelte';
    import Icon from './Icon.svelte';
    import Picture from './Picture.svelte';
    import { getMode } from './modes.js';

    let { scenario, input, ready, queued, starting, texturesLoaded, start, back } = $props();
    const mode = getMode();
    let waiting = $derived(starting || queued);
</script>

<main class="screen briefing" class:intro={!starting} class:starting>
    {#if !starting}
        <button class="back secondary" onclick={back}><Icon name="back" /> All games</button>
    {/if}
    <div class="preview">
        <div class="picture">
            <Picture {scenario} {mode} />
        </div>
        <span class="duration"><Icon name="clock" />{scenario.duration}</span>
    </div>
    <div class="story">
        <h1>{scenario.title}</h1>
        <p>{scenario.intro}</p>
        <div class="guide"><Controls controls={scenario.controls} {input} /></div>
        <div class="launch">
            {#if !waiting}
                <button class="start" onclick={start}><Icon name="play" />Start</button>
            {/if}
            <div class="loading" class:waiting class:done={ready && !waiting} role="status">
                <span class="spinner"></span>
                {#if waiting}
                    Get ready…
                {:else if texturesLoaded >= 0 && texturesLoaded < 100}
                    Loading textures… {texturesLoaded}%
                {:else}
                    Loading the island…
                {/if}
            </div>
        </div>
    </div>
</main>

<style>
    .briefing {
        display: grid;
        grid-template-columns: min(41dvw, 73dvh) min(45dvw, 81dvh);
        align-items: center;
        justify-content: center;
        gap: 4dvw;
        font-size: max(14px, min(1.72dvw, 2.58dvh));
    }

    .briefing .back {
        position: absolute;
        left: 4dvw;
        top: 3.5dvh;
        font-size: .95em;
        min-height: max(46px, 2.75em);
        min-width: 0;
        padding-inline: 1.15em;
    }

    .preview,
    .picture {
        position: relative;
    }

    .picture {
        background: var(--brick);
        padding: .55em .55em .85em;
        border-radius: 1em;
        box-shadow: inset 0 .15em #ffffff59, inset 0 -.35em #00102938, 0 .6em 1em #00122955;
    }

    .picture::before {
        content: '';
        position: absolute;
        inset: -.6em 6% auto;
        height: .65em;
        background: linear-gradient(#ffffff6b, transparent 70%, #00102919), var(--brick);
        mask: var(--studs) left top / 16.6667% 100% repeat-x;
    }

    .picture :global(img) {
        height: auto;
        aspect-ratio: 4/3;
        border-radius: .55em;
    }

    .duration {
        position: absolute;
        top: 1.35em;
        right: 1.35em;
        display: flex;
        align-items: center;
        gap: .4em;
        padding: .46em .78em;
        border-radius: 2em;
        font-size: .86em;
        font-weight: bold;
        background: var(--navy);
    }

    h1 {
        font: bold 2.35em/1.09 var(--display-font);
        letter-spacing: -.03em;
        text-wrap: balance;
        margin: 0 0 .42em;
    }

    p {
        line-height: 1.4;
        margin: 0;
        text-wrap: pretty;
    }

    .guide {
        margin: 1.2em 0;
    }

    .launch,
    .loading {
        display: flex;
        align-items: center;
    }

    .launch {
        gap: 1.2em;
        min-height: max(48px, 3.25em);
    }

    .start {
        min-width: 10em;
    }

    .loading {
        gap: .65em;
        color: var(--text-muted);
    }

    .done {
        visibility: hidden;
    }

    .waiting {
        color: inherit;
        font-weight: bold;
        font-size: 1.15em;
    }

    .spinner {
        width: 1em;
        height: 1em;
        border: .16em solid #ffffff40;
        border-top-color: var(--gold);
        border-radius: 50%;
    }

    @media (prefers-reduced-motion: no-preference) {
        .spinner {
            animation: spin 1.2s linear infinite;
        }

        @keyframes spin {
            to { transform: rotate(360deg); }
        }
    }

    @media (orientation: portrait), (max-width: 480px) {
        .briefing {
            grid-template-columns: 85dvw;
            align-content: center;
            gap: 3.2dvh;
            font-size: max(15px, min(2.7dvw, 1.85dvh));
        }

        .preview {
            width: min(65dvw, 43dvh);
            justify-self: center;
            box-sizing: border-box;
        }

        .picture :global(img) {
            aspect-ratio: 1.5;
        }

        h1 {
            text-align: center;
            font-size: 2em;
        }

        .launch {
            flex-direction: column;
            gap: .6em;
            min-height: calc(max(48px, 3.24em) + 1.8em);
        }
    }

    @media (max-height: 600px) and (orientation: landscape) and (width > 480px) {
        .briefing {
            grid-template-columns: min(36dvw, 62dvh) min(54dvw, 108dvh);
            gap: 3dvw;
        }

        .briefing .back {
            top: 2dvh;
        }

        h1 {
            font-size: 1.92em;
            margin-bottom: .32em;
        }

        p {
            line-height: 1.26;
        }

        .guide {
            margin: .75em 0;
            font-size: .94em;
        }
    }

    @media (orientation: portrait) and (max-height: 860px), (orientation: portrait) and (max-width: 640px),
        (max-width: 480px) {
        .briefing {
            grid-template-columns: min(90%, 34em);
            grid-template-rows: 46px minmax(0, 31dvh) auto;
            padding-block: 2.6dvh 3.6dvh;
            gap: 2.6dvh;
            font-size: clamp(15px, min(4dvw, 2.3dvh), 18px);
        }

        .preview { display: contents; }

        .briefing .back,
        .duration {
            position: static;
            grid-area: 1 / 1;
        }

        .briefing .back { justify-self: start; }

        .duration {
            justify-self: end;
            font-size: .9em;
        }

        .picture {
            box-sizing: border-box;
            justify-self: center;
            width: min(100%, 49dvh);
            height: 100%;
            min-height: 0;
            grid-row: 2;
            padding: .4em .4em .7em;
        }

        .picture :global(img) {
            height: 100%;
            aspect-ratio: auto;
        }

        .story { grid-row: 3; }
        h1 { font-size: 1.78em; }
        p { line-height: 1.32; }

        .guide { margin: 1em 0; }
        .start { width: min(100%, 16em); }
    }

    @media (max-width: 420px), (max-height: 420px) {
        .guide { font-size: 13px; }
    }

    @media (max-height: 360px) and (width > 480px), (480px < width <= 600px) and (orientation: landscape) {
        .briefing {
            grid-template-columns: min(32dvw, 59dvh) min(59dvw, 124dvh);
        }

        h1 { font-size: 1.6em; }
        .guide { margin: .55em 0; }
        .duration { top: 1em; right: 1em; }
    }

    @media (max-height: 560px) and (orientation: portrait), (max-height: 560px) and (max-width: 480px),
        (max-height: 600px) and (max-width: 360px) {
        .briefing {
            grid-template-rows: 46px auto;
            gap: 4dvh;
        }

        .picture { display: none; }
        .story { grid-row: 2; }
    }

    @media (max-height: 460px) and (max-width: 480px) {
        .briefing {
            font-size: 14px;
            grid-template-columns: auto minmax(0, 1fr);
            grid-template-rows: auto;
            gap: 0 .7em;
            padding: 0 5%;
        }

        .duration { display: none; }
        .story { display: contents; }

        h1,
        .story > p,
        .guide,
        .starting .launch {
            grid-column: 1 / -1;
        }

        .briefing .back {
            grid-area: auto;
            order: 1;
        }

        .launch { order: 2; }
        .start { min-width: 0; }
        .loading { font-size: 1em; }
        h1 { font-size: 1.55em; }
        p { line-height: 1.22; }
        .guide { margin: .55em 0; }
    }
</style>
