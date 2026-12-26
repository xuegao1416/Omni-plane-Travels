import { MathUtils,Vector2,Vector3 } from 'three';
import type { ScenePreset } from '../dawn/scene/preset';
import { hallPose,type Pose } from '../dawn/scene/rig';
import { BRAZIER_BASE,BRAZIER_FIRE,SUN_DIR } from './scene/layout';
import { buildSanctum } from './scene/world';

/**
 * The night theme on the entry engine: the same renderer, floor mirror,
 * volumetric light, bloom, camera flights and hall medallions as the dawn
 * rotunda, with the gothic sanctum as its world.
 */

/** Title camera: at floor level by the door, looking up the nave to the great window. */
function homePose(width: number, height: number): Pose {
  const aspect = width / Math.max(1, height);
  const shift = new Vector2(0, 0);
  if (aspect < 0.8) return { position: new Vector3(0, 2.4, 11.8), target: new Vector3(0, 6.7, 0), fov: 70, shift };
  if (aspect < 1.25) return { position: new Vector3(0, 2.2, 11.7), target: new Vector3(0, 6.4, 0), fov: 60, shift };
  return { position: new Vector3(0, 2.1, 11.6), target: new Vector3(0, 6.3, 0), fov: 56, shift };
}

/** Incense fills the crossing, thickest where the window's light crosses it; vacuum outside. */
const DENSITY = /* glsl */ `float density(vec3 p) {
  float h = max(p.y, 0.);
  float inside = step(-15.6, p.z) * (1. - smoothstep(16.2, 17.2, length(p.xz)));
  vec3 q = p * .035 + vec3(uTime * .012, -uTime * .004, uTime * .008);
  float n = texture(tNoise, q).r;
  float n2 = texture(tNoise, p * .09 + vec3(-uTime * .02, uTime * .01, 0.)).g;
  float dust = (.35 + 1.5 * smoothstep(.34, .72, n)) * (.65 + .7 * n2);
  float interior = (.3 + .9 * smoothstep(2., 12., h)) * dust + exp(-h * 1.4) * (.5 + .9 * n2);
  return uDensity * interior * inside;
}
`;

export const NIGHT_PRESET: ScenePreset = {
  name: 'void',
  canvasClass: 'vd-scene__canvas',
  perfKey: 'omni.void.perf',
  sunDir: SUN_DIR,
  fire: { base: BRAZIER_BASE, radius: BRAZIER_FIRE.radius, height: BRAZIER_FIRE.height },
  buildWorld: buildSanctum,
  homePose,
  hallPose,
  look: (hall, aspect) => ({
    exposure: MathUtils.lerp(1.25, 1.3, hall),
    bloom: 0.55,
    // A portrait screen shows only the middle of the window's shafts: thinner incense keeps the view clear.
    density: MathUtils.lerp(0.0135, 0.015, hall) * (aspect < 0.8 ? 0.68 : 1),
    ambient: new Vector3(0.05, 0.05, 0.11),
    sunColor: new Vector3(0.44, 0.62, 1).multiplyScalar(3.2),
    fireColor: new Vector3(0.4, 0.6, 1).multiplyScalar(1.5),
    mist: new Vector3(0.012, 0.009, 0.02),
    hueKeep: 0.7,
  }),
  pipeline: { density: DENSITY, farHaze: false, knee: [0.9, 2.1], vignette: 0.5, guard: true },
};
