import {
BackSide,
Group,
Mesh,
ShaderMaterial,
SphereGeometry,
Vector3,
type CubeTexture,
type PerspectiveCamera,
type Texture,
type WebGLCubeRenderTarget,
type WebGLRenderer,
type WebGLRenderTarget,
} from 'three';
import type { QualityTier } from '../../dawn/scene/quality';
import { bakePlanet,createPlanet } from './planet';
import { createFleet } from './ship';
import { bakeSky } from './sky';
import { createStars } from './stars';

/**
 * What the great window looks out on: the warp-torn nebula, a hive world with
 * the sun coming over its limb, and the battle fleet standing off.
 */

const BY_TIER: Record<QualityTier, { sky: number; planet: number; segments: number; stars: number }> = {
  0: { sky: 512, planet: 1024, segments: 96, stars: 4000 },
  1: { sky: 768, planet: 2048, segments: 128, stars: 6000 },
  2: { sky: 1024, planet: 2048, segments: 160, stars: 8000 },
  3: { sky: 1536, planet: 4096, segments: 192, stars: 10000 },
};

/** Where the title camera stands: the view outside is composed for it. */
const EYE = new Vector3(0, 2.1, 11.6);
const toward = (azimuth: number, elevation: number, distance = 1) => {
  const a = (azimuth * Math.PI) / 180;
  const e = (elevation * Math.PI) / 180;
  return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(distance);
};
/** The sun's disc, rising just over the planet's limb, left of the brazier. */
const SUN_SEEN = toward(-9.5, 5.2);
/** The hive world's centre: low under the title; in the hall its limb crosses the window. */
const TITLE_WORLD = EYE.clone().add(toward(0, -45, 400));
const HALL_WORLD = EYE.clone().add(toward(24, -57, 400));
/** A portrait hall looks down steeply, so the world drops to keep its limb in the window. */
const HALL_WORLD_TALL = EYE.clone().add(toward(20, -74, 400));

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vDir = w.xyz - cameraPosition;
  vec4 c = projectionMatrix * viewMatrix * w;
  gl_Position = c.xyww;
}
`;

const SKY_FRAG = /* glsl */ `
uniform samplerCube tSky;
uniform float uIntensity;
varying vec3 vDir;
void main() { gl_FragColor = vec4(textureCube(tSky, normalize(vDir)).rgb * uIntensity, 1.); }
`;

export function buildOutside(renderer: WebGLRenderer, tier: QualityTier) {
  const size = BY_TIER[tier];
  const group = new Group();
  const skyMaterial = new ShaderMaterial({
    uniforms: { tSky: { value: null as CubeTexture | null }, uIntensity: { value: 1.6 } },
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: BackSide, depthWrite: false,
  });
  const skyGeometry = new SphereGeometry(520, 48, 24);
  const sky = new Mesh(skyGeometry, skyMaterial);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  const follow = (object: Mesh) => {
    object.onBeforeRender = (_r, _s, camera) => { object.position.setFromMatrixPosition((camera as PerspectiveCamera).matrixWorld); object.updateMatrixWorld(); };
  };
  follow(sky);
  const stars = createStars(size.stars);
  stars.mesh.scale.setScalar(0.55);
  follow(stars.mesh);

  const planet = createPlanet(null as unknown as Texture, size.segments);
  const center = TITLE_WORLD.clone();
  planet.place({ center, radius: 302, sunDir: SUN_SEEN });
  planet.surface.rotation.set(0.32, 0, -0.18);
  // place() puts the disc far beyond the camera's range; bring it just behind the planet.
  planet.sun.position.copy(EYE).addScaledVector(SUN_SEEN, 560);
  planet.sun.scale.setScalar(560 * 0.24);

  const fleet = createFleet(4);
  fleet.uniforms.uSunDir.value.copy(SUN_SEEN);
  fleet.uniforms.uFillDir.value.copy(center).sub(EYE).normalize();
  const ships = [
    { position: EYE.clone().add(toward(10.5, 5.6, 135)), yaw: -152, scale: 1.25 },
    { position: EYE.clone().add(toward(-7, 15, 215)), yaw: -148, scale: 0.8 },
    { position: EYE.clone().add(toward(3.5, 23, 250)), yaw: -150, scale: 0.6 },
    // Below the sill from the title; the hall looks down on it through the window.
    { position: EYE.clone().add(toward(-6.5, -8.5, 175)), yaw: -158, scale: 0.9 },
  ];
  group.add(sky, stars.mesh, planet.surface, planet.atmosphere, planet.sun, ...fleet.ships);

  let skyTarget: WebGLCubeRenderTarget | null = null;
  let planetTarget: WebGLRenderTarget | null = null;
  let disposed = false;

  return {
    group,
    /** Bakes the nebula (a face per frame) and the planet's surface. */
    async prepare() {
      skyTarget = await bakeSky(renderer, size.sky, () => !disposed);
      if (disposed) return;
      skyMaterial.uniforms.tSky.value = skyTarget.texture;
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (disposed) return;
      planetTarget = bakePlanet(renderer, size.planet);
      planet.surfaceUniforms.tMap.value = planetTarget.texture;
    },
    update(time: number, flare: number, hall: number, pixelRatio: number, width: number, height: number) {
      center.lerpVectors(TITLE_WORLD, width < height ? HALL_WORLD_TALL : HALL_WORLD, hall);
      // Smaller and seen from further off, the title needs brighter hive cities.
      planet.surfaceUniforms.uLights.value = 7 - 4 * hall;
      planet.surface.position.copy(center);
      planet.atmosphere.position.copy(center);
      planet.atmoUniforms.uCenter.value.copy(center);
      stars.uniforms.uTime.value = time;
      stars.uniforms.uScale.value = pixelRatio;
      stars.uniforms.uViewport.value.set(width, height);
      planet.surfaceUniforms.uTime.value = time;
      planet.surfaceUniforms.uSpin.value = time * 0.0021;
      planet.atmoUniforms.uFlare.value = flare;
      fleet.uniforms.uTime.value = time;
      fleet.uniforms.uThrust.value = flare * 0.8;
      ships.forEach((placement, i) => {
        const ship = fleet.ships[i];
        const yaw = (placement.yaw * Math.PI) / 180;
        const drift = Math.sin(time * 0.011 + i * 1.7) * (i === 0 ? 3 : 6);
        ship.position.copy(placement.position).addScaledVector(new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), drift);
        ship.position.y += Math.sin(time * 0.31 + i * 2.1) * 0.15;
        ship.rotation.order = 'YZX';
        ship.rotation.set(-0.12 + Math.sin(time * 0.23 + i) * 0.012, yaw, 0.06);
        ship.scale.setScalar(placement.scale);
      });
    },
    dispose() {
      disposed = true;
      skyTarget?.dispose();
      planetTarget?.dispose();
      skyMaterial.dispose();
      skyGeometry.dispose();
      stars.mesh.geometry.dispose();
      (stars.mesh.material as ShaderMaterial).dispose();
      for (const mesh of [planet.surface, planet.atmosphere, planet.sun]) {
        mesh.geometry.dispose();
        (mesh.material as ShaderMaterial).dispose();
      }
      fleet.dispose();
    },
  };
}
