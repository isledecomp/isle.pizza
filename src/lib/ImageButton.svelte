<script>
    export let id = '';
    export let href = undefined;
    export let offSrc;
    export let onSrc;
    export let alt;
    export let width = undefined;
    export let height = undefined;
    export let onclick = () => {};

    let hovered = false;
</script>

{#if href}
    <a
        class="control-img control-link"
        {id}
        {href}
        style:width={width ? `${width}px` : null}
        onmouseenter={() => hovered = true}
        onmouseleave={() => hovered = false}
    >
        <img src={hovered ? onSrc : offSrc} {alt} {width} {height} />
    </a>
{:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
    <img
        class="control-img"
        {id}
        {width}
        {height}
        src={hovered ? onSrc : offSrc}
        {alt}
        tabindex="0"
        onmouseenter={() => hovered = true}
        onmouseleave={() => hovered = false}
        {onclick}
        onkeydown={(e) => e.key === 'Enter' && onclick()}
    />
{/if}
