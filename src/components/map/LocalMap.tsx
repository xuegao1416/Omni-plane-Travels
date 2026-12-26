/**
 * 局部小地图（城内 / 村里 / 山谷里）：
 * 不再是「几个圈几条线」，而是按父地点类型生成的街区图——
 * 城墙与城门、棋盘街坊与屋舍、穿城的河与桥、城外田地与树林、通往大舆图其他地点的出城道路；
 * 古卷是宣纸墨线朱砂，测绘是现代导航底图，星图是全息站区。
 *
 * 地点位置只由拓扑、相对方位与分钟数推出（见 local/scene.ts），从不信任 AI 写的坐标；
 * 写歪的字段（分钟写成「一刻钟」、方位写成 45、kind 写成「客栈」）在 domains/map/lenient.ts 里先纠正。
 */
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Compass as CompassIcon } from 'lucide-react';
import { LOCATION_KIND_LABELS, MAP_LOCATION_KINDS, type MapLocationKind, type MapTheme } from '../../domains/map/types';
import type { MapViewModel } from '../../domains/map/viewModel';
import { AncientPlace, MODERN_COLORS, ScifiPlace, SelectionMark, placeIcon } from './map2d/glyphs';
import { SCENE_H, SCENE_W, buildLocalScene, headingOf, textWidth, type LocalScene, type RoadTier } from './local/scene';

export interface LocalMapHandle {
  zoomBy: (factor: number) => void;
  reset: () => void;
  focus: (id: string) => void;
}

interface LocalMapProps {
  view: MapViewModel;
  parentId: string;
  theme: MapTheme;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  plan?: string[];
  onBackToWorld?: () => void;
  /** 右栏小地图卡：不交互、放大到当前位置附近、只写关键地名。 */
  compact?: boolean;
}

interface Viewport { cx: number; cy: number; z: number }

const MIN_Z = 1;
const MAX_Z = 3.2;
const COMPACT_Z = 1.75;

function safeKind(kind: unknown): MapLocationKind {
  return (MAP_LOCATION_KINDS as readonly string[]).includes(kind as string) ? kind as MapLocationKind : 'town';
}

function clampViewport(next: Viewport): Viewport {
  const z = Math.min(MAX_Z, Math.max(MIN_Z, next.z));
  const halfW = SCENE_W / (2 * z);
  const halfH = SCENE_H / (2 * z);
  return { z, cx: Math.min(SCENE_W - halfW, Math.max(halfW, next.cx)), cy: Math.min(SCENE_H - halfH, Math.max(halfH, next.cy)) };
}

const HOME: Viewport = { cx: SCENE_W / 2, cy: SCENE_H / 2, z: 1 };

// ── 符号 ──────────────────────────────────────────────────────────────

function ModernPin({ kind, big = false }: { kind: MapLocationKind; big?: boolean }) {
  const color = MODERN_COLORS[kind] ?? '#4b5d70';
  const Icon = placeIcon('modern', kind);
  return (
    <g transform={`scale(${big ? 1.4 : 1.08})`}>
      <ellipse cy={0.6} rx={4.2} ry={1.5} className="lm-pin-shadow" />
      <path d="M0,0 C-2.8,-4.6 -9.4,-9.4 -9.4,-15.6 A9.4,9.4 0 1 1 9.4,-15.6 C9.4,-9.4 2.8,-4.6 0,0 Z" fill={color} stroke="#ffffff" strokeWidth={1.7} />
      <Icon x={-5.6} y={-21.2} width={11.2} height={11.2} color="#ffffff" strokeWidth={2.4} />
    </g>
  );
}

function NodeGlyph({ theme, kind, isParent }: { theme: MapTheme; kind: MapLocationKind; isParent: boolean }) {
  if (theme === 'ancient') return <g transform={`scale(${isParent ? 1.85 : 1.42})`}><AncientPlace kind={kind} /></g>;
  if (theme === 'modern') return <ModernPin kind={kind} big={isParent} />;
  return <ScifiPlace kind={kind} scale={isParent ? 1.9 : 1.45} />;
}

function CurrentMarker({ theme, heading, isParent = false }: { theme: MapTheme; heading?: number; isParent?: boolean }) {
  const deg = heading === undefined ? undefined : (heading * 180) / Math.PI;
  if (theme === 'modern') {
    return (
      <g className="lm-me lm-me--modern" pointerEvents="none">
        <circle r={24} className="lm-me__pulse" />
        {deg !== undefined && (
          <path d="M0,0 L30,-13 A32,32 0 0 1 30,13 Z" transform={`rotate(${deg.toFixed(1)})`} className="lm-me__cone" />
        )}
        <circle r={8.5} className="lm-me__ring" />
        <circle r={6} className="lm-me__dot" />
      </g>
    );
  }
  if (theme === 'scifi') {
    return (
      <g className="lm-me lm-me--scifi" pointerEvents="none">
        <circle r={30} className="lm-me__pulse" />
        <g className="lm-me__spin"><circle r={22} className="lm-me__reticle" /></g>
        {deg !== undefined && <path d="M30,0 L22,-6 L24,0 L22,6 Z" transform={`rotate(${deg.toFixed(1)})`} className="lm-me__arrow" />}
        <path d="M0,-6 L6,0 L0,6 L-6,0 Z" className="lm-me__core" />
      </g>
    );
  }
  return (
    <g className="lm-me lm-me--ancient" pointerEvents="none">
      <ellipse cy={5} rx={28} ry={9} className="lm-me__pulse" />
      {deg !== undefined && <path d="M34,0 L22,-7 L25,0 L22,7 Z" transform={`rotate(${deg.toFixed(1)})`} className="lm-me__arrow" />}
      <g transform={`translate(0,${isParent ? -44 : -34})`}>
        <path d="M0,10 C-7,1 -11,-4 -11,-10 A11,11 0 1 1 11,-10 C11,-4 7,1 0,10 Z" className="lm-me__pin" />
        <text y={-6} textAnchor="middle" className="lm-me__glyph">此</text>
      </g>
    </g>
  );
}

// ── 静态底图层（只随场景变化；平移缩放时不重建） ─────────────────────

function roadClass(tier: RoadTier): string {
  return `is-${tier}`;
}

const SceneBase = memo(function SceneBase({ scene }: { scene: LocalScene }) {
  const { theme } = scene;
  const out: ReactNode[] = [];

  out.push(
    <g key="districts" className="lm-districts">
      {scene.districts.map(item => <circle key={item.id} cx={item.x} cy={item.y} r={item.r} fill={`url(#lm-tone-${item.tone})`} />)}
    </g>,
  );

  if (scene.fields.length) {
    out.push(
      <g key="fields" className="lm-fields">
        {scene.fields.map((field, index) => (
          <g key={index} transform={`translate(${field.cx},${field.cy}) rotate(${field.a})`}>
            <rect x={-field.w / 2} y={-field.h / 2} width={field.w} height={field.h} rx={theme === 'scifi' ? 0 : 2} className={`lm-field${field.tone < 40 ? ' is-alt' : ''}`} />
            <rect x={-field.w / 2} y={-field.h / 2} width={field.w} height={field.h} rx={theme === 'scifi' ? 0 : 2} fill="url(#lm-furrow)" className="lm-field-furrow" />
          </g>
        ))}
      </g>,
    );
  }

  if (scene.water) {
    const { d, width } = scene.water;
    out.push(
      <g key="water" className="lm-water-layer">
        <path d={d} className="lm-water-bank" strokeWidth={width + 7} />
        <path d={d} className="lm-water" strokeWidth={width} />
        <path d={d} className="lm-water-flow" strokeWidth={Math.max(1, width * 0.08)} />
      </g>,
    );
  }

  if (scene.peaks.length) {
    out.push(
      <g key="peaks" className="lm-peaks">
        {scene.peaks.map((peak, index) => (
          <g key={index} transform={`translate(${peak.x},${peak.y}) scale(${peak.s})`}>
            <path d="M-24,0 L-8,-24 L0,-14 L8,-26 L24,0 Z" className="lm-peak" />
            <path d="M-8,-24 L-4,-8 M8,-26 L10,-10" className="lm-peak-ridge" />
          </g>
        ))}
      </g>,
    );
  }

  if (scene.wall && scene.wall.style === 'wall') {
    const { x, y, w, h } = scene.wall;
    out.push(<rect key="moat" x={x - 11} y={y - 11} width={w + 22} height={h + 22} rx={6} className="lm-wall-moat" />);
  }

  out.push(
    <g key="streets" className="lm-streets">
      {scene.streets.map((street, index) => <path key={`c${index}`} d={street.d} className={`lm-street-casing is-${street.tier}`} />)}
      {scene.streets.map((street, index) => <path key={`f${index}`} d={street.d} className={`lm-street is-${street.tier}`} />)}
    </g>,
  );

  const allRoads = [
    ...scene.exits.map(exit => ({ id: exit.id, d: exit.d, tier: exit.tier, exit: true })),
    ...scene.roads.map(road => ({ id: road.id, d: road.d, tier: road.tier, exit: false, implicit: road.implicit })),
  ];
  out.push(
    <g key="roads" className="lm-roads">
      {allRoads.map(road => <path key={`c-${road.id}`} d={road.d} className={`lm-road-casing ${roadClass(road.tier)}${road.exit ? ' is-exit' : ''}`} />)}
      {allRoads.map(road => <path key={`f-${road.id}`} d={road.d} className={`lm-road ${roadClass(road.tier)}${road.exit ? ' is-exit' : ''}${'implicit' in road && road.implicit ? ' is-implicit' : ''}`} />)}
    </g>,
  );

  if (scene.water?.bridges.length) {
    out.push(
      <g key="bridges" className="lm-bridges">
        {scene.water.bridges.map((bridge, index) => (
          <g key={index} transform={`translate(${bridge.x.toFixed(1)},${bridge.y.toFixed(1)}) rotate(${((bridge.a * 180) / Math.PI).toFixed(1)})`}>
            <rect x={-(scene.water!.width / 2 + 7)} y={-5} width={scene.water!.width + 14} height={10} rx={theme === 'ancient' ? 5 : 1.5} className="lm-bridge" />
            <path d={`M${-(scene.water!.width / 2 + 4)},-5 V5 M${scene.water!.width / 2 + 4},-5 V5`} className="lm-bridge-rail" />
          </g>
        ))}
      </g>,
    );
  }

  if (scene.wall) {
    const { x, y, w, h, towers, gates, style } = scene.wall;
    out.push(
      <g key="wall" className={`lm-wall is-${style}`}>
        <rect x={x} y={y} width={w} height={h} rx={style === 'ring' ? 18 : style === 'shield' ? 10 : 3} className="lm-wall-body" />
        <rect x={x} y={y} width={w} height={h} rx={style === 'ring' ? 18 : style === 'shield' ? 10 : 3} className="lm-wall-inner" />
        {style === 'wall' && <rect x={x - 4.5} y={y - 4.5} width={w + 9} height={h + 9} rx={4} className="lm-wall-crenel" />}
        {style !== 'ring' && towers.map((tower, index) => (
          style === 'shield'
            ? <path key={index} d="M0,-7 L6,-3.5 L6,3.5 L0,7 L-6,3.5 L-6,-3.5 Z" transform={`translate(${tower.x.toFixed(1)},${tower.y.toFixed(1)})`} className="lm-tower" />
            : <rect key={index} x={tower.x - (style === 'enclosure' ? 4 : 7)} y={tower.y - (style === 'enclosure' ? 4 : 7)} width={style === 'enclosure' ? 8 : 14} height={style === 'enclosure' ? 8 : 14} className="lm-tower" />
        ))}
        {gates.map((gate, index) => (
          <g key={`g${index}`} transform={`translate(${gate.x.toFixed(1)},${gate.y.toFixed(1)}) rotate(${((gate.a * 180) / Math.PI).toFixed(1)})`} className="lm-gate">
            <rect x={-12} y={-7} width={24} height={14} rx={style === 'ring' ? 7 : 1} className="lm-gate-body" />
            {style === 'wall' && <path d="M-15,-7 L0,-13 L15,-7 Z" className="lm-gate-roof" />}
          </g>
        ))}
      </g>,
    );
  }

  out.push(
    <g key="buildings" className="lm-buildings">
      <g className="lm-building-shadows" transform="translate(1.6,1.8)">
        {scene.buildings.map((item, index) => <rect key={index} x={-item.w / 2} y={-item.h / 2} width={item.w} height={item.h} transform={`translate(${item.x},${item.y}) rotate(${item.a})`} />)}
      </g>
      {scene.buildings.map((item, index) => (
        <rect key={index} x={-item.w / 2} y={-item.h / 2} width={item.w} height={item.h} transform={`translate(${item.x},${item.y}) rotate(${item.a})`}
          className={`lm-building${item.tone < 16 ? ' is-accent' : item.tone < 44 ? ' is-dark' : ''}`} />
      ))}
    </g>,
  );

  if (scene.trees.length) {
    out.push(
      <g key="trees" className="lm-trees">
        <g className="lm-tree-shadows" transform="translate(1.4,1.8)">
          {scene.trees.map((tree, index) => <circle key={index} cx={tree.x} cy={tree.y} r={tree.r} />)}
        </g>
        {scene.trees.map((tree, index) => <circle key={index} cx={tree.x} cy={tree.y} r={tree.r} className={`lm-tree${tree.tone < 35 ? ' is-alt' : ''}`} />)}
        {theme === 'ancient' && scene.trees.map((tree, index) => (
          <path key={`s${index}`} d={`M${tree.x - tree.r * 0.45},${tree.y - tree.r * 0.1} q${tree.r * 0.45},${-tree.r * 0.55} ${tree.r * 0.9},0`} className="lm-tree-stroke" />
        ))}
      </g>,
    );
  }

  out.push(
    <g key="plaza" className={`lm-plaza is-${scene.kind}`} transform={`translate(${scene.plaza.x.toFixed(1)},${scene.plaza.y.toFixed(1)})`}>
      <circle r={scene.plaza.r} className="lm-plaza-ground" />
      <circle r={scene.plaza.r - 6} className="lm-plaza-ring" />
    </g>,
  );

  return <>{out}</>;
});

function Defs({ theme }: { theme: MapTheme }) {
  const tones: Record<string, Record<MapTheme, string>> = {
    market: { ancient: '#d9a043', modern: '#ffd8a8', scifi: '#ffb84f' },
    sacred: { ancient: '#9d6cb3', modern: '#e3d4f5', scifi: '#c79bff' },
    scholar: { ancient: '#5c88aa', modern: '#d2def7', scifi: '#a99bff' },
    water: { ancient: '#4f8a8f', modern: '#c6e6ff', scifi: '#7fd4dc' },
    home: { ancient: '#c4776a', modern: '#f7d9e3', scifi: '#a3d4de' },
    guard: { ancient: '#6f7a86', modern: '#dde1e6', scifi: '#8aa4ff' },
    ruin: { ancient: '#8a7558', modern: '#e6dccd', scifi: '#ff8a5c' },
    green: { ancient: '#6e8f52', modern: '#cdebc7', scifi: '#86e0bf' },
  };
  const toneAlpha = theme === 'ancient' ? 0.3 : theme === 'modern' ? 0.85 : 0.22;
  return (
    <defs>
      {Object.entries(tones).map(([tone, colors]) => (
        <radialGradient key={tone} id={`lm-tone-${tone}`}>
          <stop offset="0%" stopColor={colors[theme]} stopOpacity={toneAlpha} />
          <stop offset="62%" stopColor={colors[theme]} stopOpacity={toneAlpha * 0.6} />
          <stop offset="100%" stopColor={colors[theme]} stopOpacity={0} />
        </radialGradient>
      ))}
      <pattern id="lm-furrow" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(0)">
        <path d="M0,3 H6" className="lm-furrow-line" />
      </pattern>
      <pattern id="lm-hex" width="28" height="48.5" patternUnits="userSpaceOnUse" patternTransform="scale(0.9)">
        <path d="M14,0 L28,8.1 L28,24.2 L14,32.3 L0,24.2 L0,8.1 Z M14,32.3 V48.5" className="lm-hex-line" />
      </pattern>
      <pattern id="lm-scan" width="4" height="4" patternUnits="userSpaceOnUse">
        <path d="M0,0.5 H4" className="lm-scan-line" />
      </pattern>
      <radialGradient id="lm-vignette" cx="50%" cy="50%" r="72%">
        <stop offset="58%" className="lm-vignette-in" />
        <stop offset="100%" className="lm-vignette-out" />
      </radialGradient>
      <linearGradient id="lm-cone" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#1a73e8" stopOpacity={0.55} />
        <stop offset="100%" stopColor="#1a73e8" stopOpacity={0} />
      </linearGradient>
      <filter id="lm-grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={7} result="noise" />
        <feColorMatrix type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.12  0 0 0 0.55 0" />
      </filter>
      <filter id="lm-glow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="2.4" result="blur" />
        <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>
  );
}

function Hud({ scene, parentName }: { scene: LocalScene; parentName: string }) {
  const { theme } = scene;
  const compassX = SCENE_W - 66;
  const compassY = SCENE_H - 110;
  const seal = [...parentName].slice(0, 6);
  return (
    <g className="lm-hud" pointerEvents="none">
      {theme === 'ancient' && (
        <>
          <rect x={9} y={9} width={SCENE_W - 18} height={SCENE_H - 18} className="lm-frame" />
          <rect x={15} y={15} width={SCENE_W - 30} height={SCENE_H - 30} className="lm-frame is-inner" />
          <g transform="translate(34,64)" className="lm-seal">
            <rect x={-13} y={0} width={26} height={seal.length * 17 + 10} rx={2.5} />
            <text textAnchor="middle">
              {seal.map((char, index) => <tspan key={index} x={0} y={19 + index * 17}>{char}</tspan>)}
            </text>
          </g>
        </>
      )}
      {theme === 'scifi' && (
        <>
          <rect x={0} y={0} width={SCENE_W} height={SCENE_H} fill="url(#lm-scan)" className="lm-scan" />
          <path className="lm-hud-corners" d={`M14,44 V14 H44 M${SCENE_W - 44},14 H${SCENE_W - 14} V44 M${SCENE_W - 14},${SCENE_H - 44} V${SCENE_H - 14} H${SCENE_W - 44} M44,${SCENE_H - 14} H14 V${SCENE_H - 44}`} />
          <text x={24} y={66} textAnchor="start" className="lm-hud-text">SECTOR · {parentName}</text>
        </>
      )}
      <g transform={`translate(${compassX},${compassY})`} className={`lm-compass lm-compass--${theme}`}>
        {theme === 'ancient' ? (
          <>
            <circle r={30} className="lm-compass-ring" />
            <circle r={22} className="lm-compass-ring is-inner" />
            <path d="M0,-38 L5,-5 L38,0 L5,5 L0,38 L-5,5 L-38,0 L-5,-5 Z" className="lm-compass-star" />
            <path d="M-20,-20 L3,-3 L-3,3 Z M20,-20 L3,3 L-3,-3 Z M20,20 L-3,3 L3,-3 Z M-20,20 L-3,-3 L3,3 Z" className="lm-compass-minor" />
            <path d="M0,-38 L5,-5 L-5,-5 Z" className="lm-compass-north" />
            <text y={-43} textAnchor="middle" className="lm-compass-label">北</text>
          </>
        ) : theme === 'modern' ? (
          <>
            <circle r={19} className="lm-compass-ring" />
            <path d="M0,-13 L6,1 L0,-2 L-6,1 Z" className="lm-compass-north" />
            <path d="M0,13 L6,-1 L0,2 L-6,-1 Z" className="lm-compass-south" />
            <text y={-24} textAnchor="middle" className="lm-compass-label">N</text>
          </>
        ) : (
          <>
            <circle r={26} className="lm-compass-ring" />
            <circle r={18} className="lm-compass-ring is-inner" />
            {Array.from({ length: 24 }, (_, index) => {
              const angle = (index / 24) * Math.PI * 2;
              const inner = index % 6 === 0 ? 19 : 23;
              return <line key={index} x1={Math.cos(angle) * inner} y1={Math.sin(angle) * inner} x2={Math.cos(angle) * 26} y2={Math.sin(angle) * 26} className="lm-compass-tick" />;
            })}
            <path d="M0,-17 L4,0 L0,-4 L-4,0 Z" className="lm-compass-north" />
            <text y={-31} textAnchor="middle" className="lm-compass-label">N</text>
          </>
        )}
      </g>
      {scene.scaleBar && (
        <g transform={`translate(30,${SCENE_H - 84})`} className={`lm-scale lm-scale--${theme}`}>
          <rect x={0} y={0} width={scene.scaleBar.px} height={5} className="lm-scale-bar" />
          <rect x={0} y={0} width={scene.scaleBar.px / 2} height={5} className="lm-scale-half" />
          <text x={0} y={-6} className="lm-scale-text">{theme === 'scifi' ? '约' : '步行'} {scene.scaleBar.text}</text>
        </g>
      )}
      <rect x={0} y={0} width={SCENE_W} height={SCENE_H} fill="url(#lm-vignette)" className="lm-vignette" />
    </g>
  );
}

// ── 主组件 ────────────────────────────────────────────────────────────

const LocalMap = forwardRef<LocalMapHandle, LocalMapProps>(function LocalMap({ view, parentId, theme, selectedId, onSelect, plan, onBackToWorld, compact = false }, ref) {
  const parent = useMemo(() => view.locations.find(item => item.location.id === parentId), [view.locations, parentId]);
  const currentId = view.current?.location.id;

  const labelOnly = useMemo(() => {
    if (!compact) return undefined;
    const ids = new Set<string>([parentId]);
    if (currentId) {
      ids.add(currentId);
      for (const { route, known } of view.routes) {
        if (!known) continue;
        if (route.from === currentId) ids.add(route.to);
        if (route.to === currentId) ids.add(route.from);
      }
    }
    return ids;
  }, [compact, parentId, currentId, view.routes]);

  const scene = useMemo(() => buildLocalScene(view, parentId, { theme, compact, ...(labelOnly ? { labelOnly } : {}) }), [view, parentId, theme, compact, labelOnly]);

  const focusPoint = useMemo(() => {
    const node = scene?.nodes.find(item => item.id === currentId) ?? scene?.nodes.find(item => item.isParent);
    return node ? { x: node.x, y: node.y } : { x: SCENE_W / 2, y: SCENE_H / 2 };
  }, [scene, currentId]);
  const homeViewport = useMemo<Viewport>(() => (compact ? clampViewport({ cx: focusPoint.x, cy: focusPoint.y, z: COMPACT_Z }) : HOME), [compact, focusPoint]);
  const [viewport, setViewport] = useState<Viewport>(homeViewport);
  useEffect(() => { setViewport(homeViewport); }, [homeViewport, parentId]);

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; start: Viewport; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const toScene = useCallback((clientX: number, clientY: number, vp: Viewport) => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return { x: vp.cx, y: vp.cy };
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return { x: vp.cx + (point.x - SCENE_W / 2) / vp.z, y: vp.cy + (point.y - SCENE_H / 2) / vp.z };
  }, []);

  useImperativeHandle(ref, () => ({
    zoomBy: factor => setViewport(vp => clampViewport({ ...vp, z: vp.z * factor })),
    reset: () => setViewport(homeViewport),
    focus: id => {
      const node = scene?.nodes.find(item => item.id === id);
      if (node) setViewport(vp => clampViewport({ cx: node.x, cy: node.y, z: Math.max(vp.z, 1.8) }));
    },
  }), [homeViewport, scene]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || compact) return undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setViewport(vp => {
        const factor = Math.exp(-event.deltaY * 0.0015);
        const anchor = toScene(event.clientX, event.clientY, vp);
        const z = Math.min(MAX_Z, Math.max(MIN_Z, vp.z * factor));
        // 以指针为中心缩放：指针下的点保持不动。
        return clampViewport({ z, cx: anchor.x - (anchor.x - vp.cx) * (vp.z / z), cy: anchor.y - (anchor.y - vp.cy) * (vp.z / z) });
      });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [compact, toScene]);

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (compact || event.button !== 0) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: viewport, moved: false };
  };
  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (!state.moved && Math.hypot(dx, dy) < 5) return;
    if (!state.moved) { state.moved = true; svgRef.current?.setPointerCapture(event.pointerId); }
    const matrix = svgRef.current?.getScreenCTM();
    const unit = matrix ? 1 / matrix.a : 1;
    setViewport(clampViewport({ ...state.start, cx: state.start.cx - (dx * unit) / state.start.z, cy: state.start.cy - (dy * unit) / state.start.z }));
  };
  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    if (state.moved) { suppressClick.current = true; svgRef.current?.releasePointerCapture(event.pointerId); }
    drag.current = null;
  };
  const select = (id: string) => {
    if (suppressClick.current) { suppressClick.current = false; return; }
    onSelect?.(id);
  };

  const planPairs = useMemo(() => {
    const pairs = new Set<string>();
    for (let index = 1; index < (plan?.length ?? 0); index++) pairs.add([plan![index - 1], plan![index]].sort().join('|'));
    return pairs;
  }, [plan]);
  const heading = useMemo(() => (scene ? headingOf(scene, view.trail, currentId) : undefined), [scene, view.trail, currentId]);

  if (!parent || !scene) return null;
  const childCount = scene.nodes.length - 1;
  const transform = `translate(${SCENE_W / 2},${SCENE_H / 2}) scale(${viewport.z.toFixed(4)}) translate(${(-viewport.cx).toFixed(2)},${(-viewport.cy).toFixed(2)})`;
  const plannedRoads = scene.roads.filter(road => planPairs.has([road.from, road.to].sort().join('|')));
  const plannedExits = scene.exits.filter(exit => plan?.includes(exit.targetId));
  const walkedRoads = scene.roads.filter(road => road.walked);

  return (
    <div className={`local-map lm lm--${theme}${compact ? ' is-compact' : ''}`}>
      <svg
        ref={svgRef}
        className="local-map__svg"
        viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
        preserveAspectRatio={compact ? 'xMidYMid slice' : 'xMidYMid meet'}
        role="img"
        aria-label={`${parent.location.name}局部地图`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <Defs theme={theme} />
        <rect x={-SCENE_W} y={-SCENE_H} width={SCENE_W * 3} height={SCENE_H * 3} className="lm-bg" />
        {theme === 'ancient' && !compact && <rect x={0} y={0} width={SCENE_W} height={SCENE_H} filter="url(#lm-grain)" className="lm-grain" />}
        {theme === 'scifi' && <rect x={0} y={0} width={SCENE_W} height={SCENE_H} fill="url(#lm-hex)" className="lm-hex" />}

        <g transform={transform} className="lm-world">
          <SceneBase scene={scene} />

          <g className="lm-overlays" pointerEvents="none">
            {walkedRoads.map(road => <path key={`w-${road.id}`} d={road.d} className="lm-road-walked" />)}
            {plannedRoads.map(road => <path key={`p-${road.id}`} d={road.d} className="lm-road-planned" />)}
            {plannedExits.map(exit => <path key={`p-${exit.id}`} d={exit.d} className="lm-road-planned" />)}
            {scene.tags.map(tag => (
              <g key={tag.id} transform={`translate(${tag.x},${tag.y})`} className="lm-tag">
                <rect x={-(textWidth(tag.text, 10) / 2 + 7)} y={-8.5} width={textWidth(tag.text, 10) + 14} height={17} rx={8.5} />
                <text y={3.6} textAnchor="middle">{tag.text}</text>
              </g>
            ))}
          </g>

          <g className="lm-exits">
            {scene.exits.map(exit => {
              const box = scene.exitLabels.get(exit.id);
              if (!box) return null;
              const selected = selectedId === exit.targetId;
              return (
                <g key={exit.id} className={`lm-exit${selected ? ' is-selected' : ''}`} role="button" aria-label={`往${exit.name}`} onClick={() => select(exit.targetId)}>
                  <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={theme === 'ancient' ? 3 : 11} className="lm-exit-box" />
                  <path d="M-4,-4 L3,0 L-4,4 Z" transform={`translate(${box.x + 12},${box.y + box.h / 2}) rotate(${((exit.angle * 180) / Math.PI).toFixed(1)})`} className="lm-exit-arrow" />
                  <text x={box.x + 22 + (box.w - 28) / 2} y={box.ty} textAnchor="middle" className="lm-exit-text">往 {exit.name}</text>
                </g>
              );
            })}
          </g>

          <g className="lm-nodes">
            {scene.nodes.map(node => {
              const { location } = node.view;
              const kind = safeKind(location.kind);
              const isCurrent = currentId === location.id;
              const isSelected = selectedId === location.id;
              const faded = node.view.status === 'known';
              const people = node.view.people.length;
              const quests = node.view.quests.length;
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x.toFixed(1)},${node.y.toFixed(1)})`}
                  className={`lm-node${node.isParent ? ' is-parent' : ''}${isCurrent ? ' is-current' : ''}${isSelected ? ' is-selected' : ''}${faded ? ' is-known' : ''}`}
                  onClick={() => select(location.id)}
                  role="button"
                  aria-label={`${location.name}${isCurrent ? '（你在这里）' : ''}`}
                >
                  <circle r={node.isParent ? 30 : 22} className="lm-node-hit" />
                  <ellipse cy={3} rx={node.isParent ? 22 : 15} ry={node.isParent ? 7 : 5} className="lm-node-base" />
                  {isCurrent && <CurrentMarker theme={theme} isParent={node.isParent} {...(heading !== undefined ? { heading } : {})} />}
                  {isSelected && <g transform={`scale(${node.isParent ? 1.7 : 1.35})`}><SelectionMark theme={theme} kind={kind} /></g>}
                  <g className="lm-node-glyph"><NodeGlyph theme={theme} kind={kind} isParent={node.isParent} /></g>
                  {(people > 0 || quests > 0) && !compact && (
                    <g transform={`translate(${node.isParent ? 22 : 15},${node.isParent ? -30 : -24})`} className="lm-badges" pointerEvents="none">
                      {quests > 0 && <g className="lm-badge is-quest"><circle r={7} /><text y={3.4} textAnchor="middle">!</text></g>}
                      {people > 0 && <g className="lm-badge is-people" transform={`translate(${quests > 0 ? 15 : 0},0)`}><circle r={7} /><text y={3.4} textAnchor="middle">{Math.min(9, people)}</text></g>}
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          <g className="lm-labels" pointerEvents="none">
            {scene.nodes.map(node => {
              const box = scene.labels.get(node.id);
              if (!box) return null;
              const isCurrent = currentId === node.id;
              return (
                <g key={node.id} className={`lm-label${node.isParent ? ' is-parent' : ''}${isCurrent ? ' is-current' : ''}${node.view.status === 'known' ? ' is-known' : ''}`}>
                  {theme !== 'modern' && (
                    <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={theme === 'ancient' ? 2 : 1.5} className="lm-label-box" />
                  )}
                  {theme === 'scifi' && (
                    <path d={`M${box.x},${box.y + 5} V${box.y} H${box.x + 5} M${box.x + box.w - 5},${box.y + box.h} H${box.x + box.w} V${box.y + box.h - 5}`} className="lm-label-ticks" />
                  )}
                  <text x={box.tx} y={box.ty} textAnchor={box.anchor} className="lm-label-name">{node.view.location.name}</text>
                  {box.meta && <text x={box.tx} y={box.ty + 13.5} textAnchor={box.anchor} className="lm-label-meta">{box.meta}</text>}
                </g>
              );
            })}
          </g>
        </g>

        {!compact && <Hud scene={scene} parentName={parent.location.name} />}
        {compact && <rect x={0} y={0} width={SCENE_W} height={SCENE_H} fill="url(#lm-vignette)" className="lm-vignette" pointerEvents="none" />}
      </svg>

      {!compact && (
        <div className="local-map__footer">
          <span className="local-map__caption">
            <CompassIcon size={13} aria-hidden="true" />
            <strong>{parent.location.name}</strong>
            <span>{LOCATION_KIND_LABELS[safeKind(parent.location.kind)]} · {childCount} 处地点{scene.exits.length ? ` · ${scene.exits.length} 条出路` : ''}</span>
          </span>
          {onBackToWorld && (
            <button type="button" className="local-map__back" onClick={onBackToWorld}>
              <ArrowLeft size={13} aria-hidden="true" />返回大地图
            </button>
          )}
        </div>
      )}
    </div>
  );
});

export default LocalMap;

/** 局部地点在大舆图上的父地点（多级已在 lenient 里压平，这里只取一层）。 */
export function localParentOf(view: MapViewModel, id: string | null | undefined): string | null {
  if (!id) return null;
  const item = view.locations.find(entry => entry.location.id === id);
  if (!item) return null;
  if (item.location.parentId) return item.location.parentId;
  return item.childCount > 0 ? item.location.id : null;
}

