<script>
    import { onMount, onDestroy } from 'svelte';
    import { disposePreview } from './PreviewPanel.svelte';
    import { PlantRenderer } from '../../core/rendering/PlantRenderer.js';
    import { buildGlobalPartsMap, buildPartsMap } from '../../core/formats/WdbParser.js';
    import { getWdb } from '../../core/wdbCache.js';
    import {
        PlantInfoInit, PlantVariantNames, PlantColorNames,
        MAX_SOUND, MAX_MOVE, MAX_MOOD, MAX_COLOR, MAX_VARIANT,
        PLANT_SOUND_OFFSET
    } from '../../core/savegame/plantConstants.js';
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
    let plantPartsMap = null;
    let plantTextures = null;

    export let plantIndex = 0;
    let loadedPlantKey = null;

    const soundPlayer = createSoundPlayer();

    $: plantState = slot?.plants?.[plantIndex];
    const actions = {
        [Actor.PEPPER]: 'Change plant type',
        [Actor.MAMA]: 'Change sound',
        [Actor.PAPA]: 'Change movement',
        [Actor.NICK]: 'Change color',
        [Actor.LAURA]: 'Change mood'
    };

    $: isDefault = plantState && (() => {
        const def = PlantInfoInit[plantIndex];
        return def &&
            plantState.variant === def.variant &&
            plantState.sound === def.sound &&
            plantState.move === def.move &&
            plantState.mood === def.mood &&
            plantState.color === def.color &&
            plantState.counter === def.counter;
    })();

    function plantKey(slotNumber, idx, ps) {
        if (!ps) return '';
        return `${slotNumber}-${idx}-${ps.variant}-${ps.color}-${ps.mood}-${ps.counter}`;
    }

    onMount(async () => {
        try {
            const { wdbParser, wdbData } = await getWdb();
            if (disposed) return;

            // Plant LODs are stored in ISLE world parts and/or global parts
            const partsMap = new Map();

            // Add global parts first
            if (wdbData.globalParts) {
                const globalMap = buildGlobalPartsMap(wdbData.globalParts);
                for (const [k, v] of globalMap) {
                    partsMap.set(k, v);
                }
            }

            // Scan ISLE world parts for plant LODs
            for (const world of wdbData.worlds) {
                if (world.name.toUpperCase() === 'ISLE') {
                    const worldMap = buildPartsMap(wdbParser, world.parts);
                    for (const [k, v] of worldMap) {
                        if (!partsMap.has(k)) {
                            partsMap.set(k, v);
                        }
                    }
                    break;
                }
            }

            plantPartsMap = partsMap;

            // Collect textures from global parts
            plantTextures = [
                ...(wdbData.globalTextures || []),
                ...(wdbData.globalParts?.textures || [])
            ];

            renderer = new PlantRenderer(canvas);
            loadCurrentPlant();
            onReady(renderer);
            loading = false;
        } catch (e) {
            console.error('PlantEditor initialization error:', e);
            error = true;
            loading = false;
        }
    });

    onDestroy(() => {
        disposed = true;
        disposePreview(renderer);
        soundPlayer.dispose();
    });

    // Reload plant when index or state changes
    $: if (renderer && !loading && !error && plantState) {
        if (plantKey(slot?.slotNumber, plantIndex, plantState) !== loadedPlantKey) {
            loadCurrentPlant();
        }
    }

    function loadCurrentPlant() {
        if (!renderer || !plantPartsMap || !plantState) return;

        renderer.loadPlant(plantState.variant, plantState.color, plantPartsMap, plantTextures);
        loadedPlantKey = plantKey(slot?.slotNumber, plantIndex, plantState);

        // Play queued click animation if any
        renderer.playQueuedAnimation();
    }

    function handleCanvasClick(event) {
        if (!renderer || !slot?.plants || !plantState) return;
        if (event && renderer.wasDragged()) return;

        const playerId = slot.header?.actorId;
        let acted = false;

        switch (playerId) {
            case Actor.PEPPER: cycleField('variant', MAX_VARIANT); acted = true; break;
            case Actor.MAMA: cycleField('sound', MAX_SOUND); acted = true; break;
            case Actor.PAPA: cycleField('move'); acted = true; break;
            case Actor.NICK: cycleField('color', MAX_COLOR); acted = true; break;
            case Actor.LAURA: cycleField('mood', MAX_MOOD); acted = true; break;
        }

        if (!acted) return;

        // Play click sound: objectId = sound + 56
        const soundIdx = playerId === Actor.MAMA
            ? (plantState.sound + 1) % MAX_SOUND
            : plantState.sound;
        const soundObjectId = soundIdx + PLANT_SOUND_OFFSET;
        // ClickSound6/7/8 cover objectIds 56-58, PlantSound3-7 cover 59-63
        if (soundObjectId <= 58) {
            soundPlayer.play(`ClickSound${soundObjectId - 50}`);
        } else {
            soundPlayer.play(`PlantSound${soundIdx}`);
        }

        // Laura additionally plays a mood sound
        if (playerId === Actor.LAURA) {
            soundPlayer.play(`MoodSound${((plantState.mood + 1) % MAX_MOOD) & 1}`);
        }

        // Queue click animation for visual changes
        const variant = playerId === Actor.PEPPER
            ? (plantState.variant + 1) % MAX_VARIANT
            : plantState.variant;
        const move = playerId === Actor.PAPA
            ? (plantState.move + 1) % MAX_MOVE[plantState.variant]
            : plantState.move;
        renderer.queueClickAnimation(variant, move);

        // For sound/move changes, play animation directly since model won't reload
        if (playerId === Actor.MAMA || playerId === Actor.PAPA) {
            renderer.playQueuedAnimation();
        }
    }

    function cycleField(field, count) {
        const index = plantIndex;
        onUpdate(save => {
            const plant = save.plants[index];
            const limit = field === 'move' ? MAX_MOVE[plant.variant] : count;
            const value = (plant[field] + 1) % limit;
            const change = { plantIndex: index, field, value };
            // A new plant type may have fewer available movements.
            if (field === 'variant' && plant.move >= MAX_MOVE[value]) {
                const move = { plantIndex: index, field: 'move', value: MAX_MOVE[value] - 1 };
                return { plant: [change, move] };
            }
            return { plant: change };
        });
    }

    function resetPlant() {
        const def = PlantInfoInit[plantIndex];
        if (!def) return;

        onUpdate({
            plant: [
                { plantIndex, field: 'variant', value: def.variant },
                { plantIndex, field: 'sound', value: def.sound },
                { plantIndex, field: 'move', value: def.move },
                { plantIndex, field: 'mood', value: def.mood },
                { plantIndex, field: 'color', value: def.color },
                { plantIndex, field: 'counter', value: def.counter }
            ]
        });
    }
</script>

<EditorPreview
    count={slot.plants.length}
    nameDisplay={`${PlantColorNames[plantState.color]} ${PlantVariantNames[plantState.variant]}`}
    index={plantIndex}
    onSelect={i => plantIndex = i}
    action={actions[slot.header.actorId]}
    hint="Drag to rotate. Select the plant to make a change."
    onResetCamera={() => renderer?.resetView()}
    onCanvasReady={(el) => canvas = el}
    {loading}
    {error}
    onCanvasClick={handleCanvasClick}
    showReset={!isDefault && !loading && !error}
    onReset={resetPlant}
/>
