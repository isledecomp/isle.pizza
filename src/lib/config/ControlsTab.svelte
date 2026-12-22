<script>
    import { settings, getFields } from '../../core/settings.js';
    import ConfigSection from './ConfigSection.svelte';
    import SettingHelp from './SettingHelp.svelte';
    import SettingSwitch from './SettingSwitch.svelte';

    export let opfsDisabled;
    export let openSection;
    export let toggleSection;

    const touchSupported = getFields().some(field => field.name === 'Touch Scheme');
</script>

<div class="config-tab-panel active" id="config-tab-controls">
    <ConfigSection id="input" title="Input" {openSection} {toggleSection}>
        <div class="form-grid">
            {#if touchSupported}
                <div class="form-group" id="touch-section">
                    <div class="form-group-label">
                        <label for="touch-type-select">Touch Control Scheme</label>
                        <SettingHelp id="touch-type-select" label="touch controls"
                            text="Slide to move and turn with the virtual gamepad, which we recommend. With arrow keys, tap the top to move forward or the bottom to turn or reverse. The virtual mouse lets you steer the pointer." />
                    </div>
                    <div class="select-wrapper">
                        <select id="touch-type-select" name="Touch Scheme" disabled={opfsDisabled} bind:value={$settings['Touch Scheme']}>
                            <option value="0">Virtual Mouse</option>
                            <option value="1">Virtual Arrow Keys</option>
                            <option value="2">Virtual Gamepad</option>
                        </select>
                    </div>
                </div>
            {/if}
            <div class="form-group">
                <div class="toggle-group">
                    <SettingSwitch id="check-haptic" name="Haptic" label="Haptic feedback" disabled={opfsDisabled}
                        help="Feel vibrations on supported devices." />
                    <SettingSwitch id="check-wasd" name="WASD" label="Navigate with WASD" disabled={opfsDisabled}
                        help="Switch from the arrow keys to W, A, S and D." />
                    <SettingSwitch id="check-active-in-bg" name="Active in Background" label="Active in background" disabled={opfsDisabled}
                        help="Keep playing when you click away from the game." />
                    <SettingSwitch id="check-system-cursors" name="System Cursors" label="Use system cursors" disabled={opfsDisabled}
                        help="Use your device’s mouse pointer in place of the original arrow and hourglass." />
                </div>
            </div>
        </div>
    </ConfigSection>
</div>

<style>
    .form-grid { column-gap: 16px; }
    #touch-type-select { padding-right: 32px; }
</style>
