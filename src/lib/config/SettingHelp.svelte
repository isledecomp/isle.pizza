<script>
    export let id;
    export let label;
    export let text;
</script>

<button type="button" class="tooltip-trigger" aria-label="About {label}" aria-describedby="{id}-help">
    ?<span class="tooltip-content" id="{id}-help">{text}</span>
</button>
