import { Transform, Mesh } from 'ogl';
import { Vec3 } from 'ogl/src/math/Vec3.js';
import { Quat } from 'ogl/src/math/Quat.js';
import { Mat4 } from 'ogl/src/math/Mat4.js';
import { AnimatedRenderer } from './AnimatedRenderer.js';
import {
    SimpleAnimationMixer, AnimationClip,
    VectorTrack, QuaternionTrack, BooleanTrack, LoopOnce,
} from './AnimationMixer.js';
import { evaluateLocalTransform, getVisibility } from '../animation/keyframeEval.js';

/**
 * Map actor index to animation suffix index (from g_characters[].m_unk0x16).
 */
const ACTOR_SUFFIX_INDEX = (() => {
    const map = new Array(66).fill(0);
    map[0] = 1;  // pepper → Pe
    map[1] = 2;  // mama → Ma
    map[2] = 3;  // papa → Pa
    map[3] = 4;  // nick → Ni
    map[4] = 5;  // laura → La
    map[5] = 0;  // infoman → xx
    map[6] = 6;  // brickstr → Br
    map[37] = 9;  // rd → Rd
    map[38] = 8;  // pg → Pg
    map[39] = 7;  // bd → Bd
    map[40] = 10; // sy → Sy
    map[56] = 1;  // pep → Pe
    return map;
})();

const G_CYCLES = [
    ['CNs001xx','CNs002xx','CNs003xx','CNs004xx','CNs005xx','CNs007xx','CNs006xx','CNs008xx','CNs009xx','CNs010xx','CNs011xx','CNs012xx',null,null,null,null,null],
    ['CNs001Pe','CNs002Pe','CNs003Pe','CNs004Pe','CNs005Pe','CNs007Pe','CNs006Pe','CNs008Pe','CNs009Pe','CNs010Pe','CNs001sk',null,null,null,null,null,null],
    ['CNs001Ma','CNs002Ma','CNs003Ma','CNs004Ma','CNs005Ma','CNs007Ma','CNs006Ma','CNs008Ma','CNs009Ma','CNs010Ma','CNs0x4Ma',null,null,'CNs011Ma','CNs012Ma','CNs013Ma',null],
    ['CNs001Pa','CNs002Pa','CNs003Pa','CNs004Pa','CNs005Pa','CNs007Pa','CNs006Pa','CNs008Pa','CNs009Pa','CNs010Pa','CNs0x4Pa',null,null,'CNs011Pa','CNs012Pa','CNs013Pa',null],
    ['CNs001Ni','CNs002Ni','CNs003Ni','CNs004Ni','CNs005Ni','CNs007Ni','CNs006Ni','CNs008Ni','CNs009Ni','CNs010Ni','CNs011Ni','CNsx11Ni',null,null,null,null,null],
    ['CNs001La','CNs002La','CNs003La','CNs004La','CNs005La','CNs007La','CNs006La','CNs008La','CNs009La','CNs010La','CNs011La','CNsx11La',null,null,null,null,null],
    ['CNs001Br','CNs002Br','CNs003Br','CNs004Br','CNs005Br','CNs007Br','CNs006Br','CNs008Br','CNs009Br','CNs010Br','CNs011Br','CNs900Br','CNs901Br','CNs011Br','CNs012Br','CNs013Br','CNs014Br'],
    ['CNs001xx','CNs002xx','CNs003xx','CNs004xx','CNs005xx','CNs007xx','CNs006xx','CNs008xx','CNs009xx','CNs010xx','CNs001Bd','CNs012xx',null,null,null,null,null],
    ['CNs001xx','CNs002xx','CNs003xx','CNs004xx','CNs005xx','CNs007xx','CNs006xx','CNs008xx','CNs009xx','CNs010xx','CNs001Pg','CNs012xx',null,null,null,null,null],
    ['CNs001xx','CNs002xx','CNs003xx','CNs004xx','CNs005xx','CNs007xx','CNs006xx','CNs008xx','CNs009xx','CNs010xx','CNs001Rd','CNs012xx',null,null,null,null,null],
    ['CNs001xx','CNs002xx','CNs003xx','CNs004xx','CNs005xx','CNs007xx','CNs006xx','CNs008xx','CNs009xx','CNs010xx','CNs001Sy','CNs012xx',null,null,null,null,null],
];

export class ActorRenderer extends AnimatedRenderer {
    constructor(canvas, rendererOptions) {
        super(canvas, rendererOptions);
        this.partGroups = [];
        this._queuedClickMove = null;
        this.skipAnimations = false;

        this.camera.position.set(2, 0.8, 3.5);
        this.camera.lookAt([0, 0.2, 0]);

        this.setupControls(new Vec3(0, 0.2, 0));
        if (this.controls) {
            this.controls.autoRotate = false;
            this._initialAutoRotate = false;
        }
    }

    loadActor(actorIndex, characters, globalPartsMap, globalTextures, vehiclePartsMap, vehicleTextures, vehicleInfo) {
        this.clearModel();

        const charState = characters[actorIndex];

        this.loadTextures(globalTextures);
        if (vehicleInfo) this.loadTextures(vehicleTextures, false);

        this.modelGroup = new Transform();
        this.modelGroup.name = 'actorRoot';
        this.vehicleGroup = null;
        this.vehicleInfo = vehicleInfo || null;

        this.partGroups = this.assembleCharacterParts(actorIndex, globalPartsMap, charState);
        this.partGroups.forEach(partGroup => this.modelGroup.addChild(partGroup));

        if (vehicleInfo && vehiclePartsMap) {
            this.createVehicleMesh(vehicleInfo, vehiclePartsMap);
        }

        const measured = this.partGroups.filter((_, i) => i !== 1); // skip hat
        if (this.vehicleGroup) measured.push(this.vehicleGroup);
        this.centerAndScaleModel(1.8, measured);
        this.modelGroup.rotation.y = Math.PI;
        if (this.vehicleGroup) {
            this.modelGroup.position.y += 0.2;
        }
        this.scene.addChild(this.modelGroup);

        if (!this.skipAnimations) {
            const mood = charState?.mood ?? 0;
            this.loadAnimationForActor(actorIndex, mood, vehicleInfo);
        }

        this.glRenderer.render({ scene: this.scene, camera: this.camera });
    }

    createVehicleMesh(vehicleInfo, vehiclePartsMap) {
        const rois = vehiclePartsMap.get(vehicleInfo.vehicleModel.toLowerCase());
        if (!rois || rois.length === 0) return;

        this.vehicleGroup = new Transform();
        this.vehicleGroup.name = `vehicle_${vehicleInfo.vehicleModel}`;

        for (const roi of rois) {
            this.addLodMeshes(roi.lods, this.vehicleGroup);
        }

        this.modelGroup.addChild(this.vehicleGroup);
    }

    getClickedPart(mouseEvent) {
        if (!this.modelGroup) return -1;

        this.raycaster.castMouse(this.camera, this.getMousePosition(mouseEvent));

        let closestPart = -1;
        let closestDistance = Infinity;

        for (let i = 0; i < this.partGroups.length; i++) {
            const partGroup = this.partGroups[i];
            if (!partGroup) continue;

            const meshes = [];
            partGroup.traverse((child) => {
                if (child instanceof Mesh) meshes.push(child);
            });

            const hits = this.raycaster.intersectMeshes(meshes, { cullFace: false });
            if (hits.length > 0 && hits[0].hit.distance < closestDistance) {
                closestDistance = hits[0].hit.distance;
                closestPart = i;
            }
        }

        return closestPart;
    }

    // ─── Animation System ────────────────────────────────────────────

    static getSecondaryAnimColumn(mood) {
        let adjMood = mood;
        if (adjMood >= 2) adjMood--;
        return adjMood + 4;
    }

    queueClickAnimation(move) {
        this._queuedClickMove = move;
    }

    async loadAnimationForActor(actorIndex, mood = 0, vehicleInfo = undefined) {
        if (!this.modelGroup) return;

        if (vehicleInfo === undefined) {
            vehicleInfo = this.vehicleInfo;
        }

        if (this._queuedClickMove !== null && !vehicleInfo) {
            const move = this._queuedClickMove;
            this._queuedClickMove = null;
            await this.playClickAnimation(move, actorIndex, mood);
            return;
        }
        this._queuedClickMove = null;

        this.stopAnimation();

        let animName;
        if (vehicleInfo) {
            animName = vehicleInfo.vehicleAnim;
        } else {
            const suffixIdx = ACTOR_SUFFIX_INDEX[actorIndex] ?? 0;
            const secondaryCol = ActorRenderer.getSecondaryAnimColumn(mood);
            const primaryCol = mood;
            animName = G_CYCLES[suffixIdx]?.[secondaryCol] ?? G_CYCLES[suffixIdx]?.[primaryCol];
        }

        if (!animName) return;

        try {
            const animData = await this.fetchAnimationByName(animName);
            if (!animData || !this.modelGroup) return;

            const nodeToPartGroup = this.buildNodeToPartGroupMap();

            if (vehicleInfo && this.vehicleGroup) {
                this.mapVehicleAnimNodes(animData, vehicleInfo, nodeToPartGroup);
            }

            const tracks = this.buildHierarchicalTracks(animData, nodeToPartGroup);
            if (tracks.length === 0) return;

            const clip = new AnimationClip('walk', -1, tracks);
            this.mixer = new SimpleAnimationMixer(this.modelGroup);
            this.currentAction = this.mixer.clipAction(clip);
            this.currentAction.play();
        } catch (e) {
            // Animation unavailable
        }
    }

    buildNodeToPartGroupMap() {
        const map = new Map();
        this.partGroups.forEach(partGroup => map.set(partGroup.name.replace('part_', ''), partGroup));
        return map;
    }

    mapVehicleAnimNodes(animData, vehicleInfo, nodeToPartGroup) {
        const vehicleName = vehicleInfo.vehicleModel.toLowerCase();

        const scanTree = (node) => {
            const name = node.data.name?.toLowerCase();
            if (name) {
                const baseName = name.replace(/[\d_]+$/, '');
                if (baseName === vehicleName) {
                    nodeToPartGroup.set(name, this.vehicleGroup);
                }
            }
            for (const child of node.children) {
                scanTree(child);
            }
        };

        scanTree(animData.rootNode);
    }

    async playClickAnimation(move, actorIndex, mood) {
        if (!this.modelGroup) return;

        this.stopAnimation();

        const animName = `ClickAnim${move}`;
        try {
            const animData = await this.fetchAnimationByName(animName);
            if (!animData || !this.modelGroup) {
                this.loadAnimationForActor(actorIndex, mood);
                return;
            }

            const nodeToPartGroup = this.buildNodeToPartGroupMap();

            const tracks = this.buildHierarchicalTracks(animData, nodeToPartGroup);
            if (tracks.length === 0) {
                this.loadAnimationForActor(actorIndex, mood);
                return;
            }

            const clip = new AnimationClip('click', -1, tracks);
            this.mixer = new SimpleAnimationMixer(this.modelGroup);
            const action = this.mixer.clipAction(clip);
            action.setLoop(LoopOnce);
            action.clampWhenFinished = true;
            this.currentAction = action;
            action.play();

            this.mixer.addEventListener('finished', () => {
                this.loadAnimationForActor(actorIndex, mood);
            });
        } catch (e) {
            console.error('ActorRenderer: click animation error', e);
            this.loadAnimationForActor(actorIndex, mood);
        }
    }

    buildHierarchicalTracks(animData, nodeToPartGroup) {
        const duration = animData.duration;

        const timesSet = new Set([0]);
        this.collectKeyframeTimes(animData.rootNode, timesSet);
        const times = [...timesSet].filter(t => t <= duration).sort((a, b) => a - b);

        const valueMap = new Map();
        const identity = new Mat4();

        for (const time of times) {
            this.evaluateNode(animData.rootNode, time, identity, nodeToPartGroup, valueMap, true);
        }

        const timesSec = times.map(t => t / 1000);
        const tracks = [];
        for (const [name, values] of valueMap) {
            if (name.endsWith('.position')) {
                tracks.push(VectorTrack(name, timesSec, values));
            } else if (name.endsWith('.quaternion')) {
                tracks.push(QuaternionTrack(name, timesSec, values));
            } else if (name.endsWith('.visible')) {
                tracks.push(BooleanTrack(name, timesSec, values));
            }
        }
        return tracks;
    }

    evaluateNode(node, time, parentMatrix, nodeToPartGroup, valueMap, isRoot = false) {
        const data = node.data;
        const local = evaluateLocalTransform(data, time);

        if (isRoot || data.name?.toLowerCase() === 'actor_01') {
            local[12] = 0;
            local[14] = 0;
        }

        const mat = new Mat4().copy(parentMatrix).multiply(local);

        const nodeName = data.name?.toLowerCase();
        if (nodeName) {
            const partGroup = nodeToPartGroup.get(nodeName);
            if (partGroup) {
                const position = new Vec3();
                const quaternion = new Quat();
                const scale = new Vec3();
                mat.decompose(quaternion, position, scale);

                if (Math.abs(scale[0]) < 1e-8 || Math.abs(scale[1]) < 1e-8 || Math.abs(scale[2]) < 1e-8) {
                    quaternion.identity();
                }

                const trackName = partGroup.name;
                this.pushValues(valueMap, `${trackName}.position`, [position[0], position[1], position[2]]);
                this.pushValues(valueMap, `${trackName}.quaternion`, [quaternion[0], quaternion[1], quaternion[2], quaternion[3]]);

                if (data.morphKeys.length > 0) {
                    const visible = getVisibility(data.morphKeys, time);
                    this.pushValues(valueMap, `${trackName}.visible`, [visible]);
                }
            }
        }

        for (const child of node.children) {
            this.evaluateNode(child, time, mat, nodeToPartGroup, valueMap);
        }
    }

    pushValues(map, key, values) {
        const existing = map.get(key);
        if (!existing) {
            map.set(key, [...values]);
        } else {
            existing.push(...values);
        }
    }

    clearModel() {
        super.clearModel();
        this.partGroups = [];
        this.vehicleGroup = null;
        this.vehicleInfo = null;
    }
}
