<script>
    export let retry;
    export let checking;
</script>

<div class="error-box" role="status">
    <span>We can’t reach the island right now. Give it another try in a moment.</span>
    <button class="preset-btn" onclick={retry} disabled={checking}>{checking ? 'Checking…' : 'Retry'}</button>
</div>

<style>
    .error-box {
        display: flex;
        align-items: center;
        gap: 12px;
        justify-content: space-between;
        background: var(--color-bg-card);
        color: var(--color-text-light);
        font-size: 0.875rem;
        border-left: 3px solid #ff7d72;
        padding: 10px;
        margin-bottom: 10px;
        border-radius: 0 8px 8px 0;
    }
    button { flex: none; }
</style>
