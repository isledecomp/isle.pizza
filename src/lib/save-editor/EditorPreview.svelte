<script>
    import { onMount } from 'svelte';
    import EditorTooltip from '../EditorTooltip.svelte';
    import NavButton from '../NavButton.svelte';
    import ResetButton from '../ResetButton.svelte';
    import './editor-common.css';

    export let count;
    export let index;
    export let indexDisplay = '';
    export let nameDisplay;
    export let onSelect;
    export let action;
    export let hint = '';
    export let onResetCamera;
    export let onCanvasReady;
    export let loading;
    export let error;
    export let secondaryError = null;
    export let onCanvasClick;
    export let showReset;
    export let onReset;

    let canvas;
    $: ready = !loading && !error && !secondaryError;

    onMount(() => { onCanvasReady(canvas); });

    function step(direction) {
        onSelect((index + direction + count) % count);
    }
</script>

<EditorTooltip text={hint} {onResetCamera}>
    <div class="model-editor">
        <div class="preview">
            <!-- The button below performs the same edit without a pointer. -->
            <canvas bind:this={canvas} width="285" height="285" class:pending={!ready}
                onclick={onCanvasClick} aria-label="3D preview of {nameDisplay}"></canvas>
            {#if loading}
                <div class="overlay" role="status">Loading preview…</div>
            {:else if error}
                <div class="overlay" role="alert">We couldn’t load the preview. Reopen this tab to try again.</div>
            {:else if secondaryError}
                <div class="overlay" role="alert">We couldn’t show this part. Try another one.</div>
            {/if}
        </div>
        <div class="model-nav">
            <NavButton direction="left" onclick={() => step(-1)} />
            <div aria-live="polite">
                <span>{indexDisplay || (index + 1) + ' / ' + count}</span>
                {nameDisplay}
            </div>
            <NavButton direction="right" onclick={() => step(1)} />
            <slot name="side-buttons" />
        </div>
        <div class="actions">
            {#if ready}
                <slot name="options" />
                {#if action}
                    <button class="action" onclick={() => onCanvasClick()}>{action}</button>
                {:else}
                    <span>This one is just for viewing.</span>
                {/if}
                {#if showReset}
                    <ResetButton onclick={onReset} />
                {/if}
            {/if}
        </div>
    </div>
</EditorTooltip>

<style>
    .model-editor {
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        padding-top: 16px;
    }
    .action {
        background: none;
        border: 0;
        color: var(--color-text-medium);
        padding: 0;
        font-size: 13px;
        text-decoration: underline;
        cursor: pointer;
    }
    .action:hover { color: var(--color-primary); }
    .preview { width: 100%; position: relative; }
    canvas {
        display: block;
        margin: auto;
        max-width: 100%;
        height: auto !important;
        aspect-ratio: 1;
        cursor: grab;
    }
    canvas:active { cursor: grabbing; }
    .pending { visibility: hidden; }
    .overlay {
        position: absolute;
        inset: 0;
        display: grid;
        place-items: center;
        padding: 16px;
    }
    .model-nav {
        position: relative;
        display: grid;
        grid-template-columns: 28px 1fr 28px;
        gap: 8px;
        align-items: center;
        margin-top: 6px;
        width: min(230px, 100%);
        font-size: 14px;
    }
    .model-nav:has(:global(.side-btn)) {
        grid-template-columns: 28px 28px minmax(0,1fr) 28px 28px;
        width: min(298px, 100%);
        column-gap: 6px;
    }
    .model-nav:has(:global(.side-btn))::before { content: ''; }
    .model-nav span {
        display: block;
        font-size: 12px;
        line-height: 1;
        color: var(--color-text-muted);
        text-transform: uppercase;
    }
    .actions {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        row-gap: 4px;
        column-gap: 14px;
        min-height: 28px;
        margin-top: 4px;
        font-size: 13px;
        color: var(--color-text-muted);
    }
    .actions :global(.reset-btn) { margin-top: 0; font-size: 13px; }
</style>
