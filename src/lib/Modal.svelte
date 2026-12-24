<script>
    import { onMount } from 'svelte';

    export let title;
    export let onClose;
    export let busy = false;
    let dialog;

    onMount(() => {
        const opener = document.activeElement;
        const element = dialog;
        element.showModal();
        // Keep the close button unselected until the user navigates to it.
        element.focus({ preventScroll: true });
        return () => {
            element.close();
            if (opener?.isConnected) opener.focus({ preventScroll: true });
        };
    });

    function dismiss(e) {
        if (e.target !== dialog || busy) return;
        const bounds = dialog.getBoundingClientRect();
        if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) {
            onClose();
        }
    }

    function cancel(e) {
        // Cancelling a nested file chooser also bubbles a cancel event.
        if (e.target !== dialog) return;
        e.preventDefault();
        if (!busy) onClose();
    }
</script>

<svelte:window onpopstate={() => { if (!busy) onClose(); }} />

<dialog bind:this={dialog} aria-label={title} onpointerdown={dismiss} oncancel={cancel}>
    <button class="dismiss" aria-label="Close" onclick={onClose} disabled={busy}>×</button>
    <slot />
</dialog>

<style>
    dialog {
        width: min(370px, calc(100vw - 28px));
        max-width: none;
        max-height: calc(100dvh - 24px);
        background: #191919;
        color: var(--color-text-light);
        border: 1px solid #454545;
        box-shadow: 0 8px 60px #000a;
        border-radius: 14px;
        padding: 26px 24px;
        box-sizing: border-box;
        overscroll-behavior: contain;
        font-size: 14px;
        line-height: 1.5;
    }
    dialog:focus { outline: none; }
    dialog::backdrop { background: #000b; backdrop-filter: blur(4px); }
    .dismiss {
        position: absolute;
        right: 3px;
        top: 3px;
        width: 42px;
        height: 42px;
        border-radius: 50%;
        background: none;
        color: #ccc;
        border: 0;
        cursor: pointer;
        font-size: 24px;
    }
    .dismiss:hover { color: var(--color-primary); }
    .dismiss:focus-visible { outline-offset: -4px; }
    dialog :global(h2) { font-size: 21px; margin: 0 16px 10px; line-height: 1.2; text-align: center; text-wrap: balance; }
    dialog :global(p) { color: #c4c4c4; }
    dialog :global(.modal-action) {
        box-sizing: border-box;
        display: flex;
        justify-content: center;
        align-items: center;
        min-height: 44px;
        gap: 8px;
        font-size: 14px;
        font-weight: bold;
        color: #eee;
        width: 100%;
        border-radius: 7px;
        border: 1px solid #505050;
        background: #262626;
        cursor: pointer;
        padding: 10px;
        text-decoration: none;
    }
    dialog :global(.primary) { background: var(--color-primary); border-color: transparent; color: #111; }
    dialog :global(.danger) { background: #ad3232; border-color: #dd5454; color: #fff; }
    dialog :global(.modal-action:disabled) { opacity: 0.55; cursor: default; }
    dialog :global(.modal-action:hover:not(:disabled)) { border-color: var(--color-primary); filter: brightness(1.12); }
    dialog :global(.modal-action + .modal-action) { margin-top: 10px; }
    dialog :global([role=alert]) { color: #ff9893; }
    :global(body:has(dialog[open])) { overflow: hidden; }
</style>
