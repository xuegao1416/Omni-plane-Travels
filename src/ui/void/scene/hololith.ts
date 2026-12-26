import {
AdditiveBlending,
BufferAttribute,
BufferGeometry,
DoubleSide,
Group,
Mesh,
Points,
RingGeometry,
ShaderMaterial,
} from 'three';
import type { QualityTier } from '../../dawn/scene/quality';

/**
 * The hololithic star chart around the 星炬: the galaxy as a disc of light with
 * the beacon at its heart, inside two graduated bearing rings. Faint under the
 * title, full strength in the hall, where the worlds orbit it.
 */

const STARS: Record<QualityTier, number> = { 0: 1400, 1: 2600, 2: 4400, 3: 6400 };
export const HOLOLITH = { height: 2.3, inner: 1.55, outer: 4.8 } as const;

const STAR_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float r = position.x;
  // Two arms wound once and a half; the whole chart turns slowly.
  float a = position.z + uTime * .035;
  vec3 p = vec3(cos(a) * r, position.y, sin(a) * r);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  // Seen edge-on the disc would stack into a bright streak: it fades instead.
  vec3 toEye = cameraPosition - (modelMatrix * vec4(p, 1.)).xyz;
  float facing = smoothstep(.04, .24, abs(toEye.y) / max(length(toEye), 1e-4));
  float t = clamp((r - ${HOLOLITH.inner.toFixed(2)}) / ${(HOLOLITH.outer - HOLOLITH.inner).toFixed(2)}, 0., 1.);
  vec3 gold = vec3(1., .74, .4);
  vec3 ice = vec3(.36, .62, 1.);
  vec3 violet = vec3(.66, .42, 1.);
  vColor = mix(gold, mix(ice, violet, step(.78, aSeed.x)), smoothstep(.05, .5, t));
  float twinkle = .72 + .28 * sin(uTime * (1.3 + aSeed.y * 2.) + aSeed.z * 40.);
  float bright = step(.975, aSeed.w);
  vAlpha = facing * twinkle * (1. - smoothstep(.72, 1., t) * .7) * (.45 + .55 * aSeed.y + bright);
  gl_PointSize = clamp((2. + aSeed.z * 2.2 + bright * 4.5) * uPixelRatio * 13. / max(-mv.z, 1.), 1., 18.);
  gl_Position = projectionMatrix * mv;
}
`;

const STAR_FRAG = /* glsl */ `
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 q = gl_PointCoord - .5;
  float d = dot(q, q) * 4.;
  if (d >= 1.) discard;
  float body = (1. - d) * (1. - d);
  gl_FragColor = vec4(vColor * body * vAlpha * uOpacity * 3., 1.);
}
`;

const CHART_VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

// A flat annulus: graduated bearing rings and a faint glow of unresolved stars along the arms.
const CHART_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
varying vec2 vP;
const float TAU = 6.2831853;
float line(float d, float w, float px) { return 1. - smoothstep(max(w - px, 0.), w + px, abs(d)); }
void main() {
  float r = length(vP);
  float a = atan(vP.y, vP.x + 1e-6);
  float px = max(fwidth(r), 1e-4);
  vec3 gold = vec3(1., .72, .36);
  vec3 ice = vec3(.34, .64, 1.);

  float bearing = a + uTime * .05;
  float minor = line((fract(bearing / TAU * 144.) - .5) / 144. * TAU * r, .006, px) * step(4.82, r) * step(r, 4.9);
  float major = line((fract(bearing / TAU * 12.) - .5) / 12. * TAU * r, .012, px) * step(4.82, r) * step(r, 5.04);
  float rim = line(r - 4.82, .008, px) + line(r - 5.12, .005, px) * step(.5, fract((a - uTime * .08) / TAU * 36.)) * .7;
  vec3 col = gold * (minor * .7 + major + rim * .8);

  float rr = max(r, .1);
  float arm = pow(abs(cos(a + uTime * .035 - log(rr) * 3.2)), 6.);
  float disc = smoothstep(1.4, 2.0, r) * (1. - smoothstep(3.2, 4.7, r));
  col += mix(gold, ice, smoothstep(1.6, 3.4, r)) * arm * disc * .24;
  col += ice * line(r - 2.9, .004, px) * .22 + ice * line(r - 3.9, .004, px) * .16;
  gl_FragColor = vec4(col * uOpacity, 1.);
}
`;

export function createHololith(tier: QualityTier, random: () => number, time: { value: number }, pixelRatio: { value: number }) {
  const count = STARS[tier];
  const position = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  const gauss = () => (random() + random() + random() - 1.5) / 1.5;
  for (let i = 0; i < count; i++) {
    const t = Math.pow(random(), 1.35);
    const r = HOLOLITH.inner + t * (HOLOLITH.outer - HOLOLITH.inner);
    const field = random() < 0.24;
    const arm = (i % 2) * Math.PI + Math.log(r) * 3.2;
    const theta = field ? random() * Math.PI * 2 : arm + gauss() * (0.55 - t * 0.22);
    position.set([r + gauss() * 0.12, gauss() * 0.16 * (1 - t * 0.6), theta], i * 3);
    seed.set([random(), random(), random(), random()], i * 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seed, 4));
  const starOpacity = { value: 1 };
  const chartOpacity = { value: 0 };
  const starMaterial = new ShaderMaterial({
    uniforms: { uTime: time, uPixelRatio: pixelRatio, uOpacity: starOpacity },
    vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const stars = new Points(geometry, starMaterial);
  stars.frustumCulled = false;

  const chartGeometry = new RingGeometry(1.4, 5.16, 160, 1);
  const chartMaterial = new ShaderMaterial({
    uniforms: { uTime: time, uOpacity: chartOpacity },
    vertexShader: CHART_VERT, fragmentShader: CHART_FRAG,
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  });
  const chart = new Mesh(chartGeometry, chartMaterial);
  chart.rotation.x = -Math.PI / 2;
  chart.position.y = -0.04;

  const group = new Group();
  group.position.y = HOLOLITH.height;
  group.add(chart, stars);

  return {
    group,
    setCount(tierNow: QualityTier) { geometry.setDrawRange(0, Math.min(count, STARS[tierNow])); },
    /** `hall` runs from the title to the hall. */
    update(hall: number, flare: number) {
      starOpacity.value = 0.28 + 0.72 * hall + flare * 0.3;
      chartOpacity.value = hall * hall * (1 + flare * 0.4);
      chart.visible = chartOpacity.value > 0.01;
    },
    dispose() {
      geometry.dispose();
      starMaterial.dispose();
      chartGeometry.dispose();
      chartMaterial.dispose();
    },
  };
}
