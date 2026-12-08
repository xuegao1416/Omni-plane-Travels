/**
 * 局部拓扑小地图（Pointcrawl）：
 * 展示某个大地点（城池、村镇、山谷）内部的局部子地点（街区、渡口、村头→村尾、客栈等）。
 * 不依赖 AI 盲填像素坐标，而是按相对方位（东/南/西/北）与路网连接自动排版并做防重叠推开。
 */
import { useMemo, useState } from 'react';
import { ArrowLeft, Compass as CompassIcon } from 'lucide-react';
import { formatMinutes, parseDirectionAngle } from '../../domains/map/graph';
import { LOCATION_KIND_LABELS, routeKindLabel, type MapLocation, type MapRoute, type MapTheme } from '../../domains/map/types';
import type { MapLocationView, MapViewModel } from '../../domains/map/viewModel';
import { AncientPlace, INK, ModernPlace, ScifiPlace, SelectionMark, VERMILION } from './map2d/glyphs';

interface LocalMapProps {
  view: MapViewModel;
  parentId: string;
  theme: MapTheme;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  plan?: string[];
  onBackToWorld?: () => void;
}

interface PlacedNode {
  item: MapLocationView;
  x: number;
  y: number;
  isParent: boolean;
}

const CANVAS_W = 800;
const CANVAS_H = 520;
const CENTER_X = CANVAS_W / 2;
const CENTER_Y = CANVAS_H / 2;

function computeLocalLayout(parent: MapLocationView, children: readonly MapLocationView[], routes: readonly MapRoute[]): PlacedNode[] {
  const placed = new Map<string, PlacedNode>();
  placed.set(parent.location.id, { item: parent, x: CENTER_X, y: CENTER_Y, isParent: true });

  const childMap = new Map(children.map(item => [item.location.id, item] as const));
  const adjacency = new Map<string, string[]>();
  const addEdge = (a: string, b: string) => {
    const list = adjacency.get(a);
    if (list) list.push(b); else adjacency.set(a, [b]);
  };
  for (const route of routes) {
    if ((route.from === parent.location.id || childMap.has(route.from)) && (route.to === parent.location.id || childMap.has(route.to))) {
      addEdge(route.from, route.to);
      addEdge(route.to, route.from);
    }
  }

  // BFS 分层排布：先放与父地点直连的节点，再沿路网向外延展（如 村头 → 村中 → 村尾）。
  const queue: string[] = [parent.location.id];
  const visited = new Set<string>([parent.location.id]);
  const order: Array<{ item: MapLocationView; anchorId: string; depth: number }> = [];
  const depthMap = new Map<string, number>([[parent.location.id, 0]]);

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const currentDepth = depthMap.get(currentId) ?? 0;
    for (const nextId of adjacency.get(currentId) ?? []) {
      if (visited.has(nextId)) continue;
      const item = childMap.get(nextId);
      if (!item) continue;
      visited.add(nextId);
      depthMap.set(nextId, currentDepth + 1);
      order.push({ item, anchorId: currentId, depth: currentDepth + 1 });
      queue.push(nextId);
    }
  }
  // 孤立子节点直接挂在父地点周围。
  for (const item of children) {
    if (!visited.has(item.location.id)) {
      order.push({ item, anchorId: parent.location.id, depth: 1 });
    }
  }

  // 按锚点分组，未写方位时按扇形均匀散开。
  const siblingIndex = new Map<string, number>();
  const siblingCount = new Map<string, number>();
  for (const entry of order) siblingCount.set(entry.anchorId, (siblingCount.get(entry.anchorId) ?? 0) + 1);

  for (const { item, anchorId, depth } of order) {
    const anchor = placed.get(anchorId) ?? placed.get(parent.location.id)!;
    const idx = siblingIndex.get(anchorId) ?? 0;
    siblingIndex.set(anchorId, idx + 1);
    const total = siblingCount.get(anchorId) ?? 1;

    let angle = parseDirectionAngle(item.location.relativeDirection);
    if (angle === undefined) {
      if (anchorId === parent.location.id) {
        angle = -Math.PI / 2 + (idx / Math.max(1, total)) * Math.PI * 2;
      } else {
        const base = Math.atan2(anchor.y - CENTER_Y, anchor.x - CENTER_X);
        const spread = total > 1 ? ((idx - (total - 1) / 2) * 0.65) : 0;
        angle = base + spread;
      }
    }
    const mins = item.location.relativeMinutes ?? 15;
    const radius = depth === 1
      ? Math.min(185, Math.max(125, 115 + mins * 1.4))
      : Math.min(155, Math.max(115, 105 + mins * 1.1));
    placed.set(item.location.id, {
      item,
      x: anchor.x + Math.cos(angle) * radius,
      y: anchor.y + Math.sin(angle) * radius,
      isParent: false,
    });
  }

  // 确定性防重叠推开：父节点锚定中心，子节点互相避让，保证图标与地名绝不撞车。
  const nodes = [...placed.values()];
  const minGap = 118;
  const padX = 86;
  const padY = 66;
  for (let pass = 0; pass < 45; pass++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]!;
        const b = nodes[j]!;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= minGap) continue;
        if (d < 0.01) {
          const fallback = ((i * 2.399 + j) % (Math.PI * 2));
          dx = Math.cos(fallback);
          dy = Math.sin(fallback);
          d = 1;
        }
        const push = (minGap - d) * 0.55;
        const ux = dx / d;
        const uy = dy / d;
        if (a.isParent) {
          b.x += ux * push * 1.8;
          b.y += uy * push * 1.8;
        } else if (b.isParent) {
          a.x -= ux * push * 1.8;
          a.y -= uy * push * 1.8;
        } else {
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
        moved = true;
      }
    }
    for (const node of nodes) {
      if (node.isParent) continue;
      node.x = Math.min(CANVAS_W - padX, Math.max(padX, node.x));
      node.y = Math.min(CANVAS_H - padY, Math.max(padY, node.y));
    }
    if (!moved) break;
  }

  return nodes;
}

function routeStroke(theme: MapTheme, kind: MapRoute['kind']): { stroke: string; dash?: string } {
  if (theme === 'scifi') {
    return { stroke: kind === 'secret' ? '#ff5cdc' : '#7fd8ff', dash: kind === 'trail' || kind === 'secret' ? '4 5' : undefined };
  }
  if (theme === 'modern') {
    return { stroke: kind === 'river' || kind === 'sea' ? '#2f83d9' : kind === 'secret' ? '#d64a3e' : '#5f7590', dash: kind === 'trail' || kind === 'secret' ? '4 4' : undefined };
  }
  return {
    stroke: kind === 'river' || kind === 'sea' ? '#355f6c' : kind === 'secret' ? VERMILION : INK,
    dash: kind === 'trail' || kind === 'secret' ? '3 4' : kind === 'river' ? '7 3' : '6 3',
  };
}

function estimateLocalEdgeLabel(route: MapRoute, a: MapLocation, b: MapLocation, theme: MapTheme): string {
  const minutes = route.minutes ?? (b.parentId ? b.relativeMinutes : a.relativeMinutes);
  const kindText = route.name || routeKindLabel(route.kind, theme);
  return minutes ? `${formatMinutes(minutes)}` : kindText;
}

export default function LocalMap({ view, parentId, theme, selectedId, onSelect, plan, onBackToWorld }: LocalMapProps) {
  const [hover, setHover] = useState<string | null>(null);
  const parent = useMemo(() => view.locations.find(item => item.location.id === parentId), [view.locations, parentId]);
  const children = useMemo(
    () => view.locations.filter(item => item.location.parentId === parentId && item.status !== 'unknown'),
    [view.locations, parentId],
  );
  const localIds = useMemo(() => new Set([parentId, ...children.map(item => item.location.id)]), [parentId, children]);
  const localRoutes = useMemo(
    () => view.routes.filter(item => item.known && localIds.has(item.route.from) && localIds.has(item.route.to)),
    [view.routes, localIds],
  );

  const nodes = useMemo(
    () => parent ? computeLocalLayout(parent, children, localRoutes.map(item => item.route)) : [],
    [parent, children, localRoutes],
  );
  const nodeById = useMemo(() => new Map(nodes.map(node => [node.item.location.id, node] as const)), [nodes]);
  const planPairs = useMemo(() => {
    const pairs = new Set<string>();
    for (let index = 1; index < (plan?.length ?? 0); index++) pairs.add([plan![index - 1], plan![index]].sort().join('|'));
    return pairs;
  }, [plan]);

  if (!parent) return null;

  return (
    <div className={`local-map local-map--${theme}`}>
      <svg className="local-map__svg" viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`${parent.location.name}局部舆图`}>
        <defs>
          <pattern id="local-map-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" className="local-map__grid-line" />
          </pattern>
        </defs>
        <rect x={0} y={0} width={CANVAS_W} height={CANVAS_H} className="local-map__bg" />
        <rect x={0} y={0} width={CANVAS_W} height={CANVAS_H} fill="url(#local-map-grid)" />
        <circle cx={CENTER_X} cy={CENTER_Y} r={145} className="local-map__ring" />
        <circle cx={CENTER_X} cy={CENTER_Y} r={240} className="local-map__ring is-outer" />

        {/* 方位标识 */}
        <g className="local-map__compass-labels" pointerEvents="none">
          <text x={CENTER_X} y={24} textAnchor="middle">北</text>
          <text x={CENTER_X} y={CANVAS_H - 12} textAnchor="middle">南</text>
          <text x={20} y={CENTER_Y + 4} textAnchor="start">西</text>
          <text x={CANVAS_W - 20} y={CENTER_Y + 4} textAnchor="end">东</text>
        </g>

        {/* 路线层 */}
        <g className="local-map__routes">
          {localRoutes.map(({ route, walked }) => {
            const a = nodeById.get(route.from);
            const b = nodeById.get(route.to);
            if (!a || !b) return null;
            const style = routeStroke(theme, route.kind);
            const planned = planPairs.has([route.from, route.to].sort().join('|'));
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            const label = estimateLocalEdgeLabel(route, a.item.location, b.item.location, theme);
            return (
              <g key={route.id} className={`local-map__route${planned ? ' is-planned' : ''}${walked ? ' is-walked' : ''}`}>
                {walked && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="local-map__route-walked" />}
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={style.stroke} strokeDasharray={style.dash} className="local-map__route-line" />
                {planned && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="local-map__route-planned" />}
                <g transform={`translate(${mx.toFixed(1)},${my.toFixed(1)})`} className="local-map__route-tag" pointerEvents="none">
                  <rect x={-26} y={-9} width={52} height={18} rx={9} />
                  <text y={3.5} textAnchor="middle">{label}</text>
                </g>
              </g>
            );
          })}
        </g>

        {/* 节点层 */}
        <g className="local-map__nodes">
          {nodes.map(({ item, x, y, isParent }) => {
            const { location } = item;
            const isCurrent = view.current?.location.id === location.id;
            const isSelected = selectedId === location.id;
            const isHover = hover === location.id;
            const scale = (isParent ? 1.42 : 1.18) * (isHover ? 1.08 : 1);
            return (
              <g
                key={location.id}
                transform={`translate(${x.toFixed(1)},${y.toFixed(1)})`}
                className={`local-map__node${isParent ? ' is-parent' : ''}${isCurrent ? ' is-current' : ''}${isSelected ? ' is-selected' : ''}`}
                onClick={() => onSelect?.(location.id)}
                onPointerEnter={() => setHover(location.id)}
                onPointerLeave={() => setHover(prev => prev === location.id ? null : prev)}
                role="button"
                aria-label={location.name}
              >
                <circle r={isParent ? 30 : 24} className="local-map__node-halo" />
                <g transform={`scale(${scale})`}>
                  {isSelected && <SelectionMark theme={theme} kind={location.kind} linking={false} />}
                  {theme === 'ancient' ? <AncientPlace kind={location.kind} /> : theme === 'modern' ? <ModernPlace kind={location.kind} /> : <ScifiPlace kind={location.kind} />}
                </g>
                {isCurrent && (
                  <g transform="translate(0,-24)" className="local-map__pin" pointerEvents="none">
                    <path d="M0,4 C-6,-3 -9,-8 -9,-13 A9,9 0 1,1 9,-13 C9,-8 6,-3 0,4 Z" />
                    <text y={-10} textAnchor="middle">此</text>
                  </g>
                )}
                <g transform={`translate(0,${isParent ? 32 : 28})`} className="local-map__label" pointerEvents="none">
                  <text y={0} textAnchor="middle" className="local-map__label-name">{location.name}</text>
                  <text y={14} textAnchor="middle" className="local-map__label-meta">
                    {isParent ? `主地标 · ${LOCATION_KIND_LABELS[location.kind]}` : [location.relativeDirection, LOCATION_KIND_LABELS[location.kind]].filter(Boolean).join(' · ')}
                  </text>
                </g>
              </g>
            );
          })}
        </g>
      </svg>

      <div className="local-map__footer">
        <span className="local-map__caption">
          <CompassIcon size={13} aria-hidden="true" />
          <strong>{parent.location.name}</strong> 局部拓扑图 · {children.length} 处周边地点（按方位自动排布）
        </span>
        {onBackToWorld && (
          <button type="button" className="local-map__back" onClick={onBackToWorld}>
            <ArrowLeft size={13} aria-hidden="true" />返回大舆图
          </button>
        )}
      </div>
    </div>
  );
}
