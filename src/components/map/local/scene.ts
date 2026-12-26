/**
 * 局部小地图的「场景」生成：把一个大地点下的拓扑（子地点 + 路网 + 相对方位/分钟）
 * 变成一张像样的街区图——城墙、街巷、屋舍、河渠与桥、田地、树林、出城道路。
 *
 * 纯函数、确定性：同一组数据（按父地点 id 做种子）永远生成同一张图，不闪、不跳。
 * 只依赖拓扑与相对方位，从不信任 AI 写的像素坐标；字段写歪的数据先经过 domains/map/lenient.ts。
 */
import { formatMinutes } from '../../../domains/map/graph';
import { isCentralDirection, parseDirectionAngle } from '../../../domains/map/lenient';
import type { MapLocationKind, MapRoute, MapTheme } from '../../../domains/map/types';
import type { MapLocationView, MapViewModel } from '../../../domains/map/viewModel';

export const SCENE_W = 960;
export const SCENE_H = 600;
/** 画布四周留给工具栏 / 底栏 / 出城标签的安全边距。 */
const SAFE = { left: 64, right: 92, top: 84, bottom: 86 };

export interface Pt { x: number; y: number }
export type SceneKind = 'city' | 'town' | 'village' | 'compound' | 'wild' | 'port' | 'station';
export type DistrictTone = 'market' | 'sacred' | 'scholar' | 'water' | 'home' | 'guard' | 'ruin' | 'green';
export type RoadTier = 'main' | 'street' | 'lane' | 'trail' | 'water' | 'secret' | 'rail';

export interface LocalNode {
  id: string;
  view: MapLocationView;
  x: number;
  y: number;
  isParent: boolean;
  depth: number;
  /** 城外（渡口、后山、野外）：不圈进城墙。 */
  outside: boolean;
}

export interface LocalRoad {
  id: string;
  from: string;
  to: string;
  tier: RoadTier;
  d: string;
  pts: Pt[];
  mid: Pt;
  /** 路程标签（如「15 分钟」）。 */
  label?: string;
  walked: boolean;
  /** 数据里没有这条路，只是为了让孤立地点可达画的小径。 */
  implicit?: boolean;
  route?: MapRoute;
}

export interface LocalExit {
  id: string;
  targetId: string;
  name: string;
  tier: RoadTier;
  d: string;
  pts: Pt[];
  label: Pt;
  anchor: 'start' | 'middle' | 'end';
  angle: number;
}

export interface LabelBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  anchor: 'start' | 'middle' | 'end';
  /** 文字基线（name 行）。 */
  tx: number;
  ty: number;
  meta?: string;
}

export interface Building { x: number; y: number; w: number; h: number; a: number; tone: number }
export interface Tree { x: number; y: number; r: number; tone: number }
export interface Field { cx: number; cy: number; w: number; h: number; a: number; tone: number }
export interface Peak { x: number; y: number; s: number }

export interface LocalScene {
  kind: SceneKind;
  theme: MapTheme;
  seed: number;
  nodes: LocalNode[];
  roads: LocalRoad[];
  streets: Array<{ d: string; tier: 'street' | 'lane' }>;
  exits: LocalExit[];
  buildings: Building[];
  trees: Tree[];
  fields: Field[];
  peaks: Peak[];
  districts: Array<{ id: string; x: number; y: number; r: number; tone: DistrictTone }>;
  wall?: { x: number; y: number; w: number; h: number; towers: Pt[]; gates: Array<Pt & { a: number }>; style: 'wall' | 'ring' | 'shield' | 'enclosure' };
  water?: { d: string; width: number; mode: 'river' | 'coast'; bridges: Array<Pt & { a: number }> };
  plaza: Pt & { r: number };
  labels: Map<string, LabelBox>;
  exitLabels: Map<string, LabelBox>;
  tags: Array<Pt & { id: string; text: string }>;
  scaleBar?: { minutes: number; px: number; text: string };
}

export interface SceneOptions {
  theme: MapTheme;
  compact?: boolean;
  /** compact 时只给这些地点写名字（当前 / 父地点 / 当前的邻居）。 */
  labelOnly?: ReadonlySet<string>;
}

// ── 随机与噪声（确定性） ─────────────────────────────────────────────

export function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cellHash(seed: number, x: number, y: number): number {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 平滑值噪声（0~1），用来让树林、田地成片而不是撒胡椒面。 */
function valueNoise(seed: number, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = cellHash(seed, x0, y0);
  const b = cellHash(seed, x0 + 1, y0);
  const c = cellHash(seed, x0, y0 + 1);
  const d = cellHash(seed, x0 + 1, y0 + 1);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const r1 = (value: number) => Math.round(value * 10) / 10;

// ── 几何 ──────────────────────────────────────────────────────────────

function quadPoint(a: Pt, c: Pt, b: Pt, t: number): Pt {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

function sampleQuad(a: Pt, c: Pt, b: Pt, steps = 20): Pt[] {
  return Array.from({ length: steps + 1 }, (_, index) => quadPoint(a, c, b, index / steps));
}

function polylineD(points: readonly Pt[]): string {
  if (!points.length) return '';
  return `M${points.map(point => `${r1(point.x)},${r1(point.y)}`).join(' L')}`;
}

/** Catmull-Rom → 三次贝塞尔：平滑河道与海岸线。 */
function smoothD(points: readonly Pt[], closed = false): string {
  if (points.length < 3) return polylineD(points);
  const at = (index: number) => closed ? points[(index + points.length) % points.length]! : points[clamp(index, 0, points.length - 1)]!;
  let d = `M${r1(points[0]!.x)},${r1(points[0]!.y)}`;
  const count = closed ? points.length : points.length - 1;
  for (let index = 0; index < count; index++) {
    const p0 = at(index - 1);
    const p1 = at(index);
    const p2 = at(index + 1);
    const p3 = at(index + 2);
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${r1(c1.x)},${r1(c1.y)} ${r1(c2.x)},${r1(c2.y)} ${r1(p2.x)},${r1(p2.y)}`;
  }
  return closed ? `${d} Z` : d;
}

function segmentIntersection(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den;
  const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function polylineCrossings(a: readonly Pt[], b: readonly Pt[]): Array<Pt & { a: number }> {
  const out: Array<Pt & { a: number }> = [];
  for (let i = 1; i < a.length; i++) {
    for (let j = 1; j < b.length; j++) {
      const hit = segmentIntersection(a[i - 1]!, a[i]!, b[j - 1]!, b[j]!);
      if (hit && !out.some(point => Math.hypot(point.x - hit.x, point.y - hit.y) < 14)) {
        out.push({ ...hit, a: Math.atan2(a[i]!.y - a[i - 1]!.y, a[i]!.x - a[i - 1]!.x) });
      }
    }
  }
  return out;
}

function distanceToPolyline(point: Pt, line: readonly Pt[]): number {
  let best = Infinity;
  for (let index = 1; index < line.length; index++) {
    const a = line[index - 1]!;
    const b = line[index]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = dx * dx + dy * dy || 1;
    const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / len, 0, 1);
    best = Math.min(best, Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t)));
  }
  return best;
}

/** 从 origin 沿 angle 射到指定矩形边。 */
function rayToBox(origin: Pt, angle: number, box: { left: number; right: number; top: number; bottom: number }): Pt {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const xs = dx > 1e-6 ? (box.right - origin.x) / dx : dx < -1e-6 ? (box.left - origin.x) / dx : Infinity;
  const ys = dy > 1e-6 ? (box.bottom - origin.y) / dy : dy < -1e-6 ? (box.top - origin.y) / dy : Infinity;
  const t = Math.max(0, Math.min(xs, ys));
  return { x: origin.x + dx * t, y: origin.y + dy * t };
}

/** 从 origin 沿 angle 射到矩形边（inset 内缩）。 */
function rayToRect(origin: Pt, angle: number, inset: number): Pt {
  return rayToBox(origin, angle, { left: inset, right: SCENE_W - inset, top: inset, bottom: SCENE_H - inset });
}

/** 文字宽度估算：汉字 1em，其余约 0.58em。 */
export function textWidth(text: string, size: number): number {
  let width = 0;
  for (const char of text) width += char.charCodeAt(0) > 0x2e80 ? size : size * 0.58;
  return width;
}

function boxesOverlap(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, pad = 2): boolean {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

// ── 占位网格：屋舍 / 树 / 田不压路、不压地点、不压名字 ──────────────────

class Occupancy {
  private readonly cell = 4;
  private readonly cols = Math.ceil(SCENE_W / 4);
  private readonly rows = Math.ceil(SCENE_H / 4);
  private readonly grid = new Uint8Array(this.cols * this.rows);

  markCircle(x: number, y: number, r: number): void {
    const c = this.cell;
    for (let gy = Math.max(0, Math.floor((y - r) / c)); gy <= Math.min(this.rows - 1, Math.floor((y + r) / c)); gy++) {
      for (let gx = Math.max(0, Math.floor((x - r) / c)); gx <= Math.min(this.cols - 1, Math.floor((x + r) / c)); gx++) {
        const cx = gx * c + c / 2;
        const cy = gy * c + c / 2;
        if ((cx - x) ** 2 + (cy - y) ** 2 <= r * r) this.grid[gy * this.cols + gx] = 1;
      }
    }
  }

  markBox(box: { x: number; y: number; w: number; h: number }, pad = 0): void {
    const c = this.cell;
    for (let gy = Math.max(0, Math.floor((box.y - pad) / c)); gy <= Math.min(this.rows - 1, Math.floor((box.y + box.h + pad) / c)); gy++) {
      for (let gx = Math.max(0, Math.floor((box.x - pad) / c)); gx <= Math.min(this.cols - 1, Math.floor((box.x + box.w + pad) / c)); gx++) {
        this.grid[gy * this.cols + gx] = 1;
      }
    }
  }

  markLine(points: readonly Pt[], r: number): void {
    for (let index = 1; index < points.length; index++) {
      const a = points[index - 1]!;
      const b = points[index]!;
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
      for (let step = 0; step <= steps; step++) this.markCircle(a.x + ((b.x - a.x) * step) / steps, a.y + ((b.y - a.y) * step) / steps, r);
    }
  }

  freeAt(x: number, y: number): boolean {
    if (x < 4 || y < 4 || x > SCENE_W - 4 || y > SCENE_H - 4) return false;
    return this.grid[Math.floor(y / this.cell) * this.cols + Math.floor(x / this.cell)] === 0;
  }

  /** 旋转矩形的角点、边中点与中心都空着才算空。 */
  freeRect(cx: number, cy: number, w: number, h: number, a: number, pad = 1.5): boolean {
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const hw = w / 2 + pad;
    const hh = h / 2 + pad;
    for (const [u, v] of [[0, 0], [-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh], [0, -hh], [0, hh], [-hw, 0], [hw, 0]] as const) {
      if (!this.freeAt(cx + u * cos - v * sin, cy + u * sin + v * cos)) return false;
    }
    return true;
  }

  markRect(cx: number, cy: number, w: number, h: number, a: number): void {
    const r = Math.min(w, h) / 2 + 1;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const steps = Math.max(1, Math.round(Math.max(w, h) / Math.max(4, Math.min(w, h))));
    const long = w >= h;
    for (let step = 0; step <= steps; step++) {
      const t = steps ? step / steps - 0.5 : 0;
      const u = long ? t * (w - 2 * r + 2) : 0;
      const v = long ? 0 : t * (h - 2 * r + 2);
      this.markCircle(cx + u * cos - v * sin, cy + u * sin + v * cos, r);
    }
  }
}

// ── 分类 ──────────────────────────────────────────────────────────────

export function sceneKindOf(kind: MapLocationKind | undefined, theme: MapTheme): SceneKind {
  switch (kind) {
    case 'capital': case 'city': case 'fortress': return 'city';
    case 'town': case 'market': return 'town';
    case 'port': return 'port';
    case 'village': case 'camp': case 'home': return 'village';
    case 'temple': case 'academy': return 'compound';
    case 'wild': case 'cave': case 'ruin': case 'landmark': return 'wild';
    case 'station': return theme === 'scifi' ? 'station' : 'town';
    default: return 'town';
  }
}

export function districtToneOf(kind: MapLocationKind | undefined): DistrictTone | undefined {
  switch (kind) {
    case 'market': return 'market';
    case 'temple': return 'sacred';
    case 'academy': return 'scholar';
    case 'port': return 'water';
    case 'home': case 'village': return 'home';
    case 'fortress': case 'station': return 'guard';
    case 'ruin': case 'cave': return 'ruin';
    case 'wild': case 'camp': case 'landmark': return 'green';
    default: return undefined;
  }
}

const OUTSIDE_KINDS = new Set<MapLocationKind>(['port', 'wild', 'cave', 'ruin', 'camp']);
const OUTSIDE_NAME = /城外|郊|野|后山|山|林|渡|码头|港|关外|河边|江边|湖|岭|坡|谷|墓|乱葬|田|十里|亭$|外|船|舟|舫/;
const WATER_NAME = /河|江|渡|港|码头|湖|潭|溪|湾|桥|洲|滨|浦|埠|船|水|泊|canal|river|dock|pier|harbou?r|port/i;
const PORT_NAME = /渡|港|码头|湾|埠|船|泊|dock|pier|harbou?r|port|wharf/i;

// ── 主流程 ────────────────────────────────────────────────────────────

interface Placement { x: number; y: number; tx: number; ty: number; depth: number; explicit: boolean }

function routeMinutesBetween(routes: readonly MapRoute[], a: string, b: string): number | undefined {
  const route = routes.find(item => (item.from === a && item.to === b) || (item.from === b && item.to === a));
  return route?.minutes;
}

function largestGapAngle(occupied: number[], fallback: number): number {
  if (!occupied.length) return fallback;
  const sorted = occupied.map(angle => ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).sort((a, b) => a - b);
  let bestGap = -1;
  let bestAngle = fallback;
  for (let index = 0; index < sorted.length; index++) {
    const current = sorted[index]!;
    const next = index + 1 < sorted.length ? sorted[index + 1]! : sorted[0]! + Math.PI * 2;
    const gap = next - current;
    if (gap > bestGap + 1e-6) { bestGap = gap; bestAngle = current + gap / 2; }
  }
  return bestAngle;
}

function layoutTopology(parent: MapLocationView, children: readonly MapLocationView[], routes: readonly MapRoute[], exitAngles: readonly number[], seed: number): Map<string, Placement> {
  const parentId = parent.location.id;
  const childIds = new Set(children.map(item => item.location.id));
  const adjacency = new Map<string, string[]>();
  const link = (a: string, b: string) => { const list = adjacency.get(a); if (list) { if (!list.includes(b)) list.push(b); } else adjacency.set(a, [b]); };
  for (const route of routes) {
    const ok = (id: string) => id === parentId || childIds.has(id);
    if (route.from !== route.to && ok(route.from) && ok(route.to)) { link(route.from, route.to); link(route.to, route.from); }
  }

  // BFS：先放与父地点直连的，再沿路网往外延（村头 → 村中 → 村尾）。
  const order: Array<{ id: string; anchor: string; depth: number }> = [];
  const depth = new Map<string, number>([[parentId, 0]]);
  const queue = [parentId];
  while (queue.length) {
    const current = queue.shift()!;
    for (const next of [...(adjacency.get(current) ?? [])].sort()) {
      if (depth.has(next) || !childIds.has(next)) continue;
      depth.set(next, (depth.get(current) ?? 0) + 1);
      order.push({ id: next, anchor: current, depth: depth.get(next)! });
      queue.push(next);
    }
  }
  for (const child of children) {
    if (!depth.has(child.location.id)) { depth.set(child.location.id, 1); order.push({ id: child.location.id, anchor: parentId, depth: 1 }); }
  }

  const byId = new Map(children.map(item => [item.location.id, item] as const));
  const placed = new Map<string, Placement>([[parentId, { x: 0, y: 0, tx: 0, ty: 0, depth: 0, explicit: true }]]);
  const explicitAngles = new Map<string, number>();
  for (const { id } of order) {
    const angle = parseDirectionAngle(byId.get(id)?.location.relativeDirection);
    if (angle !== undefined) explicitAngles.set(id, angle);
  }
  // 第一圈：写了方位的按方位，没写的塞进最大的空档（也避开出城道路的方向）。
  const occupied = [...exitAngles, ...order.filter(entry => entry.anchor === parentId && explicitAngles.has(entry.id)).map(entry => explicitAngles.get(entry.id)!)];
  const firstAngles = new Map<string, number>();
  const baseAngle = ((seed % 360) * Math.PI) / 180;
  for (const entry of order) {
    if (entry.anchor !== parentId) continue;
    const explicit = explicitAngles.get(entry.id);
    if (explicit !== undefined) { firstAngles.set(entry.id, explicit); continue; }
    const angle = largestGapAngle(occupied, baseAngle);
    firstAngles.set(entry.id, angle);
    occupied.push(angle);
  }

  const siblingIndex = new Map<string, number>();
  const siblingCount = new Map<string, number>();
  for (const entry of order) if (entry.anchor !== parentId) siblingCount.set(entry.anchor, (siblingCount.get(entry.anchor) ?? 0) + 1);

  for (const entry of order) {
    const item = byId.get(entry.id)!;
    const anchor = placed.get(entry.anchor) ?? placed.get(parentId)!;
    const minutes = item.location.relativeMinutes ?? routeMinutesBetween(routes, entry.anchor, entry.id) ?? 15;
    let angle: number;
    let radius: number;
    if (entry.anchor === parentId) {
      angle = firstAngles.get(entry.id)!;
      radius = isCentralDirection(item.location.relativeDirection) ? 70 : clamp(140 + (minutes - 15) * 2, 118, 240);
    } else {
      const index = siblingIndex.get(entry.anchor) ?? 0;
      siblingIndex.set(entry.anchor, index + 1);
      const total = siblingCount.get(entry.anchor) ?? 1;
      const outward = Math.hypot(anchor.x, anchor.y) > 1 ? Math.atan2(anchor.y, anchor.x) : baseAngle;
      angle = explicitAngles.get(entry.id) ?? outward + (index - (total - 1) / 2) * 0.62;
      radius = clamp(110 + (minutes - 10) * 1.6, 96, 180);
    }
    const x = anchor.x + Math.cos(angle) * radius;
    const y = anchor.y + Math.sin(angle) * radius;
    placed.set(entry.id, { x, y, tx: x, ty: y, depth: entry.depth, explicit: explicitAngles.has(entry.id) });
  }

  // 确定性松弛：互相推开留出写名字的空间，同时被拉回各自的方位目标。
  const nodes = [...placed.entries()];
  const gap = nodes.length > 14 ? 104 : 126;
  for (let pass = 0; pass < 140; pass++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const [idA, a] = nodes[i]!;
        const [idB, b] = nodes[j]!;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        const need = (idA === parentId || idB === parentId) ? gap * 1.05 : gap;
        if (d >= need) continue;
        if (d < 0.01) { const angle = (i * 2.399 + j * 0.7) % (Math.PI * 2); dx = Math.cos(angle); dy = Math.sin(angle); d = 1; }
        const push = (need - d) * 0.5;
        const ux = dx / d;
        const uy = dy / d;
        if (idA === parentId) { b.x += ux * push * 2; b.y += uy * push * 2; }
        else if (idB === parentId) { a.x -= ux * push * 2; a.y -= uy * push * 2; }
        else { a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; }
      }
    }
    for (const [id, node] of nodes) {
      if (id === parentId) continue;
      const k = node.explicit ? 0.07 : 0.03;
      node.x += (node.tx - node.x) * k;
      node.y += (node.ty - node.y) * k;
    }
  }
  return placed;
}

interface ExitDraft { id: string; from: string; targetId: string; name: string; angle: number; tier: RoadTier }

function collectExits(view: MapViewModel, parent: MapLocationView, localIds: ReadonlySet<string>): ExitDraft[] {
  const byId = new Map(view.locations.map(item => [item.location.id, item] as const));
  const rootOf = (item: MapLocationView | undefined) => item?.location.parentId ? byId.get(item.location.parentId) ?? item : item;
  const drafts: ExitDraft[] = [];
  for (const { route, known } of view.routes) {
    if (!known) continue;
    const fromLocal = localIds.has(route.from);
    const toLocal = localIds.has(route.to);
    if (fromLocal === toLocal) continue;
    const inside = fromLocal ? route.from : route.to;
    const outsideItem = rootOf(byId.get(fromLocal ? route.to : route.from));
    if (!outsideItem || outsideItem.status === 'unknown' || outsideItem.location.id === parent.location.id) continue;
    const dx = outsideItem.location.x - parent.location.x;
    const dy = outsideItem.location.y - parent.location.y;
    const angle = Math.hypot(dx, dy) > 0.5 ? Math.atan2(dy, dx) : ((hashSeed(outsideItem.location.id) % 360) * Math.PI) / 180;
    const tier: RoadTier = route.kind === 'river' || route.kind === 'sea' ? 'water' : route.kind === 'secret' ? 'secret' : route.kind === 'rail' ? 'rail' : route.kind === 'trail' || route.kind === 'mountain' ? 'trail' : 'main';
    if (drafts.some(item => item.targetId === outsideItem.location.id)) continue;
    drafts.push({ id: `exit:${route.id}`, from: inside, targetId: outsideItem.location.id, name: outsideItem.location.name, angle, tier });
  }
  // 方向挨得太近的合并成一条路，名字并排写。
  const merged: ExitDraft[] = [];
  for (const draft of drafts.sort((a, b) => a.angle - b.angle)) {
    const near = merged.find(item => item.from === draft.from && Math.abs(Math.atan2(Math.sin(item.angle - draft.angle), Math.cos(item.angle - draft.angle))) < 0.3);
    if (near) { if (!near.name.includes('…')) near.name = near.name.split(' / ').length >= 2 ? `${near.name}…` : `${near.name} / ${draft.name}`; continue; }
    merged.push({ ...draft });
  }
  return merged.slice(0, 6);
}

function roadTierOf(route: MapRoute, touchesParent: boolean): RoadTier {
  switch (route.kind) {
    case 'river': case 'sea': return 'water';
    case 'secret': return 'secret';
    case 'rail': return 'rail';
    case 'trail': case 'mountain': return 'trail';
    case 'highway': return 'main';
    default: return touchesParent ? 'main' : 'street';
  }
}

export const ROAD_HALF: Record<RoadTier, number> = { main: 5.5, street: 3.6, lane: 2.4, trail: 1.6, water: 2, secret: 1.4, rail: 2.6 };

export function buildLocalScene(view: MapViewModel, parentId: string, options: SceneOptions): LocalScene | null {
  const { theme } = options;
  const compact = Boolean(options.compact);
  const parent = view.locations.find(item => item.location.id === parentId);
  if (!parent) return null;
  const seed = hashSeed(parent.location.id);
  const random = mulberry(seed);
  const children = view.locations.filter(item => item.location.parentId === parentId && item.status !== 'unknown' && item.location.id !== parentId);
  const localIds = new Set([parentId, ...children.map(item => item.location.id)]);
  const routeViews = view.routes.filter(item => item.known && item.route.from !== item.route.to && localIds.has(item.route.from) && localIds.has(item.route.to));
  const routes = routeViews.map(item => item.route);
  const kind = sceneKindOf(parent.location.kind, theme);

  const exitDrafts = collectExits(view, parent, localIds);
  const placements = layoutTopology(parent, children, routes, exitDrafts.filter(item => item.from === parentId).map(item => item.angle), seed);

  // 适配画布：节点（含名字的余量）居中放进安全区。
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const placement of placements.values()) {
    minX = Math.min(minX, placement.x - 72); maxX = Math.max(maxX, placement.x + 72);
    minY = Math.min(minY, placement.y - 46); maxY = Math.max(maxY, placement.y + 48);
  }
  const availW = SCENE_W - SAFE.left - SAFE.right;
  const availH = SCENE_H - SAFE.top - SAFE.bottom;
  // 画布是横向的：横纵分别缩放（比例差不超过 1.5 倍，方位大致不变），别让地点挤在中间一条。
  let scaleX = Math.min(1.6, availW / Math.max(1, maxX - minX));
  let scaleY = Math.min(1.6, availH / Math.max(1, maxY - minY));
  if (scaleX > scaleY * 1.5) scaleX = scaleY * 1.5;
  if (scaleY > scaleX * 1.5) scaleY = scaleX * 1.5;
  const offX = SAFE.left + availW / 2 - ((minX + maxX) / 2) * scaleX;
  const offY = SAFE.top + availH / 2 - ((minY + maxY) / 2) * scaleY;

  const childById = new Map(children.map(item => [item.location.id, item] as const));
  const nodes: LocalNode[] = [...placements.entries()].map(([id, placement]) => {
    const item = id === parentId ? parent : childById.get(id)!;
    const isParent = id === parentId;
    const outside = !isParent && (OUTSIDE_KINDS.has(item.location.kind) || OUTSIDE_NAME.test(item.location.name));
    return { id, view: item, x: placement.x * scaleX + offX, y: placement.y * scaleY + offY, isParent, depth: placement.depth, outside };
  });
  const nodeById = new Map(nodes.map(node => [node.id, node] as const));
  const center = nodeById.get(parentId)!;
  const occupancy = new Occupancy();

  // ── 路：数据里的路线 + 孤立地点补一条小径 ──
  const roads: LocalRoad[] = [];
  const connected = new Set<string>([parentId]);
  const makeRoad = (id: string, a: LocalNode, b: LocalNode, tier: RoadTier, extra: Partial<LocalRoad>): LocalRoad => {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const bendBase = tier === 'main' ? 0.08 : tier === 'trail' || tier === 'lane' ? 0.22 : 0.14;
    const bend = ((hashSeed(id) % 1000) / 1000 - 0.5) * 2 * bendBase * len;
    const mx = (a.x + b.x) / 2 - ((b.y - a.y) / len) * bend;
    const my = (a.y + b.y) / 2 + ((b.x - a.x) / len) * bend;
    const control = { x: mx, y: my };
    const pts = sampleQuad(a, control, b, Math.max(8, Math.round(len / 14)));
    return {
      id, from: a.id, to: b.id, tier, pts, mid: quadPoint(a, control, b, 0.5), walked: false,
      d: `M${r1(a.x)},${r1(a.y)} Q${r1(mx)},${r1(my)} ${r1(b.x)},${r1(b.y)}`,
      ...extra,
    };
  };
  for (const { route, walked } of routeViews) {
    const a = nodeById.get(route.from);
    const b = nodeById.get(route.to);
    if (!a || !b) continue;
    const minutes = route.minutes ?? (b.isParent ? a.view.location.relativeMinutes : b.view.location.relativeMinutes);
    roads.push(makeRoad(route.id, a, b, roadTierOf(route, a.isParent || b.isParent), {
      walked, route, ...(minutes ? { label: formatMinutes(minutes) } : {}),
    }));
    connected.add(route.from); connected.add(route.to);
  }
  for (const node of nodes) {
    if (connected.has(node.id)) continue;
    // 找最近的已连通地点接一条小径（AI 常常只写了地点没写路）。
    let best: LocalNode = center;
    let bestD = Math.hypot(node.x - center.x, node.y - center.y);
    for (const other of nodes) {
      if (other.id === node.id || !connected.has(other.id)) continue;
      const d = Math.hypot(node.x - other.x, node.y - other.y);
      if (d < bestD * 0.8) { best = other; bestD = d; }
    }
    const minutes = node.view.location.relativeMinutes;
    roads.push(makeRoad(`implicit:${node.id}`, best, node, kind === 'wild' ? 'trail' : 'lane', { implicit: true, ...(minutes ? { label: formatMinutes(minutes) } : {}) }));
    connected.add(node.id);
  }

  // ── 出城道路 ──
  const EXIT_BOX = { left: 26, right: SCENE_W - 82, top: 72, bottom: SCENE_H - 78 };
  const exits: LocalExit[] = exitDrafts.map(draft => {
    const from = nodeById.get(draft.from) ?? center;
    const end = rayToRect(from, draft.angle, 4);
    const len = Math.hypot(end.x - from.x, end.y - from.y) || 1;
    const bend = ((hashSeed(draft.id) % 1000) / 1000 - 0.5) * 0.12 * len;
    const control = { x: (from.x + end.x) / 2 - ((end.y - from.y) / len) * bend, y: (from.y + end.y) / 2 + ((end.x - from.x) / len) * bend };
    const pts = sampleQuad(from, control, end, Math.max(8, Math.round(len / 16)));
    const labelPoint = rayToBox(from, draft.angle, EXIT_BOX);
    const anchor: LocalExit['anchor'] = labelPoint.x > SCENE_W - 140 ? 'end' : labelPoint.x < 120 ? 'start' : 'middle';
    return {
      id: draft.id, targetId: draft.targetId, name: draft.name, tier: draft.tier, angle: draft.angle, pts,
      d: `M${r1(from.x)},${r1(from.y)} Q${r1(control.x)},${r1(control.y)} ${r1(end.x)},${r1(end.y)}`,
      label: { x: clamp(labelPoint.x, EXIT_BOX.left, EXIT_BOX.right), y: clamp(labelPoint.y, EXIT_BOX.top, EXIT_BOX.bottom) }, anchor,
    };
  });

  // ── HUD 避让区（顶部工具栏、右侧缩放栏、底部信息栏、罗盘、比例尺、左上印章/扇区字） ──
  const hudReserved: Array<{ x: number; y: number; w: number; h: number }> = compact ? [] : [
    { x: 0, y: 0, w: SCENE_W, h: 58 },
    { x: SCENE_W - 76, y: 0, w: 76, h: 210 },
    { x: 0, y: SCENE_H - 66, w: SCENE_W, h: 66 },
    { x: SCENE_W - 114, y: SCENE_H - 168, w: 98, h: 102 },
    { x: 18, y: SCENE_H - 110, w: 174, h: 44 },
    ...(theme === 'ancient' ? [{ x: 18, y: 58, w: 42, h: 132 }]
      : theme === 'scifi' ? [{ x: 18, y: 52, w: 230, h: 26 }]
        : []),
  ];

  // ── 名字：下 → 上 → 右 → 左，谁都不压谁 ──
  const nameSize = compact ? 26 : 14;
  const metaSize = 10.5;
  const labels = new Map<string, LabelBox>();
  const placedBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  const nodeDiscs = nodes.map(node => {
    const isAncientCurrent = theme === 'ancient' && node.view.status === 'current';
    if (isAncientCurrent) {
      return {
        id: node.id,
        x: node.x - (node.isParent ? 26 : 18),
        y: node.y - (node.isParent ? 64 : 56),
        w: node.isParent ? 52 : 36,
        h: node.isParent ? 74 : 64,
      };
    }
    return {
      id: node.id,
      x: node.x - (node.isParent ? 26 : 18),
      y: node.y - (node.isParent ? 34 : 26),
      w: node.isParent ? 52 : 36,
      h: node.isParent ? 44 : 34,
    };
  });
  const sortedForLabels = [...nodes].sort((a, b) => Number(b.isParent) - Number(a.isParent) || Number(b.view.status === 'current') - Number(a.view.status === 'current') || a.depth - b.depth);
  for (const node of sortedForLabels) {
    if (options.labelOnly && !options.labelOnly.has(node.id)) continue;
    const isCurrent = node.view.status === 'current';
    const name = node.view.location.name;
    const meta = compact ? undefined : (node.isParent ? undefined : [node.view.location.relativeDirection, node.view.location.relativeMinutes ? formatMinutes(node.view.location.relativeMinutes) : ''].filter(Boolean).join(' · ') || undefined);
    const size = node.isParent ? nameSize * 1.12 : nameSize;
    const letterExtra = Math.max(0, name.length - 1) * size * (theme === 'ancient' ? (node.isParent ? 0.2 : 0.08) : theme === 'scifi' ? 0.06 : 0);
    const padX = compact ? 14 : theme === 'ancient' ? 11 : 8;
    const w = Math.max(textWidth(name, size) + letterExtra, meta ? textWidth(meta, metaSize) : 0) + padX * 2;
    const h = size + 8 + (meta ? metaSize + 3 : 0);
    const below = node.isParent ? 30 : 18;
    const above = isCurrent && theme === 'ancient' ? (node.isParent ? 68 : 58) : (node.isParent ? 40 : 30);
    const cBelow = { x: node.x - w / 2, y: node.y + below, anchor: 'middle' as const };
    const cAbove = { x: node.x - w / 2, y: node.y - above - h, anchor: 'middle' as const };
    const cRight = { x: node.x + 22, y: node.y - h / 2 - 6, anchor: 'start' as const };
    const cLeft = { x: node.x - 22 - w, y: node.y - h / 2 - 6, anchor: 'end' as const };
    const cBelowRight = { x: node.x + 14, y: node.y + below - 4, anchor: 'start' as const };
    const cBelowLeft = { x: node.x - 14 - w, y: node.y + below - 4, anchor: 'end' as const };
    const candidates: Array<{ x: number; y: number; anchor: LabelBox['anchor'] }> = isCurrent && theme === 'ancient'
      ? [cBelow, cRight, cLeft, cAbove, cBelowRight, cBelowLeft]
      : [cBelow, cAbove, cRight, cLeft, cBelowRight, cBelowLeft];
    const fits = (box: { x: number; y: number; w: number; h: number }) =>
      (compact
        ? box.x >= 6 && box.y >= 6 && box.x + box.w <= SCENE_W - 6 && box.y + box.h <= SCENE_H - 6
        : box.x >= 18 && box.y >= 60 && box.x + box.w <= SCENE_W - 76 && box.y + box.h <= SCENE_H - 68
          && !hudReserved.some(reserved => boxesOverlap(box, reserved, 2)))
      && !placedBoxes.some(other => boxesOverlap(box, other))
      && !nodeDiscs.some(disc => disc.id !== node.id && boxesOverlap(box, disc, 0));
    let chosen = candidates.find(candidate => fits({ ...candidate, w, h }));
    if (!chosen) {
      if (compact) continue;
      chosen = candidates[0]!;
    }
    const box = { x: chosen.x, y: chosen.y, w, h };
    placedBoxes.push(box);
    const tx = chosen.anchor === 'middle' ? box.x + w / 2 : chosen.anchor === 'start' ? box.x + padX : box.x + w - padX;
    labels.set(node.id, { id: node.id, ...box, anchor: chosen.anchor, tx, ty: box.y + size + 1, ...(meta ? { meta } : {}) });
  }
  const exitLabels = new Map<string, LabelBox>();
  if (!compact) {
    for (const exit of exits) {
      const text = `往 ${exit.name}`;
      const w = textWidth(text, 11.5) * 1.08 + 30;
      const h = 22;
      const boxForCenter = (cx: number, cy: number) => ({
        x: clamp(cx - w / 2, 18, SCENE_W - 78 - w),
        y: clamp(cy - h / 2, 62, SCENE_H - 72 - h),
        w,
        h,
      });
      const from = exit.pts[0] ?? center;
      const dx = exit.label.x - from.x;
      const dy = exit.label.y - from.y;
      const nx = -Math.sin(exit.angle);
      const ny = Math.cos(exit.angle);
      const baseAnchorX = (t: number) => {
        const px = from.x + dx * t;
        if (t === 1) {
          return exit.anchor === 'middle' ? px : exit.anchor === 'start' ? px + w / 2 - 6 : px - w / 2 + 6;
        }
        return px;
      };
      const candidates: Array<{ x: number; y: number; w: number; h: number }> = [];
      for (const t of [1, 0.88, 0.76, 0.64]) {
        const cx = baseAnchorX(t);
        const cy = from.y + dy * t;
        candidates.push(boxForCenter(cx, cy));
        for (const offset of [28, 56, 84]) {
          candidates.push(boxForCenter(cx + nx * offset, cy + ny * offset));
          candidates.push(boxForCenter(cx - nx * offset, cy - ny * offset));
          candidates.push(boxForCenter(cx - offset, cy));
          candidates.push(boxForCenter(cx + offset, cy));
          candidates.push(boxForCenter(cx, cy - offset));
          candidates.push(boxForCenter(cx, cy + offset));
        }
      }
      const noHudOrLabel = (box: { x: number; y: number; w: number; h: number }) =>
        !hudReserved.some(reserved => boxesOverlap(box, reserved, 2))
        && !placedBoxes.some(other => boxesOverlap(box, other));
      const box = candidates.find(candidate => noHudOrLabel(candidate) && !nodeDiscs.some(disc => boxesOverlap(candidate, disc, 0)))
        ?? candidates.find(noHudOrLabel)
        ?? candidates[0]!;
      placedBoxes.push(box);
      exitLabels.set(exit.id, { id: exit.id, ...box, anchor: 'middle', tx: box.x + w / 2, ty: box.y + 15 });
    }
  }

  // 占位：地点、名字、路先占上。
  for (const node of nodes) occupancy.markCircle(node.x, node.y, node.isParent ? 40 : 26);
  for (const box of placedBoxes) occupancy.markBox(box, 3);
  for (const road of roads) occupancy.markLine(road.pts, ROAD_HALF[road.tier] + 3);
  for (const exit of exits) occupancy.markLine(exit.pts, ROAD_HALF[exit.tier] + 3);

  // ── 水：港口 / 渡口 / 水路 / 「穿城而过」的描述 ──
  const portNodes = nodes.filter(node => !node.isParent && (node.view.location.kind === 'port' || PORT_NAME.test(node.view.location.name)));
  const wantsWater = kind === 'port' || portNodes.length > 0 || roads.some(road => road.tier === 'water') || exits.some(exit => exit.tier === 'water')
    || WATER_NAME.test(parent.location.name) || /河|江|水穿|湖|溪|渡|港|海|运河|river|canal|harbou?r/i.test(parent.location.description ?? '');
  let water: LocalScene['water'];
  if (wantsWater) {
    const width = kind === 'port' ? 30 : kind === 'city' ? 22 : 18;
    const others = nodes.filter(node => !portNodes.includes(node));
    let best: { angle: number; offset: number; cost: number } | null = null;
    const portMid = portNodes.length
      ? { x: portNodes.reduce((sum, node) => sum + node.x, 0) / portNodes.length, y: portNodes.reduce((sum, node) => sum + node.y, 0) / portNodes.length }
      : null;
    for (let step = 0; step < 12; step++) {
      const angle = (step * Math.PI) / 12; // 河道走向
      const nx = -Math.sin(angle);
      const ny = Math.cos(angle);
      for (let offset = -320; offset <= 320; offset += 12) {
        const ox = SCENE_W / 2 + nx * offset;
        const oy = SCENE_H / 2 + ny * offset;
        let cost = Math.abs(offset) * 0.25;
        for (const node of others) {
          const dist = Math.abs((node.x - ox) * nx + (node.y - oy) * ny);
          if (dist < width / 2 + (node.isParent ? 48 : 34)) cost += node.isParent ? 2400 : 900;
        }
        if (portMid) {
          const dist = Math.abs((portMid.x - ox) * nx + (portMid.y - oy) * ny);
          cost += Math.abs(dist - (width / 2 + 30)) * 6;
        }
        // 河要真的穿过画面：太靠边的不要。
        const reach = Math.abs(offset);
        if (reach > Math.min(SCENE_W, SCENE_H) * 0.5 - 30) cost += 400;
        if (!best || cost < best.cost) best = { angle, offset, cost };
      }
    }
    if (best) {
      const { angle, offset } = best;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const nx = -dy;
      const ny = dx;
      const ox = SCENE_W / 2 + nx * offset;
      const oy = SCENE_H / 2 + ny * offset;
      const span = Math.hypot(SCENE_W, SCENE_H) / 2 + 60;
      const phase = random() * Math.PI * 2;
      const centerline: Pt[] = [];
      for (let t = -span; t <= span; t += 24) {
        const wobble = Math.sin(t / 95 + phase) * 16 + Math.sin(t / 41 + phase * 1.7) * 5;
        centerline.push({ x: ox + dx * t + nx * wobble, y: oy + dy * t + ny * wobble });
      }
      const bridges: Array<Pt & { a: number }> = [];
      for (const road of [...roads, ...exits]) {
        if (road.tier === 'water') continue;
        for (const hit of polylineCrossings(road.pts, centerline)) bridges.push(hit);
      }
      water = { d: smoothD(centerline), width, mode: 'river', bridges: bridges.slice(0, 8) };
      occupancy.markLine(centerline, width / 2 + 5);
    }
  }

  // ── 城墙 / 环路 / 护盾 / 院墙 ──
  let wall: LocalScene['wall'];
  if (kind === 'city' || kind === 'compound' || (kind === 'station' && nodes.length > 2)) {
    const inside = nodes.filter(node => node.isParent || !node.outside);
    let x0 = Math.min(...inside.map(node => node.x)) - 58;
    let x1 = Math.max(...inside.map(node => node.x)) + 58;
    let y0 = Math.min(...inside.map(node => node.y)) - 50;
    let y1 = Math.max(...inside.map(node => node.y)) + 62;
    const minHalfW = kind === 'compound' ? 110 : 150;
    const minHalfH = kind === 'compound' ? 80 : 110;
    if (x1 - x0 < minHalfW * 2) { const extra = (minHalfW * 2 - (x1 - x0)) / 2; x0 -= extra; x1 += extra; }
    if (y1 - y0 < minHalfH * 2) { const extra = (minHalfH * 2 - (y1 - y0)) / 2; y0 -= extra; y1 += extra; }
    x0 = clamp(x0, 26, SCENE_W - 84); x1 = clamp(x1, 26, SCENE_W - 84);
    y0 = clamp(y0, 64, SCENE_H - 74); y1 = clamp(y1, 64, SCENE_H - 74);
    const style = kind === 'compound' ? 'enclosure' : theme === 'modern' ? 'ring' : theme === 'scifi' ? 'shield' : 'wall';
    const edges: Pt[][] = [
      [{ x: x0, y: y0 }, { x: x1, y: y0 }], [{ x: x1, y: y0 }, { x: x1, y: y1 }],
      [{ x: x1, y: y1 }, { x: x0, y: y1 }], [{ x: x0, y: y1 }, { x: x0, y: y0 }],
    ];
    const gates: Array<Pt & { a: number }> = [];
    for (const road of [...roads.filter(item => item.tier !== 'water'), ...exits.filter(item => item.tier !== 'water')]) {
      for (const edge of edges) {
        for (const hit of polylineCrossings(road.pts, edge)) {
          if (!gates.some(gate => Math.hypot(gate.x - hit.x, gate.y - hit.y) < 30)) gates.push({ ...hit, a: Math.atan2(edge[1]!.y - edge[0]!.y, edge[1]!.x - edge[0]!.x) });
        }
      }
    }
    const towers: Pt[] = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
    if (style === 'wall') {
      for (const [a, b] of edges) {
        const len = Math.hypot(b!.x - a!.x, b!.y - a!.y);
        const count = Math.floor(len / 120);
        for (let index = 1; index < count; index++) {
          const t = index / count;
          const point = { x: a!.x + (b!.x - a!.x) * t, y: a!.y + (b!.y - a!.y) * t };
          if (!gates.some(gate => Math.hypot(gate.x - point.x, gate.y - point.y) < 34)) towers.push(point);
        }
      }
    }
    wall = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, towers, gates, style };
    for (const edge of edges) occupancy.markLine(edge, style === 'enclosure' ? 4 : 7);
    if (water) {
      // 河从城里穿过时城墙上开水门：只是视觉，不另行处理。
    }
  }
  const insideWall = (x: number, y: number, margin = 0) => Boolean(wall) && x > wall!.x + margin && x < wall!.x + wall!.w - margin && y > wall!.y + margin && y < wall!.y + wall!.h - margin;

  // ── 街巷（装饰）：城里棋盘街坊，镇上一条主街两条横街 ──
  const streets: LocalScene['streets'] = [];
  const streetLines: Pt[][] = [];
  if (wall && (kind === 'city' || kind === 'station')) {
    const spacing = kind === 'station' ? 58 : 66;
    const jitter = () => (random() - 0.5) * 10;
    for (let x = wall.x + spacing; x < wall.x + wall.w - spacing * 0.5; x += spacing) {
      const line = [{ x: x + jitter(), y: wall.y + 6 }, { x: x + jitter(), y: wall.y + wall.h - 6 }];
      streetLines.push(line);
    }
    for (let y = wall.y + spacing * 0.9; y < wall.y + wall.h - spacing * 0.5; y += spacing * 0.9) {
      const line = [{ x: wall.x + 6, y: y + jitter() }, { x: wall.x + wall.w - 6, y: y + jitter() }];
      streetLines.push(line);
    }
  } else if (kind === 'town' || kind === 'port' || kind === 'village') {
    // 主街顺着地点最多的方向贯穿中心。
    let sx = 0; let sy = 0;
    for (const node of nodes) { if (node.isParent) continue; const angle = Math.atan2(node.y - center.y, node.x - center.x) * 2; sx += Math.cos(angle); sy += Math.sin(angle); }
    const axis = (Math.atan2(sy, sx) / 2) || 0;
    const half = kind === 'village' ? 120 : 210;
    const ax = Math.cos(axis);
    const ay = Math.sin(axis);
    streetLines.push([{ x: center.x - ax * half, y: center.y - ay * half }, { x: center.x + ax * half, y: center.y + ay * half }]);
    if (kind !== 'village') {
      for (const t of [-0.55, 0.5]) {
        const px = center.x + ax * half * t;
        const py = center.y + ay * half * t;
        streetLines.push([{ x: px + ay * 90, y: py - ax * 90 }, { x: px - ay * 90, y: py + ax * 90 }]);
      }
    }
  }
  const streetTier: 'street' | 'lane' = kind === 'village' ? 'lane' : 'street';
  for (const line of streetLines) {
    const pts = [line[0]!, { x: (line[0]!.x + line[1]!.x) / 2 + (random() - 0.5) * 8, y: (line[0]!.y + line[1]!.y) / 2 + (random() - 0.5) * 8 }, line[1]!];
    streets.push({ d: polylineD(pts), tier: streetTier });
  }

  // ── 屋舍 ──
  const buildings: Building[] = [];
  const maxBuildings = compact ? 220 : kind === 'city' ? 460 : kind === 'station' ? 260 : kind === 'town' || kind === 'port' ? 240 : kind === 'compound' ? 120 : kind === 'village' ? 90 : 18;
  const tryBuilding = (x: number, y: number, w: number, h: number, a: number) => {
    if (buildings.length >= maxBuildings) return false;
    if (!occupancy.freeRect(x, y, w, h, a)) return false;
    occupancy.markRect(x, y, w, h, a);
    buildings.push({ x: r1(x), y: r1(y), w: r1(w), h: r1(h), a: r1((a * 180) / Math.PI), tone: Math.floor(random() * 100) });
    return true;
  };
  // 街巷先占位（窄一点，屋子可以贴着街）。
  for (const line of streetLines) occupancy.markLine(line, kind === 'village' ? 3 : 4.5);
  const alongLine = (pts: readonly Pt[], half: number, density: number, depthRange: [number, number], lenRange: [number, number], filter?: (x: number, y: number) => boolean) => {
    for (let index = 1; index < pts.length; index++) {
      const a = pts[index - 1]!;
      const b = pts[index]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const ux = (b.x - a.x) / (len || 1);
      const uy = (b.y - a.y) / (len || 1);
      for (let t = 4; t < len; t += lenRange[1] + 2.5) {
        for (const side of [-1, 1]) {
          if (random() > density) continue;
          const depth = depthRange[0] + random() * (depthRange[1] - depthRange[0]);
          const long = lenRange[0] + random() * (lenRange[1] - lenRange[0]);
          const off = half + 4 + depth / 2;
          const x = a.x + ux * t - uy * off * side;
          const y = a.y + uy * t + ux * off * side;
          if (filter && !filter(x, y)) continue;
          tryBuilding(x, y, long, depth, angle);
        }
      }
    }
  };
  if (kind !== 'wild') {
    // 城内：沿每条街两侧排房（形成合院式街坊），再沿主路。
    if (wall && (kind === 'city' || kind === 'station')) {
      for (const line of streetLines) alongLine(line, 4.5, 0.92, [9, 15], [9, 17], (x, y) => insideWall(x, y, 6));
      // 街坊里再塞第二排，密度更像城。
      for (const line of streetLines) alongLine(line, 4.5 + 17, 0.55, [8, 12], [8, 14], (x, y) => insideWall(x, y, 6));
    }
    const density = kind === 'city' ? 0.75 : kind === 'town' || kind === 'port' || kind === 'station' ? 0.62 : kind === 'compound' ? 0.3 : 0.3;
    for (const road of roads) {
      if (road.tier === 'water' || road.tier === 'secret') continue;
      alongLine(road.pts, ROAD_HALF[road.tier], road.tier === 'trail' ? density * 0.3 : density, [8, 13], [9, 16]);
    }
    for (const exit of exits) {
      if (exit.tier === 'water') continue;
      alongLine(exit.pts.slice(0, Math.ceil(exit.pts.length * (kind === 'city' ? 0.75 : 0.5))), ROAD_HALF[exit.tier], density * 0.55, [8, 12], [9, 15]);
    }
    if (kind !== 'city') for (const line of streetLines) alongLine(line, kind === 'village' ? 3 : 4.5, kind === 'village' ? 0.35 : 0.8, [8, 13], [9, 16]);
    // 每个地点周围一小簇（村落 / 院落感）。
    for (const node of nodes) {
      if (node.view.location.kind === 'wild' || node.view.location.kind === 'cave') continue;
      const count = node.isParent ? 10 : kind === 'village' ? 6 : 4;
      for (let index = 0; index < count * 3 && index < 40; index++) {
        const angle = random() * Math.PI * 2;
        const dist = (node.isParent ? 46 : 32) + random() * 30;
        tryBuilding(node.x + Math.cos(angle) * dist, node.y + Math.sin(angle) * dist, 9 + random() * 8, 8 + random() * 5, angle + Math.PI / 2 + (random() - 0.5) * 0.3);
      }
    }
    if (kind === 'compound' && wall) {
      // 院落：中轴线上的大殿。
      for (let index = 0; index < 4; index++) {
        const y = wall.y + 24 + index * (wall.h - 48) / 4;
        tryBuilding(center.x, y, 46 - index * 4, 16, 0);
        tryBuilding(center.x - wall.w / 2 + 28, y, 16, 26, 0);
        tryBuilding(center.x + wall.w / 2 - 28, y, 16, 26, 0);
      }
    }
  } else {
    for (const node of nodes) {
      if (node.view.location.kind !== 'ruin' && node.view.location.kind !== 'camp') continue;
      for (let index = 0; index < 8; index++) {
        const angle = random() * Math.PI * 2;
        tryBuilding(node.x + Math.cos(angle) * (32 + random() * 18), node.y + Math.sin(angle) * (32 + random() * 18), 6 + random() * 6, 5 + random() * 4, random() * Math.PI);
      }
    }
  }

  // ── 田地 ──
  const fields: Field[] = [];
  const fieldChance = kind === 'village' ? 0.62 : kind === 'town' || kind === 'port' ? 0.4 : kind === 'city' ? 0.42 : kind === 'compound' ? 0.3 : 0;
  if (fieldChance > 0 && !compact) {
    const core = kind === 'village' ? 70 : kind === 'compound' ? 90 : 150;
    for (let gy = 0; gy < SCENE_H; gy += 50) {
      for (let gx = 0; gx < SCENE_W; gx += 58) {
        const cx = gx + 29 + (cellHash(seed, gx, gy) - 0.5) * 18;
        const cy = gy + 25 + (cellHash(seed + 7, gx, gy) - 0.5) * 14;
        if (insideWall(cx, cy, -12)) continue;
        if (!wall && Math.hypot(cx - center.x, cy - center.y) < core) continue;
        if (valueNoise(seed + 3, cx / 160, cy / 160) < 1 - fieldChance) continue;
        const w = 40 + cellHash(seed + 11, gx, gy) * 14;
        const h = 26 + cellHash(seed + 13, gx, gy) * 10;
        const a = (valueNoise(seed + 5, cx / 300, cy / 300) - 0.5) * 0.9;
        if (!occupancy.freeRect(cx, cy, w, h, a, 3)) continue;
        occupancy.markRect(cx, cy, w + 4, h + 4, a);
        fields.push({ cx: r1(cx), cy: r1(cy), w: r1(w), h: r1(h), a: r1((a * 180) / Math.PI), tone: Math.floor(cellHash(seed + 17, gx, gy) * 100) });
      }
    }
  }

  // ── 树林 / 山 ──
  const trees: Tree[] = [];
  const peaks: Peak[] = [];
  if (kind !== 'station' && theme !== 'scifi') {
    const base = kind === 'wild' ? 0.38 : kind === 'village' ? 0.62 : kind === 'compound' ? 0.6 : kind === 'city' ? 0.7 : 0.68;
    const spacing = compact ? 20 : 15;
    const maxTrees = compact ? 260 : 900;
    for (let gy = 0; gy < SCENE_H && trees.length < maxTrees; gy += spacing) {
      for (let gx = 0; gx < SCENE_W && trees.length < maxTrees; gx += spacing) {
        const x = gx + cellHash(seed + 21, gx, gy) * spacing;
        const y = gy + cellHash(seed + 23, gx, gy) * spacing;
        const inside = insideWall(x, y, 4);
        const threshold = inside ? base + 0.22 : base;
        if (valueNoise(seed + 9, x / 110, y / 110) < threshold) continue;
        const r = 4 + cellHash(seed + 29, gx, gy) * (kind === 'wild' ? 4.5 : 3);
        if (!occupancy.freeAt(x, y) || !occupancy.freeAt(x + r, y) || !occupancy.freeAt(x - r, y) || !occupancy.freeAt(x, y + r)) continue;
        occupancy.markCircle(x, y, r * 0.7);
        trees.push({ x: r1(x), y: r1(y), r: r1(r), tone: Math.floor(cellHash(seed + 31, gx, gy) * 100) });
      }
    }
  }
  if (kind === 'wild' || kind === 'village') {
    const count = kind === 'wild' ? 7 : 3;
    for (let tries = 0; tries < 60 && peaks.length < count; tries++) {
      const x = 40 + random() * (SCENE_W - 80);
      const y = 50 + random() * (SCENE_H - 100);
      const s = 0.8 + random() * 0.7;
      if (nodes.some(node => Math.hypot(node.x - x, node.y - y) < 110)) continue;
      if (!occupancy.freeRect(x, y - 10, 46 * s, 28 * s, 0, 2)) continue;
      occupancy.markRect(x, y - 10, 46 * s, 28 * s, 0);
      peaks.push({ x: r1(x), y: r1(y), s: r1(s) });
    }
  }

  // ── 街区色块 ──
  const districts: LocalScene['districts'] = [];
  for (const node of nodes) {
    if (node.isParent) continue;
    const tone = districtToneOf(node.view.location.kind);
    if (tone) districts.push({ id: node.id, x: r1(node.x), y: r1(node.y), r: 62, tone });
  }

  // ── 路程标签（不压名字） ──
  const tags: LocalScene['tags'] = [];
  if (!compact) {
    for (const road of roads) {
      if (!road.label) continue;
      const w = textWidth(road.label, 10) + 12;
      const box = { x: road.mid.x - w / 2, y: road.mid.y - 9, w, h: 18 };
      if (placedBoxes.some(other => boxesOverlap(box, other, 1)) || nodeDiscs.some(disc => boxesOverlap(box, disc, 0))) continue;
      placedBoxes.push(box);
      tags.push({ id: road.id, x: r1(road.mid.x), y: r1(road.mid.y), text: road.label });
    }
  }

  // ── 比例尺：按「像素 / 分钟」的中位数 ──
  let scaleBar: LocalScene['scaleBar'];
  const ratios = roads
    .filter(road => road.route?.minutes || nodeById.get(road.to)?.view.location.relativeMinutes)
    .map(road => {
      const minutes = road.route?.minutes ?? nodeById.get(road.to)?.view.location.relativeMinutes ?? 0;
      let len = 0;
      for (let index = 1; index < road.pts.length; index++) len += Math.hypot(road.pts[index]!.x - road.pts[index - 1]!.x, road.pts[index]!.y - road.pts[index - 1]!.y);
      return minutes > 0 ? len / minutes : 0;
    })
    .filter(value => value > 0)
    .sort((a, b) => a - b);
  if (ratios.length && !compact) {
    const ppm = ratios[Math.floor(ratios.length / 2)]!;
    const choice = [1, 2, 5, 10, 15, 20, 30, 60, 120].find(minutes => minutes * ppm >= 56) ?? 120;
    const px = choice * ppm;
    if (px <= 150) scaleBar = { minutes: choice, px: r1(px), text: formatMinutes(choice) };
  }

  return {
    kind, theme, seed, nodes, roads, streets, exits, buildings, trees, fields, peaks, districts,
    ...(wall ? { wall } : {}),
    ...(water ? { water } : {}),
    plaza: { x: center.x, y: center.y, r: kind === 'city' ? 40 : kind === 'wild' ? 30 : kind === 'village' ? 26 : 32 },
    labels, exitLabels, tags,
    ...(scaleBar ? { scaleBar } : {}),
  };
}

/** 主角朝向：上一站 → 当前（上一站在城外时从出城道路的方向进来）。 */
export function headingOf(scene: LocalScene, trail: readonly string[], currentId: string | undefined): number | undefined {
  if (!currentId || trail.length < 2) return undefined;
  const here = scene.nodes.find(node => node.id === currentId);
  if (!here) return undefined;
  let prevId: string | undefined;
  for (let index = trail.length - 1; index >= 0; index--) {
    if (trail[index] === currentId) { prevId = trail[index - 1]; break; }
  }
  if (!prevId) return undefined;
  const prev = scene.nodes.find(node => node.id === prevId);
  if (prev) return Math.atan2(here.y - prev.y, here.x - prev.x);
  const exit = scene.exits.find(item => item.targetId === prevId);
  if (exit) { const start = exit.pts[exit.pts.length - 1]!; return Math.atan2(here.y - start.y, here.x - start.x); }
  return undefined;
}

export function distanceToRoad(point: Pt, road: Pick<LocalRoad, 'pts'>): number {
  return distanceToPolyline(point, road.pts);
}
