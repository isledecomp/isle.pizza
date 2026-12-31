<script>
    import { KEYS, PAD, TOUCH } from './input.js';

    let { controls, input } = $props();
    let pointer = $derived(controls.pointer);
</script>

<div class="controls">
    {#if pointer}
        <div class="tile">
            <svg viewBox="0 0 120 90" aria-hidden="true">
                {#if pointer.kind === 'drag'}
                    <g class="model">
                        <path class="studs" d="M69 60h9v5h-9z M83 60h9v5h-9z M97 60h9v5h-9z" />
                        <rect x="64" y="64" width="48" height="14" rx="2.5" />
                    </g>
                    <path class="trail" d="M30 30Q58 18 84 44" />
                {/if}
                <g class={pointer.kind}>
                    {#if pointer.kind === 'drag'}
                        <g class="piece">
                            <path class="studs" d="M15 18h9v5h-9z M29 18h9v5h-9z" />
                            <rect x="10" y="22" width="33" height="14" rx="2.5" />
                        </g>
                    {:else}
                        <circle class="ripple" cx="60" cy="38" r="17" />
                    {/if}
                    {#if input === TOUCH}
                        <path
                            class="hand"
                            transform={pointer.kind === 'drag' ? 'translate(16 28)' : 'translate(49 36)'}
                            d="M8 27V6a4.6 4.6 0 0 1 9.2 0v13l10.6 2.6q4.4 1.1 4.2 5.6l-.9 10q-.5 6.8-7 6.8H14.6q-4 0-6.2-3.2L1.2 30.4q-2.2-3.4.7-5.4 3-1.9 6.1 2z"
                        />
                    {:else}
                        <path
                            class="hand"
                            transform={pointer.kind === 'drag' ? 'translate(25 28)' : 'translate(58 36)'}
                            d="M0 0l25.5 23.5-11.3 1 6.6 14.6-6.5 2.9-6.4-14.8L0 35z"
                        />
                    {/if}
                </g>
            </svg>
            <span class="how">
                {#if input === PAD}
                    <kbd>Right stick</kbd> + <kbd class="round">A</kbd>
                {:else if input === TOUCH}
                    <kbd>{pointer.kind === 'drag' ? 'Drag' : 'Tap'}</kbd>
                {:else}
                    <kbd>{pointer.kind === 'drag' ? 'Drag' : 'Click'}</kbd>
                {/if}
            </span>
            <span class="what">{pointer.action}</span>
        </div>
    {/if}

    <div class="tile move">
        <span class="go">{controls.move.up}</span>
        <span class="side">{controls.move.side}</span>
        <div class="device">
            {#if input === KEYS}
                <kbd class="up">↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd>
            {:else}
                <svg viewBox="0 0 120 120" aria-hidden="true">
                    <circle class="pad" cx="60" cy="60" r="52" />
                    <path class="arrows" d="M60 14l8 10H52z M60 106l8-10H52z M14 60l10-8v16z M106 60l-10-8v16z" />
                    <g class="slide">
                        {#if input === TOUCH}
                            <circle class="press" cx="60" cy="60" r="19" />
                            <path
                                class="hand"
                                transform="translate(47 55)"
                                d="M8 27V6a4.6 4.6 0 0 1 9.2 0v13l10.6 2.6q4.4 1.1 4.2 5.6l-.9 10q-.5 6.8-7 6.8H14.6q-4 0-6.2-3.2L1.2 30.4q-2.2-3.4.7-5.4 3-1.9 6.1 2z"
                            />
                        {:else}
                            <circle class="stick" cx="60" cy="60" r="25" />
                            <circle class="cap" cx="60" cy="60" r="16" />
                        {/if}
                    </g>
                </svg>
            {/if}
        </div>
        <span class="side" aria-hidden="true">{controls.move.side}</span>
        {#if controls.move.down}
            <span class="back">{controls.move.down}</span>
        {/if}
        <span class="how">
            {#if input === TOUCH}
                Hold and slide on the game
            {:else if input === PAD}
                Left stick or D-pad
            {:else}
                Arrow keys
            {/if}
        </span>
    </div>
</div>

<style>
    .controls {
        display: flex;
        gap: .9em;
    }

    .tile {
        flex: 1 1 0;
        min-width: 0;
        box-sizing: border-box;
        display: grid;
        justify-items: center;
        align-content: space-between;
        gap: .4em;
        padding: .8em .7em;
        border-radius: .85em;
        background: var(--navy);
        text-align: center;
        line-height: 1.2;
    }

    .tile > svg {
        width: 7.4em;
        height: 5.55em;
        overflow: visible;
    }

    .move {
        flex-grow: 1.35;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: .25em .6em;
        font-weight: bold;
    }

    .side {
        justify-self: end;
    }

    .device + .side {
        justify-self: start;
    }

    .go,
    .back,
    .move .how {
        grid-column: 1 / -1;
    }

    .move .how {
        margin-top: .3em;
    }

    .how,
    .what {
        font-size: .95em;
    }

    .how {
        color: var(--text-muted);
        font-weight: normal;
    }

    .what {
        font-weight: bold;
        text-wrap: balance;
    }

    .device {
        display: grid;
        grid-template-columns: repeat(3, 2.05em);
        gap: .24em;
        justify-content: center;
    }

    .device svg {
        grid-column: 1 / -1;
        width: 6.6em;
        height: 6.6em;
        margin-inline: auto;
    }

    .device .up {
        grid-column: 2;
    }

    .device .up + kbd {
        grid-column: 1;
    }

    kbd {
        font: bold 1em/1.25 Arial, sans-serif;
        padding: .28em .5em .4em;
        white-space: nowrap;
        text-align: center;
        border-radius: .42em;
        background: white;
        box-shadow: inset 0 -.16em #b6c8dc;
        color: var(--navy);
    }

    .device kbd {
        padding-inline: 0;
        line-height: 1.45;
    }

    kbd.round {
        border-radius: 1em;
        padding-inline: .6em;
    }

    .pad {
        fill: #1a3758;
        stroke: #98c7ff70;
        stroke-width: 2;
    }

    .arrows {
        fill: var(--gold);
    }

    .press,
    .ripple {
        fill: #ffda5140;
        stroke: var(--gold);
        stroke-width: 2.5;
    }

    .stick {
        fill: #0a1f3a;
        stroke: #6e95c1;
        stroke-width: 2.5;
    }

    .cap {
        fill: #34597f;
    }

    .hand {
        fill: white;
        stroke: var(--navy);
        stroke-width: 2.4;
        stroke-linejoin: round;
    }

    .model rect,
    .model .studs {
        fill: #c91a09;
    }

    .piece rect,
    .piece .studs {
        fill: var(--gold);
    }

    .trail {
        fill: none;
        stroke: #98c7ff90;
        stroke-width: 2.5;
        stroke-dasharray: 2 6;
        stroke-linecap: round;
    }

    @media (max-width: 420px) {
        .controls { gap: .6em; }
        .tile { padding-inline: .5em; }
        .tile > svg { max-width: 100%; }
        .move { column-gap: .4em; }
    }

    @media (max-width: 350px) {
        .move { flex-grow: 1.5; }
        .device { grid-template-columns: repeat(3, 1.6em); }

        .device svg {
            width: 4.7em;
            height: 4.7em;
        }
    }

    @media (prefers-reduced-motion: no-preference) {
        .slide {
            animation: slide 6s ease-in-out infinite;
        }

        .drag {
            animation: drag 3.4s ease-in-out infinite;
        }

        .ripple {
            transform-origin: 60px 38px;
            animation: ripple 1.7s ease-out infinite;
        }

        @keyframes slide {
            0%, 8%, 92%, 100% { transform: none; }
            18%, 40% { transform: translateY(-22px); }
            50%, 58% { transform: translate(-17px, -14px); }
            70%, 80% { transform: translate(17px, -14px); }
        }

        @keyframes drag {
            0%, 14% { transform: none; }
            55%, 80% { transform: translate(61px, 28px); opacity: 1; }
            88%, 92% { transform: translate(61px, 28px); opacity: 0; }
            93% { transform: none; opacity: 0; }
        }

        @keyframes ripple {
            from { transform: scale(.45); opacity: 1; }
            to { transform: scale(1.3); opacity: 0; }
        }
    }
</style>
