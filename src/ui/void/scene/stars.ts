import {
AdditiveBlending,
BufferAttribute,
InstancedBufferAttribute,
InstancedBufferGeometry,
Mesh,
ShaderMaterial,
Vector2,
} from 'three';
import { rng } from '../../dawn/scene/geometry';

/**
 * Foreground stars as instanced screen-aligned quads. At rest each is a soft
 * point (the brightest carry diffraction spikes); during the warp jump every
 * quad stretches away from the vanishing point into a streak, so the jump
 * reads as forward motion without moving thousands of points on the CPU.
 * Positions are in sky space: the engine turns them with the nebula.
 */

/** Galactic band of the baked sky (sky.ts), so the star density follows the milky way. */
const BAND_NORMAL: [number, number, number] = [0.32, 0.86, 0.4];

const VERT = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iStar;
uniform float uTime;
uniform float uWarp;
uniform float uScale;
uniform vec2 uViewport;
uniform vec2 uVanish;
varying vec2 vPx;
varying float vStreak;
varying float vSize;
varying vec3 vColor;
varying float vSpikes;
vec3 starColor(float t) {
  vec3 c = mix(vec3(1., .58, .34), vec3(1., .92, .82), smoothstep(0., .42, t));
  return mix(c, vec3(.66, .78, 1.), smoothstep(.58, 1., t));
}
void main() {
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(iPos, 1.);
  if (clip.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 ndc = clip.xy / clip.w;
  float bright = iStar.w;
  float size = max(1.05, iStar.x * uScale);
  float spikes = step(.92, bright) * (1. - clamp(uWarp * 4., 0., 1.));
  float twinkle = .72 + .28 * sin(uTime * (.8 + fract(iStar.z * 7.) * 2.4) + iStar.z * 40.);
  vec2 viewport = max(uViewport, vec2(1.));
  vec2 relPx = (ndc - uVanish) * viewport * .5;
  float rel = length(relPx);
  float dist = rel / (viewport.y * .5);
  vec2 radial = rel > 1e-3 ? relPx / max(rel, 1e-3) : vec2(1., 0.);
  float streak = uWarp * (40. + 1100. * dist * dist + 260. * dist) * (.45 + bright) * uScale;
  // mix() of two unit vectors can cancel out; fall back to the radial direction.
  vec2 bend = mix(vec2(1., 0.), radial, smoothstep(0., .02, uWarp));
  float bendLen = length(bend);
  vec2 axis = bendLen > 1e-4 ? bend / max(bendLen, 1e-4) : radial;
  vec2 perp = vec2(-axis.y, axis.x);
  float reach = size * (1. + spikes * 7.);
  // Quad from the tail (toward the vanishing point) to just past the head.
  float along = mix(-(streak + reach), reach, position.x * .5 + .5);
  float across = position.y * reach;
  vec2 px = axis * along + perp * across;
  clip.xy += px / (viewport * .5) * clip.w;
  gl_Position = clip;
  vPx = vec2(along, across);
  vStreak = streak;
  vSize = size;
  vSpikes = spikes;
  // During the jump the faint stars drop out and each streak spreads its light over its
  // length (short and hot near the vanishing point, long and thin at the edges), so the
  // frame reads as lines of light over the tunnel instead of a white-out.
  float energy = (.16 + bright * .5 + bright * bright * 2.8) * twinkle * (1. + uWarp * .4);
  float jump = smoothstep(0., .25, uWarp);
  energy *= mix(1., smoothstep(.15, .6, bright) * 1.5, jump);
  energy *= mix(1., 1. / (1. + streak / (size * 90.)), jump);
  // Sub-pixel stars keep their energy instead of shrinking below a pixel.
  energy *= min(1., (iStar.x * uScale) / size + .25);
  vColor = starColor(iStar.y) * energy;
}
`;

const FRAG = /* glsl */ `
varying vec2 vPx;
varying float vStreak;
varying float vSize;
varying vec3 vColor;
varying float vSpikes;
void main() {
  float dx = vPx.x - clamp(vPx.x, -vStreak, 0.);
  float d = length(vec2(dx, vPx.y)) / vSize;
  float core = exp(-d * d * 2.6);
  float tail = vStreak > .5 ? mix(.18, 1., clamp((vPx.x + vStreak) / max(vStreak, 1.), 0., 1.)) : 1.;
  float glow = core * tail;
  if (vSpikes > 0.) {
    vec2 p = abs(vPx) / vSize;
    float s = exp(-p.y * 3.2) * exp(-p.x * .55) + exp(-p.x * 3.2) * exp(-p.y * .55);
    glow += s * .28 * vSpikes + exp(-d * .9) * .06 * vSpikes;
  }
  if (glow < .002) discard;
  gl_FragColor = vec4(vColor * glow, 1.);
}
`;

export interface StarUniforms {
  uTime: { value: number };
  uWarp: { value: number };
  uScale: { value: number };
  uViewport: { value: Vector2 };
  uVanish: { value: Vector2 };
}

export function createStars(count: number, seed = 4042) {
  const random = rng(seed);
  const gauss = () => {
    const u = Math.max(1e-6, random());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(Math.PI * 2 * random());
  };
  const [bx, by, bz] = BAND_NORMAL;
  const bl = Math.hypot(bx, by, bz);
  const n = [bx / bl, by / bl, bz / bl];
  const pos = new Float32Array(count * 3);
  const star = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    let x = gauss();
    let y = gauss();
    let z = gauss();
    let len = Math.hypot(x, y, z) || 1;
    x /= len; y /= len; z /= len;
    if (random() < 0.42) {
      // Pull toward the band: keep the in-plane part, shrink the latitude.
      const lat = x * n[0] + y * n[1] + z * n[2];
      const keep = 0.08 + Math.abs(gauss()) * 0.1;
      x -= n[0] * lat * (1 - keep); y -= n[1] * lat * (1 - keep); z -= n[2] * lat * (1 - keep);
      len = Math.hypot(x, y, z) || 1;
      x /= len; y /= len; z /= len;
    }
    const r = 650 + random() * 300;
    pos.set([x * r, y * r, z * r], i * 3);
    const roll = random();
    const bright = roll > 0.985 ? 0.93 + random() * 0.07 : roll > 0.93 ? 0.55 + random() * 0.35 : Math.pow(random(), 2.2) * 0.55;
    const size = 0.55 + bright * 1.7 + random() * 0.35;
    const t = random();
    const temperature = t < 0.12 ? random() * 0.3 : t < 0.7 ? 0.42 + random() * 0.2 : 0.62 + random() * 0.38;
    star.set([size, temperature, random(), bright], i * 4);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('iPos', new InstancedBufferAttribute(pos, 3));
  geometry.setAttribute('iStar', new InstancedBufferAttribute(star, 4));
  geometry.instanceCount = count;
  const uniforms: StarUniforms = {
    uTime: { value: 0 },
    uWarp: { value: 0 },
    uScale: { value: 1 },
    uViewport: { value: new Vector2(1, 1) },
    uVanish: { value: new Vector2(0, 0) },
  };
  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  return { mesh, uniforms };
}
