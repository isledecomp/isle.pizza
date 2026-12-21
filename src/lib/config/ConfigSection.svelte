<script>
    export let id;
    export let title;
    export let openSection;
    export let toggleSection;

    $: open = openSection === id;
</script>

<div class="config-section-card">
    <button type="button" class="config-card-header" aria-expanded={open} aria-controls="config-section-{id}" onclick={() => toggleSection(id)}>
        {title}
    </button>
    <div id="config-section-{id}" class="config-card-content" class:open inert={!open}>
        <slot />
    </div>
</div>
