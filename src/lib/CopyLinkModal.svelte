<script>
    import Modal from './Modal.svelte';

    export let url;
    export let onClose;
</script>

<Modal title="Copy link" {onClose}>
    <h2>Copy link</h2>
    <p>Here’s the link! Copy it and send it to a friend.</p>
    <input type="text" readonly value={url} aria-label="Link to share" onfocus={event => event.target.select()} />
    <button class="modal-action" onclick={onClose}>Done</button>
</Modal>

<style>
    input { box-sizing: border-box; width: 100%; margin-bottom: 14px; padding: 8px; font-size: 16px; }
</style>
