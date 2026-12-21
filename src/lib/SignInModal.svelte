<script>
    import { signInWithDiscord, signInAnonymously } from '../core/auth.js';
    import DiscordIcon from './icons/DiscordIcon.svelte';
    import Modal from './Modal.svelte';

    export let open = false;
    export let linking = false;
    export let onClose = () => {};
    let pending = '';
    let error = '';
    $: if (!open) error = '';

    async function signIn(method) {
        if (pending) return;
        pending = method;
        error = '';
        try {
            if (method === 'Discord') await signInWithDiscord();
            else await signInAnonymously();
            onClose();
        } catch {
            error = 'Couldn’t sign in. Check your connection and try again.';
        } finally {
            pending = '';
        }
    }
</script>

{#if open}
    <Modal title={linking ? 'Link your guest account' : 'Sign in'} {onClose} busy={!!pending}>
        <img src="images/register.webp" alt="" />
        <h2>{linking ? 'Link your guest account' : 'Sign in to LEGO Island'}</h2>
        <p>Use Discord to sync saves, settings and memories across browsers and devices.</p>
        <button class="modal-action discord" disabled={!!pending} onclick={() => signIn('Discord')}>
            <DiscordIcon fill="#fff" size={19} />
            {pending === 'Discord' ? 'Connecting…' : linking ? 'Link with Discord' : 'Continue with Discord'}
        </button>
        {#if !linking}
            <p>Guest access stays in this browser. Link Discord before signing out or switching devices.</p>
            <button class="modal-action" disabled={!!pending} onclick={() => signIn('Guest')}>
                {pending === 'Guest' ? 'Connecting…' : 'Continue as guest'}
            </button>
        {/if}
        {#if error}<p role="alert">{error}</p>{/if}
    </Modal>
{/if}

<style>
    img { display: block; width: 72px; height: 72px; object-fit: cover; border-radius: 50%; margin: 0 auto 14px; }
    p { margin: 14px 0 10px; text-align: center; }
    .modal-action.discord { background: #4b53d4; color: white; border-color: transparent; }
    @media (max-height: 490px) { img { display: none; } }
</style>
