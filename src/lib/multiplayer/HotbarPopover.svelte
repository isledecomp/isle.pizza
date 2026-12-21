<script>
    import { fade } from 'svelte/transition';
    import { autoUpdate, computePosition, offset, shift, size } from '@floating-ui/dom';

    export let open = false;
    export let triggerEl = null;
    export let onClose;
    export let align = 'center';

    function position(panel) {
        const middleware = [
            offset(10),
            shift({ padding: 8 }),
            size({ padding: 8, apply({ availableHeight }) {
                panel.style.maxHeight = `${Math.max(0, availableHeight)}px`;
            } })
        ];
        const stop = autoUpdate(triggerEl, panel, async () => {
            const { x, y } = await computePosition(triggerEl, panel, {
                placement: align === 'center' ? 'top' : `top-${align}`,
                middleware
            });
            Object.assign(panel.style, { top: `${y}px`, left: `${x}px`, visibility: 'visible' });
        });
        return { destroy: stop };
    }

    function handleKeydown(e) {
        if (open && e.key === 'Escape') {
            onClose();
        }
    }

    function handleOutside(e) {
        if (e.type === 'focusin' && e.target.id === 'canvas') return;
        if (e.type === 'click' && (e.button !== 0 || e.buttons & 2)) return;
        if (open && triggerEl && !triggerEl.contains(e.target)) onClose();
    }
</script>

<svelte:window onkeydown={handleKeydown} onclickcapture={handleOutside} onfocusin={handleOutside} />

{#if open && triggerEl}
    <div class="popover" use:position out:fade={{ duration: 120 }}>
        <slot />
    </div>
{/if}

<style>
    .popover {
        position: absolute;
        top: 0;
        visibility: hidden;
        box-sizing: border-box;
        width: max-content;
        max-width: calc(100vw - 16px);
        overflow: auto;
        overscroll-behavior: contain;
        touch-action: pan-y;
        background: rgba(24, 24, 24, 0.95);
        border: 1px solid var(--color-border-medium);
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        padding: 8px;
        z-index: 1003;
        animation: popover-in 0.15s ease-out;
    }

    @keyframes popover-in {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: translateY(0); }
    }
</style>
