<script>
    export let id = '';
    export let href = undefined;
    export let offSrc;
    export let onSrc;
    export let alt;
    export let width = undefined;
    export let height = undefined;
    export let onclick = () => {};
    let activeReady = false;
</script>

{#snippet artwork()}
    <img src={offSrc} {alt} {width} {height} />
    <img class="active-art" class:ready={activeReady} src={onSrc} alt="" {width} {height}
        decoding="sync" onload={() => activeReady = true} />
{/snippet}

{#if href}
    <a class="control-img" {id} {href} style:width={width ? width + 'px' : null}>
        {@render artwork()}
    </a>
{:else}
    <button class="control-img" {id} type="button" {onclick} style:width={width ? width + 'px' : null}>
        {@render artwork()}
    </button>
{/if}

<style>
    .control-img { position: relative; border: 0; background: none; padding: 0; }
    /* Keep the same tap target while the artwork changes on press. */
    img { display: block; width: 100%; height: auto; pointer-events: none; }
    /* The idle Configure image is 4px shorter than its hover image.
       Fit both to one frame and match the lettering to Run Game. */
    #configure-btn img { height: 100%; translate: 0 -1.2%; }
    .active-art { position: absolute; inset: 0; opacity: 0; }
    .control-img:is(:active,:focus-visible):has(.ready) img:first-child { opacity: 0; }
    .control-img:is(:active,:focus-visible) .ready { opacity: 1; }
    @media (hover: hover) {
        .control-img:hover:has(.ready) img:first-child { opacity: 0; }
        .control-img:hover .ready { opacity: 1; }
    }
</style>
