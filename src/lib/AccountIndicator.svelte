<script module>
    // 96px crops of the page artwork. The first tap must work even before
    // the full-size images have downloaded.
    import multiplayer from './icons/more/multi.webp?inline';
    import editor from './icons/more/save.webp?inline';
    import memories from './icons/more/nick.webp?inline';
    import latest from './icons/read-me/register.webp?inline';

    const links = [
        ['multiplayer', 'Multiplayer', 'Join an island or invite friends', multiplayer],
        ['save-editor', 'Save Editor', 'Edit players and saved games', editor],
        ['latest-memories', 'Latest Memories', 'Watch scenes from other players', latest],
        ['memories', "Nick Brick's Memories", 'Browse your own collection', memories]
    ];
    export const preloadImages = links.map(link => link[3]);
</script>

<script>
    import { authSession, signOut } from '../core/auth.js';
    import { retryMemorySync } from '../core/memories.js';
    import { retryCloudSync } from '../core/cloud-sync.js';
    import { syncStatus } from '../core/sync-status.js';
    import { API_URL } from '../core/config.js';
    import { showToast } from '../core/toast.js';
    import { currentPage, memoryCompletions, opfsDisabled, soundEnabled } from '../stores.js';
    import { toggleInstallAudio } from '../core/audio.js';
    import { pageUrl } from '../core/navigation.js';
    import SignInModal from './SignInModal.svelte';
    import Modal from './Modal.svelte';

    export let prepareEditor;

    let menu, dialog, navigation, moreButton, accountButton;
    let confirmation = '';
    let busy = false;
    let error = '';
    let loadedImage = '';

    $: guest = $authSession?.user?.isAnonymous;
    $: name = guest ? 'Guest' : $authSession?.user?.name || 'Player';
    $: image = $authSession?.user?.image;
    $: channels = Object.values($syncStatus);
    $: time = Math.max(0, ...channels.filter(c => c.state === 'done').map(c => c.time));
    $: syncing = channels.some(c => c.state === 'busy');
    $: failed = channels.some(c => c.state === 'failed');
    $: pending = failed || syncing || channels.some(c => c.state === 'pending') ||
        $memoryCompletions?.some(c => !c.synced);
    $: status = failed ? 'Sync failed' : syncing ? 'Syncing…' : pending ? 'Waiting to sync' :
        time ? 'Synced at ' + new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Checking sync…';
    $: $currentPage, menu = null;
    // A slow session check should never dismiss the navigation menu.
    $: if (!$authSession && menu === 'account') menu = null;

    function outside(e) {
        if (!navigation?.contains(e.target)) menu = null;
    }

    function closeMenu(e) {
        if (menu && e.key === 'Escape') {
            (menu === 'nav' ? moreButton : accountButton).focus();
            menu = null;
        }
    }

    function openDialog(which) {
        confirmation = '';
        error = '';
        menu = null;
        accountButton.focus();
        dialog = which;
    }

    function retry() {
        retryCloudSync();
        retryMemorySync();
    }

    async function confirmAction() {
        if (busy || (dialog === 'delete' && confirmation !== 'DELETE')) return;
        busy = true;
        error = '';
        try {
            if (dialog === 'delete') {
                const res = await fetch(`${API_URL}/api/account`, { method: 'DELETE', credentials: 'include' });
                if (!res.ok) throw new Error();
                // Deletion already removes the session on the server.
                authSession.set(null);
                showToast('Account deleted');
            } else {
                await signOut();
            }
            dialog = null;
        } catch {
            error = 'Couldn’t ' + (dialog === 'delete' ? 'delete your account' : 'sign out') + '. Check your connection and try again.';
        } finally {
            busy = false;
        }
    }
</script>

<svelte:window onpointerdown={outside} onfocusin={outside} onkeydown={closeMenu} />

<nav class="nav-bar" aria-label="More options" bind:this={navigation}>
    {#if $currentPage !== 'main' && $soundEnabled}
        <button class="pill avatar" aria-label="Pause menu music" title="Pause menu music" onclick={toggleInstallAudio}>♫</button>
    {/if}
    <button class="pill" bind:this={moreButton} aria-expanded={menu === 'nav'}
        onclick={() => menu = menu === 'nav' ? null : 'nav'}>
        More
        <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
    </button>
    <div class="dropdown" hidden={menu !== 'nav'}>
        {#each links as [route, title, description, icon]}
            <a href={pageUrl(route)} aria-current={$currentPage === route ? 'page' : undefined}
                onpointerenter={route === 'save-editor' ? prepareEditor : undefined}
                onfocus={route === 'save-editor' ? prepareEditor : undefined} onclick={() => menu = null}>
                <img src={icon} width="40" height="40" decoding="sync" alt="" />
                <span><strong>{title}</strong><small>{description}</small></span>
            </a>
        {/each}
        {#if $currentPage !== 'main'}
            <button class="menu-audio" aria-pressed={$soundEnabled} onclick={toggleInstallAudio}>
                {$soundEnabled ? 'Pause' : 'Play'} menu music
            </button>
        {/if}
    </div>
    <button class="pill avatar" bind:this={accountButton} disabled={$authSession === undefined}
        aria-expanded={$authSession ? menu === 'account' : undefined}
        title={$authSession ? name : 'Sign in'} aria-label={$authSession ? name + (failed ? ', sync failed' : '') : 'Sign in'}
        onclick={() => $authSession ? menu = menu === 'account' ? null : 'account' : openDialog('signin')}>
        {#if image}
            <img src={image} alt="" crossorigin="anonymous" hidden={loadedImage !== image}
                onload={() => loadedImage = image} onerror={() => loadedImage = ''} />
        {/if}
        {#if !image || loadedImage !== image}
            <svg width="24" height="24" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
                <circle cx="16" cy="11" r="6"/>
                <path d="M5 28a11 10 0 0 1 22 0"/>
            </svg>
        {/if}
        {#if failed}<i></i>{/if}
    </button>
    {#if menu === 'account'}
        <div class="dropdown account">
            <div class="summary">
                <strong>{name}</strong>
                <small role="status" class:warning={failed}>{status}</small>
                {#if $opfsDisabled}<small>Browser storage unavailable for saves and settings.</small>{/if}
                {#if guest}<small>Link Discord to access this account on another device.</small>{/if}
            </div>
            {#if pending}<button onclick={retry} disabled={syncing}>{syncing ? 'Syncing…' : 'Sync now'}</button>{/if}
            {#if guest}<button onclick={() => openDialog('link')}>Link with Discord</button>{/if}
            <button onclick={() => openDialog('signout')}>Sign out</button>
            <button class="warning" onclick={() => openDialog('delete')}>Delete account</button>
        </div>
    {/if}
</nav>

<SignInModal open={dialog === 'signin' || dialog === 'link'} linking={dialog === 'link'} onClose={() => dialog = null} />

{#if dialog === 'delete' || dialog === 'signout'}
    <Modal title={dialog === 'delete' ? 'Delete account' : 'Sign out'} {busy} onClose={() => dialog = null}>
        {#if dialog === 'delete'}
            <h2>Delete account?</h2>
            <p>Your account, cloud saves, settings and memories will be permanently deleted. Crash reports will be anonymized. You can’t undo this.</p>
            <label>Type <strong>DELETE</strong> to confirm
                <input type="text" bind:value={confirmation} autocomplete="off" />
            </label>
            <button class="modal-action danger" disabled={busy || confirmation !== 'DELETE'} onclick={confirmAction}>
                {busy ? 'Deleting…' : 'Delete my account'}
            </button>
        {:else}
            <h2>{pending ? 'Sync before signing out?' : 'Sign out?'}</h2>
            {#if pending}
                <p>Uploads will stop. Signing out clears memories from this browser, including any that haven’t synced.</p>
                <p role="status">{status}</p>
                <button class="modal-action primary" onclick={retry} disabled={busy || syncing}>{syncing ? 'Syncing…' : 'Sync now'}</button>
            {:else}
                <p>Signing out clears memories from this browser. Game saves and settings stay on this device.</p>
            {/if}
            {#if guest}
                <p>You won’t be able to sign back into this guest account. Link Discord first to keep access.</p>
                <button class="modal-action" disabled={busy || pending} onclick={() => openDialog('link')}>Link with Discord</button>
            {/if}
            <button class="modal-action" disabled={busy} onclick={confirmAction}>{busy ? 'Signing out…' : pending || guest ? 'Sign out anyway' : 'Sign out'}</button>
        {/if}
        <button class="modal-action" disabled={busy} onclick={() => dialog = null}>Cancel</button>
        {#if error}<p role="alert">{error}</p>{/if}
    </Modal>
{/if}

<style>
    .nav-bar { position: absolute; top: 12px; right: 14px; z-index: 100; display: flex; gap: 8px; }
    button, a { cursor: pointer; color: #eee; font: 14px Arial, sans-serif; }
    button:disabled { cursor: default; opacity: .65; }
    .pill { position: relative; color: #bbb; background: #111; border: 1px solid #383838; display: flex; gap: 7px; align-items: center; justify-content: center; padding: 0 12px; height: 36px; border-radius: 22px; font-size: 13px; font-weight: bold; }
    .pill::after { position: absolute; content: ''; inset: -4px; }
    .pill:hover, .pill[aria-expanded=true] { background: #242424; color: white; border-color: #666; }
    .avatar { width: 36px; padding: 0; font-size: 22px; }
    @media (max-width: 355px) {
        .nav-bar { right: 10px; gap: 5px; }
        .pill:not(.avatar) { padding: 0 9px; }
    }
    .avatar img { width: 100%; border-radius: 50%; }
    i { width: 9px; height: 9px; border-radius: 50%; background: #ff9a74; position: absolute; top: 0; right: 0; }
    .dropdown { position: absolute; right: 0; top: 44px; background: #191919; color: #eee; border-radius: 12px; padding: 6px; width: min(300px, calc(100vw - 28px)); max-height: calc(100dvh - 68px); overflow-y: auto; overscroll-behavior: contain; box-sizing: border-box; border: 1px solid #414141; box-shadow: 0 10px 40px #000b; }
    .dropdown a, .dropdown button, .summary { background: none; border: none; display: flex; gap: 12px; align-items: center; padding: 12px 10px; text-align: left; border-radius: 7px; text-decoration: none; }
    .dropdown a[aria-current], .dropdown a:hover, .dropdown button:hover { background: #303030; color: var(--color-primary); }
    .dropdown .menu-audio { color: #bbb; font-size: 13px; justify-content: center; }
    .dropdown img { flex: none; border-radius: 50%; }
    strong { font-size: 15px; overflow-wrap: anywhere; }
    small { display: block; font-size: 13px; color: #bbb; line-height: 1.35; margin-top: 4px; }
    .account { width: min(244px, calc(100vw - 28px)); }
    .dropdown button { width: 100%; min-height: 44px; }
    .summary { display: block; border-bottom: 1px solid #404040; border-radius: 0; margin-bottom: 5px; }
    .warning { color: #ffa7a7; }
    .modal-action.danger { background: #ad3232; border-color: #dd5454; color: #fff; }
    label { display: block; }
    input { box-sizing: border-box; width: 100%; margin: 8px 0 16px; padding: 10px; font-size: 16px; border: 1px solid #555; background: #111; color: #fff; border-radius: 7px; }
</style>
