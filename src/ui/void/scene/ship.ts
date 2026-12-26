import {
AdditiveBlending,
BoxGeometry,
BufferAttribute,
BufferGeometry,
CircleGeometry,
ConeGeometry,
CylinderGeometry,
ExtrudeGeometry,
Group,
InstancedBufferAttribute,
InstancedBufferGeometry,
Mesh,
ShaderMaterial,
Shape,
Vector3,
} from 'three';
import { merge,placed,rng } from '../../dawn/scene/geometry';
import { HASH } from './glsl';

/**
 * A gothic battleship of the void fleets, modelled in code: a faceted armoured
 * hull ending in a ram prow, a cathedral superstructure of stacked tiers and
 * spires, broadside gun decks, a ventral keel and a cluster of plasma drives.
 * Thousands of lit windows come from the shader, not from geometry.
 * Local frame: +x prow, +y dorsal, +z starboard; about 16.5 units long.
 */

const KIND = { hull: 0, tower: 1, gold: 2, engine: 3 } as const;

type Station = [x: number, w: number, h: number, y: number];

/** Armour cross-section: a flattened octagon (half-width w, half-height h). */
function section(w: number, h: number): Array<[number, number]> {
  return [[0.55 * w, h], [w, 0.35 * h], [0.82 * w, -0.45 * h], [0.3 * w, -h], [-0.3 * w, -h], [-0.82 * w, -0.45 * h], [-w, 0.35 * h], [-0.55 * w, h]];
}

/** Sweeps the cross-section through the stations; faceted, outward-facing triangles. */
function sweep(stations: Station[], shape: (w: number, h: number) => Array<[number, number]>) {
  const out: number[] = [];
  const axisY = (x: number) => {
    for (let i = 0; i < stations.length - 1; i++) {
      const [x0, , , y0] = stations[i];
      const [x1, , , y1] = stations[i + 1];
      if (x >= x0 && x <= x1) return y0 + ((x - x0) / Math.max(1e-6, x1 - x0)) * (y1 - y0);
    }
    return stations[stations.length - 1][3];
  };
  const tri = (a: number[], b: number[], c: number[], outward?: Vector3) => {
    const ab = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const ac = new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const n = ab.cross(ac);
    const cx = (a[0] + b[0] + c[0]) / 3;
    const cy = (a[1] + b[1] + c[1]) / 3;
    const cz = (a[2] + b[2] + c[2]) / 3;
    const ref = outward ?? new Vector3(0, cy - axisY(cx), cz);
    if (n.dot(ref) < 0) out.push(...a, ...c, ...b);
    else out.push(...a, ...b, ...c);
  };
  const rings = stations.map(([x, w, h, y]) => shape(w, h).map(([z, yy]) => [x, yy + y, z]));
  const count = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < count; k++) {
      const k2 = (k + 1) % count;
      tri(rings[i][k], rings[i + 1][k], rings[i + 1][k2]);
      tri(rings[i][k], rings[i + 1][k2], rings[i][k2]);
    }
  }
  const capAt = (ring: number[][], dir: number) => {
    const c = ring.reduce((acc, p) => [acc[0] + p[0] / count, acc[1] + p[1] / count, acc[2] + p[2] / count], [0, 0, 0]);
    for (let k = 0; k < count; k++) tri(c, ring[k], ring[(k + 1) % count], new Vector3(dir, 0, 0));
  };
  capAt(rings[0], -1);
  capAt(rings[rings.length - 1], 1);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  g.computeVertexNormals();
  return g;
}

function tagged(geometry: BufferGeometry, kind: number) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const n = g.getAttribute('position').count;
  g.setAttribute('aKind', new BufferAttribute(new Float32Array(n).fill(kind), 1));
  return g;
}

/** Nozzle centres of the drive cluster (local), shared by the glow discs and the plume sprites. */
const NOZZLES: Array<[number, number, number, number]> = [
  [-8.62, 0.22, 0, 0.42],
  [-8.5, -0.42, 0.58, 0.32],
  [-8.5, -0.42, -0.58, 0.32],
  [-8.3, 0.82, 0.5, 0.22],
  [-8.3, 0.82, -0.5, 0.22],
];

export function buildShipGeometry(seed = 31) {
  const random = rng(seed);
  const parts: BufferGeometry[] = [];
  // Main hull with a ram prow that dips below the armour line.
  parts.push(tagged(sweep([
    [-7.7, 0.82, 0.72, 0],
    [-7.1, 1.0, 0.9, 0],
    [-3.0, 1.12, 1.0, 0],
    [1.5, 1.06, 0.93, 0],
    [4.0, 0.9, 0.8, -0.02],
    [5.6, 0.62, 0.62, -0.06],
    [6.9, 0.36, 0.42, -0.14],
    [8.3, 0.07, 0.15, -0.3],
  ], section), KIND.hull));
  // Dorsal spine running to the prow.
  parts.push(tagged(sweep([
    [-6.4, 0.34, 0.16, 1.0],
    [2.0, 0.3, 0.2, 0.98],
    [5.2, 0.18, 0.14, 0.72],
    [6.8, 0.05, 0.05, 0.45],
  ], (w, h) => [[w, -h], [0.25 * w, h], [-0.25 * w, h], [-w, -h]]), KIND.hull));
  // Ventral keel fin.
  const keel = new Shape();
  keel.moveTo(-5.6, 0); keel.lineTo(3.6, 0); keel.lineTo(1.6, -0.7); keel.lineTo(-3.6, -0.82); keel.lineTo(-5.9, -0.3); keel.lineTo(-5.6, 0);
  const keelGeo = new ExtrudeGeometry(keel, { depth: 0.34, bevelEnabled: false });
  parts.push(tagged(placed(keelGeo, [0, -0.86, -0.17]), KIND.hull));
  // Cathedral superstructure: stacked tiers.
  const tiers: Array<[number, number, number, number, number, number]> = [
    [5.6, 0.62, 1.36, -3.3, 1.3, 0],
    [3.7, 0.56, 1.0, -3.8, 1.88, 0],
    [2.3, 0.52, 0.74, -4.25, 2.42, 0],
    [0.95, 1.25, 0.52, -4.8, 3.2, 0],
    [1.9, 0.46, 0.84, 0.9, 1.2, 0],
    [1.0, 0.42, 0.58, 0.8, 1.62, 0],
  ];
  for (const [lx, ly, lz, x, y, z] of tiers) parts.push(tagged(placed(new BoxGeometry(lx, ly, lz), [x, y, z]), KIND.tower));
  // Buttresses along the base tier.
  for (let i = 0; i < 7; i++) {
    const x = -5.7 + i * 0.78;
    for (const side of [1, -1]) {
      parts.push(tagged(placed(new BoxGeometry(0.12, 0.62, 0.34), [x, 1.2, side * 0.78], [side * 0.5, 0, 0]), KIND.tower));
    }
  }
  // Spires: the bridge spire is the tallest; gold finials cap the main ones.
  const spires: Array<[number, number, number, number, number]> = [
    [-4.8, 3.82, 0, 0.2, 1.9],
    [-4.25, 2.68, 0.26, 0.13, 1.05],
    [-4.25, 2.68, -0.26, 0.13, 1.05],
    [-3.2, 2.16, 0.34, 0.12, 0.9],
    [-3.2, 2.16, -0.34, 0.12, 0.9],
    [-2.3, 2.16, 0, 0.15, 1.2],
    [-5.9, 2.16, 0, 0.13, 0.95],
    [-1.4, 1.61, 0.5, 0.1, 0.7],
    [-1.4, 1.61, -0.5, 0.1, 0.7],
    [0.8, 1.83, 0, 0.14, 1.15],
    [1.6, 1.43, 0.3, 0.09, 0.6],
    [1.6, 1.43, -0.3, 0.09, 0.6],
  ];
  for (const [x, y, z, r, h] of spires) {
    parts.push(tagged(placed(new ConeGeometry(r, h, 4, 1), [x, y + h / 2, z], [0, Math.PI / 4, 0]), KIND.tower));
    if (h > 0.9) parts.push(tagged(placed(new ConeGeometry(r * 0.35, h * 0.28, 4, 1), [x, y + h + h * 0.12, z], [0, Math.PI / 4, 0]), KIND.gold));
  }
  // Broadside gun decks.
  for (let i = 0; i < 17; i++) {
    const x = -5.6 + i * 0.56;
    const w = 1.04 + Math.sin((i / 16) * Math.PI) * 0.06;
    for (const side of [1, -1]) {
      parts.push(tagged(placed(new BoxGeometry(0.36, 0.24, 0.26), [x, 0.12, side * (w + 0.08)]), KIND.hull));
      if (random() > 0.35) parts.push(tagged(placed(new CylinderGeometry(0.035, 0.035, 0.42, 5), [x + 0.05, 0.12, side * (w + 0.36)], [Math.PI / 2, 0, 0]), KIND.hull));
    }
  }
  // Dorsal turrets.
  for (const x of [-1.2, 2.4, 3.6]) {
    parts.push(tagged(placed(new BoxGeometry(0.5, 0.2, 0.46), [x, 1.12, 0]), KIND.hull));
    parts.push(tagged(placed(new CylinderGeometry(0.04, 0.04, 0.7, 5), [x + 0.38, 1.18, 0.1], [0, 0, Math.PI / 2]), KIND.hull));
    parts.push(tagged(placed(new CylinderGeometry(0.04, 0.04, 0.7, 5), [x + 0.38, 1.18, -0.1], [0, 0, Math.PI / 2]), KIND.hull));
  }
  // Drive cluster and glowing nozzles.
  for (const [x, y, z, r] of NOZZLES) {
    parts.push(tagged(placed(new CylinderGeometry(r * 1.08, r * 1.2, 1.1, 10, 1, true), [x + 0.55, y, z], [0, 0, Math.PI / 2]), KIND.hull));
    parts.push(tagged(placed(new CircleGeometry(r * 0.92, 18), [x, y, z], [0, -Math.PI / 2, 0]), KIND.engine));
  }
  parts.push(tagged(placed(new BoxGeometry(1.0, 1.7, 2.0), [-7.7, 0.15, 0]), KIND.hull));
  // Prow aquila: two gilded wings and a crest over the ram.
  for (const side of [1, -1]) {
    parts.push(tagged(placed(new BoxGeometry(0.9, 0.05, 0.42), [5.7, 0.68, side * 0.36], [side * 0.5, side * -0.35, 0]), KIND.gold));
    parts.push(tagged(placed(new BoxGeometry(0.6, 0.05, 0.3), [5.35, 0.62, side * 0.62], [side * 0.7, side * -0.5, 0]), KIND.gold));
  }
  parts.push(tagged(placed(new ConeGeometry(0.09, 0.42, 4, 1), [6.05, 0.66, 0], [0, 0, -Math.PI / 2]), KIND.gold));
  // Antenna masts.
  parts.push(tagged(placed(new CylinderGeometry(0.02, 0.03, 1.2, 4), [2.9, 1.65, 0]), KIND.hull));
  parts.push(tagged(placed(new CylinderGeometry(0.02, 0.03, 0.8, 4), [-6.6, 1.5, 0.2]), KIND.hull));
  return merge(parts);
}

const VERT = /* glsl */ `
attribute float aKind;
varying vec3 vN;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vLocalN;
varying float vKind;
void main() {
  vKind = aKind;
  vLocal = position;
  vLocalN = normal;
  vec4 w = modelMatrix * vec4(position, 1.);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uFillDir;
uniform vec3 uFillColor;
uniform float uTime;
uniform float uThrust;
uniform float uSeed;
varying vec3 vN;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vLocalN;
varying float vKind;
${HASH}
// normalize() of a zero vector is NaN; a degenerate normal must not poison the frame.
vec3 safeNormalize(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-12)); }
// Lit decks: the hull is banded into decks; along a lit deck, runs of ports burn with dark gaps.
// g.x runs along the face, g.y up it, both in hull units; gw = fwidth(g), taken by main()
// before any branch (derivatives inside a branch are undefined, and the D3D compiler warns).
// A strip or a port smaller than a pixel fades to its share of light, so distant ships show
// thin lines of light, not noise.
float decks(vec2 g, vec2 gw, float deckH, float rowDensity, float runLen, float runDensity, vec2 strip, float portFreq, float portW, float salt) {
  float y = g.y / deckH;
  float deck = floor(y);
  float fy = fract(y);
  float rowOn = step(1. - rowDensity, vh12(vec2(deck * 1.37, salt + uSeed)));
  float run = floor(g.x / runLen + vh12(vec2(deck, salt)) * 7.);
  float runOn = step(1. - runDensity, vh12(vec2(run * 1.71, deck * 2.3 + salt)));
  float ay = max(gw.y / deckH, 1e-5);
  float band = smoothstep(strip.x - ay, strip.x + ay, fy) * (1. - smoothstep(strip.y - ay, strip.y + ay, fy));
  band = mix(band, strip.y - strip.x, smoothstep(.25, .8, ay));
  float px = g.x * portFreq;
  float ax = max(gw.x * portFreq, 1e-5);
  float fx = fract(px);
  float ports = smoothstep(.5 - portW - ax, .5 - portW + ax, fx) * (1. - smoothstep(.5 + portW - ax, .5 + portW + ax, fx));
  ports = mix(ports, portW * 2., smoothstep(.25, .8, ax));
  float flick = .88 + .12 * sin(uTime * (.4 + fract(run * .37) * .8) + run);
  return rowOn * runOn * band * ports * flick;
}
void main() {
  vec3 lw = fwidth(vLocal);
  if (vKind > 2.5) {
    float pulse = .85 + .15 * sin(uTime * 23. + vLocal.y * 9.) * sin(uTime * 7.3);
    vec3 hot = mix(vec3(.45, .7, 1.), vec3(1.), .35);
    gl_FragColor = vec4(hot * (7. + uThrust * 9.) * pulse, 1.);
    return;
  }
  vec3 n = safeNormalize(vN);
  vec3 v = safeNormalize(cameraPosition - vWorld);
  bool gold = vKind > 1.5;
  vec3 base = gold ? vec3(.5, .34, .11) : vec3(.065, .066, .074);
  // Armour plates: a faint tone change per plate.
  float panel = vh12(floor(vLocal.xz * vec2(1.6, 2.4)) + floor(vLocal.y * 2.5));
  if (!gold) base *= .86 + .28 * panel;
  float ndl = dot(n, uSunDir);
  vec3 col = base * uSunColor * max(ndl, 0.);
  // The sun is behind the fleet: edges facing it catch a hard warm rim.
  float edge = 1. - abs(dot(n, v));
  float rim = edge * edge * smoothstep(-.35, .4, ndl);
  col += uSunColor * rim * (gold ? .6 : .3);
  // The sun is behind the fleet, so v can point almost exactly away from it.
  vec3 h = safeNormalize(uSunDir + v);
  col += uSunColor * pow(max(dot(n, h), 0.), gold ? 24. : 50.) * (gold ? .9 : .35) * step(0., ndl);
  // Key: light thrown up off the planet's sunlit limb (front left, below), so the
  // hull's tiers and buttresses read; then a cool sky fill from above and a faint ambient.
  col += base * vec3(1., .72, .48) * max(dot(n, normalize(vec3(-.55, -.25, .8))), 0.) * 2.2;
  col += base * uFillColor * max(dot(n, uFillDir), 0.) * 1.6;
  col += base * vec3(.2, .25, .36) * (n.y * .5 + .5) * .7;
  col += base * vec3(.035, .038, .05);
  if (!gold) {
    vec3 ln = safeNormalize(vLocalN);
    float side = smoothstep(.55, .85, abs(ln.z));
    float endOn = smoothstep(.55, .85, abs(ln.x));
    float lit = 0.;
    if (vKind > .5) {
      // Cathedral tiers: tall lancet windows, level by level.
      lit += decks(vLocal.xy, lw.xy, .3, .5, .6, .4, vec2(.3, .7), 9., .1, 3.) * side;
      lit += decks(vLocal.zy, lw.zy, .3, .45, .4, .4, vec2(.3, .7), 9., .1, 9.) * endOn;
    } else {
      // Hull decks: long rows of small ports.
      lit += decks(vLocal.xy, lw.xy, .22, .4, 1.1, .35, vec2(.44, .56), 14., .16, 1.) * side;
    }
    col += vec3(1., .62, .28) * lit * 6.;
  }
  gl_FragColor = vec4(col, 1.);
}
`;

const PLUME_VERT = /* glsl */ `
attribute vec4 iNozzle;
uniform float uThrust;
uniform float uTime;
varying vec2 vUv;
varying float vHeat;
void main() {
  vUv = position.xy;
  float scale = length(modelMatrix[0].xyz);
  vec4 mv = modelViewMatrix * vec4(iNozzle.xyz + vec3(-.2, 0., 0.), 1.);
  float size = iNozzle.w * (3.2 + uThrust * 2.4) * scale;
  mv.xy += position.xy * size;
  vHeat = .85 + .15 * sin(uTime * 17. + iNozzle.y * 13.);
  gl_Position = projectionMatrix * mv;
}
`;

const PLUME_FRAG = /* glsl */ `
uniform float uThrust;
varying vec2 vUv;
varying float vHeat;
void main() {
  float r = length(vUv);
  float glow = exp(-r * r * 9.) * 1.6 + exp(-r * 3.2) * .35;
  vec3 col = vec3(.42, .64, 1.) * glow * (1. + uThrust * 1.8) * vHeat;
  gl_FragColor = vec4(col, 1.);
}
`;

export interface ShipUniforms {
  uSunDir: { value: Vector3 };
  uSunColor: { value: Vector3 };
  uFillDir: { value: Vector3 };
  uFillColor: { value: Vector3 };
  uTime: { value: number };
  uThrust: { value: number };
  uSeed: { value: number };
}

/** The flagship and two escorts sharing one hull and one material. */
export function createFleet(count: number) {
  const geometry = buildShipGeometry();
  const uniforms: ShipUniforms = {
    uSunDir: { value: new Vector3(0, 0, -1) },
    uSunColor: { value: new Vector3(3.2, 2.85, 2.4) },
    uFillDir: { value: new Vector3(0, -1, 0) },
    uFillColor: { value: new Vector3(0.5, 0.32, 0.2) },
    uTime: { value: 0 },
    uThrust: { value: 0 },
    uSeed: { value: 0 },
  };
  const material = new ShaderMaterial({ uniforms: uniforms as unknown as Record<string, { value: unknown }>, vertexShader: VERT, fragmentShader: FRAG });
  const plumeGeometry = new InstancedBufferGeometry();
  plumeGeometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  plumeGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  plumeGeometry.setAttribute('iNozzle', new InstancedBufferAttribute(new Float32Array(NOZZLES.flat()), 4));
  plumeGeometry.instanceCount = NOZZLES.length;
  const plumeMaterial = new ShaderMaterial({
    uniforms: { uThrust: uniforms.uThrust, uTime: uniforms.uTime },
    vertexShader: PLUME_VERT,
    fragmentShader: PLUME_FRAG,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const ships = Array.from({ length: count }, () => {
    const group = new Group();
    const hull = new Mesh(geometry, material);
    hull.frustumCulled = false;
    const plume = new Mesh(plumeGeometry, plumeMaterial);
    plume.frustumCulled = false;
    plume.renderOrder = 2;
    group.add(hull, plume);
    return group;
  });
  const dispose = () => {
    geometry.dispose();
    material.dispose();
    plumeGeometry.dispose();
    plumeMaterial.dispose();
  };
  return { ships, uniforms, dispose };
}
