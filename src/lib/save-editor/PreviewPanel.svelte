<script module>
    // Each editor owns its canvas. Release the context only when that canvas
    // goes away, never when hiding a tab or changing the displayed model.
    export function disposePreview(renderer) {
        if (!renderer) return;
        renderer.dispose();
        renderer.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
</script>

<script>
    export let active;

    let renderer;
    function onReady(preview) {
        // Keep the first render inside the editor's initialization error handler.
        preview.start();
        renderer = preview;
    }

    $: if (renderer && active !== renderer.animating) {
        if (active) renderer.start();
        else renderer.stop();
    }
</script>

<!-- Keep loaded models and their cameras. Failed loads retry on the next visit. -->
{#if active || renderer}
    <div class:hidden={!active}>
        <slot {onReady} />
    </div>
{/if}
