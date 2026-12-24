<script>
    import { onMount, onDestroy } from 'svelte';
    import { disposePreview } from './PreviewPanel.svelte';
    import { VehiclePartRenderer } from '../../core/rendering/VehiclePartRenderer.js';
    import { findRoi, buildPartsMap } from '../../core/formats/WdbParser.js';
    import { getWdb } from '../../core/wdbCache.js';
    import {
        LegoColorNames,
        VehicleWorlds,
        VehicleModels,
        VehicleNames,
        VehiclePartColors,
        TexturedParts,
        Act1PlaneIndices
    } from '../../core/savegame/constants.js';
    import { squareTexture } from '../../core/savegame/imageQuantizer.js';
    import { parseTex } from '../../core/formats/TexParser.js';
    import { fetchTexture } from '../../core/assetLoader.js';
    import EditorPreview from './EditorPreview.svelte';
    import TexturePickerModal from './TexturePickerModal.svelte';

    export let slot;
    export let onReady;
    export let onUpdate = () => {};

    // Build flat list of all parts across all vehicles
    const vehicleList = ['dunebuggy', 'helicopter', 'jetski', 'racecar'];
    const allParts = vehicleList.flatMap(v =>
        (VehiclePartColors[v] || []).map(p => ({ ...p, vehicle: v }))
    );

    let canvas;
    let disposed = false;
    let renderer = null;
    let loading = true;
    let error = null;
    let partError = null;

    // Cached WDB data
    let wdbParser = null;
    let wdbData = null;

    export let globalIndex = 0;

    // Track current loaded part to avoid redundant reloads
    let loadedPartKey = null;

    // Texture modal state
    let showTextureModal = false;
    let texturePalette = null;
    let wdbTexture = null;
    let preloadedDefaults = null;

    // Current part info from flat list
    $: currentEntry = allParts[globalIndex];
    $: vehicle = currentEntry?.vehicle || 'dunebuggy';
    $: currentPart = currentEntry;

    // Get current color from slot variables
    $: currentColorValue = currentPart
        ? slot?.variables?.get(currentPart.variable)?.value || currentPart.defaultColor
        : 'lego red';

    // Check if current color differs from default
    $: isDefaultColor = currentPart && currentColorValue === currentPart.defaultColor;

    // Texture info for current part (if it's a textured part)
    $: textureInfo = currentPart ? TexturedParts[currentPart.part] || null : null;

    // Check if vehicle has a plane in Act1State (vehicle is placed in world)
    $: vehicleHasPlane = (() => {
        if (!textureInfo || !slot?.act1State) return false;
        const planeIdx = Act1PlaneIndices[textureInfo.vehicle];
        return planeIdx !== undefined && slot.act1State.planes[planeIdx]?.nameLength > 0;
    })();

    // Can edit texture: part has texture info AND vehicle plane exists in Act1State
    $: canEditTexture = textureInfo && vehicleHasPlane;

    onMount(async () => {
        try {
            const result = await getWdb();
            if (disposed) return;
            wdbParser = result.wdbParser;
            wdbData = result.wdbData;

            // Initialize renderer
            renderer = new VehiclePartRenderer(canvas);

            // Load initial part
            await loadCurrentPart();
            if (disposed) return;

            onReady(renderer);
            loading = false;
        } catch (e) {
            console.error('VehiclePartColorEditor initialization error:', e);
            error = true;
            loading = false;
        }
    });

    onDestroy(() => {
        disposed = true;
        disposePreview(renderer);
    });

    // Reload part when index or slot changes
    $: if (renderer && !loading && !error && currentPart) {
        const partKey = `${slot?.slotNumber}-${vehicle}-${globalIndex}`;
        if (partKey !== loadedPartKey) {
            loadCurrentPart();
        }
    }

    // Reapply stored textures when the save buffer changes.
    $: if (renderer && !loading && !error && textureInfo && wdbTexture) {
        const key = textureInfo.textureName.toLowerCase();
        renderer.updateTexture(key, slot.act1State?.textures?.get(key) || wdbTexture);
    }

    // Check if current texture matches the WDB default.
    // Declared after the loadCurrentPart block: Svelte 5 runs legacy $: effects
    // in source order, and wdbTexture must be set before this evaluates.
    function isTextureDefault(info, wdbTex, act1Textures) {
        if (!info || !wdbTex || !act1Textures) return true;
        const act1Tex = act1Textures.get(info.textureName.toLowerCase());
        if (!act1Tex) return true;
        if (act1Tex.pixels.length !== wdbTex.pixels.length) return false;
        for (let i = 0; i < act1Tex.pixels.length; i++) {
            if (act1Tex.pixels[i] !== wdbTex.pixels[i]) return false;
        }
        return true;
    }

    $: isDefaultTexture = isTextureDefault(textureInfo, wdbTexture, slot?.act1State?.textures);

    // Update color when variable changes (without reloading geometry)
    $: if (renderer && !loading && !error && currentColorValue && loadedPartKey) {
        renderer.updateColor(currentColorValue);
    }

    async function loadCurrentPart() {
        if (!wdbData || !wdbParser || !currentPart || !renderer) return;

        partError = null;
        texturePalette = null;
        preloadedDefaults = null;
        const partKey = `${slot?.slotNumber}-${vehicle}-${globalIndex}`;

        try {
            const worldName = VehicleWorlds[vehicle];
            const modelName = VehicleModels[vehicle];

            // Find the vehicle world
            const world = wdbData.worlds.find(w => w.name === worldName);
            if (!world) {
                partError = `World ${worldName} not found`;
                return;
            }

            // Find the vehicle model
            const model = world.models.find(m =>
                m.name.toLowerCase() === modelName.toLowerCase()
            );
            if (!model) {
                partError = `Model ${modelName} not found`;
                return;
            }

            // Parse model data
            const modelData = wdbParser.parseModelData(model.dataOffset);

            // Find the part ROI
            const partRoi = findRoi(modelData.roi, currentPart.part);
            if (!partRoi) {
                partError = `Part not found`;
                return;
            }

            // Build parts map for shared LOD resolution
            const partsMap = buildPartsMap(wdbParser, world.parts);

            // Build texture list, merging Act1State texture if available
            let textures = modelData.textures || [];
            if (textureInfo && slot?.act1State?.textures) {
                const texKey = textureInfo.textureName.toLowerCase();
                const act1Tex = slot.act1State.textures.get(texKey);
                if (act1Tex) {
                    const existingIdx = textures.findIndex(t => t.name?.toLowerCase() === texKey);
                    if (existingIdx >= 0) {
                        textures = [...textures];
                        textures[existingIdx] = { ...act1Tex, name: texKey };
                    } else {
                        textures = [...textures, { ...act1Tex, name: texKey }];
                    }
                }
            }

            // Extract palette from the WDB texture (the ground truth) for the
            // texture picker modal. The game's LoadBits() only overwrites pixel
            // data on the DirectDraw surface — the palette always stays from the
            // original WDB load. So custom pixel indices must reference THIS palette.
            if (textureInfo) {
                const texKey = textureInfo.textureName.toLowerCase();
                const wdbTex = (modelData.textures || []).find(t => t.name === texKey);
                if (wdbTex) {
                    texturePalette = wdbTex.palette;
                    wdbTexture = squareTexture(wdbTex);
                } else {
                    wdbTexture = null;
                }
            } else {
                wdbTexture = null;
            }

            // Load part with current color, textures, and parts map for shared LOD lookup
            renderer.loadPartWithColor(partRoi, currentColorValue, textures, partsMap)
            loadedPartKey = partKey;

            // Preload default .tex files in background for the texture picker
            if (textureInfo) {
                preloadDefaultTextures(textureInfo);
            }
        } catch (e) {
            console.error('Failed to load part:', e);
            partError = e.message;
        }
    }

    async function preloadDefaultTextures(info) {
        const results = await Promise.allSettled(info.texFiles.map(async (texFile) => {
            const buffer = await fetchTexture(texFile);
            if (!buffer) return null;
            const parsed = parseTex(buffer);
            if (parsed.textures.length > 0) {
                return { name: texFile, ...parsed.textures[0] };
            }
            return null;
        }));
        // Only apply if textureInfo hasn't changed since we started
        if (textureInfo === info) {
            preloadedDefaults = results.flatMap(r => r.status === 'fulfilled' && r.value ? [r.value] : []);
        }
    }

    function cycleColor(event) {
        if (!currentPart || partError) return;
        if (event && renderer?.wasDragged()) return;

        const { variable, defaultColor } = currentPart;
        onUpdate(save => {
            const color = save.variables.get(variable)?.value || defaultColor;
            const next = (LegoColorNames.indexOf(color) + 1) % LegoColorNames.length;
            return { variable: { name: variable, value: LegoColorNames[next] } };
        });
    }

    function resetColor() {
        if (!currentPart) return;

        const update = {
            variable: {
                name: currentPart.variable,
                value: currentPart.defaultColor
            }
        };

        // Reset texture to WDB default (equivalent to WriteDefaultTexture in the game).
        // wdbTexture is already squared when cached in loadCurrentPart().
        if (canEditTexture && wdbTexture && renderer) {
            update.texture = {
                textureName: textureInfo.textureName,
                textureData: wdbTexture
            };
        }

        onUpdate(update);
    }

    function openTexturePicker() {
        if (!canEditTexture) return;
        showTextureModal = true;
    }

    function handleTextureSelect(textureData) {
        if (!textureInfo || !renderer) return;

        // Square the texture for game compatibility — the game's DirectDraw
        // surfaces are always square, and LoadBits() expects matching dimensions.
        // No-op if already square.
        const saveData = squareTexture(textureData);

        // Save to file
        onUpdate({
            texture: {
                textureName: textureInfo.textureName,
                textureData: saveData
            }
        });

        showTextureModal = false;
    }

</script>

<EditorPreview
    count={allParts.length}
    index={globalIndex}
    indexDisplay={VehicleNames[vehicle]}
    nameDisplay={currentPart?.label}
    onSelect={i => globalIndex = i}
    action="Change color"
    hint="Drag to rotate. Select the part to change its color."
    onResetCamera={() => renderer?.resetView()}
    onCanvasReady={(el) => canvas = el}
    {loading}
    {error}
    secondaryError={partError}
    onCanvasClick={cycleColor}
    showReset={(!isDefaultColor || !isDefaultTexture) && !loading && !error && !partError}
    onReset={resetColor}
>
    <svelte:fragment slot="side-buttons">
        {#if textureInfo}
            <button type="button" class="side-btn" class:tooltip-trigger={!canEditTexture} onclick={openTexturePicker}
                aria-label="Edit texture" aria-disabled={!canEditTexture} title={canEditTexture ? 'Edit texture' : null}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M14.5 2.5a1.5 1.5 0 0 0-3 0v1h-2v-1a1.5 1.5 0 0 0-3 0v1h-2v-1a1.5 1.5 0 0 0-3 0v2h1v2h-1v2h1v2h-1v2a1.5 1.5 0 0 0 3 0v-1h2v1a1.5 1.5 0 0 0 3 0v-1h2v1a1.5 1.5 0 0 0 3 0v-2h-1v-2h1v-2h-1v-2h1v-2zm-3 2h-2v2h2v-2zm-5 0h-2v2h2v-2zm0 4h-2v2h2v-2zm5 0h-2v2h2v-2z"/>
                </svg>
                {#if !canEditTexture}
                    <span class="tooltip-content">You can change this texture once you’ve built the {VehicleNames[vehicle].toLowerCase()} in the game.</span>
                {/if}
            </button>
        {/if}
    </svelte:fragment>
</EditorPreview>

{#if showTextureModal && textureInfo}
    <TexturePickerModal
        {textureInfo}
        palette={texturePalette}
        defaults={preloadedDefaults}
        onSelect={handleTextureSelect}
        onClose={() => showTextureModal = false}
    />
{/if}
