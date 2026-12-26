/**
 * 右栏的小地图卡：当前位置附近的缩略地图，点击打开地图卷宗。
 * 身处城里 / 村里（局部小地点，或所在大地点下有局部地点）时显示局部街区图，否则显示大舆图。
 */
import { Map as MapIcon } from 'lucide-react';
import type { MapViewModel } from '../../../../domains/map/viewModel';
import { LOCATION_KIND_LABELS, MAP_LOCATION_KINDS, type MapLocationKind } from '../../../../domains/map/types';
import Map2D from '../../../map/Map2D';
import LocalMap, { localParentOf } from '../../../map/LocalMap';

export default function MapCard({ view, onOpen }: { view: MapViewModel; onOpen?: () => void }) {
  const current = view.current;
  const localParentId = localParentOf(view, current?.location.id);
  const kind = current && (MAP_LOCATION_KINDS as readonly string[]).includes(current.location.kind) ? current.location.kind as MapLocationKind : undefined;
  return (
    <div className="surface-card game-journey__status-card map-card" role="button" tabIndex={0} onClick={onOpen}
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen?.(); } }} aria-label="打开地图">
      <h4><MapIcon size={13} aria-hidden="true" style={{ marginRight: 4, verticalAlign: -2 }} />{localParentId ? (view.locations.find(item => item.location.id === localParentId)?.location.name ?? view.title) : view.title}</h4>
      <div className="map-card__stage">
        {localParentId
          ? <LocalMap view={view} parentId={localParentId} theme={view.theme} compact />
          : <Map2D view={view} compact focusId={current?.location.id} />}
      </div>
      {current && (
        <div className="map-card__place">
          <b>{current.location.name}</b>
          <span>{kind ? LOCATION_KIND_LABELS[kind] : ''}{current.parentName ? ` · ${current.parentName}` : current.region ? ` · ${current.region.name}` : ''}</span>
        </div>
      )}
      <div className="map-card__meta">已知 {view.stats.known}/{view.stats.total} 处 · 到过 {view.stats.visited} 处</div>
    </div>
  );
}
