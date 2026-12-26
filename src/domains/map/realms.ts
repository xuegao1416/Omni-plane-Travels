/**
 * 多界舆图纯函数：聚合跨界地点/地区/路线、判定界域解锁态、解析当前展示界域、投影单界全幅地图。
 * 单图世界（无 realms 或仅 1 个 realm）全部退化为原字段，零行为变化。
 */
import type { GameState } from '../../schema/variables';
import type {
  MapLocation, MapModuleSchema, MapRealmSchema, MapRegion, MapRoute, MapRuntimeState,
} from './types';

export function hasMapRealms(config: Pick<MapModuleSchema, 'realms'> | undefined): boolean {
  return Array.isArray(config?.realms) && config.realms.length > 1;
}

export function allRealmRegions(config: MapModuleSchema): MapRegion[] {
  if (!hasMapRealms(config)) return config.regions;
  const out: MapRegion[] = [];
  const seen = new Set<string>();
  for (const realm of config.realms!) {
    for (const region of realm.regions) {
      if (seen.has(region.id)) continue;
      seen.add(region.id);
      out.push(region);
    }
  }
  return out;
}

export function allRealmLocations(config: MapModuleSchema): MapLocation[] {
  if (!hasMapRealms(config)) return config.locations;
  const out: MapLocation[] = [];
  const seen = new Set<string>();
  for (const realm of config.realms!) {
    for (const location of realm.locations) {
      if (seen.has(location.id)) continue;
      seen.add(location.id);
      out.push(location.realmId === realm.id ? location : { ...location, realmId: realm.id });
    }
  }
  return out;
}

export function allRealmRoutes(config: MapModuleSchema): MapRoute[] {
  if (!hasMapRealms(config)) return config.routes;
  const out: MapRoute[] = [];
  const seen = new Set<string>();
  for (const realm of config.realms!) {
    for (const route of realm.routes) {
      if (seen.has(route.id)) continue;
      seen.add(route.id);
      out.push(route);
    }
  }
  for (const portal of config.realmPortals ?? []) {
    if (seen.has(portal.id)) continue;
    seen.add(portal.id);
    out.push(portal);
  }
  return out;
}

export function findRealmById(config: MapModuleSchema, realmId: string | undefined): MapRealmSchema | undefined {
  if (!realmId || !config.realms?.length) return undefined;
  return config.realms.find(realm => realm.id === realmId);
}

export function realmOfLocation(
  config: MapModuleSchema,
  locationId: string | undefined,
  runtime?: Pick<MapRuntimeState, 'extraLocations'>,
): MapRealmSchema | undefined {
  if (!locationId || !hasMapRealms(config)) return undefined;
  for (const realm of config.realms!) {
    if (realm.locations.some(loc => loc.id === locationId)) return realm;
  }
  const extra = runtime?.extraLocations ?? [];
  const hit = extra.find(loc => loc.id === locationId);
  if (hit?.realmId) return findRealmById(config, hit.realmId);
  if (hit?.parentId) return realmOfLocation(config, hit.parentId, runtime);
  return undefined;
}

function runtimeOf(state: GameState | null | undefined): MapRuntimeState | undefined {
  const raw = (state as { map?: MapRuntimeState } | null | undefined)?.map;
  return raw && typeof raw === 'object' ? raw : undefined;
}

export function isRealmUnlocked(
  realm: MapRealmSchema,
  index: number,
  state: GameState | null | undefined,
  config: MapModuleSchema,
): boolean {
  if (index === 0 || !realm.unlock) return true;
  if (!state) return false;
  const runtime = runtimeOf(state);
  if (runtime) {
    if (runtime.current && realmOfLocation(config, runtime.current, runtime)?.id === realm.id) return true;
    if (runtime.visited?.some(id => realmOfLocation(config, id, runtime)?.id === realm.id)) return true;
  }
  const { minTier, flags } = realm.unlock;
  if (minTier !== undefined) {
    const tier = Math.trunc(Number(state.玩家?.当前段位索引) || 0);
    if (tier >= minTier) return true;
  }
  if (flags?.length) {
    const stateFlags = state.flags as Record<string, unknown> | undefined;
    if (stateFlags && flags.some(flag => Boolean(stateFlags[flag]))) return true;
  }
  return false;
}

export function highestUnlockedRealm(
  config: MapModuleSchema,
  state: GameState | null | undefined,
): MapRealmSchema | undefined {
  if (!hasMapRealms(config)) return undefined;
  const realms = config.realms!;
  for (let index = realms.length - 1; index >= 0; index -= 1) {
    if (isRealmUnlocked(realms[index]!, index, state, config)) return realms[index];
  }
  return realms[0];
}

export function resolveActiveRealmId(
  config: MapModuleSchema,
  state: GameState | null | undefined,
  preferredRealmId?: string,
  atlas?: boolean,
): string | undefined {
  if (!hasMapRealms(config)) return undefined;
  const realms = config.realms!;
  if (preferredRealmId) {
    const index = realms.findIndex(item => item.id === preferredRealmId);
    if (index >= 0 && (atlas || isRealmUnlocked(realms[index]!, index, state, config))) {
      return realms[index]!.id;
    }
  }
  const runtime = runtimeOf(state);
  if (!atlas && runtime?.current) {
    const hereRealm = realmOfLocation(config, runtime.current, runtime);
    if (hereRealm) return hereRealm.id;
  }
  if (!atlas) {
    const unlocked = highestUnlockedRealm(config, state);
    if (unlocked) return unlocked.id;
  }
  return realms[0]!.id;
}

/** 把多界地图投影为指定界域的独立全幅 MapModuleSchema（保留 realms 与 realmPortals 供 UI 与寻路使用）。 */
export function projectMapToRealm(config: MapModuleSchema, realmId: string): MapModuleSchema {
  const realm = findRealmById(config, realmId);
  if (!realm) return config;
  return {
    ...config,
    title: realm.title || `${config.title || ''}·${realm.name}`.replace(/^·/, ''),
    theme: realm.theme ?? config.theme,
    landform: realm.landform ?? config.landform,
    scale: realm.scale ?? config.scale,
    seed: realm.seed,
    width: realm.width ?? config.width,
    height: realm.height ?? config.height,
    metersPerUnit: realm.metersPerUnit ?? config.metersPerUnit,
    startLocationId: realm.startLocationId ?? realm.locations[0]?.id ?? config.startLocationId,
    regions: realm.regions,
    locations: realm.locations.map(loc => (loc.realmId === realm.id ? loc : { ...loc, realmId: realm.id })),
    routes: realm.routes,
    features: realm.features,
  };
}
