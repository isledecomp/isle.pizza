<script>
    import ConfigSection from '../config/ConfigSection.svelte';
    import { characterIcons } from '../../core/character-icons.js';
    import { Actor, ActorNames } from '../../core/savegame/constants.js';

    export let slot;
    export let saving;
    export let onUpdate;

    const characters = [Actor.MAMA, Actor.PAPA, Actor.PEPPER, Actor.NICK, Actor.LAURA];
    const letters = [0, 1, 2, 3, 4, 5, 6];
    const fields = [];
    let draft = slot.playerName;
    let startedAtFirst = false;
    let openSection = 'player-name';
    function toggleSection(id) {
        openSection = openSection === id ? null : id;
    }

    // Keep typing responsive while a previous letter is being written.
    $: if (!saving) draft = slot.playerName;

    function focusLetter(event) {
        if (!fields.includes(event.relatedTarget)) startedAtFirst = false;
        event.currentTarget.select();
    }

    function writeName(next) {
        if (!next || next === draft) return;
        draft = next;
        onUpdate({ playerName: next });
    }

    function insert(index, text, paste = false) {
        if (!text || !/^[a-zA-Z]+$/.test(text)) return;
        const start = Math.min(index, draft.length);
        const end = Math.min(start + text.length, letters.length);
        // Overwrite a single cell, including the first. Continuing straight
        // into the second box or pasting replaces the old suffix.
        const replace = paste || text.length > 1 || (startedAtFirst && start === 1);
        const suffix = replace ? '' : draft.slice(end);
        writeName((draft.slice(0, start) + text.toUpperCase() + suffix).slice(0, letters.length));
        fields[Math.min(end, letters.length - 1)]?.focus();
        startedAtFirst = start === 0 && !replace;
    }

    function erase(index, backwards) {
        startedAtFirst = false;
        if (backwards && index >= draft.length) {
            index--;
            fields[index]?.focus();
        }
        writeName(draft.slice(0, index) + draft.slice(index + 1));
    }

    function keydown(index, event) {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            startedAtFirst = false;
            fields[index + (event.key === 'ArrowLeft' ? -1 : 1)]?.focus();
        } else if (event.key === 'Backspace' || event.key === 'Delete') {
            erase(index, event.key === 'Backspace');
        } else {
            return;
        }
        event.preventDefault();
    }

    function beforeInput(index, event) {
        // Enforce one letter per cell here. With maxlength=1, WebKit drops
        // the replacement letter before this event reaches a filled cell.
        event.preventDefault();
        // Touch keyboards can send beforeinput without a corresponding key.
        if (event.inputType === 'deleteContentBackward' || event.inputType === 'deleteContentForward') {
            erase(index, event.inputType === 'deleteContentBackward');
        } else {
            insert(index, event.data);
        }
    }
</script>

<ConfigSection id="player-name" title="Name" {openSection} {toggleSection}>
    <div class="name-slots" role="group" aria-label="Player name">
        {#each letters as index}
            <input type="text" class="name-slot" value={draft[index] || ''}
                bind:this={fields[index]} aria-label="Letter {index + 1} of 7"
                autocomplete="off" autocapitalize="characters" spellcheck="false"
                onpointerdown={() => startedAtFirst = false}
                onbeforeinput={event => beforeInput(index, event)}
                onkeydown={event => keydown(index, event)}
                onpaste={event => {
                    event.preventDefault();
                    insert(index, event.clipboardData.getData('text').trim(), true);
                }}
                onfocus={focusLetter} />
        {/each}
    </div>
</ConfigSection>
<ConfigSection id="player-character" title="Character" {openSection} {toggleSection}>
    <div class="characters">
        {#each characters as id}
            <button type="button" aria-label={ActorNames[id]} title={ActorNames[id]}
                aria-pressed={slot.header.actorId === id}
                onclick={() => { if (saving || id !== slot.header.actorId) onUpdate({ header: { actorId: id } }); }}>
                {#if $characterIcons}
                    <img src={$characterIcons[id]?.[slot.header.actorId === id ? 'selected' : 'normal']}
                        width={id === Actor.MAMA || id === Actor.LAURA ? 40 : 39} height="46" alt="" />
                {:else}
                    {ActorNames[id]}
                {/if}
            </button>
        {/each}
    </div>
</ConfigSection>

<style>
    .name-slots, .characters {
        display: flex;
        gap: 4px;
        padding-top: 4px;
        min-width: 0;
    }
    .name-slot {
        width: 36px;
        height: 36px;
        min-width: 0;
        padding: 0;
        text-align: center;
        font-family: inherit;
        font-size: 1em;
        font-weight: bold;
        text-transform: uppercase;
        background: var(--color-bg-input);
        border: 1px solid var(--color-border-medium);
        border-radius: 4px;
        color: var(--color-text-light);
    }
    .name-slot:hover { border-color: var(--color-border-light); }
    .name-slot:focus {
        outline: none;
        border-color: var(--color-primary);
        box-shadow: 0 0 0 2px rgba(255, 204, 0, 0.2);
    }
    .characters button {
        padding: 4px;
        min-width: 0;
        background: var(--color-bg-input);
        border: 2px solid var(--color-border-medium);
        border-radius: 6px;
        cursor: pointer;
    }
    .characters button:hover { border-color: var(--color-border-light); }
    .characters button:not(:has(img)) {
        padding: 2px;
        min-height: 44px;
        color: var(--color-text-light);
        font-size: 12px;
    }
    .characters button[aria-pressed="true"] { border-color: var(--color-primary); }
    .characters img { width: 40px; max-width: 100%; height: auto; display: block; }
    @media (max-width: 400px) {
        .characters img { width: 32px; }
        .name-slot { width: 32px; height: 32px; }
    }
</style>
