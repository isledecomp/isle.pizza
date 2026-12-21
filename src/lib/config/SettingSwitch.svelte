<script>
    import SettingHelp from './SettingHelp.svelte';
    import { settings } from '../../core/settings.js';
    import { extraMB } from './presets.js';

    export let id;
    export let name;
    export let label = name;
    export let disabled;
    export let help = '';
    export let experimental = false;
</script>

<div class="toggle-switch">
    <label>
        <input type="checkbox" {id} {name} bind:checked={$settings[name]} {disabled}>
        <span class="toggle-slider"></span>
        <span class="toggle-label">
            {label}
            {#if extraMB[name]}<span class="toggle-badge">+{extraMB[name]} MB</span>{/if}
            {#if experimental}<span class="toggle-badge-experimental">Experimental</span>{/if}
        </span>
    </label>
    {#if help}<SettingHelp {id} {label} text={help} />{/if}
</div>

<style>
    label:has(:disabled) { cursor: not-allowed; }
    input:disabled + .toggle-slider { opacity: 0.55; }
    .toggle-label { text-align: left; }
    .toggle-badge { display: inline-block; white-space: nowrap; color: var(--color-text-medium); }

    @media (max-width: 450px) {
        .toggle-badge { margin-left: 0; padding-inline: 3px; }
    }
</style>
