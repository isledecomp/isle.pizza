<script>
    import { characterIcons } from '../../core/character-icons.js';
    import { ActorNames } from '../../core/savegame/constants.js';

    export let id;
    export let selected = true;
    export let small = false;

    let failed;
    $: src = $characterIcons?.[id]?.[selected ? 'selected' : 'normal'];
</script>

<span class="portrait" class:small aria-hidden="true">
    {#if src && src !== failed}
        <img {src} alt="" onerror={() => failed = src} />
    {:else}
        {ActorNames[id] || '?'}
    {/if}
</span>

<style>
    .portrait {
        position: relative;
        display: grid;
        place-content: center;
        width: 40px;
        max-width: 100%;
        aspect-ratio: 40 / 46;
        color: var(--color-text-light);
        font: 11px/1 Arial, sans-serif;
        white-space: nowrap;
    }
    .small { width: 32px; height: 37px; flex: none; font-size: 10px; }
    img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
    @media (max-width: 400px) {
        .portrait { width: 32px; font-size: 10px; }
    }
</style>
