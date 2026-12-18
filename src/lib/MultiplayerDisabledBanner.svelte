<script>
    import { multiplayerDisabled } from '../stores.js';
</script>

{#if $multiplayerDisabled}
    <blockquote class="error-box">
        <p>Multiplayer support is not enabled on this server. This feature is unavailable.</p>
    </blockquote>
{/if}

<style>
.error-box {
    padding: 15px 20px;
    margin-bottom: 25px;
    border-left: 3px solid #ff0011;
    background-color: var(--color-bg-card);
    border-radius: 0 8px 8px 0;
}

.error-box p {
    font-style: italic;
    color: #e0e0e0;
    margin: 0;
    font-size: 1em;
}
</style>
