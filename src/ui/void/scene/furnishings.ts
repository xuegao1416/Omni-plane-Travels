import {
BoxGeometry,
BufferAttribute,
BufferGeometry,
CatmullRomCurve3,
ConeGeometry,
CylinderGeometry,
DynamicDrawUsage,
ExtrudeGeometry,
InstancedBufferAttribute,
InstancedBufferGeometry,
InstancedMesh,
Matrix4,
Mesh,
PlaneGeometry,
Quaternion,
Shape,
SphereGeometry,
TorusGeometry,
TubeGeometry,
Vector3,
type Material,
} from 'three';
import { crease,lathe,merge,placed } from '../../dawn/scene/geometry';
import { DAIS_TOP,GREAT_WALL_Z } from './layout';

/** Candles, iron, brass, cloth and the other things that make the crossing lived in. */

type Random = () => number;
const UP = new Vector3(0, 1, 0);
const FRONT = new Vector3(0, 0, 1);

/** A straight rod between two points. */
export function rod(a: Vector3, b: Vector3, radius: number, sides = 6) {
  const length = a.distanceTo(b);
  const geometry = new CylinderGeometry(radius, radius, length, sides, 1, true);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  geometry.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return geometry;
}

const tube = (points: Vector3[], radius: number, segments = 24) => new TubeGeometry(new CatmullRomCurve3(points), segments, radius, 6);

/* ─── Candles ────────────────────────────────────────────────────────────── */

export interface Candle {
  x: number;
  /** Foot of the candle. */
  y: number;
  z: number;
  height: number;
  /** Flame half-height in metres. */
  flame: number;
}

/**
 * Every candle in the sanctum in two draw calls: wax cylinders and additive
 * flame billboards. The last `spare` slots start empty and follow the hall's
 * lens medallions.
 */
export function candleSet(candles: Candle[], spare: number, wax: Material, flame: Material, random: Random) {
  const total = candles.length + spare;
  const body = new CylinderGeometry(0.85, 1, 1, 7, 1, false).translate(0, 0.5, 0);
  const sticks = new InstancedMesh(body, wax, total);
  sticks.instanceMatrix.setUsage(DynamicDrawUsage);
  sticks.frustumCulled = false;
  const quad = new InstancedBufferGeometry();
  quad.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const at = new InstancedBufferAttribute(new Float32Array(total * 4), 4);
  at.setUsage(DynamicDrawUsage);
  quad.setAttribute('iFlame', at);
  quad.setAttribute('iPhase', new InstancedBufferAttribute(Float32Array.from({ length: total }, random), 1));
  quad.instanceCount = total;
  const flames = new Mesh(quad, flame);
  flames.frustumCulled = false;
  flames.renderOrder = 6;
  const girth = Array.from({ length: total }, () => 0.038 + random() * 0.022);
  const matrix = new Matrix4();
  const identity = new Quaternion();
  const set = (index: number, c: Candle | null) => {
    if (!c) {
      sticks.setMatrixAt(index, matrix.makeScale(0, 0, 0));
      at.setXYZW(index, 0, -50, 0, 0);
      return;
    }
    matrix.compose(new Vector3(c.x, c.y, c.z), identity, new Vector3(girth[index], c.height, girth[index]));
    sticks.setMatrixAt(index, matrix);
    at.setXYZW(index, c.x, c.y + c.height, c.z, c.flame);
  };
  candles.forEach((c, i) => set(i, c));
  for (let i = candles.length; i < total; i++) set(i, null);
  const commit = () => { sticks.instanceMatrix.needsUpdate = true; at.needsUpdate = true; };
  const dispose = () => { body.dispose(); quad.dispose(); sticks.dispose(); };
  return { sticks, flames, spareStart: candles.length, set, commit, dispose };
}

export const candle = (x: number, y: number, z: number, random: Random, tall = 1): Candle => ({
  x, y, z,
  height: (0.14 + random() * random() * 0.42) * tall,
  flame: 0.07 + random() * 0.035,
});

/** A drift of candles of mixed heights around a point. */
export function cluster(out: Candle[], x: number, y: number, z: number, count: number, spread: number, random: Random, tall = 1) {
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * spread;
    out.push(candle(x + Math.cos(a) * r, y, z + Math.sin(a) * r, random, tall));
  }
}

/* ─── Ironwork ───────────────────────────────────────────────────────────── */

/** A standing candelabrum of five lights. */
export function candelabrum(out: Candle[], x: number, z: number, random: Random) {
  const iron: BufferGeometry[] = [
    lathe([[0.34, 0], ...crease(0.34, 0.06), [0.14, 0.14], [0.06, 0.3], [0.045, 1.0], [0.09, 1.06], [0.045, 1.14], [0.04, 1.9], [0.08, 1.95], [0, 1.96]], 12),
  ];
  const yaw = Math.atan2(x, z) + Math.PI / 2;
  const place = (dx: number, y: number) => new Vector3(x + Math.sin(yaw) * dx, y, z + Math.cos(yaw) * dx);
  for (const reach of [0.24, 0.46]) {
    for (const side of [-1, 1]) iron.push(tube([place(0, 1.5 - reach * 0.4), place(side * reach * 0.7, 1.42 - reach * 0.25), place(side * reach, 1.9 - reach * 0.3)], 0.022, 12));
  }
  for (const [dx, y] of [[0, 1.96], [0.24, 1.83], [-0.24, 1.83], [0.46, 1.76], [-0.46, 1.76]] as const) {
    const p = place(dx, y);
    iron.push(placed(new CylinderGeometry(0.075, 0.05, 0.05, 8), p));
    out.push({ ...candle(p.x, p.y + 0.02, p.z, random), height: 0.18 + random() * 0.12, flame: 0.095 });
  }
  return merge(iron);
}

/** A hanging corona: two iron hoops of candles on chains, its centre at y = 0. */
export function corona(out: Candle[], centre: Vector3, radius: number, random: Random) {
  const iron: BufferGeometry[] = [
    placed(new TorusGeometry(radius, 0.07, 6, 48), [0, 0, 0], [Math.PI / 2, 0, 0]),
    placed(new TorusGeometry(radius * 0.58, 0.05, 6, 32), [0, 0.75, 0], [Math.PI / 2, 0, 0]),
    placed(new ConeGeometry(0.16, 0.45, 8), [0, -0.3, 0], [Math.PI, 0, 0]),
  ];
  const apex = new Vector3(0, 2.6, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rim = new Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    iron.push(rod(rim, apex, 0.018, 4), rod(rim, new Vector3(0, -0.12, 0), 0.02, 4));
  }
  iron.push(rod(apex, new Vector3(0, 19, 0), 0.03, 4));
  for (const [r, y, count] of [[radius, 0.06, 20], [radius * 0.58, 0.8, 10]] as const) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      out.push({ ...candle(centre.x + Math.cos(a) * r, centre.y + y, centre.z + Math.sin(a) * r, random), height: 0.2 + random() * 0.14, flame: 0.1 });
    }
  }
  return placed(merge(iron), centre);
}

/* ─── Saints ─────────────────────────────────────────────────────────────── */

/** One stone feather: a round-tipped leaf hanging from `from` along `dir`. */
function feather(from: Vector3, dir: Vector3, length: number, width: number) {
  const shape = new Shape();
  shape.moveTo(-width * 0.45, 0);
  shape.quadraticCurveTo(-width * 1.05, length * 0.6, -width * 0.62, length * 0.9);
  shape.quadraticCurveTo(-width * 0.2, length * 1.06, width * 0.35, length * 0.93);
  shape.quadraticCurveTo(width, length * 0.68, width * 0.45, 0);
  const geometry = new ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false, curveSegments: 5 });
  // An explicit basis keeps every flat face toward the statue's front; a
  // shortest-arc rotation to a near-downward `dir` would twist them edge-on.
  const along = dir.clone().normalize();
  const across = along.clone().cross(FRONT).normalize();
  geometry.applyMatrix4(new Matrix4().makeBasis(across, along, across.clone().cross(along)));
  geometry.translate(from.x, from.y, from.z);
  return geometry;
}

/** The robe: a surface of revolution creased into vertical folds toward the hem. */
function robe() {
  const geometry = lathe([[0.6, 1.08], [0.55, 1.2], [0.44, 1.7], [0.34, 2.3], [0.32, 2.55], [0.42, 2.9], [0.32, 3.1], [0.14, 3.18], [0, 3.2]], 56);
  const position = geometry.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const fall = Math.min(1, Math.max(0, (2.55 - y) / 1.3));
    const fold = 1 + Math.sin(Math.atan2(x, z) * 12) * 0.13 * fall;
    position.setXYZ(i, x * fold, y, z * fold);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A winged, hooded warden on a plinth, both hands on a great sword. Faces +z.
 * The spread wings give it a silhouette that reads against the piers.
 */
export function statue() {
  const stone: BufferGeometry[] = [
    lathe([[0.86, 0], ...crease(0.86, 0.16), ...crease(0.72, 0.22), ...crease(0.68, 0.9), ...crease(0.8, 0.98), ...crease(0.8, 1.08), [0, 1.08]], 4, Math.PI / 4).toNonIndexed(),
    robe(),
    placed(new SphereGeometry(0.29, 16, 12), [0, 2.78, 0.02], [0, 0, 0], [1.05, 1.15, 0.78]),
    // The hood, open toward the front, falling to a mantle on the shoulders.
    placed(new SphereGeometry(0.225, 20, 14, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7), [0, 3.36, 0.01], [-0.1, 0, 0], [1, 1.16, 1.08]),
    lathe([[0.4, 2.98], [0.3, 3.12], [0.17, 3.22]], 24),
  ];
  const brass: BufferGeometry[] = [
    placed(new TorusGeometry(0.43, 0.03, 6, 48), [0, 3.44, -0.18]),
    placed(new TorusGeometry(0.34, 0.035, 6, 40), [0, 2.34, 0], [Math.PI / 2, 0, 0]),
    // The sword: crossguard, grip, pommel and blade, point resting on the plinth.
    placed(new CylinderGeometry(0.036, 0.036, 0.36, 8), [0, 2.86, 0.5]),
    placed(new SphereGeometry(0.07, 10, 8), [0, 3.07, 0.5]),
    placed(new CylinderGeometry(0.034, 0.034, 0.66, 8), [0, 2.66, 0.5], [0, 0, Math.PI / 2]),
    placed(new CylinderGeometry(0.085, 0.012, 1.58, 4), [0, 1.87, 0.5], [0, 0, 0], [1.3, 1, 0.34]),
    placed(new SphereGeometry(0.075, 10, 8), [0, 2.93, 0.25], [0, 0, 0], [1, 1, 0.5]),
  ];
  const wings: BufferGeometry[] = [];
  // Under the hood, a gilded death mask: brow, nose ridge and two dark eye slits.
  const mask: BufferGeometry[] = [
    placed(new SphereGeometry(0.15, 20, 14), [0, 3.31, 0.08], [0, 0, 0], [0.92, 1.14, 0.82]),
    placed(new CylinderGeometry(0.012, 0.022, 0.13, 6), [0, 3.3, 0.205], [-0.12, 0, 0]),
    placed(new BoxGeometry(0.2, 0.022, 0.04), [0, 3.385, 0.185]),
  ];
  const eyes: BufferGeometry[] = [-1, 1].map(side => placed(new BoxGeometry(0.062, 0.02, 0.02), [side * 0.052, 3.345, 0.198], [0, side * 0.3, side * 0.12]));
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * 2 * i) / 12;
    brass.push(rod(new Vector3(Math.cos(a) * 0.43, 3.44 + Math.sin(a) * 0.43, -0.18), new Vector3(Math.cos(a) * (i % 3 === 0 ? 0.66 : 0.55), 3.44 + Math.sin(a) * (i % 3 === 0 ? 0.66 : 0.55), -0.18), 0.012, 4));
  }
  for (const side of [-1, 1]) {
    stone.push(placed(new SphereGeometry(0.26, 16, 10), [side * 0.45, 2.98, 0], [0, 0, side * -0.32], [1.1, 0.78, 1.05]));
    stone.push(rod(new Vector3(side * 0.47, 2.94, 0), new Vector3(side * 0.37, 2.52, 0.22), 0.11, 8));
    stone.push(rod(new Vector3(side * 0.37, 2.52, 0.22), new Vector3(side * 0.06, 2.66, 0.47), 0.09, 8));
    stone.push(placed(new SphereGeometry(0.085, 10, 8), [side * 0.05, 2.68, 0.49]));
    brass.push(placed(new TorusGeometry(0.24, 0.024, 6, 32), [side * 0.5, 2.9, 0], [Math.PI / 2, 0, side * -0.32]));
    // Two-headed eagle on the breast, in a few strokes.
    for (let k = 0; k < 3; k++) {
      brass.push(rod(new Vector3(side * 0.03, 2.92 - k * 0.04, 0.27), new Vector3(side * (0.25 - k * 0.04), 3.0 - k * 0.07, 0.22), 0.014, 4));
    }
    // Wings: an arm rising from the shoulder and three overlapping ranks of
    // feathers hanging from it, each a little proud of the one behind.
    const root = new Vector3(side * 0.28, 2.86, -0.24);
    const elbow = new Vector3(side * 0.86, 3.56, -0.34);
    const tip = new Vector3(side * 1.28, 3.98, -0.34);
    wings.push(rod(root, elbow, 0.085, 8), rod(elbow, tip, 0.055, 8));
    brass.push(placed(new SphereGeometry(0.07, 10, 8), elbow), placed(new ConeGeometry(0.05, 0.22, 8), tip, [0, 0, -side * 0.85]));
    // [feathers, shortest, extra at mid-wing, half-width, depth]
    for (const [count, base, swell, width, depth] of [[13, 0.66, 1.12, 0.105, -0.05], [11, 0.4, 0.55, 0.095, 0], [10, 0.2, 0.2, 0.08, 0.045]] as const) {
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const at = t < 0.55 ? root.clone().lerp(elbow, t / 0.55) : elbow.clone().lerp(tip, (t - 0.55) / 0.45);
        at.z += depth + i * 0.004;
        const down = new Vector3(side * (0.02 + 0.55 * t * t), -1, -0.04);
        wings.push(feather(at, down, base + swell * Math.sin(t * 2.3), width));
      }
    }
  }
  return { stone: merge(stone), wings: merge(wings), brass: merge(brass), mask: merge(mask), eyes: merge(eyes) };
}

/* ─── Banners ────────────────────────────────────────────────────────────── */

export const BANNER = { width: 1.7, height: 4.6 } as const;

/** Heavy cloth hung from a brass rod, gathered into shallow folds. Faces +z, centred. */
export function banner() {
  const cloth = new PlaneGeometry(BANNER.width, BANNER.height, 20, 24);
  const position = cloth.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const fall = 0.35 + 0.65 * (0.5 - y / BANNER.height);
    position.setZ(i, (Math.sin(x * 9.2) * 0.07 + Math.sin(x * 3.7 + y * 0.8) * 0.05) * fall);
  }
  cloth.computeVertexNormals();
  const top = BANNER.height / 2 + 0.04;
  const brass: BufferGeometry[] = [
    placed(new CylinderGeometry(0.04, 0.04, BANNER.width + 0.36, 8), [0, top, 0], [0, 0, Math.PI / 2]),
    rod(new Vector3(-BANNER.width / 2, top, 0), new Vector3(0, top + 0.7, 0), 0.012, 4),
    rod(new Vector3(BANNER.width / 2, top, 0), new Vector3(0, top + 0.7, 0), 0.012, 4),
  ];
  for (const side of [-1, 1]) brass.push(placed(new ConeGeometry(0.09, 0.24, 8), [side * (BANNER.width / 2 + 0.28), top, 0], [0, 0, -side * Math.PI / 2]));
  return { cloth, brass: merge(brass) };
}

/** Wax seals with two strips of scripture, pinned in a vertical scatter on the face +z. */
export function puritySeals(random: Random) {
  const wax: BufferGeometry[] = [];
  const paper: BufferGeometry[] = [];
  for (const [x, y] of [[-0.18, 2.55], [0.2, 2.2], [-0.02, 4.6]] as const) {
    wax.push(placed(new CylinderGeometry(0.11, 0.12, 0.05, 12), [x, y, 0], [Math.PI / 2, 0, 0]));
    for (const lean of [-0.12, 0.1]) {
      const length = 0.45 + random() * 0.4;
      paper.push(placed(new PlaneGeometry(0.09, length), [x + lean * length * 0.5, y - length / 2 - 0.02, -0.012], [0, 0, lean]));
    }
  }
  return { wax: merge(wax), paper: merge(paper) };
}

/* ─── The dais and its brazier ───────────────────────────────────────────── */

export function dais(segments: number) {
  const stone = lathe([
    [3.62, 0], ...crease(3.62, 0.18), ...crease(3.56, 0.2), ...crease(3.12, 0.2), ...crease(3.12, 0.4), ...crease(2.66, 0.4), ...crease(2.66, DAIS_TOP - 0.02), [2.6, DAIS_TOP], [0, DAIS_TOP],
  ], segments);
  const brass = merge([[3.63, 0.12], [3.13, 0.32], [2.67, 0.52]].map(([r, y]) => placed(new TorusGeometry(r, 0.026, 6, segments), [0, y, 0], [Math.PI / 2, 0, 0])));
  return { stone, brass };
}

/** A bronze fire bowl on a fluted stem, gripped by three curved legs. */
export function brazier(segments: number) {
  const brass: BufferGeometry[] = [
    lathe([[0.78, DAIS_TOP], ...crease(0.78, DAIS_TOP + 0.08), [0.42, DAIS_TOP + 0.2], [0.22, DAIS_TOP + 0.45], [0.3, DAIS_TOP + 0.58], [0.24, DAIS_TOP + 0.66], [0.55, DAIS_TOP + 0.8], [1.02, 1.62], [1.26, 1.86], ...crease(1.34, 2.0), [1.29, 2.06], [1.2, 2.02]], segments),
    placed(new TorusGeometry(1.31, 0.045, 8, segments), [0, 2.03, 0], [Math.PI / 2, 0, 0]),
    placed(new TorusGeometry(1.06, 0.03, 6, segments), [0, 1.66, 0], [Math.PI / 2, 0, 0]),
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
    const at = (r: number, y: number) => new Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    brass.push(tube([at(1.55, DAIS_TOP), at(1.08, DAIS_TOP + 0.4), at(1.12, 1.45), at(1.42, 1.95)], 0.07, 24));
    brass.push(placed(new SphereGeometry(0.12, 10, 8), at(1.55, DAIS_TOP + 0.05)));
    // A skull on each leg's shoulder.
    brass.push(placed(new SphereGeometry(0.13, 10, 8), at(1.45, 1.98), [0, a, 0], [1, 1.1, 1]));
  }
  const soot = lathe([[1.2, 2.02], [1.0, 1.82], [0.6, 1.68], [0, 1.64]], segments);
  return { brass: merge(brass), soot };
}

/** The beacon's heart: shards of psy-crystal grown out of the bowl, tallest at the centre. */
export function psyCrystals(material: Material, random: Random, count = 84) {
  // A six-sided prism with a pointed tip, standing on y = 0.
  const geometry = merge([
    new CylinderGeometry(0.82, 1, 1, 6, 1, true).translate(0, 0.5, 0),
    new ConeGeometry(0.82, 0.36, 6, 1, true).translate(0, 1.18, 0),
  ]);
  const mesh = new InstancedMesh(geometry, material, count);
  const matrix = new Matrix4();
  const lean = new Quaternion();
  const spin = new Quaternion();
  const axis = new Vector3();
  for (let i = 0; i < count; i++) {
    const tall = i < 11;
    const a = tall ? (i / 11) * Math.PI * 2 + random() * 0.5 : random() * Math.PI * 2;
    const r = tall ? 0.2 + random() * 0.42 : 0.45 + Math.sqrt(random()) * 0.6;
    const height = tall ? 0.46 + random() * 0.42 : 0.14 + random() * random() * 0.3;
    const girth = tall ? 0.06 + random() * 0.035 : 0.028 + random() * 0.036;
    // Lean away from the axis, then turn each shard about its own length.
    lean.setFromAxisAngle(axis.set(Math.cos(a), 0, -Math.sin(a)), (tall ? 0.16 : 0.35) + random() * 0.34);
    lean.multiply(spin.setFromAxisAngle(UP, random() * Math.PI));
    matrix.compose(new Vector3(Math.sin(a) * r, 1.64 + r * r * 0.22, Math.cos(a) * r), lean, new Vector3(girth, height, girth));
    mesh.setMatrixAt(i, matrix);
  }
  return { mesh, dispose: () => { geometry.dispose(); mesh.dispose(); } };
}

/** The great armillary of the Astronomican: three graduated hoops with teeth. */
export function armillary() {
  return ([[3.5, 0.075, 72], [2.9, 0.055, 48], [2.3, 0.045, 36]] as const).map(([radius, girth, teeth]) => {
    const parts: BufferGeometry[] = [
      new TorusGeometry(radius, girth, 8, 128),
      new TorusGeometry(radius - girth * 3.2, girth * 0.35, 6, 128),
    ];
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const long = i % 6 === 0 ? 2.6 : 1.3;
      const inner = radius - girth * 3.2;
      parts.push(rod(new Vector3(Math.cos(a) * inner, Math.sin(a) * inner, 0), new Vector3(Math.cos(a) * (inner + girth * long * 2), Math.sin(a) * (inner + girth * long * 2), 0), girth * 0.28, 4));
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      parts.push(placed(new SphereGeometry(girth * 2.2, 10, 8), [Math.cos(a) * radius, Math.sin(a) * radius, 0]));
    }
    return merge(parts);
  });
}

/* ─── Servo-skulls ───────────────────────────────────────────────────────── */

/** One skull about 0.45 m tall facing +z, split by material. */
export function servoSkull() {
  const bone: BufferGeometry[] = [
    placed(new SphereGeometry(0.2, 20, 14), [0, 0.04, -0.02], [0, 0, 0], [0.95, 0.95, 1.08]),
    placed(new SphereGeometry(0.13, 16, 10), [0, -0.1, 0.07], [0, 0, 0], [1, 0.75, 0.95]),
    placed(new CylinderGeometry(0.085, 0.07, 0.09, 12), [0, -0.19, 0.08]),
  ];
  const dark: BufferGeometry[] = [
    placed(new SphereGeometry(0.06, 12, 8), [-0.073, 0.0, 0.165], [0, 0, 0], [1.1, 0.95, 0.6]),
    placed(new SphereGeometry(0.06, 12, 8), [0.073, 0.0, 0.165], [0, 0, 0], [1.1, 0.95, 0.6]),
    placed(new ConeGeometry(0.028, 0.06, 4), [0, -0.075, 0.195]),
    placed(new PlaneGeometry(0.11, 0.012), [0, -0.17, 0.165]),
  ];
  const lens: BufferGeometry[] = [placed(new SphereGeometry(0.03, 10, 8), [0.073, 0.0, 0.2])];
  const brass: BufferGeometry[] = [
    placed(new TorusGeometry(0.052, 0.012, 6, 24), [0.073, 0.0, 0.198]),
    placed(new TorusGeometry(0.196, 0.012, 6, 40), [0, 0.085, -0.02], [Math.PI / 2 - 0.16, 0, 0]),
    tube([new Vector3(-0.17, 0.02, -0.02), new Vector3(-0.3, 0.12, -0.08), new Vector3(-0.28, 0.34, -0.1)], 0.012, 12),
    tube([new Vector3(0.1, -0.08, -0.14), new Vector3(0.16, -0.32, -0.18), new Vector3(0.05, -0.5, -0.08)], 0.014, 16),
    tube([new Vector3(-0.04, -0.1, -0.16), new Vector3(-0.12, -0.34, -0.2), new Vector3(-0.2, -0.42, -0.1)], 0.01, 16),
    placed(new SphereGeometry(0.028, 8, 6), [-0.28, 0.36, -0.1]),
  ];
  const paper: BufferGeometry[] = [
    placed(new PlaneGeometry(0.07, 0.36), [-0.07, -0.42, 0.0], [0, 0.2, 0.08]),
    placed(new PlaneGeometry(0.06, 0.27), [0.05, -0.37, 0.02], [0, -0.2, -0.06]),
  ];
  return { bone: merge(bone), dark: merge(dark), lens: merge(lens), brass: merge(brass), paper: merge(paper) };
}

/* ─── Cogitators ─────────────────────────────────────────────────────────── */

/** A brass-bound data-engine with a tilted phosphor screen and two vent stacks. Faces +z. */
export function cogitator() {
  const box = (w: number, h: number, d: number, at: [number, number, number], tilt = 0) =>
    placed(new BoxGeometry(w, h, d), at, [tilt, 0, 0]);
  const iron: BufferGeometry[] = [
    box(1.9, 0.9, 0.85, [0, 0.45, 0]),
    box(1.7, 1.25, 0.3, [0, 1.55, -0.12], -0.16),
    box(2.05, 0.1, 1.0, [0, 0.95, 0.04]),
  ];
  const brass: BufferGeometry[] = [
    box(1.82, 0.08, 0.08, [0, 2.17, -0.06], -0.16),
    box(1.82, 0.08, 0.08, [0, 1.0, 0.13], -0.16),
    box(0.08, 1.2, 0.08, [-0.87, 1.58, 0.04], -0.16),
    box(0.08, 1.2, 0.08, [0.87, 1.58, 0.04], -0.16),
    placed(new CylinderGeometry(0.17, 0.17, 0.07, 16), [0, 2.36, -0.14], [Math.PI / 2 - 0.16, 0, 0]),
  ];
  for (const side of [-1, 1]) {
    iron.push(placed(new CylinderGeometry(0.11, 0.13, 2.7, 10), [side * 1.14, 1.35, -0.2]));
    for (const y of [0.5, 1.3, 2.1]) brass.push(placed(new TorusGeometry(0.13, 0.022, 6, 16), [side * 1.14, y, -0.2], [Math.PI / 2, 0, 0]));
    brass.push(placed(new SphereGeometry(0.14, 12, 8), [side * 1.14, 2.74, -0.2]));
  }
  for (let i = 0; i < 9; i++) brass.push(box(0.09, 0.04, 0.09, [-0.64 + i * 0.16, 1.02, 0.34]));
  const screen = placed(new PlaneGeometry(1.6, 1.08), [0, 1.585, 0.045], [-0.16, 0, 0]);
  return { iron: merge(iron), brass: merge(brass), screen };
}

/* ─── Window altar ───────────────────────────────────────────────────────── */

/** Three broad steps under the great window, where the faithful leave candles. */
export function windowAltar(out: Candle[], random: Random) {
  const steps: BufferGeometry[] = [];
  const z = GREAT_WALL_Z;
  [[15.4, 1.6], [13.6, 1.1], [11.8, 0.6]].forEach(([width, depth], i) => {
    const height = 0.32;
    steps.push(placed(new CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, height, 4, 1, false, Math.PI / 4).toNonIndexed(), [0, height / 2 + i * height, z + depth / 2], [0, 0, 0], [width, 1, depth]));
    for (let k = 0; k < 44; k++) {
      const x = (random() - 0.5) * (width - 0.4);
      if (Math.abs(x) < 1.3 && i === 2) continue;
      out.push(candle(x, (i + 1) * height, z + depth - 0.12 - random() * 0.3, random, 1.25));
    }
  });
  const stone = merge(steps);
  stone.computeVertexNormals();
  return stone;
}
