<script>
    import { onMount, onDestroy } from 'svelte';
    import { disposePreview } from './PreviewPanel.svelte';
    import { BuildingRenderer } from '../../core/rendering/BuildingRenderer.js';
    import { buildPartsMap, collectAllRois } from '../../core/formats/WdbParser.js';
    import { getWdb } from '../../core/wdbCache.js';
    import {
        BuildingInfoInit, BuildingDisplayNames, BuildingVariants,
        MAX_SOUND, MAX_MOVE, MAX_MOOD, MAX_VARIANT,
        BUILDING_SOUND_OFFSET, BUILDING_MOOD_SOUND_OFFSET,
        BuildingFlags, BuildingAnimationId, HAUS1_INDEX
    } from '../../core/savegame/buildingConstants.js';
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

    // Cached WDB data: modelName -> { rois, textures }
    let buildingModelsMap = null;

    export let buildingIndex = 0;
    let loadedBuildingKey = null;

    const soundPlayer = createSoundPlayer();

    $: buildingState = slot?.buildings?.[buildingIndex];
    function actionFor(player, flags, index) {
        if (player === Actor.PEPPER && index === HAUS1_INDEX && (flags & BuildingFlags.c_hasVariants)) return 'Change house style';
        if (player === Actor.MAMA && (flags & BuildingFlags.c_hasSounds)) return 'Change sound';
        if (player === Actor.PAPA && (flags & BuildingFlags.c_hasMoves) && MAX_MOVE[index]) return 'Change movement';
        if (player === Actor.LAURA && (flags & BuildingFlags.c_hasMoods)) return 'Change mood';
        return '';
    }
    $: buildingInfo = BuildingInfoInit[buildingIndex];
    $: variant = buildingIndex === HAUS1_INDEX ? BuildingVariants[slot.nextVariant] : null;
    $: action = actionFor(slot.header.actorId, buildingInfo.flags, buildingIndex);
    $: hasCustomization = buildingInfo && (buildingInfo.flags & (BuildingFlags.c_hasSounds | BuildingFlags.c_hasMoves | BuildingFlags.c_hasMoods | BuildingFlags.c_hasVariants)) !== 0;

    $: isDefault = buildingState && (() => {
        const def = BuildingInfoInit[buildingIndex];
        if (!def) return true;
        const fieldsMatch = buildingState.sound === def.sound &&
            buildingState.move === def.move &&
            buildingState.mood === def.mood &&
            buildingState.counter === def.counter;
        if (buildingIndex === HAUS1_INDEX) {
            return fieldsMatch && (slot?.nextVariant === 0);
        }
        return fieldsMatch;
    })();

    function buildingKey(slotNumber, idx, nextVariant) {
        const nv = idx === HAUS1_INDEX ? nextVariant : 0;
        return `${slotNumber}-${idx}-${nv}`;
    }

    onMount(async () => {
        try {
            const { wdbParser, wdbData } = await getWdb();
            if (disposed) return;

            // Collect all building model names we need
            const neededModels = new Set();
            for (const info of BuildingInfoInit) {
                neededModels.add(info.name.toLowerCase());
            }
            // Also need haus variant models
            for (const v of BuildingVariants) {
                neededModels.add(v.toLowerCase());
            }

            // Global textures (needed for some building meshes)
            const globalTextures = [
                ...(wdbData.globalTextures || []),
                ...(wdbData.globalParts?.textures || [])
            ];

            // Scan worlds for building models, like ActorEditor does for vehicles.
            // Buildings live in multiple worlds: Isle, ACT1, ACT2, ACT3, etc.
            // Prefer Isle world, fall back to ACT1 for buildings not in Isle.
            const modelsMap = new Map();
            for (const world of wdbData.worlds) {
                let worldPartsMap = null;
                for (const model of world.models) {
                    const modelKey = model.name.toLowerCase();
                    if (!neededModels.has(modelKey) || modelsMap.has(modelKey)) continue;

                    const modelData = wdbParser.parseModelData(model.dataOffset);
                    const roi = modelData.roi;
                    if (!roi) continue;

                    if (!worldPartsMap) {
                        worldPartsMap = buildPartsMap(wdbParser, world.parts);
                    }

                    const rois = collectAllRois(roi, worldPartsMap);

                    if (rois.length > 0) {
                        // Merge model-specific textures with globals
                        const textures = [
                            ...globalTextures,
                            ...(modelData.textures || [])
                        ];
                        modelsMap.set(modelKey, { rois, textures });
                    }
                }
            }

            buildingModelsMap = modelsMap;

            renderer = new BuildingRenderer(canvas);
            loadCurrentBuilding();
            onReady(renderer);
            loading = false;
        } catch (e) {
            console.error('BuildingEditor initialization error:', e);
            error = true;
            loading = false;
        }
    });

    onDestroy(() => {
        disposed = true;
        disposePreview(renderer);
        soundPlayer.dispose();
    });

    // Reload building when index or variant changes (not sound/move/mood)
    $: if (renderer && !loading && !error && buildingState) {
        if (buildingKey(slot?.slotNumber, buildingIndex, slot?.nextVariant) !== loadedBuildingKey) {
            loadCurrentBuilding();
        }
    }

    function loadCurrentBuilding() {
        if (!renderer || !buildingModelsMap || !buildingState) return;

        // For haus1, use the variant name from BuildingVariants
        let modelName = buildingInfo.name.toLowerCase();
        if (buildingIndex === HAUS1_INDEX && slot?.nextVariant !== null && slot?.nextVariant !== undefined) {
            modelName = (BuildingVariants[slot.nextVariant] || buildingInfo.name).toLowerCase();
        }

        const modelData = buildingModelsMap.get(modelName);
        if (modelData) {
            renderer.loadBuilding(modelData.rois, modelData.textures);
        } else {
            renderer.clearModel();
        }

        loadedBuildingKey = buildingKey(slot?.slotNumber, buildingIndex, slot?.nextVariant);

        // Play queued click animation if any
        renderer.playQueuedAnimation();
    }

    function handleCanvasClick(event) {
        if (!renderer || !slot?.buildings || !buildingState) return;
        if (event && renderer.wasDragged()) return;

        const playerId = slot.header?.actorId;
        if (!hasCustomization) return;

        const flags = buildingInfo.flags;
        const canSound = (flags & BuildingFlags.c_hasSounds) !== 0;
        const canMove = (flags & BuildingFlags.c_hasMoves) !== 0;

        // Perform the character-specific switch operation.
        // In the game, ClickSound + ClickAnimation always run after
        // Switch* regardless of whether the switch changed anything.
        switch (playerId) {
            case Actor.PEPPER: switchVariant(); break;
            case Actor.MAMA: if (canSound) cycleField('sound', MAX_SOUND); break;
            case Actor.PAPA:
                if (canMove && MAX_MOVE[buildingIndex]) cycleField('move', MAX_MOVE[buildingIndex]);
                break;
            case Actor.NICK: break; // Buildings don't support color
            case Actor.LAURA:
                if (flags & BuildingFlags.c_hasMoods) cycleField('mood', MAX_MOOD);
                break;
        }

        // ClickSound — plays if building has c_hasSounds.
        // SwitchMood calls ClickSound(TRUE) then ClickSound(FALSE) — both.
        if (canSound) {
            if (playerId === Actor.LAURA) {
                // ClickSound(TRUE): mood-based sound (objectId = newMood + 66)
                const newMood = (buildingState.mood + 1) % MAX_MOOD;
                soundPlayer.play(`MoodSound${newMood}`);
            }

            // ClickSound(FALSE): regular click sound (objectId = sound + 60)
            const soundIdx = playerId === Actor.MAMA
                ? (buildingState.sound + 1) % MAX_SOUND
                : buildingState.sound;
            const soundObjectId = soundIdx + BUILDING_SOUND_OFFSET;
            // objectIds 60-63 = PlantSound4-7, 64-65 = BuildingSound4-5
            if (soundObjectId <= 63) {
                soundPlayer.play(`PlantSound${soundIdx + 4}`);
            } else {
                soundPlayer.play(`BuildingSound${soundIdx}`);
            }
        }

        // ClickAnimation — plays if building has c_hasMoves
        if (canMove && BuildingAnimationId[buildingIndex] > 0) {
            const move = playerId === Actor.PAPA
                ? (buildingState.move + 1) % MAX_MOVE[buildingIndex]
                : buildingState.move;
            renderer.queueClickAnimation(buildingIndex, move);

            // Model only reloads for Pepper variant switch on haus1;
            // in all other cases play animation directly
            if (playerId !== Actor.PEPPER || buildingIndex !== HAUS1_INDEX) {
                renderer.playQueuedAnimation();
            }
        }
    }

    function switchVariant() {
        // Only haus1 (index 12) supports variants
        if (buildingIndex !== HAUS1_INDEX) return false;
        if (!(buildingInfo.flags & BuildingFlags.c_hasVariants)) return false;

        onUpdate(save => ({ nextVariant: ((save.nextVariant ?? 0) + 1) % MAX_VARIANT }));
        return true;
    }

    function cycleField(field, count) {
        const index = buildingIndex;
        onUpdate(save => {
            const value = (save.buildings[index][field] + 1) % count;
            return { building: { buildingIndex: index, field, value } };
        });
    }

    function resetBuilding() {
        const def = BuildingInfoInit[buildingIndex];
        if (!def) return;

        const updates = {
            building: [
                { buildingIndex, field: 'sound', value: def.sound },
                { buildingIndex, field: 'move', value: def.move },
                { buildingIndex, field: 'mood', value: def.mood },
                { buildingIndex, field: 'counter', value: def.counter }
            ]
        };

        if (buildingIndex === HAUS1_INDEX) {
            updates.nextVariant = 0;
        }

        onUpdate(updates);
    }
</script>

<EditorPreview
    count={BuildingDisplayNames.length}
    nameDisplay="{BuildingDisplayNames[buildingIndex]}{variant ? ` (${variant})` : ''}"
    index={buildingIndex}
    onSelect={i => buildingIndex = i}
    {action}
    hint={!hasCustomization ? 'Try the Store, Bank, Post Office or a house to make changes.'
        : action ? 'Drag to rotate. Select the building to make a change.'
        : 'Choose Mama, Papa or Laura under Player to edit this building.'}
    onResetCamera={() => renderer?.resetView()}
    onCanvasReady={(el) => canvas = el}
    {loading}
    {error}
    onCanvasClick={handleCanvasClick}
    showReset={!isDefault && !loading && !error}
    onReset={resetBuilding}
/>
