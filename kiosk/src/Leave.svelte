<script>
    import { onMount } from 'svelte';
    import Icon from './Icon.svelte';

    let { ring, stay, leave } = $props();
    let leaving = $state(false);
    let buttons;

    function choose(value) {
        leaving = value;
        buttons.children[leaving ? 1 : 0].focus({ preventScroll: true });
    }

    export function toggle() {
        choose(!leaving);
    }

    export function confirm() {
        (leaving ? leave : stay)();
    }

    onMount(() => choose(false));
</script>

<div class="leave" role="alertdialog" aria-labelledby="leave-title">
    <h2 id="leave-title">Leave this game?</h2>
    <div class="buttons" class:ring bind:this={buttons}>
        <button class="start" class:chosen={!leaving} onclick={stay}><Icon name="play" />Keep playing</button>
        <button class="secondary" class:chosen={leaving} onclick={leave}><Icon name="back" />All games</button>
    </div>
</div>

<style>
    .leave {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        box-sizing: border-box;
        width: max-content;
        max-width: 92%;
        padding: 1.1em 1.4em 1.3em;
        border-radius: 1em;
        text-align: center;
        pointer-events: auto;
        background: var(--navy);
        box-shadow: 0 0 0 max(1px, .06em) #ffffff80, 0 .16em .5em #03112455;
    }

    h2 {
        margin: 0 0 .75em;
        font-size: 1.45em;
        line-height: 1.15;
    }

    .buttons {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: .8em;
    }

    .buttons button {
        flex: 1 0 auto;
        min-width: 9.5em;
        font-size: 1em;
        white-space: nowrap;
    }

    .buttons button:focus {
        outline: none;
    }

    .ring button.chosen:focus,
    .ring .chosen {
        outline: var(--ring);
        outline-offset: var(--offset);
    }
</style>
