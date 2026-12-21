<script>
    import { onMount, onDestroy } from 'svelte';
    import { disposePreview } from './PreviewPanel.svelte';
    import { ActorRenderer } from '../../core/rendering/ActorRenderer.js';
    import { buildGlobalPartsMap, buildPartsMap, collectAllRois } from '../../core/formats/WdbParser.js';
    import { getWdb } from '../../core/wdbCache.js';
    import { ActorInfoInit, ActorPart, ActorDisplayNames, ActorVehicles, VehicleDisplayNames } from '../../core/savegame/actorConstants.js';
    import { Actor } from '../../core/savegame/constants.js';
    import { createSoundPlayer } from '../../core/audio.js';
    import EditorPreview from './EditorPreview.svelte';

    export let slot;
    export let onReady;
    export let onUpdate = () => {};

    let canvas;
    let disposed = false;
    let renderer = null;
    let loading = true;
    let error = null;

    // Cached WDB data
    let globalPartsMap = null;
    let globalTextures = null;
    let vehiclePartsMap = null;
    let vehicleTextures = null;

    export let actorIndex = 0;
    let loadedActorKey = null;
    let showVehicle = false;

    const soundPlayer = createSoundPlayer();

    $: actorInfo = ActorInfoInit[actorIndex];
    const actions = {
        [Actor.PEPPER]: 'Change hat',
        [Actor.MAMA]: 'Change sound',
        [Actor.PAPA]: 'Change movement',
        [Actor.NICK]: 'Change color',
        [Actor.LAURA]: 'Change mood'
    };
    const parts = [
        [ActorPart.INFOHAT, 'Hat'], [ActorPart.INFOGRON, 'Shirt'],
        [ActorPart.ARMLFT, 'Left arm'], [ActorPart.ARMRT, 'Right arm'],
        [ActorPart.LEGLFT, 'Left leg'], [ActorPart.LEGRT, 'Right leg']
    ];
    let selectedPart = ActorPart.INFOGRON;
    $: player = slot.header.actorId;
    $: canEdit = player !== Actor.PEPPER || actorInfo.parts[ActorPart.INFOHAT].partNameIndices;
    $: charState = slot?.characters?.[actorIndex];
    $: vehicleInfo = ActorVehicles[actorIndex] || null;
    $: vehicleName = vehicleInfo ? VehicleDisplayNames[vehicleInfo.vehicleModel] : null;

    $: isDefault = actorInfo && charState &&
        charState.sound === actorInfo.sound &&
        charState.move === actorInfo.move &&
        charState.mood === actorInfo.mood &&
        charState.hatPartNameIndex === actorInfo.parts[1].partNameIndex &&
        charState.hatNameIndex === actorInfo.parts[1].nameIndex &&
        charState.infogronNameIndex === actorInfo.parts[2].nameIndex &&
        charState.armlftNameIndex === actorInfo.parts[4].nameIndex &&
        charState.armrtNameIndex === actorInfo.parts[5].nameIndex &&
        charState.leglftNameIndex === actorInfo.parts[8].nameIndex &&
        charState.legrtNameIndex === actorInfo.parts[9].nameIndex;

    function actorKey(slotNumber, idx, cs, vehicle) {
        return `${slotNumber}-${idx}-${cs.hatPartNameIndex}-${cs.hatNameIndex}-${cs.infogronNameIndex}-${cs.armlftNameIndex}-${cs.armrtNameIndex}-${cs.leglftNameIndex}-${cs.legrtNameIndex}-${cs.mood}-${vehicle}`;
    }

    onMount(async () => {
        try {
            const { wdbParser, wdbData } = await getWdb();
            if (disposed) return;

            if (wdbData.globalParts) {
                globalPartsMap = buildGlobalPartsMap(wdbData.globalParts);
                // Merge global textures (chest/face textures) with global parts textures (hat textures etc.)
                globalTextures = [
                    ...(wdbData.globalTextures || []),
                    ...(wdbData.globalParts.textures || [])
                ];
            } else {
                throw new Error('No global parts found in WORLD.WDB');
            }

            // Collect vehicle model names needed
            const neededVehicles = new Set();
            for (const v of Object.values(ActorVehicles)) {
                neededVehicles.add(v.vehicleModel.toLowerCase());
            }

            // Vehicle geometries are stored as models (not parts) in WDB worlds.
            // Scan worlds for matching model entries, parse model data, and
            // collect all ROIs (root + children) with resolved LODs.
            const vModelsMap = new Map();
            const vTextures = [];
            for (const world of wdbData.worlds) {
                let worldPartsMap = null;
                for (const model of world.models) {
                    const modelKey = model.name.toLowerCase();
                    if (!neededVehicles.has(modelKey) || vModelsMap.has(modelKey)) continue;
                    const modelData = wdbParser.parseModelData(model.dataOffset);
                    const roi = modelData.roi;
                    if (!roi) continue;

                    // Build world parts map lazily (needed for shared LOD resolution)
                    if (!worldPartsMap) {
                        worldPartsMap = buildPartsMap(wdbParser, world.parts);
                    }

                    const rois = collectAllRois(roi, worldPartsMap);

                    if (rois.length > 0) {
                        vModelsMap.set(modelKey, rois);
                    }
                    if (modelData.textures) {
                        vTextures.push(...modelData.textures);
                    }
                }
            }
            vehiclePartsMap = vModelsMap;
            vehicleTextures = vTextures;

            renderer = new ActorRenderer(canvas);
            loadCurrentActor();
            onReady(renderer);
            loading = false;
        } catch (e) {
            console.error('ActorEditor initialization error:', e);
            error = true;
            loading = false;
        }
    });

    onDestroy(() => {
        disposed = true;
        disposePreview(renderer);
        soundPlayer.dispose();
    });

    // Reload actor when index, character state, or vehicle toggle changes
    $: if (renderer && !loading && !error && actorInfo && charState) {
        if (actorKey(slot?.slotNumber, actorIndex, charState, showVehicle) !== loadedActorKey) {
            loadCurrentActor();
        }
    }

    function loadCurrentActor() {
        if (!renderer || !globalPartsMap || !slot?.characters) return;

        const activeVehicle = showVehicle ? vehicleInfo : null;
        renderer.loadActor(
            actorIndex, slot.characters, globalPartsMap, globalTextures,
            activeVehicle ? vehiclePartsMap : null,
            activeVehicle ? vehicleTextures : null,
            activeVehicle
        );
        loadedActorKey = actorKey(slot?.slotNumber, actorIndex, slot.characters[actorIndex], showVehicle);
    }

    function handleCanvasClick(event) {
        if (!renderer || !slot?.characters || !charState) return;
        if (event && renderer.wasDragged()) return;

        const playerId = slot.header?.actorId;
        let acted = false;
        let clickMove = charState.move;

        switch (playerId) {
            case Actor.PEPPER: switchVariant(); acted = true; break;
            case Actor.MAMA: cycleField('sound', 9); acted = true; break;
            case Actor.PAPA:
                cycleField('move', 4);
                clickMove = (charState.move + 1) % 4;
                acted = true;
                break;
            case Actor.NICK: acted = switchColor(event); break;
            case Actor.LAURA: cycleField('mood', 4); acted = true; break;
        }

        if (!acted) return;

        // Play click sound (Mama plays the *new* sound after cycling)
        const soundIdx = playerId === Actor.MAMA
            ? (charState.sound + 1) % 9
            : charState.sound;
        soundPlayer.play(`ClickSound${soundIdx}`);

        // Laura additionally plays a mood sound
        if (playerId === Actor.LAURA) {
            soundPlayer.play(`MoodSound${(charState.mood + 1) % 4}`);
        }

        // Queue click animation — consumed by loadAnimationForActor
        renderer.queueClickAnimation(clickMove);

        // Sound/move changes don't affect the actorKey, so the reactive block
        // won't trigger a model reload. Play the click animation directly.
        // For visual changes (hat/color/mood), the reactive block will call
        // loadCurrentActor → loadAnimationForActor, which consumes the queue.
        if (playerId === Actor.MAMA || playerId === Actor.PAPA) {
            renderer.loadAnimationForActor(actorIndex, charState.mood);
        }
    }

    function cycleField(field, count, fallback = 0) {
        const characterIndex = actorIndex;
        onUpdate(save => {
            const current = save.characters[characterIndex][field] ?? fallback;
            return { character: { characterIndex, field, value: (current + 1) % count } };
        });
    }

    function switchVariant() {
        const part = actorInfo.parts[ActorPart.INFOHAT];
        if (part.partNameIndices) cycleField('hatPartNameIndex', part.partNameIndices.length);
    }

    function switchColor(event) {
        let partIdx = event ? renderer.getClickedPart(event) : selectedPart;
        if (partIdx < 0) return false;

        // Remap clicked part to the part that owns its color
        // (matches SwitchColor in legocharactermanager.cpp)
        if (partIdx === ActorPart.CLAWLFT) partIdx = ActorPart.ARMLFT;
        else if (partIdx === ActorPart.CLAWRT) partIdx = ActorPart.ARMRT;
        else if (partIdx === ActorPart.HEAD) partIdx = ActorPart.INFOHAT;
        else if (partIdx === ActorPart.BODY) partIdx = ActorPart.INFOGRON;

        // Map part index to the save field
        const fieldMap = {
            [ActorPart.INFOHAT]: 'hatNameIndex',
            [ActorPart.INFOGRON]: 'infogronNameIndex',
            [ActorPart.ARMLFT]: 'armlftNameIndex',
            [ActorPart.ARMRT]: 'armrtNameIndex',
            [ActorPart.LEGLFT]: 'leglftNameIndex',
            [ActorPart.LEGRT]: 'legrtNameIndex'
        };

        const field = fieldMap[partIdx];
        if (!field) return false;

        const part = actorInfo.parts[partIdx];
        if (!part.nameIndices) return false;

        cycleField(field, part.nameIndices.length, part.nameIndex);
        return true;
    }

    function resetActor() {
        const i = actorIndex;
        const p = actorInfo.parts;
        onUpdate({
            character: [
                { characterIndex: i, field: 'sound', value: actorInfo.sound },
                { characterIndex: i, field: 'move', value: actorInfo.move },
                { characterIndex: i, field: 'mood', value: actorInfo.mood },
                { characterIndex: i, field: 'hatPartNameIndex', value: p[1].partNameIndex },
                { characterIndex: i, field: 'hatNameIndex', value: p[1].nameIndex },
                { characterIndex: i, field: 'infogronNameIndex', value: p[2].nameIndex },
                { characterIndex: i, field: 'armlftNameIndex', value: p[4].nameIndex },
                { characterIndex: i, field: 'armrtNameIndex', value: p[5].nameIndex },
                { characterIndex: i, field: 'leglftNameIndex', value: p[8].nameIndex },
                { characterIndex: i, field: 'legrtNameIndex', value: p[9].nameIndex }
            ]
        });
    }
</script>

<EditorPreview
    count={ActorInfoInit.length}
    nameDisplay={ActorDisplayNames[actorIndex] || actorInfo.name}
    index={actorIndex}
    onSelect={i => { actorIndex = i; showVehicle = false; }}
    action={canEdit ? actions[player] : ''}
    hint={canEdit ? (player === Actor.NICK ? 'Choose a body part to change its color.' : 'Drag to rotate. Select the actor to make a change.')
        : 'This actor has no alternate hats. Choose a different character under Player.'}
    onResetCamera={() => renderer?.resetView()}
    onCanvasReady={(el) => canvas = el}
    {loading}
    {error}
    onCanvasClick={handleCanvasClick}
    showReset={!isDefault && !loading && !error}
    onReset={resetActor}
>
    <svelte:fragment slot="options">
        {#if player === Actor.NICK}
            <select bind:value={selectedPart} aria-label="Body part">
                {#each parts as [id, label]}
                    <option value={id}>{label}</option>
                {/each}
            </select>
        {/if}
    </svelte:fragment>
    <svelte:fragment slot="side-buttons">
        {#if vehicleInfo}
            <button type="button" class="side-btn" class:active={showVehicle}
                aria-pressed={showVehicle} onclick={() => showVehicle = !showVehicle}
                aria-label="Show {vehicleName}" title="{showVehicle ? 'Hide' : 'Show'} {vehicleName}">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M4 12.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm8 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5.5 11h5V9.5L13 8l-1-3H4L2.5 8l2.5 1.5V11h.5z"/>
                </svg>
            </button>
        {/if}
    </svelte:fragment>
</EditorPreview>
