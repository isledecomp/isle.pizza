<script>
    import { onMount, onDestroy } from 'svelte';
    import { fetchBitmapAsURL } from '../../core/assetLoader.js';
    import ResetButton from '../ResetButton.svelte';

    export let slot;
    export let onUpdate = () => {};

    // Default light position (game default is "2")
    const DEFAULT_POSITION = 2;

    // Get current position from slot's lightposition variable
    $: lightVar = slot?.variables?.get('lightposition');
    $: currentPosition = lightVar ? parseInt(lightVar.value, 10) : DEFAULT_POSITION;

    // Globe images for each position (0-5 map to globe1-globe6)
    const positions = [0, 1, 2, 3, 4, 5];

    // Blob URLs for globe images, loaded from SI file
    let disposed = false;
    let globeUrls = [];

    onMount(async () => {
        const urls = await Promise.all(
            positions.map(i => fetchBitmapAsURL(`globe${i + 1}`).catch(() => null))
        );
        if (disposed) urls.forEach(url => { if (url) URL.revokeObjectURL(url); });
        else globeUrls = urls;
    });

    onDestroy(() => {
        disposed = true;
        for (const url of globeUrls) {
            if (url) URL.revokeObjectURL(url);
        }
    });

    function handleSelect(position) {
        onUpdate({
            variable: {
                name: 'lightposition',
                value: String(position)
            }
        });
    }

    function handleReset() {
        handleSelect(DEFAULT_POSITION);
    }

    $: isDefault = currentPosition === DEFAULT_POSITION;
</script>

<div class="light-position-editor">
    <div class="globe-grid">
        {#each positions as position}
            <button
                type="button"
                class="globe-btn"
                class:selected={currentPosition === position}
                aria-label="Light position {position}"
                aria-pressed={currentPosition === position}
                onclick={() => handleSelect(position)}
                title="Position {position}"
            >
                {#if globeUrls[position]}
                    <img src={globeUrls[position]} alt="" />
                {:else if globeUrls.length}
                    {position}
                {/if}
            </button>
        {/each}
    </div>
    {#if !isDefault}
        <ResetButton onclick={handleReset} />
    {/if}
</div>

<style>
    .light-position-editor {
        padding-top: 4px;
    }

    .globe-grid {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 8px;
    }

    .globe-btn {
        padding: 4px;
        min-width: 56px;
        min-height: 56px;
        color: var(--color-text-light);
        background: var(--color-bg-input);
        border: 2px solid var(--color-border-medium);
        border-radius: 6px;
        cursor: pointer;
        transition: all 0.2s ease;
    }

    .globe-btn:hover {
        border-color: var(--color-border-light);
    }

    .globe-btn.selected {
        border-color: var(--color-primary);
    }

    .globe-btn img {
        width: 48px;
        height: 48px;
        display: block;
        margin: auto;
    }

    @media (max-width: 525px) {
        .globe-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .globe-btn img {
            width: 40px;
            height: 40px;
        }
    }
</style>
