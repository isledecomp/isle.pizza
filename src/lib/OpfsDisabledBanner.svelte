<script>
    import { opfsDisabled } from '../stores.js';
</script>

{#if $opfsDisabled}
    <blockquote class="error-box">
        <p>This browser can’t store game files. Open a regular window with site storage enabled
            to use this feature.</p>
    </blockquote>
{/if}

<style>
.error-box {
    padding: 15px 20px;
    margin: 0 0 16px;
    box-sizing: border-box;
    max-width: 700px;
    border-left: 3px solid #ff0011;
    background-color: var(--color-bg-card);
    border-radius: 0 8px 8px 0;
}

.error-box p {
    font-style: italic;
    color: #e0e0e0;
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
}
</style>
