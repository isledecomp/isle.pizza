<script>
    import Icon from './Icon.svelte';

    let { scenario, touch, ready, starting, texturesLoaded, start, back } = $props();
</script>

<main class="screen briefing" class:intro={!starting} class:starting>
    {#if !starting}
        <button class="back secondary" onclick={back}><Icon name="back" /> All games</button>
    {/if}
    <div class="picture">
        <img src={scenario.image} alt="" />
        <span class="duration"><Icon name="clock" />{scenario.duration}</span>
    </div>
    <div class="story">
        <h1>{scenario.title}</h1>
        {#each scenario.intro as paragraph}
            <p>{paragraph}</p>
        {/each}
        <div class="guide">
            {#if touch}
                <p>Slide a finger on the game and hold to move.</p>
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
        </div>
        <div class="launch" aria-live="polite">
            {#if ready && !starting}
                <button class="start" onclick={start}><Icon name="play" />Start</button>
            {:else}
                <div class="loading">
                    <span class="spinner"></span>
                    {#if starting}
                        Get ready…
                    {:else if texturesLoaded >= 0 && texturesLoaded < 100}
                        Loading textures… {texturesLoaded}%
                    {:else}
                        Loading the island…
                    {/if}
                </div>
            {/if}
        </div>
    </div>
</main>

<style>
    .briefing {
        display: grid;
        grid-template-columns: min(41vw, 73dvh) min(45vw, 81dvh);
        align-items: center;
        justify-content: center;
        gap: 4vw;
        font-size: max(14px, min(1.72vw, 2.58dvh));
    }

    .briefing .back {
        position: absolute;
        left: 4vw;
        top: 3.5dvh;
        font-size: .95em;
        min-height: max(46px, 2.75em);
        min-width: 0;
        padding-inline: 1.15em;
    }

    .picture {
        position: relative;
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

    .picture img {
        display: block;
        width: 100%;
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

    p + p {
        margin-top: .56em;
    }

    .guide {
        margin: 1.2em 0;
        padding: .95em .75em;
        background: var(--navy);
        border-radius: .85em;
        text-align: center;
        font-size: .92em;
    }

    .guide p {
        margin-bottom: .85em;
    }

    .controls {
        display: flex;
        align-items: flex-start;
        margin: 0;
        padding: 0;
    }

    li {
        flex: 1;
        display: grid;
        justify-items: center;
        gap: .45em;
        line-height: 1.2;
        color: var(--text-muted);
        text-wrap: balance;
    }

    .keys {
        display: flex;
        gap: .28em;
    }

    kbd {
        font: bold 1em/1.25 Arial, sans-serif;
        padding: .28em .48em .4em;
        min-width: 1em;
        border-radius: .42em;
        background: white;
        box-shadow: inset 0 -.16em #b6c8dc;
        color: var(--navy);
    }

    .launch,
    .loading {
        display: flex;
        align-items: center;
        min-height: max(48px, 3.25em);
    }

    .start {
        min-width: 10em;
    }

    .loading {
        gap: .65em;
        font-weight: bold;
        font-size: 1.15em;
        min-height: 0;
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

    @media (max-aspect-ratio: 1/1) {
        .briefing {
            grid-template-columns: 85vw;
            align-content: center;
            gap: 3.2dvh;
            font-size: max(15px, min(2.7vw, 1.85dvh));
        }

        .picture {
            width: min(65vw, 43dvh);
            justify-self: center;
            box-sizing: border-box;
        }

        .picture img {
            aspect-ratio: 1.5;
            object-fit: cover;
        }

        h1 {
            text-align: center;
            font-size: 2em;
        }

        .launch {
            justify-content: center;
        }
    }

    @media (max-height: 600px) and (aspect-ratio > 1/1) {
        .briefing {
            grid-template-columns: min(37vw, 68dvh) min(52vw, 108dvh);
            gap: 3vw;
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
            padding: .64em;
            font-size: .94em;
        }

        .guide p {
            margin-bottom: .5em;
        }
    }
</style>
