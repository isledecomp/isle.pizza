<script>
    import { tick } from 'svelte';
    import logo from './images/logo.webp';
    import { scenarios } from './scenarios.js';
    import { modes, getMode, setMode, writeConfig } from './modes.js';
    import Icon from './Icon.svelte';

    let { navigate, touch } = $props();
    const pageSize = 6;
    const pages = Math.ceil(scenarios.length / pageSize);
    let mode = $state(getMode());
    let storage = $state(true);
    writeConfig(getMode()).then((written) => (storage = written));
    let selected = $state(0);
    let page = $derived(Math.floor(selected / pageSize));
    let choices = $derived(scenarios.slice(page * pageSize, (page + 1) * pageSize));
    let cards;

    function chooseMode(id) {
        if (setMode(id)) {
            mode = getMode();
        } else {
            storage = false;
        }
    }

    function changePage(step) {
        selected = ((page + step + pages) % pages) * pageSize;
    }

    export async function move(direction) {
        const step = direction === 'ArrowRight' || direction === 'ArrowDown' ? 1 : -1;
        if (direction === 'ArrowUp' || direction === 'ArrowDown') {
            const columns = Number(getComputedStyle(cards).getPropertyValue('--columns'));
            const index = selected % pageSize;
            const rows = Math.ceil(choices.length / columns);
            const row = (Math.floor(index / columns) + step + rows) % rows;
            selected = page * pageSize + Math.min(row * columns + index % columns, choices.length - 1);
        } else {
            selected = (selected + step + scenarios.length) % scenarios.length;
        }
        await tick();
        cards.children[selected % pageSize].focus({ preventScroll: true });
    }

    export function confirm() {
        navigate(scenarios[selected].id);
    }

    function arrows(event) {
        if (!event.key.startsWith('Arrow') || event.altKey || event.metaKey || event.ctrlKey) {
            return;
        }
        const radio = event.target.closest?.('.toggle button');
        if (radio) {
            const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
            const buttons = [...radio.parentElement.children];
            const index = (buttons.indexOf(radio) + step + modes.length) % modes.length;
            chooseMode(modes[index].id);
            buttons[index].focus();
        } else if (event.target === document.body || event.target.closest?.('.card')) {
            move(event.key);
        } else {
            return;
        }
        event.preventDefault();
    }
</script>

<svelte:window onkeydown={arrows} />

<main class="screen home" class:paged={pages > 1}>
    <header>
        <img src={logo} alt="LEGO Island" />
        <h1>Pick an adventure</h1>
        {#if touch}
            <p><Icon name="tap" /> Tap a picture</p>
        {:else}
            <p>Use the arrows <br />then press <kbd>Enter</kbd></p>
        {/if}
    </header>

    <div class="cards" bind:this={cards}>
        {#each choices as item, index (item.id)}
            <button
                class="card"
                class:current={!touch && index === selected % pageSize}
                style:--brick={item.brick.color}
                style:--ink={item.brick.ink}
                onclick={() => navigate(item.id)}
                onfocus={() => (selected = page * pageSize + index)}
            >
                <span class="card-art"><img src={item.image} alt="" style:object-position={item.crop} /></span>
                <span class="card-title">{item.title}</span>
                <span class="card-blurb">{item.blurb}</span>
                <span class="card-time"><Icon name="clock" />{item.duration}</span>
                <span class="chevron"><Icon name="next" /></span>
            </button>
        {/each}
    </div>

    <footer class="modes">
        {#if pages > 1}
            <div class="pager">
                <button aria-label="Previous games" onclick={() => changePage(-1)}><Icon name="back" /></button>
                <span aria-live="polite">{page + 1} of {pages}</span>
                <button aria-label="Next games" onclick={() => changePage(1)}><Icon name="next" /></button>
            </div>
        {/if}
        {#if storage}
            <span class="modes-label">Graphics</span>
            <span class="toggle" role="radiogroup" aria-label="Graphics">
                {#each modes as item (item.id)}
                    <button
                        role="radio"
                        aria-checked={item.id === mode.id}
                        tabindex={item.id === mode.id ? 0 : -1}
                        class:active={item.id === mode.id}
                        onclick={() => chooseMode(item.id)}
                    >
                        {#if item.id === mode.id}<Icon name="check" />{/if}
                        {item.label}
                    </button>
                {/each}
            </span>
            <span class="modes-hint">{mode.description}</span>
        {/if}
    </footer>
</main>

<style>
    .home {
        --columns: 3;
        --rows: 2;
        --gap: max(14px, 1.2em);
        --edge: max(5px, .43em);
        --lip: max(4px, .34em);
        display: grid;
        grid-template-rows: 12dvh minmax(0, 1fr) auto;
        justify-content: center;
        grid-template-columns: min(93vw, 155dvh);
        gap: max(2.8dvh, 14px);
        padding-block: 2dvh 2.6dvh;
        font-size: max(14px, min(1.37vw, 2.1dvh));
    }

    header {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
    }

    header img {
        width: min(22vw, 34dvh);
        filter: drop-shadow(0 .25em .2em #00102b66);
    }

    h1 {
        margin: 0;
        font: bold 2.6em/1.23 var(--display-font);
        letter-spacing: -.035em;
    }

    header p {
        justify-self: end;
        font-weight: bold;
        line-height: 1.5;
        font-size: 1.08em;
        margin: 0;
        color: var(--text-muted);
    }

    header p :global(svg) {
        font-size: 1.45em;
        vertical-align: middle;
        margin-right: .22em;
        color: var(--gold);
    }

    kbd {
        font: inherit;
        font-size: .93em;
        padding: .1em .4em;
        border: 1px solid #96b6dc;
        border-bottom-width: .16em;
        border-radius: .33em;
        color: white;
    }

    .cards {
        display: grid;
        grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
        grid-template-rows: repeat(var(--rows), minmax(0, 1fr));
        gap: calc(var(--gap) + .55em) var(--gap);
    }

    .card {
        position: relative;
        display: grid;
        grid-template-rows: minmax(0, 1fr) 2.4em 3.3em;
        text-align: left;
        border-radius: .95em;
        padding: var(--edge) var(--edge) var(--lip);
        color: var(--ink);
        background: var(--brick);
        box-shadow: inset 0 .14em #ffffff59, inset 0 calc(-1 * var(--lip)) #00102938, 0 .45em .6em #00122955;
    }

    .card::before {
        content: '';
        position: absolute;
        inset: -.57em 6% auto;
        height: .6em;
        background: linear-gradient(#ffffff6b, transparent 70%, #00102919), var(--brick);
        mask: var(--studs) left top / 16.6667% 100% repeat-x;
    }

    .card-art {
        display: block;
        min-height: 0;
        border-radius: .57em;
        overflow: hidden;
        background: var(--navy);
    }

    .card-art img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }

    .card-title,
    .card-blurb {
        padding-inline: .55em;
        align-self: center;
    }

    .card-title {
        padding-top: .15em;
        font: bold 1.4em/1.2 var(--display-font);
        letter-spacing: -.025em;
    }

    .card-blurb {
        align-self: start;
        padding: 0 2.5em 0 .8em;
        line-height: 1.28;
        text-wrap: balance;
    }

    .card-time {
        position: absolute;
        top: 1.25em;
        right: 1.25em;
        display: flex;
        align-items: center;
        gap: .36em;
        padding: .4em .68em;
        border-radius: 2em;
        font-size: max(13px, .86em);
        font-weight: bold;
        background: var(--navy);
        color: white;
    }

    .card-time :global(svg) {
        font-size: 1.14em;
    }

    .chevron {
        position: absolute;
        right: .8em;
        bottom: 1.3em;
        font-size: 1.25em;
        line-height: 0;
    }

    .home:not(:focus-within) .current,
    .card:focus {
        outline: var(--ring);
        outline-offset: var(--offset);
    }

    @media (hover: hover) {
        .card:hover {
            filter: brightness(1.08);
        }
    }

    .modes,
    .pager,
    .toggle,
    .modes button {
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .modes {
        gap: 1em;
        color: var(--text-muted);
    }

    .modes-label {
        font-weight: bold;
    }

    .pager {
        gap: .65em;
        margin-right: 1em;
    }

    .pager button {
        width: max(44px, 2.8em);
        background: #214872;
        color: white;
        border-radius: 50%;
    }

    .toggle {
        border-radius: .85em;
        background: var(--navy);
        padding: .24em;
        box-shadow: 0 0 0 1px #98c7ff70;
    }

    .modes button {
        font-weight: bold;
        min-height: max(44px, 2.65em);
    }

    .toggle button {
        gap: .35em;
        width: 7.6em;
        border-radius: .65em;
        background: transparent;
        color: white;
    }

    .toggle button.active {
        background: white;
        color: var(--navy);
    }

    .modes-hint {
        font-size: .95em;
        width: 13em;
        line-height: 1.25;
    }

    @media (max-aspect-ratio: 1/1) {
        .home {
            --columns: 2;
            --rows: 3;
            grid-template-rows: 11dvh minmax(0, 1fr) auto;
            font-size: max(14px, min(2vw, 1.6dvh));
        }

        header {
            grid-template-columns: 1fr 1.6fr;
            grid-template-rows: auto auto;
            text-align: center;
        }

        header img {
            grid-row: span 2;
            width: min(33vw, 30dvh);
        }

        h1 {
            align-self: end;
        }

        header p {
            margin-top: .4em;
            align-self: start;
            justify-self: center;
        }

        br {
            display: none;
        }
    }

    @media (max-width: 930px) and (aspect-ratio > 1/1) {
        h1 { font-size: 2.15em; }
    }

    @media (max-width: 1000px) {
        .paged .modes-hint { display: none; }
    }

    @media (max-height: 590px), (max-width: 1000px) and (aspect-ratio > 1/1),
        (max-height: 920px) and (max-aspect-ratio: 1/1) {
        .card {
            grid-template-rows: minmax(0, 1fr) 3.15em;
        }

        .card-title {
            align-self: stretch;
            align-content: center;
            padding: 0 1.55em 0 .4em;
            font-size: 1.22em;
        }

        .card-blurb {
            display: none;
        }

        .chevron {
            bottom: .85em;
            right: .6em;
        }
    }

    @media (max-width: 900px) and (aspect-ratio > 1/1), (max-height: 460px) {
        .card-title { font-size: 1.15em; }
        .card-time { font-size: 12px; padding: .25em .5em; }
        .card-time :global(svg) { display: none; }
    }

    @media (max-height: 530px) {
        .home {
            --gap: 12px;
            grid-template-columns: min(94vw, 189dvh);
        }

        header p {
            font-size: .94em;
        }

        h1 {
            font-size: 2em;
        }

        .card-time {
            top: .9em;
            right: .9em;
        }
    }
</style>
