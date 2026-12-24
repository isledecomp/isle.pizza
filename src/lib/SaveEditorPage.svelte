<script module>
    export const preloadImages = ['images/save.webp', 'images/callfail.webp', 'images/register.webp'];
</script>

<script>
    import { tick } from 'svelte';
    import ConfigSection from './config/ConfigSection.svelte';
    import BackButton from './BackButton.svelte';
    import MissionScoresEditor from './save-editor/MissionScoresEditor.svelte';
    import SkyColorEditor from './save-editor/SkyColorEditor.svelte';
    import LightPositionEditor from './save-editor/LightPositionEditor.svelte';
    import VehicleEditor from './save-editor/VehicleEditor.svelte';
    import ActorEditor from './save-editor/ActorEditor.svelte';
    import PlantEditor from './save-editor/PlantEditor.svelte';
    import BuildingEditor from './save-editor/BuildingEditor.svelte';
    import PlayerEditor from './save-editor/PlayerEditor.svelte';
    import CharacterPortrait from './save-editor/CharacterPortrait.svelte';
    import PreviewPanel from './save-editor/PreviewPanel.svelte';
    import Modal from './Modal.svelte';
    import { saveEditorState, currentPage, opfsDisabled, savesVersion } from '../stores.js';
    import { getOpfsRoot } from '../core/opfs.js';
    import { authSession } from '../core/auth.js';
    import { showToast } from '../core/toast.js';
    import {
        clearPlayersCache, deleteSaveSlot, listSaveSlots, loadSaveSlot, updateSaveSlot, updatePlayerName
    } from '../core/savegame/index.js';
    import { ActorNames } from '../core/savegame/constants.js';
    import { launchGame } from '../core/emscripten.js';

    const tabs = ['Player', 'Scores', 'Island', 'Vehicles', 'Actors', 'Plants', 'Buildings'];
    let activeTab = 'Player';
    let islandSection = 'skycolor';
    function toggleIsland(id) {
        islandSection = islandSection === id ? null : id;
    }

    let actorIndex = 0;
    let plantIndex = 0;
    let buildingIndex = 0;
    let globalIndex = 0;
    let slots = [];
    let selectedSlot = null;
    let choosing = false;
    let loading = true;
    let loadError = '';
    let saveError = '';
    let saving = false;
    let deleting = false;
    let deleteError = '';
    const pendingChanges = [];
    let loadId = 0;
    let editor;
    let refreshFocus;
    let reloadPending = false;

    $: currentSlot = slots.find(s => s.slotNumber === selectedSlot);
    $: existingSlots = slots.filter(s => s.exists && s.playerName);
    // A completed read includes all ten slots, even when they're empty.
    $: opening = loading && !slots.length && !loadError && !$opfsDisabled;
    $: refreshing = !$opfsDisabled && ((loading && !opening) || reloadPending);
    $: saveEditorState.set({ slots, selectedSlot, loading, error: loadError || saveError || null });

    // Keep the current tab and model when refreshing the selected save.
    $: if ($currentPage === 'save-editor' && !$opfsDisabled) {
        $savesVersion;
        loadSlots();
    }

    function sameSave(a, b) {
        if (!a?.buffer || !b?.buffer || a.playerName !== b.playerName ||
            a.buffer.byteLength !== b.buffer.byteLength) return false;
        const bytes = new Uint8Array(b.buffer);
        return new Uint8Array(a.buffer).every((byte, i) => byte === bytes[i]);
    }

    async function loadSlots() {
        // While inert, the editor can't accept edits and loses keyboard focus.
        if (editor?.contains(document.activeElement)) refreshFocus = document.activeElement;
        if (saving) {
            reloadPending = true;
            return;
        }
        const id = ++loadId;
        loading = true;
        try {
            const root = await getOpfsRoot();
            if (id !== loadId) return;
            if (!root) {
                opfsDisabled.set(true);
                return;
            }
            clearPlayersCache();
            const fresh = await listSaveSlots();
            if (id !== loadId) return;
            loadError = '';
            const refreshed = fresh[selectedSlot];
            if (currentSlot && !sameSave(currentSlot, refreshed)) {
                // A background sync can update a player in place. If a different
                // player took the slot, make sure the next edit goes to the right one.
                if (!refreshed?.playerName || refreshed.header.playerId !== currentSlot.header.playerId ||
                    refreshed.playerName !== currentSlot.playerName) {
                    selectedSlot = null;
                    deleting = false;
                }
                saveError ||= 'Your saves changed elsewhere. We loaded the latest copies.';
            }
            showSlots(fresh);
        } catch (error) {
            if (id !== loadId) return;
            console.error('Failed to read saves', error);
            loadError = 'Couldn’t open your saves in this browser.';
        } finally {
            if (id === loadId) {
                loading = false;
                await tick();
                if (id === loadId && refreshFocus) {
                    if ($currentPage === 'save-editor' && document.activeElement === document.body) {
                        const target = refreshFocus.isConnected ? refreshFocus :
                            editor.querySelector('.save-slot-card, .editor-tab[aria-pressed="true"], .empty button');
                        target?.focus({ preventScroll: true });
                    }
                    refreshFocus = null;
                }
            }
        }
    }

    function showSlots(fresh) {
        slots = fresh;
        const available = slots.filter(s => s.exists && s.playerName);
        if (available.length === 1) {
            selectedSlot = available[0].slotNumber;
            choosing = false;
        }
    }

    async function selectSlot(slotNumber) {
        selectedSlot = slotNumber;
        choosing = false;
        saveError = '';
        await tick();
        editor.querySelector('.editor-tab[aria-pressed="true"]')?.focus();
    }

    async function chooseSave() {
        choosing = true;
        await tick();
        editor.querySelector('.save-slot-card[aria-current="true"]')?.focus();
    }

    async function writeChange(index, updates) {
        if (updates.playerName === undefined) return updateSaveSlot(index, updates);
        // Names live in the shared Players.gsi directory.
        if (!await updatePlayerName(index, updates.playerName)) return null;
        return loadSaveSlot(index);
    }

    async function change(updates) {
        if (!currentSlot || loading || reloadPending || choosing) return;
        const slotNumber = currentSlot.slotNumber;
        const last = pendingChanges.at(-1);
        // Each typed name contains the earlier letters. Replace only the last
        // waiting rename, keeping intervening edits and the active write intact.
        if (updates.playerName !== undefined && last?.slotNumber === slotNumber &&
            last.updates.playerName !== undefined) {
            last.updates = updates;
            return;
        }
        pendingChanges.push({ slotNumber, updates });
        if (saving) return;

        saving = true;
        saveError = '';
        try {
            while (pendingChanges.length) {
                const { slotNumber: index, updates: next } = pendingChanges.shift();
                // Recheck the target against the last completed write. A save
                // can change in another tab while an edit waits its turn.
                clearPlayersCache();
                const stored = await loadSaveSlot(index);
                if (selectedSlot !== index || !sameSave(slots[index], stored)) {
                    reloadPending = true;
                    saveError = 'This save changed elsewhere. Please check it and try again.';
                    break;
                }
                // Cyclic controls capture the tapped target, then advance from
                // the value saved by the previous edit when their turn arrives.
                const patch = typeof next === 'function' ? next(stored) : next;
                const updated = await writeChange(index, patch);
                if (!updated) throw new Error('Save was not written');
                slots = slots.map(slot => slot.slotNumber === index ? updated : slot);
            }
        } catch (error) {
            console.error('Save edit failed', error);
            saveError = 'We couldn’t save that change. Please try again.';
            reloadPending = true;
        } finally {
            pendingChanges.length = 0;
            saving = false;
            if (reloadPending) {
                reloadPending = false;
                loadSlots();
            }
        }
    }

    function cancelDelete() {
        deleting = false;
        deleteError = '';
    }

    async function deleteSave() {
        const slot = currentSlot;
        saving = true;
        saveError = '';
        deleteError = '';
        try {
            clearPlayersCache();
            if (sameSave(slot, await loadSaveSlot(slot.slotNumber))) {
                if (!await deleteSaveSlot(slot)) throw new Error('Save was not deleted');
                const fresh = await listSaveSlots();
                selectedSlot = null;
                showSlots(fresh);
                showToast(slot.playerName + ' deleted');
            } else {
                reloadPending = true;
                saveError = 'This save changed elsewhere. Please check it and try again.';
            }
            deleting = false;
            await tick();
            editor.querySelector('.save-slot-card, .editor-tab[aria-pressed="true"], .empty button')?.focus();
        } catch (error) {
            console.error('Save deletion failed', error);
            deleteError = 'We couldn’t delete this save. Please try again.';
        } finally {
            saving = false;
            if (reloadPending) {
                reloadPending = false;
                loadSlots();
            }
        }
    }
</script>

<div id="save-editor" class="page-content">
    <BackButton />
    <div class="page-inner-content config-layout editor-shell" bind:this={editor} role="region" aria-label="Save Editor"
        aria-busy={opening || refreshing}>
        <div class="config-art-panel">
            <img src="images/save.webp" width="200" height="536" alt="" />
        </div>
        <div class="config-main" class:opening inert={refreshing}>
            {#if saveError}
                <div class="notice" role="alert">{saveError}</div>
            {/if}

            {#if opening}
                <p role="status">Opening saves…</p>
            {/if}
            {#if $opfsDisabled || loadError || !existingSlots.length}
                <div class="empty" inert={opening}>
                    <img src="images/callfail.webp" width="136" height="152" alt="" />
                    {#if $opfsDisabled}
                        <h2>Browser storage is unavailable</h2>
                        <p>Use a regular browser window with site storage enabled to open your saves.</p>
                    {:else if loadError || slots.some(s => s.exists)}
                        <h2>{loadError || 'Your saves couldn’t be read.'}</h2>
                        <button class="preset-btn" onclick={loadSlots}>Try again</button>
                    {:else}
                        <h2>No save files found</h2>
                        <p>Register a player in LEGO Island and your save will appear here.</p>
                        <button class="preset-btn" onclick={() => launchGame()}>Play LEGO Island</button>
                    {/if}
                </div>
            {:else if !currentSlot || choosing}
                <div class="picker">
                    <img class="register" src="images/register.webp" width="170" height="161" alt="" />
                    <h2>Select a save file</h2>
                    <div class="save-grid">
                        {#each existingSlots as slot}
                            <button type="button" class="save-slot-card"
                                title="{ActorNames[slot.header.actorId]} · Act {slot.header.currentAct + 1}"
                                aria-current={selectedSlot === slot.slotNumber ? 'true' : undefined}
                                onclick={() => selectSlot(slot.slotNumber)}>
                                <CharacterPortrait small id={slot.header.actorId} />
                                {slot.playerName}
                            </button>
                        {/each}
                    </div>
                </div>
            {:else}
                <div class="save-bar">
                    <CharacterPortrait small id={currentSlot.header.actorId} />
                    <div class="save-info">
                        <strong>{currentSlot.playerName}</strong>
                        <span>Autosave on</span>
                    </div>
                    {#if existingSlots.length > 1}
                        <button class="preset-btn" disabled={saving} onclick={chooseSave}>Switch save</button>
                    {/if}
                </div>
                <div class="config-tab-buttons" role="group" aria-label="Save sections">
                    {#each tabs as tab}
                        <button class="config-tab-btn editor-tab" class:active={activeTab === tab}
                            aria-pressed={activeTab === tab} onclick={() => activeTab = tab}>{tab}</button>
                    {/each}
                </div>

                <div class:hidden={activeTab !== 'Player'}>
                    <PlayerEditor slot={currentSlot} {saving} onUpdate={change} onDelete={() => deleting = true} />
                </div>
                <div class:hidden={activeTab !== 'Island'}>
                    <ConfigSection id="skycolor" title="Sky Color" openSection={islandSection} toggleSection={toggleIsland}>
                        <div><SkyColorEditor slot={currentSlot} onUpdate={change} /></div>
                    </ConfigSection>
                    <ConfigSection id="lightposition" title="Light Position" openSection={islandSection} toggleSection={toggleIsland}>
                        <div><LightPositionEditor slot={currentSlot} onUpdate={change} /></div>
                    </ConfigSection>
                </div>
                {#if $currentPage === 'save-editor'}
                    <PreviewPanel active={activeTab === 'Scores'} let:onReady>
                        <div><MissionScoresEditor {onReady} slot={currentSlot} onUpdate={change} /></div>
                    </PreviewPanel>
                    <PreviewPanel active={activeTab === 'Vehicles'} let:onReady>
                        <div><VehicleEditor {onReady} bind:globalIndex slot={currentSlot} onUpdate={change} /></div>
                    </PreviewPanel>
                    <PreviewPanel active={activeTab === 'Actors'} let:onReady>
                        <div><ActorEditor {onReady} bind:actorIndex slot={currentSlot} onUpdate={change} /></div>
                    </PreviewPanel>
                    <PreviewPanel active={activeTab === 'Plants'} let:onReady>
                        <div><PlantEditor {onReady} bind:plantIndex slot={currentSlot} onUpdate={change} /></div>
                    </PreviewPanel>
                    <PreviewPanel active={activeTab === 'Buildings'} let:onReady>
                        <div><BuildingEditor {onReady} bind:buildingIndex slot={currentSlot} onUpdate={change} /></div>
                    </PreviewPanel>
                {/if}
            {/if}
        </div>
    </div>
</div>

{#if deleting && currentSlot}
    <Modal title="Delete save" busy={saving} onClose={cancelDelete}>
        <div class="confirm">
            <CharacterPortrait small id={currentSlot.header.actorId} />
            <h2>Delete {currentSlot.playerName}?</h2>
            <p>The save and its high scores will be deleted{$authSession ? ' here and on your other devices' : ''}. You can’t undo this.</p>
        </div>
        <button class="modal-action danger" disabled={saving || refreshing} onclick={deleteSave}>{saving ? 'Deleting…' : 'Delete save'}</button>
        <button class="modal-action" disabled={saving} onclick={cancelDelete}>Cancel</button>
        {#if deleteError}<p role="alert">{deleteError}</p>{/if}
    </Modal>
{/if}

<style>
    /* Reserve the empty page's exact height on first open, even on narrow screens. */
    .opening { position: relative; }
    .opening .empty { visibility: hidden; }
    .opening [role="status"] {
        position: absolute;
        animation: wait-for-saves 150ms step-end;
    }
    @keyframes wait-for-saves { from { visibility: hidden; } }
    .notice { margin-bottom: 8px; font-size: 14px; line-height: 1.4; color: #ffaca5; }
    .empty, .picker {
        margin: auto;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 14px;
        padding: 12px 0;
        max-width: 100%;
    }
    .empty img, .register { width: 100px; height: auto; border-radius: 8px; }
    h2 { margin: 0; font-size: 1.1em; }
    .empty p {
        font-size: 0.9em;
        text-align: center;
        max-width: 265px;
        margin: 0;
        line-height: 1.5;
    }
    .picker:has(.save-slot-card:nth-child(10)) .register { width: 55px; }
    .confirm { display: grid; justify-items: center; text-align: center; }
    .confirm h2 { margin-top: 12px; }
    .confirm p { margin: 0 0 16px; text-wrap: balance; }
    .picker { width: 100%; }
    .save-grid {
        display: flex;
        justify-content: center;
        flex-wrap: wrap;
        gap: 8px;
        width: 100%;
        max-width: 271px;
    }
    .save-slot-card {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 6px 0;
        width: calc((100% - 16px) / 3);
        align-items: center;
        color: var(--color-text-light);
        font: bold 12px/14px Arial, sans-serif;
        border: 2px solid var(--color-border-medium);
        background: var(--gradient-panel);
        border-radius: 6px;
        cursor: pointer;
    }
    .save-slot-card:hover { border-color: var(--color-border-light); background: var(--gradient-hover); }
    .save-slot-card[aria-current] { border-color: var(--color-primary); }
    .save-bar {
        display: flex;
        min-height: 37px;
        align-items: center;
        gap: 10px;
        margin-bottom: 12px;
    }
    .save-info { flex: 1; display: grid; gap: 2px; font-size: 14px; text-align: left; }
    .save-info span { font-size: 12px; color: var(--color-text-muted); }
    .save-bar .preset-btn {
        position: relative;
        flex: none;
        min-width: 44px;
        padding: 7px 10px;
        font-size: 13px;
    }
    /* Enlarge the Switch save touch target without pushing down the tabs. */
    .save-bar .preset-btn::after {
        content: '';
        position: absolute;
        left: -1px;
        right: -1px;
        top: 50%;
        height: 44px;
        transform: translateY(-50%);
    }
    .config-tab-buttons { gap: 0; }
    .editor-tab { flex: 1 1 auto; padding: 9px 5px; font-size: 13px; }
    @media (max-width: 768px) {
        .picker { padding: 5px 0; }
        .register { width: 75px; }
        .picker:has(.save-slot-card:nth-child(10)) .register { display: none; }
        .editor-tab { padding: 8px 10px; }
    }
    @media (max-width: 400px) {
        .save-bar { gap: 8px; }
        .save-bar .preset-btn { padding-inline: 8px; }
    }
    @media (max-width: 384px) {
        .save-bar { gap: 6px; }
        .save-bar .preset-btn { padding: 7px 5px; font-size: 12px; }
    }
    @media (max-width: 365px) {
        .save-info { font-size: 13px; }
        .editor-tab { padding: 8px 6px; }
        /* Use the panel's side padding to fit seven letters in each column. */
        .save-grid { width: calc(100% + 16px); column-gap: 4px; }
        .save-slot-card { width: calc((100% - 8px) / 3); }
    }
    @media (max-width: 340px) {
        .save-slot-card { font-size: 11px; }
    }
</style>
