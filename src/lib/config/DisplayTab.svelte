<script>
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
    <div class="config-section-card">
        <button type="button" class="config-card-header" onclick={() => toggleSection('game')}>Game</button>
        <div class="config-card-content" class:open={openSection === 'game'}>
            <div class="form-grid">
                <div class="form-group">
                    <label class="form-group-label" for="language-select">Version
                        {#if languageLocked}
                            <span class="tooltip-trigger">?<span class="tooltip-content">HD Audio always maps to English (1.1). Disable the HD Audio extra to change the version.</span></span>
                        {:else if missingVersions.length > 0}
                            <span class="tooltip-trigger">?<span class="tooltip-content">The grayed-out versions aren't installed on this server.</span></span>
                        {/if}
                    </label>
                    <div class="select-wrapper">
                        <select id="language-select" name="Language" disabled={opfsDisabled || languageLocked} bind:value={$settings.Language}>
                            {#each versions as version}
                                <option value={version.language} disabled={missingVersions.includes(version)}>{version.label}</option>
                            {/each}
                            <option value="eo" hidden>English (1.1, HD Audio)</option>
                        </select>
                    </div>
                </div>
                {#if fullscreenSupported}
                    <div class="form-group" id="window-form">
                        <span class="form-group-label">Window</span>
                        <div class="radio-group option-list">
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
                    <span class="form-group-label">
                        Aspect Ratio
                        <span class="tooltip-trigger">?
                            <span class="tooltip-content">Choose Original (4:3) to preserve the classic aspect ratio with black bars, or select Widescreen to stretch the image to fit your display.</span>
                        </span>
                    </span>
                    <div class="radio-group option-list">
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
                    <span class="form-group-label">
                        Resolution
                        <span class="tooltip-trigger">?
                            <span class="tooltip-content">Choose Original (640 x 480) to preserve the classic resolution, or select Maximum to render in the highest quality.</span>
                        </span>
                    </span>
                    <div class="radio-group option-list">
                        <div class="option-item">
                            <input type="radio" id="resolution-original" value="1" name="Original Resolution" bind:group={$settings['Original Resolution']} disabled={opfsDisabled}>
                            <label for="resolution-original">Original (640 x 480)</label>
                        </div>
                        <div class="option-item">
                            <input type="radio" id="resolution-wide" value="0" name="Original Resolution" bind:group={$settings['Original Resolution']} disabled={opfsDisabled}>
                            <label for="resolution-wide">Maximum</label>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
    <div class="config-section-card">
        <button type="button" class="config-card-header" onclick={() => toggleSection('detail')}>Detail</button>
        <div class="config-card-content" class:open={openSection === 'detail'}>
            <div class="form-grid">
                <div class="form-group">
                    <span class="form-group-label">
                        Island Model Quality
                        <span class="tooltip-trigger">?
                            <span class="tooltip-content">Note: using the "Low" setting will cause the island to disappear. This is not a bug, but the same behavior as present in the original game.</span>
                        </span>
                    </span>
                    <div class="radio-group option-list">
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
                    <span class="form-group-label">Island Texture Quality</span>
                    <div class="radio-group option-list">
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
                    <label class="form-group-label" for="max-lod">
                        Maximum LOD
                        <span class="tooltip-trigger">?
                            <span class="tooltip-content">Maximum Level of Detail (LOD). A higher setting will cause higher quality textures to be drawn regardless of distance.</span>
                        </span>
                    </label>
                    <input type="range" id="max-lod" name="Max LOD" min="0" max="6" step="0.1" bind:value={$settings['Max LOD']} disabled={opfsDisabled}>
                </div>
                <div class="form-group">
                    <label class="form-group-label" for="max-allowed-extras">
                        Maximum actors (5..40)
                        <span class="tooltip-trigger">?
                            <span class="tooltip-content">Maximum number of LEGO actors to exist in the world at a time. The game will gradually increase the number of actors until this maximum is reached and while performance is acceptable.</span>
                        </span>
                    </label>
                    <input type="range" id="max-allowed-extras" name="Max Allowed Extras" min="5" max="40" bind:value={$settings['Max Allowed Extras']} disabled={opfsDisabled}>
                </div>
            </div>
        </div>
    </div>
    <div class="config-section-card">
        <button type="button" class="config-card-header" onclick={() => toggleSection('graphics')}>Graphics</button>
        <div class="config-card-content" class:open={openSection === 'graphics'}>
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
                    <label class="form-group-label" for="render-style-select">
                        Render Style
                        <span class="tooltip-trigger">?
                            <span class="tooltip-content">Pixelated reproduces the look of the Software renderer: unfiltered textures, no anti-aliasing and a 640x480-class resolution. Smooth filters textures and allows anti-aliasing.</span>
                        </span>
                    </label>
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
        </div>
    </div>
</div>
