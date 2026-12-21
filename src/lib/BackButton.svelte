<script>
    import { canGoBack } from '../stores.js';
</script>

<nav class="page-navigation" aria-label="Page navigation">
    {#if $canGoBack}
        <button class="page-back-button" onclick={() => history.back()}>← Back</button>
    {:else}
        <a class="page-back-button" href="/">← Home</a>
    {/if}
</nav>

<style>
    .page-navigation {
        align-self: center;
        width: min(100%, 700px);
        display: flex;
        align-items: center;
        min-height: 40px;
        margin: -20px 0 14px;
    }
    .page-navigation .page-back-button {
        display: inline-flex;
        align-items: center;
        min-height: 40px;
        border: 0;
        background: none;
        padding: 0 2px;
        margin: 0;
        font-size: 17px;
    }
</style>
