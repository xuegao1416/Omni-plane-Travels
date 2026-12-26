import { MathUtils,Vector3,type Texture,type WebGLRenderer } from 'three';
import type { PipelineStyle } from './pipeline';
import type { QualitySettings } from './quality';
import { hallPose,homePose,type Pose } from './rig';
import type { HallLayout } from './sceneBus';
import { buildWorld,FIRE_BASE,FIRE_HEIGHT,FIRE_RADIUS,SUN_DIR,type World } from './world';

/**
 * What tells one entry scene from another. The engine (renderer, frame loop,
 * camera flights, hall medallions, quality tiers) is the same for both themes:
 * the dawn rotunda below, and the night sanctum in ui/void/scene.
 */
export interface ScenePreset {
  /** Names the scene in console warnings. */
  name: string;
  canvasClass: string;
  /** Session key of the learned quality tier: the scenes cost differently. */
  perfKey: string;
  /** Unit vector from the ground toward the sun (or whatever lights through the windows). */
  sunDir: Vector3;
  /** The flame the heat shimmer rises from. */
  fire: { base: Vector3; radius: number; height: number };
  buildWorld(renderer: WebGLRenderer, settings: QualitySettings, noise: Texture): World;
  homePose(width: number, height: number): Pose;
  hallPose(layout: HallLayout, width: number, height: number): Pose;
  /** Light and grade of a frame; `hall` runs from 0 (title) to 1 (hall), `aspect` is width / height. */
  look(hall: number, aspect: number): SceneLook;
  pipeline: PipelineStyle;
}

export interface SceneLook {
  exposure: number;
  bloom: number;
  /** Volumetric dust density. */
  density: number;
  /** Radiance of the dust lit by everything but the sun and the fire. */
  ambient: Vector3;
  sunColor: Vector3;
  fireColor: Vector3;
  /** Colour the frame edges dissolve into. */
  mist: Vector3;
  /** How much of the hue-preserving tone curve to blend in (0 = plain ACES). */
  hueKeep: number;
}

export const DAWN_PRESET: ScenePreset = {
  name: 'dawn',
  canvasClass: 'dw-scene__canvas',
  perfKey: 'omni.dawn.perf',
  sunDir: SUN_DIR,
  fire: { base: FIRE_BASE, radius: FIRE_RADIUS, height: FIRE_HEIGHT },
  buildWorld,
  homePose,
  hallPose,
  look: hall => ({
    exposure: MathUtils.lerp(1.2, 1.25, hall),
    bloom: 0.42,
    density: MathUtils.lerp(0.03, 0.026, hall),
    ambient: new Vector3(0.55, 0.7, 0.84).multiplyScalar(0.5),
    sunColor: new Vector3(1, 0.88, 0.7).multiplyScalar(6.5),
    fireColor: new Vector3(1, 0.52, 0.2).multiplyScalar(2.4),
    mist: new Vector3(0.9, 0.95, 0.94),
    hueKeep: 0.6,
  }),
  pipeline: {},
};
