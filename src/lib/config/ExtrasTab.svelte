<script>
    import ImageButton from '../ImageButton.svelte';
    import ConfigSection from './ConfigSection.svelte';
    import SettingSwitch from './SettingSwitch.svelte';
    import { offlineMB, downloadMB } from './presets.js';
    import { installState, swRegistration, opfsDisabled as storageUnavailable } from '../../stores.js';
    import { settings, gameLanguages, withLanguage, extraAssets } from '../../core/settings.js';

    export let opfsDisabled;
    export let openSection;
    export let toggleSection;
    export let handleInstall;
    export let handleUninstall;

    const options = [
        { id: 'check-hd-textures', name: 'Texture Loader', label: 'HD Textures', file: 'textures', help: 'Use higher resolution textures on the island.' },
        { id: 'check-hd-music', name: 'HD Music', file: 'hdmusic.si', help: 'Play a higher quality version of the soundtrack.' },
        { id: 'check-hd-audio', name: 'HD Audio', help: 'Use restored voices and sound effects. This switches the game to English (1.1).' },
        { id: 'check-widescreen-bgs', name: 'Widescreen Backgrounds', label: 'Widescreen Art', file: 'widescreen.si', help: 'Extend background art to fill a wide screen.' },
        { id: 'check-outro', name: 'Outro FMV', help: 'Play the unused farewell movie when you exit.' },
        { id: 'check-ending', name: 'Extended Bad Ending FMV', label: 'Longer Bad Ending', file: 'badend.si', help: 'See the longer ending from the beta if the Brickster gets away.' },
        { id: 'check-rabbits', name: 'Rabbits', file: 'rabbits.si', help: 'Meet two rabbits on the mountain.' },
        { id: 'check-third-person-camera', name: 'Third Person Camera', label: 'Third-person Camera', experimental: true, help: 'Follow your character from behind with this experimental camera.' }
    ];

    const development = import.meta.env.DEV;
    $: hdAudioLocked = $gameLanguages && withLanguage($settings, $settings['HD Audio'] ? 'en' : 'eo')['HD Audio'] === $settings['HD Audio'];
    $: size = offlineMB($settings);
    $: remaining = downloadMB($settings, $installState, options);
    $: fileCount = $installState.missingFiles.length;
    $: progress = Math.round($installState.progress);
    $: disabled = opfsDisabled || $installState.installing;
</script>

<div class="config-tab-panel active" id="config-tab-extras">
    <ConfigSection id="extensions" title="Extensions" {openSection} {toggleSection}>
        <div class="toggle-group">
            {#each options as option}
                {@const audio = option.name === 'HD Audio'}
                {@const locked = audio ? hdAudioLocked : option.file && $extraAssets && !$extraAssets.includes(option.file)}
                {@const reason = audio && $settings['HD Audio'] ? 'This server only has the HD Audio version.' : `This server doesn't have the ${option.label ?? option.name} files.`}
                <SettingSwitch id={option.id} name={option.name} label={option.label ?? option.name}
                    help={locked ? option.help + ' ' + reason : option.help}
                    experimental={option.experimental} disabled={disabled || !!locked} />
            {/each}
        </div>
    </ConfigSection>
    <ConfigSection id="offline" title="Offline Play" {openSection} {toggleSection}>
        <div class="offline-play-grid">
            <div class="offline-play-text">
                {#if $installState.installed}
                    <p role="status">Ready to play offline (about {size}&nbsp;MB).</p>
                    <p class="offline-note">Uninstalling this version keeps your saved games.</p>
                {:else if $installState.installing}
                    <p>Downloading game files…</p>
                {:else}
                    <p>Install the game and selected extras for offline play (about {size}&nbsp;MB).</p>
                    {#if !$installState.error && $storageUnavailable}
                        <p class="offline-note">Private windows may limit storage or clear downloads when you close them.</p>
                    {/if}
                    {#if $installState.error}
                        <p role="alert">{$installState.error}</p>
                    {/if}
                    {#if fileCount}
                        <p class="offline-note">{fileCount} {fileCount === 1 ? 'file' : 'files'} left to download{#if remaining !== null && remaining !== size}&nbsp;(about {remaining}&nbsp;MB){/if}.</p>
                    {/if}
                {/if}
            </div>
            <div class="offline-play-controls">
                {#if $swRegistration === null}
                    <p class="offline-error">{development ? 'Not available in development mode.' : 'Offline play unavailable. Try reloading in a regular browser window.'}</p>
                {:else if $installState.installing}
                    <div class="progress-circular" role="progressbar" aria-label="Game download" aria-valuenow={progress}
                        style:--progress={progress * 3.6 + 'deg'}>{progress}%</div>
                {:else if $installState.installed}
                    <ImageButton id="uninstall-btn" offSrc="images/uninstall_off.webp" width={122} height={144}
                        onSrc="images/uninstall_on.webp" alt="Uninstall Game" onclick={handleUninstall} />
                {:else if !fileCount}
                    <p role="status">Checking files…</p>
                {:else if $installState.error}
                    <button type="button" class="preset-btn" onclick={handleInstall}>Retry download</button>
                {:else}
                    <ImageButton id="install-btn" offSrc="images/install_off.webp" width={94} height={166}
                        onSrc="images/install_on.webp" alt="Install Game" onclick={handleInstall} />
                {/if}
            </div>
        </div>
    </ConfigSection>
</div>

<style>
#config-tab-extras .toggle-group {
    gap: 7px;
}

.offline-note {
    color: var(--color-text-medium);
    margin-top: 8px;
}

.offline-play-text [role="alert"] { color: #ffaca4; }

.offline-play-controls .offline-error {
    color: var(--color-primary);
    font-style: italic;
    font-size: 0.9em;
}

.offline-play-grid {
    display: grid;
    grid-template-columns: 2fr 1fr;
    align-items: center;
}

.offline-play-text p {
    text-align: left;
    line-height: 1.5;
    font-size: 0.9em;
}

.offline-play-controls {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 150px;
}

.progress-circular {
    display: flex;
    position: relative;
    width: 80px;
    height: 80px;
    border-radius: 50%;
    background:
        radial-gradient(var(--color-bg-input) 60%, transparent 61%),
        conic-gradient(var(--color-primary) var(--progress), var(--color-border-dark) var(--progress));
    align-items: center;
    justify-content: center;
    color: var(--color-text-light);
    font-size: 1.2em;
    font-weight: bold;
    font-family: 'Consolas', 'Menlo', monospace;
    transition: background 0.2s ease-out;
}

@media (max-width: 768px) {
    .offline-play-grid {
        grid-template-columns: 1fr;
        text-align: center;
    }

    .offline-play-text p {
        text-align: center;
    }
}
</style>
