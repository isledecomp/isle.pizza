<script>
    let { status } = $props();

    const RADIUS = 12;
    const CIRCLE = 2 * Math.PI * RADIUS;

    let label = $derived(
        status.state === 'ready'
            ? 'Ready to play offline'
            : status.state === 'noSpace'
              ? 'Not enough space to save for offline play'
              : status.state === 'unavailable'
                ? 'Offline play isn’t available in this browser'
                : status.percent === null
                  ? 'Saving for offline play'
                  : `Saving for offline play, ${status.percent}%`
    );
    let arc = $derived(status.percent === null ? CIRCLE / 4 : Math.max(1, (CIRCLE * status.percent) / 100));
</script>

<div class="offline {status.state}" title={label}>
    <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle class="disc" cx="16" cy="16" r="16" />
        {#if status.state === 'ready'}
            <path d="M10 16.5l4.2 4.2 7.8-8.4" />
        {:else if status.state === 'noSpace'}
            <path d="M16 9v8.5 M16 22.5v.01" />
        {:else}
            {#if status.state === 'saving'}
                <circle class="track" cx="16" cy="16" r={RADIUS} />
                <circle
                    class="arc"
                    class:waiting={status.percent === null}
                    cx="16"
                    cy="16"
                    r={RADIUS}
                    stroke-dasharray={`${arc} ${CIRCLE}`}
                />
            {/if}
            <path d="M16 10.5v10 M12 16.8l4 4 4-4" />
            {#if status.state === 'unavailable'}
                <path class="gap" d="M9 9l14 14" />
                <path class="slash" d="M9 9l14 14" />
            {/if}
        {/if}
    </svg>
    <span class="label" role="status">{label}</span>
</div>

<style>
    .offline {
        position: absolute;
        right: max(10px, 1.4dvmin);
        bottom: max(10px, 1.4dvmin);
        width: max(30px, 3.4dvmin);
        height: max(30px, 3.4dvmin);
        border-radius: 50%;
        box-shadow: 0 0 0 max(1.5px, .16dvmin) #ffffffd9, 0 .2em .6em #00102b80;
    }

    svg {
        display: block;
        width: 100%;
        height: 100%;
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .disc {
        fill: var(--navy);
        stroke: none;
    }

    path {
        stroke: white;
        stroke-width: 2.6;
    }

    .track,
    .arc {
        stroke-width: 2.6;
    }

    .track {
        stroke: #ffffff30;
    }

    .arc {
        stroke: var(--gold);
        transform: rotate(-90deg);
        transform-origin: 16px 16px;
        transition: stroke-dasharray .4s;
    }

    .saving path {
        stroke-width: 2.2;
    }

    .ready .disc {
        fill: #2f9a4f;
    }

    .ready path {
        stroke-width: 3;
    }

    .noSpace .disc {
        fill: var(--gold);
    }

    .noSpace path {
        stroke: var(--navy);
        stroke-width: 3.2;
    }

    .unavailable path {
        stroke: var(--text-muted);
    }

    .unavailable .gap {
        stroke: var(--navy);
        stroke-width: 6;
    }

    .unavailable .slash {
        stroke: white;
        stroke-width: 2.4;
    }

    .label {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }

    @media (prefers-reduced-motion: no-preference) {
        .arc.waiting {
            transition: none;
            animation: turn 1.1s linear infinite;
        }
    }

    @keyframes turn {
        to {
            transform: rotate(270deg);
        }
    }
</style>
