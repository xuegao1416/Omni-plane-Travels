import {
BufferGeometry,
CatmullRomCurve3,
CylinderGeometry,
ExtrudeGeometry,
Float32BufferAttribute,
Path,
PlaneGeometry,
Shape,
TorusGeometry,
TubeGeometry,
Vector3,
} from 'three';
import { crease,lathe,merge,placed } from '../../dawn/scene/geometry';
import {
ARCH_SPRING,CHANCEL,CHANCEL_ANGLE,CLERESTORY,GREAT_WALL_Z,GREAT_WINDOW,LANCET,PIER_ANGLES,PIER_RADIUS,polar,VAULT,WALL_HEIGHT,WALL_RADIUS,
} from './layout';

/**
 * Procedural gothic architecture of the sanctum. Every opening is an
 * equilateral pointed arch: two arcs of radius 2h centred on the opposite
 * springing points, so its apex sits 1.732 h above the springing.
 */

const DEG = Math.PI / 180;
export const apexOf = (halfWidth: number, spring: number) => spring + Math.sqrt(3) * halfWidth;

/** Traces a pointed opening (jambs from `sill`, arch from `spring`) centred on x = cx. */
function openingPath<T extends Path>(path: T, h: number, sill: number, spring: number, cx = 0): T {
  path.moveTo(cx - h, sill);
  path.lineTo(cx - h, spring);
  path.absarc(cx + h, spring, 2 * h, Math.PI, (Math.PI * 2) / 3, true);
  path.absarc(cx - h, spring, 2 * h, Math.PI / 3, 0, true);
  path.lineTo(cx + h, sill);
  path.lineTo(cx - h, sill);
  return path;
}

const extrude = (shape: Shape, depth: number) => new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 20 });

/** A wall slab x ∈ ±width/2 with pointed openings, extruded toward +z from z = 0. */
export function pierced(width: number, bottom: number, top: number, depth: number, openings: Array<{ x: number; h: number; sill: number; spring: number }>) {
  const shape = new Shape();
  shape.moveTo(-width / 2, bottom);
  shape.lineTo(width / 2, bottom);
  shape.lineTo(width / 2, top);
  shape.lineTo(-width / 2, top);
  shape.lineTo(-width / 2, bottom);
  for (const o of openings) shape.holes.push(openingPath(new Path(), o.h, o.sill, o.spring, o.x));
  return extrude(shape, depth);
}

/** The wall above an arcade bay: from the springing up to `top`, the arch cut out of its foot. */
export function spandrel(width: number, h: number, spring: number, top: number, depth: number) {
  const shape = new Shape();
  shape.moveTo(-width / 2, spring);
  shape.lineTo(-h, spring);
  shape.absarc(h, spring, 2 * h, Math.PI, (Math.PI * 2) / 3, true);
  shape.absarc(-h, spring, 2 * h, Math.PI / 3, 0, true);
  shape.lineTo(width / 2, spring);
  shape.lineTo(width / 2, top);
  shape.lineTo(-width / 2, top);
  shape.lineTo(-width / 2, spring);
  return extrude(shape, depth);
}

/** A moulded band of width `t` around a pointed opening (jambs down to `sill`). */
export function archBand(h: number, t: number, sill: number, spring: number, depth: number) {
  const outer = 2 * h + t;
  const lift = Math.acos(h / outer);
  const shape = new Shape();
  shape.moveTo(-h - t, sill);
  shape.lineTo(-h - t, spring);
  shape.absarc(h, spring, outer, Math.PI, Math.PI - lift, true);
  shape.absarc(-h, spring, outer, lift, 0, true);
  shape.lineTo(h + t, sill);
  shape.lineTo(h, sill);
  shape.lineTo(h, spring);
  shape.absarc(-h, spring, 2 * h, 0, Math.PI / 3, false);
  shape.absarc(h, spring, 2 * h, (Math.PI * 2) / 3, Math.PI, false);
  shape.lineTo(-h, sill);
  shape.lineTo(-h - t, sill);
  return extrude(shape, depth);
}

/** Puts a slab built in the xy plane at polar angle `angle`, facing the centre. */
export function onRing(geometry: BufferGeometry, angle: number, radius: number) {
  // Local +z (the extrusion) points away from the centre.
  return placed(geometry, polar(angle, radius), [0, angle * DEG, 0]);
}

/** Chord between two polar angles: its width, centre angle and distance from the axis. */
export function chord(a0: number, a1: number, radius: number) {
  const half = ((a1 - a0) / 2) * DEG;
  return { width: 2 * radius * Math.sin(half), angle: (a0 + a1) / 2, distance: radius * Math.cos(half) };
}

/* ─── Piers ──────────────────────────────────────────────────────────────── */

/** A clustered pier standing on y = 0, its capital top at the arch springing. */
export function pier(segments: number) {
  const top = ARCH_SPRING;
  const stone: BufferGeometry[] = [
    lathe([[1.16, 0], ...crease(1.16, 0.2), ...crease(1.04, 0.26), [0.94, 0.44], [1.0, 0.56], [0.86, 0.74], ...crease(0.82, 0.92), [0, 0.92]], segments),
    lathe([[0.56, 0.9], [0.56, top - 0.75]], segments),
    lathe([[0.7, top - 0.78], [0.72, top - 0.66], [0.84, top - 0.42], [1.02, top - 0.24], ...crease(1.1, top - 0.2), ...crease(1.1, top), [0, top]], segments),
  ];
  const shaftHeight = top - 0.75 - 0.9;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const radius = i % 2 === 0 ? 0.17 : 0.1;
    const reach = i % 2 === 0 ? 0.64 : 0.6;
    stone.push(placed(new CylinderGeometry(radius, radius, shaftHeight, 10, 1, true), [Math.sin(a) * reach, 0.9 + shaftHeight / 2, Math.cos(a) * reach]));
  }
  const brass: BufferGeometry[] = [];
  for (const [y, r] of [[0.95, 0.8], [3.6, 0.74], [top - 0.76, 0.76], [top - 0.02, 1.1]] as const) {
    brass.push(placed(new TorusGeometry(r, 0.035, 6, segments), [0, y, 0], [Math.PI / 2, 0, 0]));
  }
  return { stone: merge(stone), brass: merge(brass) };
}

/* ─── Great window ───────────────────────────────────────────────────────── */

/** Stone tracery of the great window: three lancets under a twelve-fold rose. */
export function greatTracery() {
  const { halfWidth, sill } = GREAT_WINDOW;
  const depth = 0.3;
  const parts: BufferGeometry[] = [];
  const bar = (x: number, y: number, w: number, h: number, angle = 0) => {
    const shape = new Shape();
    shape.moveTo(-w / 2, -h / 2);
    shape.lineTo(w / 2, -h / 2);
    shape.lineTo(w / 2, h / 2);
    shape.lineTo(-w / 2, h / 2);
    shape.lineTo(-w / 2, -h / 2);
    parts.push(placed(extrude(shape, depth), [x, y, 0], [0, 0, angle]));
  };
  const lancetHalf = halfWidth / 3 - 0.14;
  const lancetSpring = 10;
  for (const x of [-halfWidth / 3, halfWidth / 3]) bar(x, (sill + lancetSpring) / 2, 0.3, lancetSpring - sill);
  for (const x of [(-halfWidth * 2) / 3, 0, (halfWidth * 2) / 3]) {
    parts.push(placed(archBand(lancetHalf - 0.2, 0.2, lancetSpring - 0.2, lancetSpring, depth), [x, 0, 0]));
    bar(x, (sill + lancetSpring + 1) / 2, 0.09, lancetSpring + 1 - sill);
  }
  for (const y of [3.6, 6.8, lancetSpring]) bar(0, y, halfWidth * 2, y === lancetSpring ? 0.2 : 0.12);
  const ring = (x: number, y: number, radius: number, tube: number) => parts.push(placed(new TorusGeometry(radius, tube, 6, 64), [x, y, depth / 2]));
  const rose = { y: 17.4, r: 3.3 };
  ring(0, rose.y, rose.r, 0.2);
  ring(0, rose.y, 1.05, 0.12);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    bar(Math.cos(a) * 2.18, rose.y + Math.sin(a) * 2.18, 2.26, 0.12, a);
    ring(Math.cos(a + Math.PI / 12) * 2.52, rose.y + Math.sin(a + Math.PI / 12) * 2.52, 0.62, 0.07);
  }
  for (const x of [-4.5, 4.5]) { ring(x, 14.7, 0.95, 0.13); ring(x, 14.7, 0.34, 0.07); }
  return placed(merge(parts), [0, 0, GREAT_WALL_Z - 0.55]);
}

/** The window wall, the chancel arch before it and their mouldings. */
export function chancel() {
  const { halfWidth, sill, spring } = GREAT_WINDOW;
  const width = CHANCEL.x * 2 + 2.4;
  const wall = placed(pierced(width, 0, 31, 0.9, [{ x: 0, h: halfWidth, sill, spring }]), [0, 0, GREAT_WALL_Z - 0.9]);
  const frame = placed(archBand(halfWidth, 0.62, sill, spring, 0.5), [0, 0, GREAT_WALL_Z - 0.12]);
  const frame2 = placed(archBand(halfWidth + 0.62, 0.3, sill, spring, 0.3), [0, 0, GREAT_WALL_Z - 0.06]);
  // The chancel arch: its springing at the pier capitals' second tier.
  const arch = { h: CHANCEL.x - 0.45, spring: 11.4 };
  const front = placed(spandrel(width, arch.h, arch.spring, 31, 0.8), [0, 0, CHANCEL.z - 0.4]);
  const moulding = placed(archBand(arch.h - 0.5, 0.5, ARCH_SPRING + 0.2, arch.spring, 1.15), [0, 0, CHANCEL.z - 0.55]);
  const sides = [-1, 1].map(side => placed(new PlaneGeometry(2.2, 31), [side * (width / 2 - 0.05), 15.5, (GREAT_WALL_Z + CHANCEL.z) / 2], [0, -side * Math.PI / 2, 0]));
  return { wall: merge([wall, front, ...sides]), trim: merge([frame, frame2, moulding]) };
}

/* ─── Arcade, clerestory, aisle ──────────────────────────────────────────── */

/** Bay boundaries of the arcade on each side: the piers, then the chancel pier. */
const ARCADE: ReadonlyArray<readonly [number, number]> = [[38, 66], [66, 94], [94, 122], [122, CHANCEL_ANGLE]];
export const BAYS: ReadonlyArray<readonly [number, number]> = [...ARCADE, ...ARCADE.map(([a, b]) => [-b, -a] as const), [-38, 38]];

export function arcade() {
  const stone: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const panes: Pane[] = [];
  for (const [a0, a1] of BAYS) {
    const front = a0 === -38;
    const { width, angle, distance } = chord(a0, a1, PIER_RADIUS);
    // The wide front bay is behind the title camera: one arch, its apex under the clerestory.
    const h = Math.min(width / 2 - 0.5, 3.4);
    stone.push(onRing(spandrel(width + 0.1, h, ARCH_SPRING, CLERESTORY.bottom, 0.7), angle, distance - 0.35));
    trim.push(onRing(archBand(h - 0.3, 0.3, ARCH_SPRING, ARCH_SPRING, 0.95), angle, distance - 0.48));
    const windows = front ? [-4.2, -1.4, 1.4, 4.2] : [-width / 4.6, width / 4.6];
    const opening = { h: Math.min(0.55, width / 9), sill: CLERESTORY.bottom + 0.55, spring: 16.1 };
    stone.push(onRing(pierced(width + 0.1, CLERESTORY.bottom, CLERESTORY.top + 0.1, 0.5, windows.map(x => ({ x, ...opening }))), angle, distance - 0.25));
    for (const x of windows) {
      trim.push(onRing(placed(archBand(opening.h, 0.14, opening.sill, opening.spring, 0.62), [x, 0, 0]), angle, distance - 0.31));
      panes.push({ angle, distance: distance + 0.12, x, sill: opening.sill, spring: opening.spring, h: opening.h });
    }
  }
  const sweep = CHANCEL_ANGLE * 2 * DEG;
  const course = (radius: number, y: number, size: number) => lathe(
    [[radius + size, y], ...crease(radius - size, y + size * 0.4), ...crease(radius - size, y + size * 1.6), [radius + size, y + size * 2]], 160, -CHANCEL_ANGLE * DEG, sweep,
  );
  trim.push(course(PIER_RADIUS - 0.36, CLERESTORY.bottom - 0.12, 0.16), course(PIER_RADIUS - 0.3, CLERESTORY.top - 0.18, 0.2));
  return { stone: merge(stone), trim: merge(trim), panes };
}

/** The outer aisle wall with its tall lancets, and the aisle ceiling. */
export function aisle() {
  const stone: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const panes: Pane[] = [];
  const panels = [-136, -122, -94, -66, -38, -13, 13, 38, 66, 94, 122, 136];
  for (let i = 0; i < panels.length - 1; i++) {
    const { width, angle, distance } = chord(panels[i], panels[i + 1], WALL_RADIUS);
    const lancet = panels[i + 1] - panels[i] > 15;
    stone.push(onRing(pierced(width + 0.15, 0, WALL_HEIGHT + 0.3, 0.6, lancet ? [{ x: 0, h: LANCET.halfWidth, sill: LANCET.sill, spring: LANCET.spring }] : []), angle, distance));
    if (!lancet) continue;
    trim.push(onRing(archBand(LANCET.halfWidth, 0.24, LANCET.sill, LANCET.spring, 0.75), angle, distance - 0.08));
    for (const x of [-LANCET.halfWidth / 3, LANCET.halfWidth / 3]) {
      trim.push(onRing(placed(new PlaneGeometry(0.09, LANCET.spring - LANCET.sill + 1), [x, (LANCET.spring + LANCET.sill + 1) / 2, 0.3], [0, Math.PI, 0]), angle, distance));
    }
    panes.push({ angle, distance: distance + 0.45, x: 0, sill: LANCET.sill, spring: LANCET.spring, h: LANCET.halfWidth });
  }
  const sweep = 272 * DEG;
  stone.push(lathe([[PIER_RADIUS + 0.2, CLERESTORY.bottom - 0.2], [WALL_RADIUS + 0.5, WALL_HEIGHT + 0.25]], 96, -136 * DEG, sweep));
  return { stone: merge(stone), trim: merge(trim), panes };
}

/* ─── Stained glass ──────────────────────────────────────────────────────── */

export interface Pane {
  angle: number;
  distance: number;
  x: number;
  sill: number;
  spring: number;
  h: number;
}

/** One quad per window, carrying its size and a seed for the leading and the colours. */
export function glazing(panes: Pane[]) {
  return merge(panes.map((p, index) => {
    const height = apexOf(p.h, p.spring) - p.sill;
    const quad = new PlaneGeometry(p.h * 2, height);
    const count = quad.getAttribute('position').count;
    const size = new Float32Array(count * 2);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) { size.set([p.h * 2, height], i * 2); seed[i] = (index * 0.61803) % 1; }
    quad.setAttribute('paneSize', new Float32BufferAttribute(size, 2));
    quad.setAttribute('paneSeed', new Float32BufferAttribute(seed, 1));
    return onRing(placed(quad, [p.x, p.sill + height / 2, 0], [0, Math.PI, 0]), p.angle, p.distance);
  }));
}

/* ─── Vault ──────────────────────────────────────────────────────────────── */

/** Ribbed vault over the crossing, open toward the chancel. */
export function vault(segments: number) {
  const sweep = CHANCEL_ANGLE * 2 * DEG;
  const shell = lathe(VAULT.map(([r, y]) => [r, y] as [number, number]), segments, -CHANCEL_ANGLE * DEG, sweep);
  const ribs: BufferGeometry[] = [];
  const rib = (angle: number, radius: number) => {
    const curve = new CatmullRomCurve3(VAULT.map(([r, y]) => polar(angle, r - 0.16, y - 0.1)));
    ribs.push(new TubeGeometry(curve, 32, radius, 6));
  };
  for (const angle of [...PIER_ANGLES, -CHANCEL_ANGLE, CHANCEL_ANGLE, -10, 10, -24, 24]) rib(angle, Math.abs(angle) < 30 ? 0.13 : 0.24);
  const [oculus, height] = VAULT[VAULT.length - 1];
  ribs.push(placed(new TorusGeometry(oculus, 0.34, 8, 64), [0, height - 0.1, 0], [Math.PI / 2, 0, 0]));
  // Vaulting shafts carry the ribs down to the pier capitals.
  for (const angle of PIER_ANGLES) {
    ribs.push(placed(new CylinderGeometry(0.2, 0.2, VAULT[0][1] - ARCH_SPRING, 10, 1, true), polar(angle, PIER_RADIUS - 0.72, (VAULT[0][1] + ARCH_SPRING) / 2)));
  }
  return { shell, ribs: merge(ribs) };
}

export const pierPositions = () => [
  ...PIER_ANGLES.map(angle => ({ position: polar(angle, PIER_RADIUS), angle, scale: 1 })),
  ...[-1, 1].map(side => ({ position: new Vector3(side * CHANCEL.x, 0, CHANCEL.z), angle: side * CHANCEL_ANGLE, scale: CHANCEL.scale })),
];
