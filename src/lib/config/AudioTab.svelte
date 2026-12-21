<script>
    import ConfigSection from './ConfigSection.svelte';
    import SettingSwitch from './SettingSwitch.svelte';

    export let opfsDisabled;
    export let openSection;
    export let toggleSection;
</script>

<div class="config-tab-panel active" id="config-tab-audio">
    <ConfigSection id="sound" title="Sound" {openSection} {toggleSection}>
        <div class="toggle-group">
            <SettingSwitch id="check-music" name="Music" disabled={opfsDisabled} />
            <SettingSwitch id="check-3d-sound" name="3DSound" label="3D Sound" disabled={opfsDisabled} />
        </div>
    </ConfigSection>
</div>
