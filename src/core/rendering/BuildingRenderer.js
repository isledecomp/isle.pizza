import { Transform } from 'ogl';
import { Vec3 } from 'ogl/src/math/Vec3.js';
import { AnimatedRenderer } from './AnimatedRenderer.js';

/**
 * Renderer for LEGO Island buildings. Buildings are WDB models with
 * hierarchical ROIs (potentially multi-part like policsta, jail).
 */
export class BuildingRenderer extends AnimatedRenderer {
    constructor(canvas, rendererOptions) {
        super(canvas, rendererOptions);

        this.camera.position.set(2.5, 2.0, 4.0);
        this.camera.lookAt([0, -0.3, 0]);

        this.setupControls(new Vec3(0, -0.3, 0));
    }

    loadBuilding(rois, textures) {
        this.clearModel();

        if (!rois || rois.length === 0) return;

        this.loadTextures(textures);

        this.modelGroup = new Transform();

        for (const roi of rois) {
            this.addLodMeshes(roi.lods, this.modelGroup);
        }

        this.centerAndScaleModel(2.5);
        this.scene.addChild(this.modelGroup);
        this.glRenderer.render({ scene: this.scene, camera: this.camera });
    }

    queueClickAnimation(buildingIndex, move) {
        super.queueClickAnimation(`BuildingAnim${buildingIndex}_${move}`);
    }
}
