<script module>
    export const preloadImages = [
        'images/shark.webp',
        'images/install_off.webp', 'images/install_on.webp',
        'images/uninstall_off.webp', 'images/uninstall_on.webp'
    ];
</script>

<script>
    import { onMount } from 'svelte';

    import BackButton from './BackButton.svelte';
    import OpfsDisabledBanner from './OpfsDisabledBanner.svelte';
    import DisplayTab from './config/DisplayTab.svelte';
    import ControlsTab from './config/ControlsTab.svelte';
    import AudioTab from './config/AudioTab.svelte';
    import ExtrasTab from './config/ExtrasTab.svelte';
    import { installState, pageSearch, opfsDisabled } from '../stores.js';
    import { settings, settingsLoaded, settingsReady, settingsReadable, gameLanguages, reloadSettings, saveSettings, withLanguage, extraAssets } from '../core/settings.js';
    import { startInstall, startUninstall } from '../core/service-worker.js';

    import { replacePageOptions } from './replacePageOptions.js';
    import { presets, matchesPreset } from './config/presets.js';

    const configTabs = [
        { id: 'display', label: 'Display', sections: ['game', 'detail', 'graphics'] },
        { id: 'controls', label: 'Controls', sections: ['input'] },
        { id: 'audio', label: 'Audio', sections: ['sound'] },
        { id: 'extras', label: 'Extras', sections: ['extensions', 'offline'] }
    ];

    const fullscreenSupported = !!document.documentElement.requestFullscreen;
    let windowMode = 'windowed';
    let saveState = settingsLoaded ? 'ready' : 'loading';
    let pendingSave;
    let modes;

    // Wait before editing so a late file read can't overwrite the first choice.
    if (!settingsLoaded) settingsReady.then(() => { saveState = 'ready'; });

    $: controlsDisabled = $opfsDisabled || saveState === 'loading' || !$settingsReadable;

    async function retryLoad() {
        saveState = 'loading';
        await reloadSettings();
        saveState = 'ready';
    }

    $: params = new URLSearchParams($pageSearch);
    $: activeTab = configTabs.find(tab => tab.id === params.get('tab')) ?? configTabs[0];
    $: section = params.get('section');
    $: openSection = section === 'none' || activeTab.sections.includes(section) ? section : activeTab.sections[0];
    $: {
        // withLanguage also depends on the versions installed on this server.
        $gameLanguages;
        modes = presets($extraAssets);
    }
    $: currentMode = modes.find(mode => matchesPreset($settings, mode));

    async function persistChanges(presetFields = []) {
        saveState = 'saving';
        const request = saveSettings({ silent: true, presetFields });
        pendingSave = request;
        const saved = await request.catch(() => false);
        if (pendingSave === request) saveState = saved ? 'saved' : 'error';
    }

    onMount(() => {
        if (!fullscreenSupported) return;

        const syncWindowMode = () => {
            windowMode = document.fullscreenElement ? 'fullscreen' : 'windowed';
        };
        syncWindowMode();
        document.addEventListener('fullscreenchange', syncWindowMode);
        return () => document.removeEventListener('fullscreenchange', syncWindowMode);
    });

    function handleWindowModeChange(mode) {
        if (mode === 'fullscreen') {
            document.documentElement.requestFullscreen().catch(err => {
                console.error(`Error attempting to enable full-screen mode: ${err.message}`);
            });
        } else if (document.fullscreenElement) {
            document.exitFullscreen();
        }
    }

    function handleFormChange(event) {
        const name = event.target.name;
        if (name === 'HD Audio') {
            settings.update(state => withLanguage(state, state['HD Audio'] ? 'eo' : 'en'));
        }
        if (name === 'window') return;
        if (!controlsDisabled) persistChanges();
    }

    function applyPreset(mode) {
        if (mode.label === 'Classic' && document.fullscreenElement) handleWindowModeChange('windowed');
        if (mode === currentMode) return;
        settings.update(state => ({ ...state, ...mode.values }));
        persistChanges(Object.keys(mode.values));
    }

    function toggleSection(id) {
        replacePageOptions({ section: openSection === id ? 'none' : id });
    }

    function switchTab(tab) {
        replacePageOptions({ tab: tab.id, section: null });
    }

    function handleInstall() {
        startInstall($installState.missingFiles, $settings.Language);
    }

    function handleUninstall() {
        startUninstall($settings.Language);
    }
</script>

<div id="configure-page" class="page-content">
    <BackButton />
    <h1>Configure</h1>
    <OpfsDisabledBanner />
    <div class="page-inner-content config-layout">
        <div class="config-art-panel">
            <img src="images/shark.webp" alt="LEGO Island Shark and Brickster">
        </div>
        <div class="config-main">
            {#if !$opfsDisabled && saveState !== 'loading' && !$settingsReadable}
                <div role="alert">Couldn’t load settings. <button type="button" class="preset-btn" onclick={retryLoad}>Retry</button></div>
            {:else if saveState === 'error'}
                <div role="alert">Couldn’t save settings. <button type="button" class="preset-btn" onclick={() => persistChanges()}>Retry</button></div>
            {:else}
                <div class="config-presets">
                    {#each modes as mode}
                        <button type="button" class="preset-btn" aria-label="{mode.label} Mode" aria-pressed={currentMode === mode}
                            disabled={controlsDisabled || $installState.installing} onclick={() => applyPreset(mode)}>
                            {mode.label}&nbsp;Mode
                        </button>
                    {/each}
                </div>
            {/if}
            <div class="config-tabs">
                <div class="config-tab-buttons">
                    {#each configTabs as tab}
                        <button class="config-tab-btn" class:active={activeTab === tab} aria-pressed={activeTab === tab} aria-controls="config-tab-{tab.id}" onclick={() => switchTab(tab)}>
                            {tab.label}
                        </button>
                    {/each}
                </div>
                <form id="config-form" class="config-form" onchange={handleFormChange}>
                    <div class:hidden={activeTab.id !== 'display'}>
                        <DisplayTab
                            opfsDisabled={controlsDisabled}
                            {openSection}
                            {toggleSection}
                            {fullscreenSupported}
                            bind:windowMode
                            onWindowModeChange={handleWindowModeChange}
                        />
                    </div>
                    <div class:hidden={activeTab.id !== 'controls'}>
                        <ControlsTab {openSection} {toggleSection} opfsDisabled={controlsDisabled} />
                    </div>
                    <div class:hidden={activeTab.id !== 'audio'}>
                        <AudioTab {openSection} {toggleSection} opfsDisabled={controlsDisabled} />
                    </div>
                    <div class:hidden={activeTab.id !== 'extras'}>
                        <ExtrasTab
                            opfsDisabled={controlsDisabled}
                            {openSection}
                            {toggleSection}
                            {handleInstall}
                            {handleUninstall}
                        />
                    </div>
                </form>
            </div>
        </div>
    </div>
</div>

<style>
    /* Route focus announces the page without taking space in the panel. */
    h1 {
        position: absolute;
        width: 1px;
        height: 1px;
        clip-path: inset(50%);
        overflow: hidden;
        white-space: nowrap;
    }

    .preset-btn[aria-pressed="true"] { border-color: var(--color-border-light); }
    [role="alert"] { margin-bottom: 15px; color: #ffaca4; font-size: 14px; }
    [role="alert"] .preset-btn { font-size: 13px; line-height: 14px; }

    /* Extend the touch area into the padding above and below the presets. */
    .config-presets .preset-btn { position: relative; }
    .config-presets .preset-btn::after { content: ''; position: absolute; inset: -7px -1px; }

    @media (max-width: 435px) {
        .config-presets .preset-btn { padding-inline: 6px; }
    }

    @media (max-width: 385px) {
        .config-tab-btn { padding-inline: 4px; }
    }
</style>
