<script>
    import SettingHelp from './SettingHelp.svelte';
    import ConfigSection from './ConfigSection.svelte';
    import { installState } from '../../stores.js';
    import { settings, gameLanguages, getFields, SOFTWARE_RENDERER } from '../../core/settings.js';

    export let opfsDisabled;
    export let openSection;
    export let toggleSection;
    export let fullscreenSupported;
    export let windowMode;
    export let onWindowModeChange;

    const versions = [
        { language: 'da', label: 'Danish' },
        { language: 'el', label: 'English (1.0)' },
        { language: 'en', label: 'English (1.1)' },
        { language: 'fr', label: 'French' },
        { language: 'de', label: 'German' },
        { language: 'it', label: 'Italian' },
        { language: 'jp', label: 'Japanese' },
        { language: 'ko', label: 'Korean' },
        { language: 'pt', label: 'Portuguese' },
        { language: 'ru', label: 'Russian' },
        { language: 'es', label: 'Spanish' }
    ];

    const msaaField = getFields().find(field => field.name === 'MSAA');
    const anisotropyField = getFields().find(field => field.name === 'Anisotropic');

    $: languageLocked = $settings.Language === 'eo';
    $: missingVersions = versions.filter(version => $gameLanguages && !$gameLanguages.available.includes(version.language));
    $: software = $settings['3D Device ID'] === SOFTWARE_RENDERER;
    $: filtering = !software && $settings['Render Style'] !== '1';
</script>

<div class="config-tab-panel active" id="config-tab-display">
    <ConfigSection id="game" title="Game" {openSection} {toggleSection}>
        <div class="form-grid">
            <div class="form-group">
                <div class="form-group-label">
                    <label for="language-select">Version</label>
                    {#if languageLocked}
                        <SettingHelp id="language-select" label="game versions" text="HD Audio uses English (1.1). Turn it off in Extras to switch versions." />
                    {:else if missingVersions.length > 0}
                        <SettingHelp id="language-select" label="game versions" text="Grayed-out versions are unavailable on this server." />
                    {/if}
                </div>
                <div class="select-wrapper">
                    <select id="language-select" name="Language" disabled={opfsDisabled || languageLocked || $installState.installing} bind:value={$settings.Language}>
                        {#each versions as version}
                            <option value={version.language} disabled={missingVersions.includes(version)}>{version.label}</option>
                        {/each}
                        <option value="eo" hidden>English (1.1, HD Audio)</option>
                    </select>
                </div>
            </div>
            {#if fullscreenSupported}
                <div class="form-group" id="window-form">
                    <span class="form-group-label" id="window-heading">Window</span>
                    <div class="radio-group option-list" role="radiogroup" aria-labelledby="window-heading">
                        <div class="option-item">
                            <input type="radio" id="window-windowed" name="window" value="windowed" bind:group={windowMode} disabled={opfsDisabled} onchange={() => onWindowModeChange('windowed')}>
                            <label for="window-windowed">Windowed</label>
                        </div>
                        <div class="option-item">
                            <input type="radio" id="window-fullscreen" name="window" value="fullscreen" bind:group={windowMode} disabled={opfsDisabled} onchange={() => onWindowModeChange('fullscreen')}>
                            <label for="window-fullscreen">Full Screen</label>
                        </div>
                    </div>
                </div>
            {/if}
            <div class="form-group">
                <div class="form-group-label">
                    <span id="aspect-heading">Aspect Ratio</span>
                    <SettingHelp id="aspect" label="aspect ratio" text="Choose Original for 4:3 with black bars. Widescreen fills your display." />
                </div>
                <div class="radio-group option-list" role="radiogroup" aria-labelledby="aspect-heading">
                    <div class="option-item">
                        <input type="radio" id="aspect-original" value="1" name="Original Aspect Ratio" bind:group={$settings['Original Aspect Ratio']} disabled={opfsDisabled}>
                        <label for="aspect-original">Original (4:3)</label>
                    </div>
                    <div class="option-item">
                        <input type="radio" id="aspect-wide" value="0" name="Original Aspect Ratio" bind:group={$settings['Original Aspect Ratio']} disabled={opfsDisabled}>
                        <label for="aspect-wide">Widescreen</label>
                    </div>
                </div>
            </div>
            <div class="form-group">
                <div class="form-group-label">
                    <span id="resolution-heading">Resolution</span>
                    <SettingHelp id="resolution" label="resolution" text="Choose 640 × 480 for the original resolution or Maximum for the highest available resolution." />
                </div>
                <div class="radio-group option-list" role="radiogroup" aria-labelledby="resolution-heading">
                    <div class="option-item">
                        <input type="radio" id="resolution-original" value="1" name="Original Resolution" bind:group={$settings['Original Resolution']} disabled={opfsDisabled}>
                        <label for="resolution-original">Original (640 × 480)</label>
                    </div>
                    <div class="option-item">
                        <input type="radio" id="resolution-wide" value="0" name="Original Resolution" bind:group={$settings['Original Resolution']} disabled={opfsDisabled}>
                        <label for="resolution-wide">Maximum</label>
                    </div>
                </div>
            </div>
        </div>
    </ConfigSection>
    <ConfigSection id="detail" title="Detail" {openSection} {toggleSection}>
        <div class="form-grid">
            <div class="form-group">
                <div class="form-group-label">
                    <span id="gfx-heading">Island Model Quality</span>
                    <SettingHelp id="gfx" label="island model quality" text="The original game hides the island model at Low quality." />
                </div>
                <div class="radio-group option-list" role="radiogroup" aria-labelledby="gfx-heading">
                    <div class="option-item">
                        <input type="radio" id="gfx-low" name="Island Quality" value="0" bind:group={$settings['Island Quality']} disabled={opfsDisabled}>
                        <label for="gfx-low">Low</label>
                    </div>
                    <div class="option-item">
                        <input type="radio" id="gfx-med" name="Island Quality" value="1" bind:group={$settings['Island Quality']} disabled={opfsDisabled}>
                        <label for="gfx-med">Medium</label>
                    </div>
                    <div class="option-item">
                        <input type="radio" id="gfx-high" name="Island Quality" value="2" bind:group={$settings['Island Quality']} disabled={opfsDisabled}>
                        <label for="gfx-high">High</label>
                    </div>
                </div>
            </div>
            <div class="form-group">
                <span class="form-group-label" id="tex-heading">Island Texture Quality</span>
                <div class="radio-group option-list" role="radiogroup" aria-labelledby="tex-heading">
                    <div class="option-item">
                        <input type="radio" id="tex-low" name="Island Texture" value="0" bind:group={$settings['Island Texture']} disabled={opfsDisabled}>
                        <label for="tex-low">Low</label>
                    </div>
                    <div class="option-item">
                        <input type="radio" id="tex-high" name="Island Texture" value="1" bind:group={$settings['Island Texture']} disabled={opfsDisabled}>
                        <label for="tex-high">High</label>
                    </div>
                </div>
            </div>
            <div class="form-group">
                <div class="form-group-label">
                    <label for="max-lod">Maximum LOD</label>
                    <output for="max-lod">{$settings['Max LOD']}</output>
                    <SettingHelp id="max-lod" label="Maximum LOD" text="A higher level of detail (LOD) keeps textures sharp at a distance." />
                </div>
                <input type="range" id="max-lod" name="Max LOD" min="0" max="6" step="0.1" bind:value={$settings['Max LOD']} disabled={opfsDisabled}>
            </div>
            <div class="form-group">
                <div class="form-group-label">
                    <label for="max-allowed-extras">Maximum actors</label>
                    <output for="max-allowed-extras">{$settings['Max Allowed Extras']}</output>
                    <SettingHelp id="max-allowed-extras" label="Maximum actors" text="The game gradually adds actors up to this limit as long as performance allows." />
                </div>
                <input type="range" id="max-allowed-extras" name="Max Allowed Extras" min="5" max="40" bind:value={$settings['Max Allowed Extras']} disabled={opfsDisabled}>
            </div>
        </div>
    </ConfigSection>
    <ConfigSection id="graphics" title="Graphics" {openSection} {toggleSection}>
        <div class="form-grid form-grid-dense">
            <div class="form-group">
                <label class="form-group-label" for="renderer-select">Renderer</label>
                <div class="select-wrapper">
                    <select id="renderer-select" name="3D Device ID" disabled={opfsDisabled} bind:value={$settings['3D Device ID']}>
                        <option value="0 0x682656f3 0x0 0x0 0x2000000">Software</option>
                        <option value="0 0x682656f3 0x0 0x0 0x4000000">WebGL</option>
                    </select>
                </div>
            </div>
            <div class="form-group">
                <label class="form-group-label" for="transition-type-select">Transition Type</label>
                <div class="select-wrapper">
                    <select id="transition-type-select" name="Transition Type" disabled={opfsDisabled} bind:value={$settings['Transition Type']}>
                        <option value="1">No Animation</option>
                        <option value="2">Dissolve</option>
                        <option value="3">Mosaic</option>
                        <option value="4">Wipe Down</option>
                        <option value="5">Windows</option>
                    </select>
                </div>
            </div>
            <div class="form-group">
                <label class="form-group-label" for="lighting-model-select">Lighting Model</label>
                <div class="select-wrapper">
                    <select id="lighting-model-select" name="Lighting Model" disabled={opfsDisabled} bind:value={$settings['Lighting Model']}>
                        <option value="0">DirectX 5</option>
                        <option value="1">DirectX 8</option>
                    </select>
                </div>
            </div>
            <div class="form-group" style:display={software ? 'none' : null}>
                <div class="form-group-label">
                    <label for="render-style-select">Render Style</label>
                    <SettingHelp id="render-style-select" label="Render Style" text="Pixelated uses unfiltered textures and a low resolution. Smooth filters textures and lets you turn on anti-aliasing." />
                </div>
                <div class="select-wrapper">
                    <select id="render-style-select" name="Render Style" disabled={opfsDisabled} bind:value={$settings['Render Style']}>
                        <option value="0">Smooth</option>
                        <option value="1">Pixelated</option>
                    </select>
                </div>
            </div>
            {#if msaaField}
                <div class="form-group" style:display={filtering ? null : 'none'}>
                    <label class="form-group-label" for="msaa-select">Anti-aliasing</label>
                    <div class="select-wrapper">
                        <select id="msaa-select" name="MSAA" disabled={opfsDisabled} bind:value={$settings.MSAA}>
                            {#each msaaField.options as option}
                                <option value={option}>{option === '1' ? 'Off' : `${option}x`}</option>
                            {/each}
                        </select>
                    </div>
                </div>
            {/if}
            {#if anisotropyField}
                <div class="form-group" style:display={filtering ? null : 'none'}>
                    <label class="form-group-label" for="anisotropic-select">Anisotropic filtering</label>
                    <div class="select-wrapper">
                        <select id="anisotropic-select" name="Anisotropic" disabled={opfsDisabled} bind:value={$settings.Anisotropic}>
                            {#each anisotropyField.options as option}
                                <option value={option}>{option === '1' ? 'Off' : `${option}x`}</option>
                            {/each}
                        </select>
                    </div>
                </div>
            {/if}
        </div>
    </ConfigSection>
</div>

<style>
    .form-group { min-width: 0; }
    input[type="range"] { margin-inline: 0; }
    output { color: var(--color-primary); font-variant-numeric: tabular-nums; }
    #language-select { padding-inline: 6px 28px; }
</style>
