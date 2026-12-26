/**
 * 地图视图：2D / 3D 切换、缩放与定位按钮、全屏、图例、3D 下的地区飞行。
 * 游戏内卷宗、编辑器与世界档案共用。
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Box, GitBranch, Layers, LocateFixed, Lock, Map as MapIcon, Maximize2, Minimize2, Minus, Plus, Scan } from 'lucide-react';
import type { MapTheme } from '../../domains/map/types';
import { THEME_LABELS, routeKindLabel } from '../../domains/map/types';
import type { MapViewModel } from '../../domains/map/viewModel';
import LocalMap, { type LocalMapHandle } from './LocalMap';
import Map2D, { type Map2DHandle, type MapEditHandlers } from './Map2D';
import Map3D, { type Map3DHandle } from './Map3D';
import '../../ui/screens/map.css';

export type MapCanvasMode = '2d' | '3d';
const MODE_KEY = 'omni.map.view.v1';

function storedMode(): MapCanvasMode {
  try { return localStorage.getItem(MODE_KEY) === '3d' ? '3d' : '2d'; } catch { return '2d'; }
}

interface MapViewProps {
  view: MapViewModel;
  theme?: MapTheme;
  initialMode?: MapCanvasMode;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  plan?: string[];
  edit?: MapEditHandlers;
  /** 工具栏右侧追加的内容（编辑器的画风切换等）。 */
  toolbar?: ReactNode;
  className?: string;
  /** 打开时把视野对准当前位置。 */
  focusCurrent?: boolean;
  allowFullscreen?: boolean;
  /** 外部受控：进入某大地点的局部拓扑小图；传 null 回到大舆图。 */
  localParentId?: string | null;
  onLocalParentChange?: (parentId: string | null) => void;
  /** 多界舆图切换回调（如人界 / 灵界）。 */
  onRealmChange?: (realmId: string) => void;
}

export default function MapView({
  view, theme: themeOverride, initialMode, selectedId, onSelect, plan, edit, toolbar, className, focusCurrent = true, allowFullscreen = true,
  localParentId: controlledLocalParent, onLocalParentChange, onRealmChange,
}: MapViewProps) {
  const theme = themeOverride ?? view.theme;
  const [mode, setMode] = useState<MapCanvasMode>(() => initialMode ?? storedMode());
  const [internalLocalParent, setInternalLocalParent] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [legend, setLegend] = useState(false);
  const map2d = useRef<Map2DHandle>(null);
  const map3d = useRef<Map3DHandle>(null);
  const localMap = useRef<LocalMapHandle>(null);
  // 编辑工具（添加、连路、放地区）只在 2D 画布上可用：选中它们时自动回到 2D。
  const editing = Boolean(edit) && edit?.tool !== 'select';
  const active = mode === '3d' && !unavailable && !editing ? '3d' : '2d';

  const setLocalParent = (next: string | null) => {
    if (onLocalParentChange) onLocalParentChange(next);
    else setInternalLocalParent(next);
  };
  const activeLocalParentId = edit ? null : (controlledLocalParent !== undefined ? controlledLocalParent : internalLocalParent);

  // 可切换进局部小图的目标大地点（选中项优先，其次当前所在大地点）。
  const candidateLocalParent = useMemo(() => {
    if (edit) return null;
    const byId = new Map(view.locations.map(item => [item.location.id, item] as const));
    const selected = selectedId ? byId.get(selectedId) : undefined;
    if (selected?.location.parentId) return byId.get(selected.location.parentId) ?? null;
    if (selected && selected.childCount > 0) return selected;
    if (view.current?.location.parentId) return byId.get(view.current.location.parentId) ?? null;
    if (view.macroCurrent && view.macroCurrent.childCount > 0) return view.macroCurrent;
    return null;
  }, [edit, view.locations, view.current, view.macroCurrent, selectedId]);

  const activeLocalParent = useMemo(() => {
    if (!activeLocalParentId) return null;
    return view.locations.find(item => item.location.id === activeLocalParentId && item.childCount > 0) ?? null;
  }, [activeLocalParentId, view.locations]);

  const showingLocal = Boolean(activeLocalParent);
  const localButtonTarget = activeLocalParent ?? candidateLocalParent;

  // 给 3D 沙盘过滤掉局部子地点，当前标记锚定在父大地点上。
  const macroView = useMemo<MapViewModel>(() => {
    const macroLocations = view.locations.filter(item => !item.location.parentId);
    const macroIds = new Set(macroLocations.map(item => item.location.id));
    return {
      ...view,
      ...(view.macroCurrent ? { current: view.macroCurrent } : {}),
      locations: macroLocations,
      routes: view.routes.filter(item => macroIds.has(item.route.from) && macroIds.has(item.route.to)),
    };
  }, [view]);

  const choose = (next: MapCanvasMode) => {
    setLocalParent(null);
    setMode(next);
    try { localStorage.setItem(MODE_KEY, next); } catch { /* 存不下就只在本次生效 */ }
  };

  useEffect(() => {
    if (!expanded) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); setExpanded(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [expanded]);

  const zoom = (factor: number) => (showingLocal ? localMap.current?.zoomBy(factor) : active === '3d' ? map3d.current?.zoomBy(factor) : map2d.current?.zoomBy(factor));
  const locate = () => {
    if (showingLocal) {
      const localId = view.current?.location.id ?? activeLocalParentId;
      if (localId) localMap.current?.focus(localId); else localMap.current?.reset();
      return;
    }
    const id = (view.macroCurrent ?? view.current)?.location.id ?? selectedId;
    if (!id) { reset(); return; }
    if (active === '3d') map3d.current?.focus(id); else map2d.current?.focus(id);
  };
  const reset = () => (showingLocal ? localMap.current?.reset() : active === '3d' ? map3d.current?.reset() : map2d.current?.reset());
  const routeKinds = [...new Set(view.routes.filter(item => item.known).map(item => item.route.kind))];

  return (
    <div className={`map-view map-view--${theme}${expanded ? ' is-expanded' : ''}${className ? ` ${className}` : ''}`}>
      <div className="map-view__stage">
        {showingLocal && activeLocalParentId ? (
          <LocalMap ref={localMap} view={view} parentId={activeLocalParentId} theme={theme} selectedId={selectedId} onSelect={onSelect} plan={plan} onBackToWorld={() => setLocalParent(null)} />
        ) : active === '3d'
          ? <Map3D ref={map3d} view={macroView} theme={theme} selectedId={selectedId} onSelect={onSelect} plan={plan} onUnavailable={() => setUnavailable(true)} />
          : <Map2D ref={map2d} view={view} theme={theme} selectedId={selectedId} onSelect={onSelect} plan={plan} edit={edit} focusId={focusCurrent ? (view.macroCurrent ?? view.current)?.location.id : undefined} />}
      </div>

      <div className="map-view__bar map-view__bar--top" role="toolbar" aria-label="地图视图">
        <div className="map-view__segment" role="radiogroup" aria-label="地图层级与视图">
          <button type="button" role="radio" aria-checked={!showingLocal && active === '2d'} className={!showingLocal && active === '2d' ? 'is-active' : ''} onClick={() => choose('2d')}><MapIcon size={14} aria-hidden="true" />2D</button>
          <button type="button" role="radio" aria-checked={!showingLocal && active === '3d'} className={!showingLocal && active === '3d' ? 'is-active' : ''} onClick={() => { setUnavailable(false); choose('3d'); }} disabled={editing} title={editing ? '编辑工具只在 2D 下可用' : undefined}>
            <Box size={14} aria-hidden="true" />3D
          </button>
          {localButtonTarget && (
            <button
              type="button"
              role="radio"
              aria-checked={showingLocal}
              className={showingLocal ? 'is-active' : ''}
              onClick={() => setLocalParent(showingLocal ? null : localButtonTarget.location.id)}
              title={`查看「${localButtonTarget.location.name}」局部拓扑小图`}
            >
              <GitBranch size={14} aria-hidden="true" />局部 ({localButtonTarget.childCount})
            </button>
          )}
        </div>
        <span className="map-view__theme">{showingLocal && activeLocalParent ? `${activeLocalParent.location.name} · 局部` : THEME_LABELS[theme]}</span>
        {unavailable && mode === '3d' && !showingLocal && <span className="map-view__notice" role="status">此设备无法显示 3D，已改用 2D</span>}
        <span className="map-view__spacer" />
        {!edit && view.realms && view.realms.length > 1 && onRealmChange && (
          <div className="map-view__segment" role="radiogroup" aria-label="界域切换">
            {view.realms.map(realm => {
              const isActive = view.activeRealmId === realm.id;
              return (
                <button
                  key={realm.id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  disabled={!realm.unlocked}
                  className={isActive ? 'is-active' : ''}
                  title={realm.unlocked ? `${realm.title}（${realm.locationCount} 处）` : `${realm.name}（飞升后开启）`}
                  onClick={() => {
                    if (!realm.unlocked) return;
                    setLocalParent(null);
                    onRealmChange(realm.id);
                  }}
                >
                  {!realm.unlocked && <Lock size={12} aria-hidden="true" />}
                  {realm.name}
                </button>
              );
            })}
          </div>
        )}
        {toolbar}
      </div>

      <div className="map-view__bar map-view__bar--side" role="toolbar" aria-label="缩放与定位">
          <button type="button" onClick={() => zoom(1.4)} aria-label="放大" title="放大"><Plus size={16} /></button>
          <button type="button" onClick={() => zoom(1 / 1.4)} aria-label="缩小" title="缩小"><Minus size={16} /></button>
          <button type="button" onClick={locate} aria-label="回到当前位置" title="回到当前位置"><LocateFixed size={16} /></button>
          <button type="button" onClick={reset} aria-label="查看全图" title="查看全图"><Scan size={16} /></button>
          {!showingLocal && <button type="button" onClick={() => setLegend(value => !value)} aria-pressed={legend} aria-label="图例" title="图例"><Layers size={16} /></button>}
          {allowFullscreen && (
            <button type="button" onClick={() => setExpanded(value => !value)} aria-pressed={expanded} aria-label={expanded ? '退出全屏' : '全屏'} title={expanded ? '退出全屏（Esc）' : '全屏'}>
              {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          )}
        </div>

      {!showingLocal && active === '3d' && view.regions.some(item => item.known) && (
        <div className="map-view__regions" role="group" aria-label="飞到地区">
          {view.regions.filter(item => item.known && item.region.terrain !== 'sea').slice(0, 8).map(({ region, accent }) => (
            <button type="button" key={region.id} onClick={() => map3d.current?.focusRegion(region.id)} style={{ '--map-accent': accent } as React.CSSProperties}>{region.name}</button>
          ))}
        </div>
      )}

      {!showingLocal && legend && (
        <div className="map-view__legend" role="dialog" aria-label="图例">
          <strong>图例</strong>
          <ul>
            <li><i className="map-legend-dot is-current" />当前位置</li>
            <li><i className="map-legend-dot is-visited" />到过的地方</li>
            {view.mode === 'play' && view.config.fog !== false && <li><i className="map-legend-dot is-fog" />未探明的区域</li>}
            {routeKinds.map(kind => <li key={kind}><i className={`map-legend-line is-${kind}`} />{routeKindLabel(kind, theme)}</li>)}
            <li><i className="map-legend-line is-danger" />危险路段（3 级以上）</li>
          </ul>
          <small>{view.stats.known}/{view.stats.total} 处已知 · 到过 {view.stats.visited} 处</small>
        </div>
      )}
    </div>
  );
}
