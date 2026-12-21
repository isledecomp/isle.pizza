<script>
    import { onMount, onDestroy } from 'svelte';
    import { disposePreview } from './PreviewPanel.svelte';
    import EditorTooltip from '../EditorTooltip.svelte';
    import { ScoreCubeRenderer } from '../../core/rendering/ScoreCubeRenderer.js';
    import { findRoi } from '../../core/formats/WdbParser.js';
    import { getWdb } from '../../core/wdbCache.js';

    export let missions = {};
    export let onReady;
    export let onUpdate = () => {};

    let canvas;
    let disposed = false;
    let renderer = null;
    let loading = true;
    let error = null;

    // Activity keys in order matching cube layout (left to right)
    // Car Race, Jetski Race, Pizza, Tow Track, Ambulance
    const activities = ['carRace', 'jetskiRace', 'pizza', 'towTrack', 'ambulance'];

    onMount(async () => {
        try {
            const { wdbParser: parser, wdbData: wdb } = await getWdb();
            if (disposed) return;

            // Find ICUBE world and scormain model
            const icubeWorld = wdb.worlds.find(w => w.name === 'ICUBE');
            if (!icubeWorld) {
                throw new Error('ICUBE world not found in WDB');
            }

            const scormainModel = icubeWorld.models.find(m =>
                m.name.toLowerCase().includes('scormain')
            );
            if (!scormainModel) {
                throw new Error('scormain model not found in ICUBE world');
            }

            // Parse the model_data blob
            const modelData = parser.parseModelData(scormainModel.dataOffset);

            // Find scorcube ROI
            const scorcubeRoi = findRoi(modelData.roi, 'scorcube');
            if (!scorcubeRoi) {
                throw new Error('scorcube ROI not found');
            }

            // Find bigcube texture
            const bigcubeTexture = modelData.textures.find(t =>
                t.name.toLowerCase() === 'bigcube.gif'
            );
            if (!bigcubeTexture) {
                throw new Error('bigcube.gif texture not found');
            }

            // Initialize renderer
            renderer = new ScoreCubeRenderer(canvas);
            renderer.loadModel(scorcubeRoi, bigcubeTexture);
            renderer.updateScores(convertScores(missions));
            onReady(renderer);

            loading = false;
        } catch (e) {
            console.error('ScoreCube initialization error:', e);
            error = true;
            loading = false;
        }
    });

    onDestroy(() => {
        disposed = true;
        disposePreview(renderer);
    });

    // Reactive score updates
    $: if (renderer && !loading && !error) {
        renderer.updateScores(convertScores(missions));
    }

    /**
     * Convert mission data format to 2D score array
     * Input: { pizza: { highScores: { 1: val, 2: val, ... } }, ... }
     * Output: [[actor0 scores], [actor1 scores], ...]
     */
    function convertScores(missionData) {
        const result = [];
        for (let actor = 0; actor < 5; actor++) {
            result[actor] = [];
            for (let activity = 0; activity < 5; activity++) {
                const missionKey = activities[activity];
                // Actor IDs are 1-indexed in the save data
                result[actor][activity] = missionData?.[missionKey]?.highScores?.[actor + 1] ?? 0;
            }
        }
        return result;
    }

    function handleClick(event) {
        if (!renderer || loading) return;
        if (renderer.wasDragged()) return;

        const hit = renderer.raycast(event);
        if (!hit) return;
        const activity = activities[hit.activity];
        const actorId = hit.actor + 1;
        onUpdate(save => {
            const current = save.missions?.[activity]?.highScores?.[actorId] ?? 0;
            return { missionScore: { missionType: activity, actorId, scoreType: 'highScore', value: (current + 1) % 4 } };
        });
    }
</script>

<EditorTooltip
    text="Drag to rotate the cube. Choose a square to cycle through score colors."
    onResetCamera={() => renderer?.resetView()}
>
    <div class="score-cube-container">
        <canvas
            bind:this={canvas}
            width="300"
            height="300"
            onclick={handleClick}
            class:hidden={loading || error}
            aria-label="3D score cube"
        ></canvas>
        {#if loading}
            <p role="status">Loading score cube…</p>
        {:else if error}
            <p role="alert">The score cube couldn’t load. Reopen Scores to try again.</p>
        {/if}
    </div>
</EditorTooltip>

<style>
    .score-cube-container { width: 100%; padding-top: 16px; }
    canvas {
        display: block;
        cursor: grab;
        margin: auto;
        border-radius: 8px;
        max-width: 100%;
        height: auto !important;
        aspect-ratio: 1;
    }
    canvas:active { cursor: grabbing; }
</style>
