<script>
    import Icon from './Icon.svelte';
    import logo from './images/logo.webp';
    import Picture from './Picture.svelte';
    import { getMode } from './modes.js';
    import qrImage from './images/isle-pizza-qr.svg';

    let { ending, remaining, seconds, next, play, replay, back } = $props();
    const mode = getMode();
    let left = $derived(Math.min(seconds, Math.ceil(remaining / 1000)));
</script>

<main class="screen ending">
    {#if ending}
        <div class="result">
            {#if ending.badge}
                <div class="badge">
                    <span class="prize" style:--colour={ending.badge.color}></span>
                    {ending.badge.label}
                </div>
            {:else}
                <img class="logo" src={logo} alt="LEGO Island" />
            {/if}
            <h1>{ending.headline}</h1>
            <p>{ending.message}</p>
            <div class="actions">
                <button class="start" onclick={replay}><Icon name="play" />Play again</button>
                <button class="secondary" onclick={back}><Icon name="back" />All games</button>
            </div>
        </div>
        <div class="more">
            <button class="next" style:--brick={next.brick.color} style:--ink={next.brick.ink} onclick={() => play(next.id)}>
                <span class="next-art"><Picture scenario={next} {mode} /></span>
                <span class="next-text"><span>Try next</span>{next.title}</span>
                <Icon name="next" />
            </button>
            <div class="take-home">
                <img class="qr" src={qrImage} alt="Scan to play at isle.pizza" />
                <p>Play the whole game for free at <strong>isle.pizza</strong></p>
            </div>
        </div>
    {:else}
        <div class="error" role="alert">
            <img class="logo" src={logo} alt="LEGO Island" />
            <h1>Sorry, the game hit a snag.</h1>
            <p>Let’s head back and try again.</p>
        </div>
    {/if}

    <div class="return" role="timer">
        Back to all games in {left} {left === 1 ? 'second' : 'seconds'}
        <div class="countdown">
            <span style:transform={`scaleX(${Math.min(1, remaining / (seconds * 1000))})`}></span>
        </div>
    </div>
</main>

<style>
    .ending {
        display: grid;
        align-content: center;
        justify-items: center;
        grid-template-columns: minmax(0, 1fr);
        text-align: center;
        row-gap: 5dvh;
        padding: 0 5dvw;
        font-size: max(16px, min(1.8dvw, 2.75dvh));
    }

    .result,
    .error {
        max-width: 33em;
    }

    .badge {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: .7em;
        font: bold 1.26em var(--display-font);
        padding-block: .4em;
    }

    .prize {
        position: relative;
        width: 2.4em;
        height: 1.4em;
        border-radius: .24em;
        background: var(--colour);
        box-shadow: inset 0 .09em #ffffff6b, inset 0 -.16em #00102944, 0 .2em .32em #00122955;
    }

    .prize::before {
        content: '';
        position: absolute;
        inset: -.32em 0 auto;
        height: .36em;
        background: linear-gradient(#ffffff70, transparent), var(--colour);
        mask: var(--studs) left top / 50% 100% repeat-x;
    }

    .logo {
        width: 10.5em;
        display: block;
        margin: auto;
    }

    h1 {
        font: bold 3.4em/1.06 var(--display-font);
        text-wrap: balance;
        letter-spacing: -.035em;
        margin: .33em 0 .18em;
    }

    p {
        font-size: 1.2em;
        margin: 0;
        line-height: 1.35;
        text-wrap: balance;
    }

    .actions,
    .take-home {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 1em;
    }

    .actions {
        margin-top: 1.5em;
    }

    .more {
        display: flex;
        flex-wrap: wrap;
        align-items: stretch;
        justify-content: center;
        gap: 1.4em;
    }

    .next {
        display: flex;
        align-items: center;
        gap: .9em;
        padding: .5em 1em .7em .5em;
        border-radius: 1em;
        text-align: left;
        color: var(--ink);
        background: var(--brick);
        box-shadow: inset 0 .14em #ffffff59, inset 0 -.3em #00102938, 0 .3em .5em #00122955;
    }

    .next-art {
        width: 8.6em;
        height: 6.45em;
        border-radius: .6em;
    }

    .next-text {
        max-width: 9.5em;
        font: bold 1.25em/1.18 var(--display-font);
        text-wrap: balance;
    }

    .next-text span {
        display: block;
        margin-bottom: .3em;
        font: bold .72em Arial, sans-serif;
    }

    .take-home {
        background: var(--navy);
        padding: .85em 1.35em .85em .85em;
        border-radius: 1em;
        text-align: left;
    }

    .qr {
        width: 5.25em;
        height: 5.25em;
        padding: .85em;
        border-radius: .5em;
        background: white;
    }

    .take-home p {
        font-size: .95em;
    }

    strong {
        display: block;
        color: var(--gold);
        font: bold 2.1em/1.3 var(--display-font);
    }

    .return {
        color: var(--text-muted);
        font-size: .94em;
        font-variant-numeric: tabular-nums;
        width: min(24em, 80dvw);
    }

    .countdown {
        margin-top: .65em;
        height: max(5px, .32em);
        border-radius: 1em;
        background: #ffffff35;
        overflow: hidden;
    }

    .countdown span {
        display: block;
        height: 100%;
        background: var(--gold);
        transform-origin: left;
    }

    @media (prefers-reduced-motion: reduce) {
        .countdown { display: none; }
    }

    @media (prefers-reduced-motion: no-preference) {
        .ending {
            animation: arrive .25s ease-out;
        }

        .prize {
            animation: drop .7s .15s cubic-bezier(.3, 1.5, .6, 1) backwards;
        }

        @keyframes arrive {
            from { opacity: 0; }
        }

        @keyframes drop {
            from { transform: translateY(-3em) rotate(-14deg); opacity: 0; }
        }
    }

    @media (max-aspect-ratio: 1/1) {
        .ending { font-size: max(17px, min(3.3dvw, 2.5dvh)); }
        h1 { font-size: 2.7em; }
    }

    @media (max-width: 620px), (max-height: 760px) {
        .next { display: none; }
    }

    @media (max-width: 620px), (max-height: 480px) {
        .ending {
            font-size: clamp(15px, 4.4dvmin, 18px);
            row-gap: 4dvh;
        }

        .result { width: 100%; }
        h1 { font-size: 2.25em; }
        p { font-size: 1.06em; }

        .actions {
            max-width: 21em;
            margin: 1.25em auto 0;
            gap: .7em;
        }

        .actions button {
            flex: 1;
            min-width: 0;
            padding-inline: .5em;
            font-size: 1.05em;
        }
    }

    @media (max-width: 459px), (max-width: 539px) and (max-height: 600px) {
        .qr { display: none; }

        .take-home {
            padding: .8em 1.35em;
            text-align: center;
        }

        strong { font-size: 1.7em; }
    }

    @media (max-height: 570px) and (min-width: 540px) {
        .ending {
            grid-template-columns: minmax(0, 33em) 11em;
            justify-content: center;
            align-items: center;
            gap: 5dvh 4dvw;
            padding: 0 3dvw;
        }

        .error,
        .return {
            grid-column: 1 / -1;
        }

        h1 { font-size: min(2.6em, 6dvw); }
        .actions { margin-top: 1em; }
        .actions button { font-size: 1em; }

        .take-home {
            flex-direction: column;
            padding: 1em;
            text-align: center;
        }

        .take-home p { font-size: 1em; }
        strong { margin-top: .2em; font-size: 1.65em; }
    }

    @media (max-height: 460px) {
        .ending { font-size: clamp(14px, 4.15dvh, 17px); }
        .logo { width: 8em; }
        h1 { font-size: 2.12em; }
        .actions { margin-top: .9em; }
    }

    @media (max-height: 460px) and (max-width: 539px) {
        .ending { row-gap: 3dvh; }
        .take-home { padding: .55em 1em; }
        strong { display: inline; font-size: 1.12em; }
    }
</style>
