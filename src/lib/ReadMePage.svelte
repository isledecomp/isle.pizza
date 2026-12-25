<script module>
    // Keep the six tab icons available even on a first visit with a cold cache.
    import aboutIcon from './icons/read-me/register.webp?inline';
    import faqIcon from './icons/read-me/getinfo.webp?inline';
    import manualIcon from './icons/read-me/bonus.webp?inline';
    import systemIcon from './icons/read-me/sysinfo.webp?inline';
    import changelogIcon from './icons/read-me/callfail.webp?inline';
    import voicesIcon from './icons/read-me/send.webp?inline';

    const tabs = [
        { id: 'about', label: 'About', icon: aboutIcon },
        { id: 'faq', label: 'FAQ', icon: faqIcon },
        { id: 'manual', label: 'Manual', icon: manualIcon },
        { id: 'system', label: 'System', icon: systemIcon },
        { id: 'changelog', label: 'Changelog', icon: changelogIcon },
        { id: 'voices', label: 'Voices', icon: voicesIcon }
    ];

    export const preloadImages = tabs.map(tab => tab.icon);
</script>

<script>
    import BackButton from './BackButton.svelte';
    import Accordion from './Accordion.svelte';
    import { pageSearch } from '../stores.js';
    import { replacePageOptions } from './replacePageOptions.js';

    $: params = new URLSearchParams($pageSearch);
    $: activeTab = tabs.find(tab => tab.id === params.get('tab'))?.id ?? 'about';
    $: openItem = params.get('item');

    const faqItems = [
        { id: 'faq1', question: 'Is this the same game as the original?', answer: `<p>It’s the 1997 PC game, ported to your browser! You can <a href="/configure">choose a language and version</a>, including both 1.0 and 1.1 in English. Classic Mode switches to English (1.1) at the original resolution and turns off all extras. Modern Mode adds widescreen support, higher resolution, restored English voices and HD Music where available.</p>` },
        { id: 'faq2', question: 'Can I save my progress?', answer: `<p>Yes! Return to the Infocenter and use the exit door to save and return to the main menu. Closing the tab directly can lose recent changes. Use a regular browser window so the game can keep your saves on this device.</p>` },
        { id: 'faq3', question: 'Does this run on mobile?', answer: `<p>Yes. On your phone or tablet, slide your finger to move and turn with the virtual gamepad. You can also <a href="/configure?tab=controls">choose virtual arrow keys or a virtual mouse</a>. One player even got the game running in a <a href="https://github.com/isledecomp/isle-portable/issues/418#issuecomment-3003572219" target="_blank" rel="noopener noreferrer">Tesla browser</a>.</p>` },
        { id: 'faq4', question: 'Which browsers are supported?', answer: `<p>See the <a href="/read-me?tab=system">system requirements</a> for supported browsers and minimum versions.</p>` },
        { id: 'faq5', question: 'What are the controls?', answer: `<p>Use the arrow keys to move, then click to interact. <a href="/configure?tab=controls">Configure controls</a> to switch to WASD or change the touch scheme. Gamepad support varies by browser.</p>` },
        { id: 'faq6', question: 'Can I play offline?', answer: `<p>You bet! While you’re online, choose a game version and extras, then <a href="/configure?tab=extras&amp;section=offline">open Offline Play</a> to install it. The base game uses about 550 MB. HD Music adds about 450 MB. Check Offline Play again if you change versions or enable more extras.</p>` },
        { id: 'faq7', question: "I don't hear any sound or music. How do I fix it?", answer: `<p>Check your device volume and make sure the browser tab is unmuted. For the game soundtrack, turn on <a href="/configure?tab=audio">Music in Audio settings</a>. The speaker on the main menu controls only the menu music.</p>` },
        { id: 'faq8', question: 'I think I found a bug! Where do I report it?', answer: `<p>As an active development project, some bugs are expected. If you find one, we'd be grateful if you'd report it on the isle-portable <a href="https://github.com/isledecomp/isle-portable/issues" target="_blank" rel="noopener noreferrer">GitHub Issues page</a>. Please include details about your browser, device, and what you were doing when the bug occurred.</p>` },
        { id: 'faq9', question: 'Is this project open-source?', answer: `<p>Yes, absolutely! This web port is built upon the incredible open-source <a href="https://github.com/isledecomp/isle-portable" target="_blank" rel="noopener noreferrer">LEGO Island (portable)</a> project, and the code for this website is also <a href="https://github.com/isledecomp/isle.pizza" target="_blank" rel="noopener noreferrer">available here</a>.</p>` }
    ];

    const changelogItems = [
        { id: 'cl14', title: 'December 2026', items: [
            { type: 'New', text: 'Use system cursors setting in Controls: shows your system\'s own mouse pointer instead of the game\'s cursors. Modern Mode turns it on' },
            { type: 'New', text: 'You can now delete a save in the Save Editor, along with its high scores' },
            { type: 'Improved', text: 'The mouse pointer is the game\'s own arrow and hourglass again, just like in the original' },
            { type: 'Improved', text: 'More of the game now runs on its original code instead of rewritten parts, including sound, video and keyboard input' },
            { type: 'Improved', text: 'Sounds move between your speakers and change pitch as they pass by the way they did in the original, and the pause between the LEGO and Mindscape logos is back to its original length' },
            { type: 'Improved', text: 'Screen transitions now cover the whole screen in widescreen, not just the 4:3 area in the middle' },
            { type: 'Improved', text: 'The menu buttons are now real links, so you can open a page in a new tab or copy its link' },
            { type: 'Improved', text: 'The Save Editor now tells you why you can\'t change a vehicle\'s texture yet' },
            { type: 'Improved', text: 'Opening the site and starting the game now download less than half as much, and starting with HD Textures only about a quarter' },
            { type: 'Improved', text: 'Web build updated to Emscripten 7.0.5 and miniaudio 0.11.26' },
            { type: 'Fixed', text: 'Characters walking around the island sometimes stopped for good after an animation, after being bumped, or when interrupted. This bug goes all the way back to the original game' },
            { type: 'Fixed', text: 'The game could freeze for minutes or for good, most often on iPhone, for example while riding the Information Center elevator' },
            { type: 'Fixed', text: 'With HD Music on, the jet ski race opponents could get a head start if you had left an earlier race' },
            { type: 'Fixed', text: 'Vehicles you had built were gone after closing the game while on the island. This bug goes all the way back to the original game' },
            { type: 'Fixed', text: 'Cloud sync stopped working once you had built most of the vehicles' },
            { type: 'Fixed', text: 'Papa left the pizza floating in the air when offering you a delivery' },
            { type: 'Fixed', text: 'The last moment of many sound effects was cut off' },
            { type: 'Fixed', text: 'Sounds around you crackled when they or the camera moved quickly, most noticeably when spinning the Third Person Camera' },
            { type: 'Fixed', text: 'Third Person Camera: cutscenes now take over the camera the way they do in first person, and the player no longer ends up halfway into the road or floating in the air after a scene' },
            { type: 'Fixed', text: 'Third Person Camera: the view now stays in first person in mission vehicles like the tow truck, and turning the camera no longer bends the pitch of sounds' },
            { type: 'Fixed', text: 'Third Person Camera: after a cutscene the camera could stay in first person until you moved, and it didn\'t always come back after races' },
            { type: 'Fixed', text: 'Third Person Camera: scrolling and turning the camera did nothing in Act 2, your character could keep walking after switching back to first person, and turning on a slope made it float or sink into the ground' },
            { type: 'Fixed', text: 'Third Person Camera: with the Virtual Gamepad, the movement stick could stay stuck after lifting your finger' },
            { type: 'Fixed', text: 'Multiplayer: other players could be invisible while driving the tow truck or the ambulance' },
            { type: 'Fixed', text: 'Multiplayer: crash after going to Act 2 or Act 3 and back, and other players froze in place after you left a scene you were playing together' },
            { type: 'Fixed', text: 'Crash when knocking over a character after leaving the island and coming back' },
            { type: 'Fixed', text: 'Rare crash right at startup' },
            { type: 'Fixed', text: 'Crashes and hangs when switching acts or jumping to an ending with the debug menu' },
            { type: 'Fixed', text: 'The loading screen could get stuck at 0% on some iPhones' },
            { type: 'Fixed', text: 'Links with extra tracking parameters, such as links shared on Facebook, showed a "Not Found" page instead of the Read Me, Configure and other pages' },
            { type: 'Fixed', text: 'The tab title and the browser\'s share button now follow the page you are on' }
        ]},
        { id: 'cl13', title: 'November 2026', items: [
            { type: 'Improved', text: 'When the browser can\'t set up WebGL graphics, the game now says so and suggests restarting the browser, instead of crashing or asking you to check your internet connection' },
            { type: 'Fixed', text: 'Right after an update, returning visitors could still get stuck on the loading screen or see the game fail to start' },
            { type: 'Fixed', text: 'On a first visit in Firefox, the game could freeze while loading and then fail to start' },
            { type: 'Fixed', text: 'Red and blue were swapped in the color of the lights, which showed when changing the sky color' },
            { type: 'Fixed', text: 'Third Person Camera: clicking while turning the camera with the right mouse button, or letting go after walking with the left one, no longer clicks on whatever is under the cursor' },
            { type: 'Fixed', text: 'Quitting while the game was still loading could crash or hang' },
            { type: 'Fixed', text: 'Quitting the game after dropping a file onto it showed a crash screen' },
            { type: 'Fixed', text: 'Crash after leaving the car race, if you had started it while riding the bike, motorcycle, skateboard or dune buggy' },
            { type: 'Fixed', text: 'Crash when walking past the pizzeria or the police station on foot during the ambulance mission' },
            { type: 'Fixed', text: 'Crash when quitting during the Act 3 intro' },
            { type: 'Fixed', text: 'Occasional crash when a character starts talking' },
            { type: 'Fixed', text: 'Crashes when using the Good Ending and Bad Ending debug buttons during missions and races' }
        ]},
        { id: 'cl12', title: 'October 2026', items: [
            { type: 'New', text: 'Render Style setting — Pixelated recreates the look of the Software renderer on WebGL (unfiltered textures, no anti-aliasing, 640x480-class resolution) and is now the default and part of Classic Mode; Smooth keeps the filtered look and is part of Modern Mode' },
            { type: 'Improved', text: 'The Software renderer now uses the same DirectX 5 and DirectX 8 era lighting as WebGL and follows the Lighting Model setting, so lighting no longer shifts as the camera moves' },
            { type: 'Improved', text: 'Outdated offline data is now cleaned up automatically, freeing storage space' },
            { type: 'Fixed', text: 'The game failed to start in Firefox 159 and Firefox ESR 153.6' },
            { type: 'Fixed', text: 'After an update the game could fail to start until the page was reloaded, because the browser mixed old and new game files' },
            { type: 'Fixed', text: 'Closing the tab while the game was saving could leave a damaged save file' },
            { type: 'Fixed', text: 'The game could fail to load, or play broken videos, on networks that ignore partial download requests' },
            { type: 'Fixed', text: 'Virtual Gamepad touch controls now work in every direction when dragging from the black bars around the game, and touches in the bars no longer click on things at the edge of the picture — previously the bars above and below only allowed turning, and the bars at the sides only allowed moving forward and back' },
            { type: 'Fixed', text: 'Crash when pressing Escape during the Brickster chase in Act 2' },
            { type: 'Fixed', text: 'Crash when switching players in the registration book while Act 3 was paused' },
            { type: 'Fixed', text: 'Crash when entering the island with certain saved games, and when using Go to Location in the debug menu outside the island' },
            { type: 'Fixed', text: 'Crashes after switching acts with the debug menu, especially while riding a vehicle' },
            { type: 'Fixed', text: 'Several long-standing crashes while loading areas, streaming music and videos, starting WebGL, and quitting the game' }
        ]},
        { id: 'cl11', title: 'September 2026', items: [
            { type: 'Improved', text: 'Widescreen Backgrounds extra now covers every still-image screen and fills widescreen and portrait displays without stretching — no longer marked as work in progress' },
            { type: 'Improved', text: 'Gamepad controls: button prompts follow your controller\'s layout, Start pauses the game, and cursor speed no longer depends on the frame rate' },
            { type: 'Improved', text: 'Crash reports now include recent log output and deeper stack traces to help track down problems faster' },
            { type: 'Improved', text: 'When the game data cannot be downloaded, a "couldn\'t start" message now suggests checking your connection, instead of a crash screen or a dialog asking you to quit other applications' },
            { type: 'Improved', text: 'Third Person Camera: characters in animations now look at your player instead of past them' },
            { type: 'Improved', text: 'Web build updated to Emscripten 6.0.10' },
            { type: 'Fixed', text: 'Rabbits extra kept reloading its data in the background while on the island, wasting resources and causing stutter or freezes' },
            { type: 'Fixed', text: 'Extras such as Widescreen Backgrounds and Rabbits sometimes failed to load when starting the game' },
            { type: 'Fixed', text: 'The game now starts with default settings instead of failing when its saved configuration cannot be read' },
            { type: 'Fixed', text: 'Crash when the window was resized while the game was still loading' },
            { type: 'Fixed', text: 'Crashes when quitting the game or closing the tab, and on browsers that lose or lack WebGL support in the game\'s background thread' },
            { type: 'Fixed', text: 'Several crashes reported through the crash reporter' },
            { type: 'Fixed', text: 'Loading progress bar cut off on phones in landscape orientation' },
            { type: 'Fixed', text: 'Browsers that do not allow persistent storage no longer show an error when saving settings' }
        ]},
        { id: 'cl10', title: 'July 2026', items: [
            { type: 'New', text: 'HD Audio extra restores over 950 voice-overs and sound effects from high-quality 1997 pre-release recordings — enable it under Extras on the Configure page (based on the English 1.1 version)' },
            { type: 'Improved', text: 'HD Music now also upgrades the main theme and the pizza delivery mission music' }
        ]},
        { id: 'cl0', title: 'April 2026', items: [
            { type: 'New', text: 'Multiplayer mode — create public or private islands and explore LEGO Island together with up to 16 players in real time' },
            { type: 'New', text: 'Scene Player lets you watch over 300 original LEGO Island animations with playback controls and shareable links' },
            { type: 'New', text: 'Memories page — reenact original in-game animations with other players in multiplayer and collect them as memories' },
            { type: 'New', text: 'Cloud Sync automatically backs up your save files and config across devices when signed in' },
            { type: 'New', text: 'Sign in with Discord to enable cloud sync, memories, and multiplayer features' },
            { type: 'New', text: 'Crash reporting overlay captures diagnostics and lets you submit reports when something goes wrong' }
        ]},
        { id: 'cl1', title: 'March 2026', items: [
            { type: 'New', text: 'Voices tab on the Read Me page showcases reactions from the original LEGO Island development team' }
        ]},
        { id: 'cl2', title: 'February 2026', items: [
            { type: 'New', text: 'Save Editor lets you view and modify save files — change your player name, character, and high scores directly from the browser' },
            { type: 'New', text: 'Sky Color Editor allows customizing the island sky gradient colors in your save file' },
            { type: 'New', text: 'Vehicle Part Editor enables modifying vehicle parts and colors with a 3D preview' },
            { type: 'New', text: 'Vehicle Texture Editor lets you customize vehicle textures with default presets or your own uploaded images' },
            { type: 'New', text: 'Actor Editor with animated 3D character preview — customize hats, colors, moods, sounds, and moves for all 66 game actors' },
            { type: 'New', text: 'Plant Editor lets you browse and customize all 81 island plants — change variants, colors, moods, sounds, and moves with click interactions that match the original in-game behavior per character' },
            { type: 'New', text: 'Building Editor lets you browse and customize all island buildings — change variants, sounds, and moves with a 3D preview' },
            { type: 'New', text: 'Vehicle rendering in Actor Editor — toggle to see actors with their assigned vehicles' },
            { type: 'New', text: 'Click animations and sound effects in Actor and Plant Editors matching the original game behavior' },
            { type: 'New', text: 'Drag-to-orbit, zoom, and pan controls on all 3D previews (vehicle, actor, plant, and score cube editors)' },
            { type: 'New', text: 'Camera reset button on 3D editors to restore the default view' },
            { type: 'Improved', text: 'Save Editor tabs now use a carousel with arrow navigation for easier browsing on small screens' },
            { type: 'Fixed', text: 'Sticky hover highlights on touch devices for editor buttons' }
        ]},
        { id: 'cl3', title: 'January 2026', items: [
            { type: 'New', text: 'Debug menu for developers and power users. Tap the LEGO Island logo 5 times to unlock OGEL mode and access debug features like teleporting to locations, switching acts, and playing animations' },
            { type: 'Improved', text: 'Configure page redesigned with tabbed navigation, collapsible sections, quick presets (Classic/Modern Mode), and modern toggle switches' },
            { type: 'Improved', text: 'Read Me page reorganized into tabs (About, System, FAQ, Changelog, Manual) with the original instruction manual now viewable in-browser' },
            { type: 'Fixed', text: 'Safari audio not playing on first toggle' },
            { type: 'Fixed', text: 'Tooltips not working correctly on mobile devices' }
        ]},
        { id: 'cl4', title: 'December 2025', items: [
            { type: 'New', text: '"Active in Background" option keeps the game running when the tab loses focus' },
            { type: 'New', text: 'WASD navigation controls as an alternative to arrow keys' },
            { type: 'Fixed', text: 'Act 3 helicopter ammo now correctly sticks to targets and finishes animations' },
            { type: 'Fixed', text: 'Pick/click distance calculation for more accurate object selection' },
            { type: 'Fixed', text: 'Maximum deltaTime capping prevents physics glitches in races' },
            { type: 'Fixed', text: 'Touch controls now properly support widescreen aspect ratios' },
            { type: 'Improved', text: 'Default anisotropic filtering increased to 16x for sharper textures' }
        ]},
        { id: 'cl5', title: 'November 2025', items: [
            { type: 'Fixed', text: 'Dictionary loading failure no longer causes crashes' },
            { type: 'Fixed', text: 'INI configuration now properly applies defaults when values are missing' }
        ]},
        { id: 'cl6', title: 'September 2025', items: [
            { type: 'New', text: 'Additional widescreen background images' },
            { type: 'Fixed', text: 'Jukebox state now correctly restored when using HD Music extension' },
            { type: 'Fixed', text: 'Background audio no longer gets stuck when starting audio fails' },
            { type: 'Improved', text: 'SI Loader actions now start at the correct time during world loading' }
        ]},
        { id: 'cl7', title: 'August 2025', items: [
            { type: 'New', text: 'Extended Bad Ending FMV extension shows the uncut beta animation' },
            { type: 'New', text: 'HD Music extension with high-quality audio' },
            { type: 'New', text: 'Widescreen backgrounds extension eliminates 3D edges on wide displays' },
            { type: 'New', text: 'SI Loader extension system for community content and modifications' },
            { type: 'New', text: 'OpenGL ES 2.0/3.0 renderer for broader device compatibility' },
            { type: 'Fixed', text: 'Purple edges no longer appear on scaled transparent 2D elements' },
            { type: 'Fixed', text: 'Transparent pixels now render correctly with alpha channel support' }
        ]},
        { id: 'cl8', title: 'July 2025', items: [
            { type: 'New', text: 'HD Textures extension with enhanced visuals' },
            { type: 'New', text: 'MSAA anti-aliasing support for smoother edges' },
            { type: 'New', text: 'Anisotropic filtering for sharper textures at angles' },
            { type: 'New', text: 'Haptic feedback (vibration) support for gamepads and mobile devices' },
            { type: 'New', text: 'Virtual Gamepad touch control scheme with sliding controls' },
            { type: 'New', text: 'Gamepad/controller support with analog sticks and D-pad' },
            { type: 'New', text: 'Full screen mode with in-game toggle' },
            { type: 'New', text: 'Maximum LOD and Maximum Actors configuration options' },
            { type: 'New', text: 'Configurable transition animations (Mosaic, Dissolve, Wipe, etc.)' },
            { type: 'New', text: 'Extensions system allowing community-created content' },
            { type: 'Fixed', text: 'WebGL driver compatibility issues resolved' },
            { type: 'Fixed', text: 'Firefox Private browsing mode now works correctly' },
            { type: 'Fixed', text: 'Virtual cursor transparency and positioning' },
            { type: 'Fixed', text: 'Touch coordinate translation for proper viewport mapping' },
            { type: 'Fixed', text: 'Memory leaks in ViewLODList' },
            { type: 'Fixed', text: 'Screen transitions on software renderer and 32-bit displays' },
            { type: 'Fixed', text: 'Tabbing in and out of fullscreen' },
            { type: 'Fixed', text: 'Click spam prevention on touch screens' },
            { type: 'Improved', text: 'Mosaic transition animation is faster and cleaner' },
            { type: 'Improved', text: 'Loading UX for HD Textures with progress indicators' }
        ]},
        { id: 'cl9', title: 'June 2025 — Initial Release', items: [
            { type: 'New', text: 'Emscripten web port — play LEGO Island directly in your browser!' },
            { type: 'New', text: 'WebGL rendering for hardware-accelerated 3D graphics' },
            { type: 'New', text: 'Software renderer fallback for devices without WebGL' },
            { type: 'New', text: '32-bit color support for improved visual quality' },
            { type: 'New', text: 'Full screen support' },
            { type: 'New', text: 'Joystick/gamepad enabled by default' },
            { type: 'New', text: 'Option to skip the startup delay' },
            { type: 'New', text: 'Support for LEGO Island 1.0 version' },
            { type: 'New', text: 'FPS display option' },
            { type: 'New', text: 'Game runs without requiring an audio device' },
            { type: 'Fixed', text: 'Infocenter to Act 2/Act 3 transition issues' },
            { type: 'Fixed', text: 'Race initialization errors' },
            { type: 'Fixed', text: 'Jetski race startup issues' },
            { type: 'Fixed', text: 'Plant creation bug in LegoPlantManager' },
            { type: 'Fixed', text: 'Late-game "sawtooth" audio glitches' },
            { type: 'Fixed', text: "Building variant switching (Pepper's buildings)" },
            { type: 'Fixed', text: 'OpenGL rendering issues' },
            { type: 'Fixed', text: 'Image serialization bugs' },
            { type: 'Improved', text: 'Transparent objects now render correctly (sorted last)' },
            { type: 'Improved', text: 'GPU mesh uploading via VBOs for better performance' },
            { type: 'Improved', text: 'Backface culling enabled for faster rendering' },
            { type: 'Improved', text: 'SIMD-optimized z-buffer clearing' },
            { type: 'Improved', text: 'Edge-walking triangle rasterization' }
        ]}
    ];

    function toggleItem(id) {
        replacePageOptions({ item: openItem === id ? null : id });
    }
</script>

<div id="read-me-page" class="page-content">
    <BackButton />
    <div class="page-inner-content">
        <h1>Read Me</h1>

        <div class="readme-tabs">
            <div class="tab-buttons">
                {#each tabs as tab}
                    <button
                        class="tab-btn"
                        class:active={activeTab === tab.id}
                        aria-pressed={activeTab === tab.id}
                        aria-controls="tab-{tab.id}"
                        onclick={() => replacePageOptions({ tab: tab.id, item: null })}
                    >
                        <img src={tab.icon} width="40" height="40" decoding="sync" alt="" class="tab-icon">
                        <span>{tab.label}</span>
                    </button>
                {/each}
            </div>

            <div class="tab-panel" class:active={activeTab === 'about'} id="tab-about">
                <p>LEGO Island, the 1997 PC game so many of us grew up with, is playable again right in your
                    browser, on your computer or your phone. No CD-ROM, and no fighting with the family computer.
                    Wander the island at your own pace, just like you used to.</p>
                <p>Move with the arrow keys or slide your finger on a touch screen. To save and quit,
                    use the exit door in the Infocenter.</p>
                <p>This all started with the <a href="https://github.com/isledecomp/isle" target="_blank"
                        rel="noopener noreferrer">LEGO Island decompilation</a>, where fans spent years rebuilding the
                    game's original source code, byte for byte. That code then grew into a
                    <a href="https://github.com/isledecomp/isle-portable" target="_blank"
                        rel="noopener noreferrer">portable version</a> that swaps every Windows-only piece (graphics,
                    sound, controls, settings) for something that runs on modern systems.</p>
                <p>Thanks to a lot of people giving their time, LEGO Island now runs on more than ten platforms,
                    including Windows, Linux, macOS, iOS, Android, Nintendo Switch, PlayStation Vita and the web. The
                    browser version is built with Emscripten and WebAssembly, and it still streams the game through
                    the original Interleaf code, loading the island piece by piece just like the 1997 CD-ROM did.</p>
                <p>We want everyone to be able to visit the island again. The project is still growing, so you might
                    bump into the odd bug. Thanks for your patience, and please tell us when something isn't
                    right!</p>
            </div>

            <div class="tab-panel" class:active={activeTab === 'system'} id="tab-system">
                <div class="requirements-section">
                    <h3>Supported Browsers</h3>
                    <p>This game requires a modern browser with WebAssembly multi-threading support. The following browsers are supported:</p>
                    <ul class="requirements-list">
                        <li><strong>Chrome</strong> — version 95 or newer</li>
                        <li><strong>Firefox</strong> — version 92 or newer</li>
                        <li><strong>Edge</strong> — version 95 or newer</li>
                        <li><strong>Safari</strong> — version 15.4 or newer (iOS 18+ recommended)</li>
                    </ul>
                    <p class="requirements-note">For the best experience, keep your browser updated to the latest version.</p>
                </div>

                <div class="requirements-section">
                    <h3>Input Methods</h3>
                    <p>The game supports multiple ways to play. Choose your <a href="/configure?tab=controls">control preferences</a> before you play.</p>
                    <ul class="requirements-list">
                        <li><strong>Keyboard &amp; Mouse</strong> — Traditional desktop controls using arrow keys or WASD</li>
                        <li><strong>Gamepad</strong> — Controller support with analog sticks and D-pad</li>
                        <li><strong>Touch Screen</strong> — Mobile-friendly controls with configurable schemes</li>
                    </ul>
                </div>

                <div class="requirements-section">
                    <h3>Audio</h3>
                    <p>Check the tab volume and <a href="/configure?tab=audio">game audio settings</a>. The speaker on the main menu controls menu music only.</p>
                </div>

                <div class="requirements-section">
                    <h3>Storage &amp; Network</h3>
                    <p>The game streams approximately <strong>12 MB</strong> of data on first load (more with extensions enabled).
                        <a href="/configure?tab=extras&section=offline">Offline Play</a> shows the estimated install size for your version and extras.
                        A stable internet connection is recommended for initial loading.</p>
                </div>

                <div class="requirements-section">
                    <h3>Performance Tips</h3>
                    <ul class="requirements-list">
                        <li>Close other browser tabs to free up memory</li>
                        <li>Use hardware acceleration (enabled by default in most browsers)</li>
                        <li>On mobile, ensure your device isn't in low-power mode</li>
                        <li>If experiencing lag, try reducing the resolution in <a href="/configure">Configure</a></li>
                    </ul>
                </div>
            </div>

            <div class="tab-panel" class:active={activeTab === 'faq'} id="tab-faq">
                <Accordion items={faqItems} {openItem} onToggle={toggleItem} titleKey="question">
                    <svelte:fragment let:item>
                        {@html item.answer}
                    </svelte:fragment>
                </Accordion>
            </div>

            <div class="tab-panel" class:active={activeTab === 'changelog'} id="tab-changelog">
                <Accordion items={changelogItems} {openItem} onToggle={toggleItem} titleKey="title">
                    <svelte:fragment let:item>
                        <ul>
                            {#each item.items as entry}
                                <li><strong>{entry.type}:</strong> {entry.text}</li>
                            {/each}
                        </ul>
                    </svelte:fragment>
                </Accordion>
            </div>

            <div class="tab-panel" class:active={activeTab === 'manual'} id="tab-manual">
                <div class="manual-container">
                    <div>
                        <h2>The original manual</h2>
                        <p>Read the comic that came with the 1997 CD-ROM.</p>
                    </div>
                    <a href="pdf/comic.pdf" target="_blank" rel="noopener" class="manual-open-btn">
                        Open manual <small>PDF · 3.9 MB · New tab</small>
                    </a>
                </div>
            </div>

            <div class="tab-panel" class:active={activeTab === 'voices'} id="tab-voices">
                <p class="voices-intro">Reactions from the original LEGO Island development team:</p>
                <div class="voices-grid">
                    <blockquote class="voice-card">
                        <p>This is just fantastic! What an endeavor! It is a wonderful tribute to a team that was
                            unparalleled in talent, and we should now include you and your team in that august group.
                            I really wish Wes was around to see it. Keep us posted on updates...</p>
                        <footer>
                            <span class="voice-name">Scott Anderson</span>
                            <span class="voice-role">Sr. Producer / Senior Project Manager / Co-Creator</span>
                            <span class="voice-tagline">Honorary Mayor of LEGO Island</span>
                        </footer>
                    </blockquote>
                    <blockquote class="voice-card">
                        <p>Wow; what a trip. My first trial was on my mac; which had problems displaying any of the
                            bitmaps applied to the characters in the safari web browser. But it ran, with some
                            navigation frustrations. But being delivered over the web means any fix you make goes out
                            immediately. I want you all to know it was a joy to work on and how grateful I am to have
                            been a part of the origin. I hope you are getting joy from working on it and keeping it alive.</p>
                        <footer>
                            <span class="voice-name">Dennis Goodrow</span>
                            <span class="voice-role">Director of Development / Lead Programmer / Co-Creator</span>
                            <span class="voice-tagline">Voted "Best Neighbor on LEGO Island" for two years in a row</span>
                        </footer>
                    </blockquote>
                    <blockquote class="voice-card">
                        <p>This is pretty neat. At least as responsive over the web as the game was on the target
                            machines of the time! I hadn't heard of WebAssembly until now. What kind of changes to
                            the source were needed to get it working under WebAssembly? I foresee many hours of my
                            time being used up experimenting with this tool!</p>
                        <footer>
                            <span class="voice-name">Jim Brown</span>
                            <span class="voice-role">Programming Wizard / The Godfather of Code</span>
                        </footer>
                    </blockquote>
                    <blockquote class="voice-card">
                        <p>Well done and such fun tapping back into such fond creative memories.</p>
                        <footer>
                            <span class="voice-name">Paul J. Melmed, Ph.D.</span>
                            <span class="voice-role">Director of Education and Research / Co-Creator</span>
                            <span class="voice-tagline">Resident Shrink and Friend to all on LEGO Island</span>
                        </footer>
                    </blockquote>
                    <blockquote class="voice-card">
                        <p>That's awesome!</p>
                        <footer>
                            <span class="voice-name">Randy Yen-pang Chou</span>
                            <span class="voice-role">3D Programming / Emperor of Quoternia</span>
                        </footer>
                    </blockquote>
                    <blockquote class="voice-card">
                        <p>Fantastic! Love it.</p>
                        <footer>
                            <span class="voice-name">Kevin Byall</span>
                            <span class="voice-role">Highly Caffeinated Artist, Animator</span>
                        </footer>
                    </blockquote>
                    <blockquote class="voice-card">
                        <p>Great stuff!</p>
                        <footer>
                            <span class="voice-name">Dave Cherry</span>
                            <span class="voice-role">Artist, Animator. Works on Sundaes, too!</span>
                        </footer>
                    </blockquote>
                </div>
            </div>
        </div>
    </div>
</div>

<style>
#read-me-page h1 { margin: 0 0 16px; font-size: 26px; text-align: left; }
h2 { margin: 0 0 12px; font-size: 19px; }
.tab-buttons {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-bottom: 22px;
}

.tab-btn {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    background-color: var(--color-bg-card);
    border: 1px solid var(--color-border-medium);
    border-radius: 8px;
    padding: 9px 14px;
    color: var(--color-text-medium);
    font-size: 15px;
    font-weight: bold;
    cursor: pointer;
}

.tab-btn:hover { border-color: var(--color-text-muted); color: white; }
.tab-btn.active {
    background-color: var(--color-primary-surface);
    border-color: var(--color-primary);
    color: var(--color-primary);
}

.tab-icon {
    width: 40px;
    height: 40px;
    object-fit: cover;
    border-radius: 5px;
}

.tab-panel { display: none; text-align: left; }
.tab-panel.active { display: block; }
.tab-panel > p { font-size: 15px; line-height: 1.6; }
.tab-panel a { text-decoration: underline; text-underline-offset: 3px; }

/* Voices Section */
.voices-intro {
    color: var(--color-text-medium);
    font-size: 1em;
    margin-bottom: 24px;
    text-align: center;
    line-height: 1.6;
}

.voices-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 20px;
}

.voice-card {
    background: linear-gradient(135deg, var(--color-bg-card) 0%, var(--color-bg-elevated) 100%);
    border: 1px solid var(--color-border-dark);
    border-radius: 12px;
    padding: 24px 24px 20px;
    margin: 0;
    position: relative;
    transition: border-color 0.3s ease, transform 0.3s ease, box-shadow 0.3s ease;
}

.voice-card::before {
    content: '\201C';
    position: absolute;
    top: 12px;
    left: 16px;
    font-size: 3em;
    line-height: 1;
    color: var(--color-primary);
    opacity: 0.25;
    font-family: Georgia, serif;
}

.voice-card:hover {
    border-color: var(--color-primary);
    transform: translateY(-3px);
    box-shadow: 0 8px 24px rgba(255, 215, 0, 0.08);
}

.voice-card p {
    color: var(--color-text-medium);
    font-size: 15px;
    line-height: 1.7;
    margin: 8px 0 16px 0;
    font-style: italic;
}

.voice-card footer {
    padding-top: 12px;
    border-top: 1px solid var(--color-border-dark);
    text-align: right;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
}

.voice-name {
    color: var(--color-primary);
    font-size: 15px;
    font-weight: bold;
}

.voice-name::before {
    content: '— ';
}

.voice-role {
    color: var(--color-text-muted);
    font-size: 0.8em;
}

.voice-tagline {
    color: var(--color-text-muted);
    font-size: 13px;
    font-style: italic;
}

/* Manual Section */
.manual-container {
    display: flex;
    align-items: center;
    gap: 15px;
    justify-content: space-between;
    flex-wrap: wrap;
}

.manual-container p { font-size: 15px; margin: 0; }
.manual-open-btn small { display: block; margin-top: 6px; color: #ccc; font-weight: normal; }

.tab-panel .manual-open-btn {
    text-align: center;
    display: inline-block;
    padding: 12px 24px;
    background: var(--gradient-panel);
    border: 1px solid var(--color-primary);
    border-radius: 8px;
    color: var(--color-primary);
    font-size: 1em;
    font-weight: bold;
    text-decoration: none;
    transition: all 0.2s ease;
}

.manual-open-btn:hover {
    background: var(--gradient-hover);
    box-shadow: 0 0 10px rgba(255, 215, 0, 0.3);
}

/* Requirements Section */
.requirements-section {
    background-color: var(--color-bg-card);
    border: 1px solid var(--color-border-dark);
    border-radius: 8px;
    padding: 20px;
    margin-bottom: 15px;
}

.requirements-section h3 {
    color: var(--color-primary);
    font-size: 1.1em;
    margin: 0 0 12px 0;
}

.requirements-section p {
    color: var(--color-text-medium);
    font-size: 15px;
    line-height: 1.6;
    margin: 0 0 12px 0;
}

.requirements-section p:last-child {
    margin-bottom: 0;
}

.requirements-list {
    margin: 0;
    padding-left: 20px;
    color: var(--color-text-medium);
}

.requirements-list li {
    font-size: 15px;
    line-height: 1.6;
    margin-bottom: 8px;
}

.requirements-list li:last-child {
    margin-bottom: 0;
}

.requirements-list li strong {
    color: #e0e0e0;
}

.requirements-section .requirements-note {
    margin-top: 12px;
    font-size: 0.85em;
    color: var(--color-text-muted);
    font-style: italic;
}

@media (max-width: 680px) {
    .tab-btn { flex-direction: column; gap: 6px; padding: 8px 2px; font-size: 14px; }
    .tab-icon { width: 32px; height: 32px; }
    .voices-grid { grid-template-columns: 1fr; }
}
@media (max-width: 360px) {
    .tab-buttons { gap: 6px; }
    .tab-btn { font-size: 13px; }
}
</style>
