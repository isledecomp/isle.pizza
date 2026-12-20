<script module>
    export const preloadImages = ['images/shark.webp', 'images/install_off.webp', 'images/uninstall_off.webp'];
</script>

<script>
    import { onMount } from 'svelte';

    import BackButton from './BackButton.svelte';
    import OpfsDisabledBanner from './OpfsDisabledBanner.svelte';
    import DisplayTab from './config/DisplayTab.svelte';
    import ControlsTab from './config/ControlsTab.svelte';
    import AudioTab from './config/AudioTab.svelte';
    import ExtrasTab from './config/ExtrasTab.svelte';
    import { installState, currentPage, opfsDisabled } from '../stores.js';
    import { settings, saveSettings, reloadSettings, withLanguage, EXTRAS, extraAssets } from '../core/settings.js';
    import { checkCacheStatus, startInstall, startUninstall } from '../core/service-worker.js';

    // Inputs whose files the offline install has to know about
    const CACHE_INPUTS = new Set([
        'Language',
        'Texture Loader',
        'HD Music',
        'HD Audio',
        'Widescreen Backgrounds',
        'Extended Bad Ending FMV',
        'Rabbits',
        'Third Person Camera'
    ]);

    let activeTab = 'display';
    let openSection = 'game';

    // Reset to default tab/section when navigating to this page
    $: if ($currentPage === 'configure') {
        activeTab = 'display';
        openSection = 'game';
    }

    // Reload config from OPFS when navigating to this page
    $: if ($currentPage === 'configure' && !$opfsDisabled) {
        reloadSettings();
    }

    const fullscreenSupported = !!document.documentElement.requestFullscreen;
    let windowMode = 'windowed';

    const configTabs = [
        { id: 'display', label: 'Display', firstSection: 'game' },
        { id: 'controls', label: 'Controls', firstSection: 'input' },
        { id: 'audio', label: 'Audio', firstSection: 'sound' },
        { id: 'extras', label: 'Extras', firstSection: 'extensions' }
    ];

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
        if (!$opfsDisabled) {
            saveSettings();
        }
        if (CACHE_INPUTS.has(name)) {
            checkCacheStatus();
        }
    }

    function applyPreset(preset) {
        if (preset === 'classic') {
            windowMode = 'windowed';
            settings.update(state => withLanguage({
                ...state,
                'Original Aspect Ratio': '1',
                'Original Resolution': '1',
                'Island Quality': '2',
                'Island Texture': '1',
                'Max LOD': '3.6',
                'Max Allowed Extras': '20',
                'Lighting Model': '0',
                'Render Style': '1',
                ...Object.fromEntries(EXTRAS.map(name => [name, false]))
            }, 'en'));
        } else if (preset === 'modern') {
            let hdMusicSupported = $extraAssets && $extraAssets.includes('hdmusic.si');
            let widescreenBackgroundsSupported = $extraAssets && $extraAssets.includes('widescreen.si');
            settings.update(state => withLanguage({
                ...state,
                'Original Aspect Ratio': '0',
                'Original Resolution': '0',
                'Island Quality': '2',
                'Island Texture': '1',
                'Max LOD': '6',
                'Max Allowed Extras': '40',
                'Lighting Model': '1',
                'Render Style': '0',
                'Texture Loader': true,
                'HD Music': hdMusicSupported,
                'Widescreen Backgrounds': widescreenBackgroundsSupported
            }, 'eo'));
        }
        if (!$opfsDisabled) {
            saveSettings();
        }
        checkCacheStatus();
    }

    function toggleSection(sectionId) {
        openSection = openSection === sectionId ? null : sectionId;
    }

    function switchTab(tab) {
        activeTab = tab.id;
        openSection = tab.firstSection;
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
    <OpfsDisabledBanner />
    <div class="page-inner-content config-layout">
        <div class="config-art-panel">
            <img src="images/shark.webp" alt="LEGO Island Shark and Brickster">
        </div>
        <div class="config-main">
            <div class="config-presets">
                <button type="button" class="preset-btn" disabled={$opfsDisabled} onclick={() => applyPreset('classic')}>Classic Mode</button>
                <button type="button" class="preset-btn" disabled={$opfsDisabled} onclick={() => applyPreset('modern')}>Modern Mode</button>
            </div>
            <div class="config-tabs">
                <div class="config-tab-buttons">
                    {#each configTabs as tab}
                        <button class="config-tab-btn" class:active={activeTab === tab.id} onclick={() => switchTab(tab)}>
                            {tab.label}
                        </button>
                    {/each}
                </div>
                <form id="config-form" class="config-form" onchange={handleFormChange}>
                    <div class:hidden={activeTab !== 'display'}>
                        <DisplayTab
                            opfsDisabled={$opfsDisabled}
                            {openSection}
                            {toggleSection}
                            {fullscreenSupported}
                            bind:windowMode
                            onWindowModeChange={handleWindowModeChange}
                        />
                    </div>
                    <div class:hidden={activeTab !== 'controls'}>
                        <ControlsTab
                            opfsDisabled={$opfsDisabled}
                            {openSection}
                            {toggleSection}
                        />
                    </div>
                    <div class:hidden={activeTab !== 'audio'}>
                        <AudioTab
                            opfsDisabled={$opfsDisabled}
                            {openSection}
                            {toggleSection}
                        />
                    </div>
                    <div class:hidden={activeTab !== 'extras'}>
                        <ExtrasTab
                            opfsDisabled={$opfsDisabled}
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
