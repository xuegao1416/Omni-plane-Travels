/**
 * 地图界面数据：地点状态（所在 / 到过 / 知道 / 未知）、与其他模块的关联（市场、产业、可采集物资、
 * 职业会馆、人物、任务）、路线可见性与赶路预估。界面、编辑器预览与世界档案都只读这里。
 */
import type { GameState } from '../../schema/variables';
import type { WorldDef } from '../../data/worlds-schema';
import { createGameplayHost } from '../../core/registry';
import { selectPlayerKnownNPCs } from '../../engine/playerKnowledge';
import { normalizeEconomyConfig } from '../economy/config';
import { normalizeResourcesConfig } from '../resources/config';
import type { BusinessModuleSchema, SurvivalModuleSchema } from '../../modules/schema';
import { regionAccent, resolveMapTheme } from './config';
import { allLocations, allRoutes, buildGraph, estimateLeg, formatMinutes, routeKnown, shortestPath } from './graph';
import {
  configWithMap, currentLocationOf, legContextFor, mapModuleConfigFor, mapStateOf, regionOf, routeRequirementBlock, type MapModuleConfig,
} from './module';
import {
  hasMapRealms, isRealmUnlocked, projectMapToRealm, realmOfLocation, resolveActiveRealmId,
} from './realms';
import { resolveLocation } from './resolve';
import {
  routeKindLabel,
  type MapEffect, type MapLocation, type MapModuleSchema, type MapRegion, type MapRoute, type MapRuntimeState, type MapTheme,
} from './types';

export type MapLocationStatus = 'current' | 'visited' | 'known' | 'unknown';

export interface MapLocationView {
  location: MapLocation;
  status: MapLocationStatus;
  region?: MapRegion;
  /** 局部小地点的父大地点名。 */
  parentName?: string;
  /** 大地图地点下已知的局部小地点数量。 */
  childCount: number;
  people: Array<{ id: string; name: string; role: string }>;
  quests: string[];
  markets: Array<{ id: string; name: string }>;
  holdings: Array<{ id: string; name: string; owned: boolean }>;
  gather: Array<{ id: string; name: string; bonus?: number }>;
  professions: Array<{ id: string; name: string }>;
  events: number;
  effects: string[];
}

export interface MapRouteView {
  route: MapRoute;
  known: boolean;
  /** 走过这条路（足迹）。 */
  walked: boolean;
}

export interface MapRegionView {
  region: MapRegion;
  accent: string;
  known: boolean;
}

export interface MapViewModel {
  config: MapModuleSchema;
  theme: MapTheme;
  /** atlas：没有存档（编辑器、世界档案）时全图可见。 */
  mode: 'play' | 'atlas';
  title: string;
  current?: MapLocationView;
  /** 当前位置在大舆图上的锚点（若主角身处局部小地点，则指向其父大地点）。 */
  macroCurrent?: MapLocationView;
  locations: MapLocationView[];
  routes: MapRouteView[];
  regions: MapRegionView[];
  /** 最近走过的地点（旧 → 新）。 */
  trail: string[];
  /** 跨界地点 ID → 名称映射（用于轨迹等跨界展示） */
  locationNames?: Record<string, string>;
  /** 整理过的存档进度（旧存档读进来还没有 state.map 时也有值）；atlas 模式为空。 */
  runtime?: MapRuntimeState;
  stats: { known: number; visited: number; total: number };
  links: Pick<MapModuleConfig, 'stats' | 'survival' | 'dice' | 'combat' | 'progression' | 'profession' | 'business'>;
  /** 多界舆图：当前显示界域、全部界域清单、当前地点的跨界传送出口。 */
  activeRealmId?: string;
  realms?: Array<{ id: string; name: string; title: string; unlocked: boolean; current: boolean; locationCount: number }>;
  portalExits?: Array<{ route: MapRoute; toLocation: MapLocation; toRealmName: string; unlocked: boolean }>;
}

export interface TravelLegView {
  from: string;
  to: string;
  toName: string;
  routeName: string;
  kind: MapRoute['kind'];
  minutes: number;
  stamina: number;
  danger: number;
  dc: number;
  checkLabel: string;
  currency: number;
  supplies: Array<{ name: string; amount: number }>;
  blocked?: string;
}

export interface TravelPlanView {
  ok: boolean;
  reason?: string;
  nodes: string[];
  minutes: number;
  minutesLabel: string;
  stamina: number;
  danger: number;
  legs: TravelLegView[];
}

const TARGET_LABELS: Array<[RegExp, string]> = [
  [/^resources\.upkeep\.(.+)$/, '{1}消耗'], [/^resources\.gather\.(.+)$/, '{1}采集'], [/^resources\.gatherCost\.(.+)$/, '采集{1}的体力'],
  [/^economy\.price\.buy$/, '买入价'], [/^economy\.price\.sell$/, '卖出价'], [/^economy\.income$/, '产业收入'],
  [/^dice\.check\.(.+)$/, '{1}检定'], [/^dice\.check$/, '所有检定'], [/^stat\.(.+)$/, '{1}'],
  [/^map\.travel\.time$/, '赶路时间'], [/^map\.travel\.stamina$/, '赶路体力'],
];

export function describeEffect(effect: MapEffect, names: Record<string, string> = {}): string {
  let label = effect.target;
  for (const [pattern, template] of TARGET_LABELS) {
    const match = effect.target.match(pattern);
    if (match) { label = template.replace('{1}', names[match[1] ?? ''] ?? match[1] ?? ''); break; }
  }
  const amount = effect.mode === 'flat'
    ? `${effect.value > 0 ? '+' : ''}${effect.value}`
    : `${effect.value > 0 ? '+' : ''}${Math.round(effect.value * 100)}%`;
  return `${effect.label ? `${effect.label}：` : ''}${label} ${amount}`;
}

function moduleConfigOf<T>(world: WorldDef | undefined, id: string): T | undefined {
  return world?.modules?.find(module => module.moduleId === id && module.enabled)?.moduleConfig as T | undefined;
}

function questText(quest: unknown): string {
  if (!quest || typeof quest !== 'object') return '';
  const record = quest as Record<string, unknown>;
  return ['任务名', '目标', '描述', '来源'].map(key => typeof record[key] === 'string' ? record[key] as string : '').join(' ');
}

export function buildMapViewModel(world: WorldDef | undefined, state?: GameState | null, options: { atlas?: boolean; config?: MapModuleSchema; realmId?: string } = {}): MapViewModel | null {
  const fullConfig = options.config ? configWithMap(options.config, world) : mapModuleConfigFor(world);
  if (!fullConfig) return null;
  const fullMap = fullConfig.map;
  const atlas = options.atlas || !state;
  const preparedState = !atlas && state ? createGameplayHost(world, state).prepare(state) : undefined;
  const runtime: MapRuntimeState | undefined = atlas ? undefined : mapStateOf(preparedState);

  const multiRealm = hasMapRealms(fullMap);
  const activeRealmId = multiRealm ? resolveActiveRealmId(fullMap, preparedState, options.realmId, atlas) : undefined;
  const map = activeRealmId ? projectMapToRealm(fullMap, activeRealmId) : fullMap;
  const config = activeRealmId ? configWithMap(map, world) : fullConfig;

  const allInWorld = allLocations(fullMap, runtime);
  const locations = multiRealm && activeRealmId
    ? allInWorld.filter(location => (location.realmId ?? realmOfLocation(fullMap, location.id, runtime)?.id) === activeRealmId)
    : allLocations(map, runtime);
  const realmLocationIds = new Set(locations.map(loc => loc.id));
  const known = (id: string) => atlas || Boolean(runtime?.discovered.includes(id));
  const visited = new Set(runtime?.visited ?? []);

  const economy = config.business ? normalizeEconomyConfig(moduleConfigOf<BusinessModuleSchema>(world, 'business')) : undefined;
  const marketNames = new Map((economy?.markets ?? []).map(market => [market.id, market.name] as const));
  const holdingNames = new Map((economy?.holdings ?? []).map(holding => [holding.id, holding.name] as const));
  const resources = config.survival ? normalizeResourcesConfig(moduleConfigOf<SurvivalModuleSchema>(world, 'survival')) : undefined;
  const resourceNames = new Map((resources?.resources ?? []).map(resource => [resource.id, resource.name] as const));
  const effectNames: Record<string, string> = { ...Object.fromEntries(resourceNames), ...config.statNames };

  const people = new Map<string, MapLocationView['people']>();
  const quests = new Map<string, string[]>();
  if (state && !atlas) {
    for (const [id, npc] of Object.entries(selectPlayerKnownNPCs(state))) {
      const record = npc as unknown as { 姓名?: string; 个人信息?: { 当前位置?: string }; 社会身份?: { 职业?: string }; 人物分类?: string };
      const where = resolveLocation(record.个人信息?.当前位置, locations);
      if (!where || !record.姓名) continue;
      const list = people.get(where.id) ?? [];
      list.push({ id, name: record.姓名, role: record.社会身份?.职业 ?? '' });
      people.set(where.id, list);
    }
    for (const [key, quest] of Object.entries(state.玩家?.任务系统?.活跃任务 ?? {})) {
      const text = questText(quest);
      const name = (quest as { 任务名?: string }).任务名 || key;
      for (const location of locations) {
        if (location.name.length >= 2 && text.includes(location.name)) {
          const list = quests.get(location.id) ?? [];
          if (!list.includes(name)) list.push(name);
          quests.set(location.id, list);
        }
      }
    }
  }

  const locationById = new Map(locations.map(location => [location.id, location] as const));
  const childCounts = new Map<string, number>();
  for (const location of locations) {
    if (!location.parentId || !known(location.id)) continue;
    childCounts.set(location.parentId, (childCounts.get(location.parentId) ?? 0) + 1);
  }
  const ownedHoldings = new Set(Object.keys(state?.economy?.holdings ?? {}));
  const viewOf = (location: MapLocation): MapLocationView => {
    const parent = location.parentId ? locationById.get(location.parentId) : undefined;
    const region = regionOf(map, location) ?? (parent ? regionOf(map, parent) : undefined);
    const status: MapLocationStatus = runtime?.current === location.id ? 'current'
      : visited.has(location.id) ? 'visited' : known(location.id) ? 'known' : 'unknown';
    const links = location.links ?? {};
    // 经营模块里写了地点关键词的市场，在地名命中时也算此地的市场。
    const keywordMarkets = (economy?.markets ?? []).filter(market => market.locations.some(keyword => keyword && location.name.includes(keyword))).map(market => market.id);
    return {
      location, status, ...(region ? { region } : {}),
      ...(parent ? { parentName: parent.name } : {}),
      childCount: childCounts.get(location.id) ?? 0,
      people: people.get(location.id) ?? [],
      quests: quests.get(location.id) ?? [],
      markets: [...new Set([...(links.markets ?? []), ...keywordMarkets])].filter(id => !economy || marketNames.has(id)).map(id => ({ id, name: marketNames.get(id) ?? id })),
      holdings: (links.holdings ?? []).filter(id => !economy || holdingNames.has(id)).map(id => ({ id, name: holdingNames.get(id) ?? id, owned: ownedHoldings.has(id) })),
      gather: (links.gather ?? []).filter(item => !resources || resourceNames.has(item.id)).map(item => ({ id: item.id, name: resourceNames.get(item.id) ?? item.id, ...(item.bonus ? { bonus: item.bonus } : {}) })),
      professions: (links.professions ?? []).map(id => ({ id, name: config.professionNames[id] ?? id })),
      events: links.events?.length ?? 0,
      effects: [...(region?.effects ?? []), ...(location.effects ?? [])].map(effect => describeEffect(effect, effectNames)),
    };
  };
  const views = locations.map(viewOf);
  const walked = new Set<string>();
  const trail = (runtime?.trail ?? []).map(entry => entry.to);
  for (const entry of runtime?.trail ?? []) if (entry.from) walked.add([entry.from, entry.to].sort().join('|'));
  const routes = allRoutes(map, runtime)
    .filter(route => !multiRealm || (realmLocationIds.has(route.from) && realmLocationIds.has(route.to)))
    .map(route => ({
      route,
      known: atlas || (routeKnown(route, runtime) && known(route.from) && known(route.to)),
      walked: walked.has([route.from, route.to].sort().join('|')),
    }));
  const regions = map.regions.map((region, index) => ({
    region,
    accent: regionAccent(region, index, config.theme),
    known: atlas || views.some(view => view.status !== 'unknown' && view.region?.id === region.id),
  }));
  const current = views.find(view => view.status === 'current');
  const macroCurrent = current?.location.parentId
    ? views.find(view => view.location.id === current.location.parentId) ?? current
    : current;
  const realms = multiRealm
    ? fullMap.realms!.map((realm, index) => ({
        id: realm.id,
        name: realm.name,
        title: realm.title || realm.name,
        unlocked: atlas || isRealmUnlocked(realm, index, preparedState, fullMap),
        current: Boolean(runtime?.current && realmOfLocation(fullMap, runtime.current, runtime)?.id === realm.id),
        locationCount: realm.locations.length,
      }))
    : undefined;
  const portalExits = multiRealm && !atlas && runtime?.current && (fullMap.realmPortals?.length ?? 0) > 0
    ? fullMap.realmPortals!.flatMap(route => {
        const toId = route.from === runtime.current ? route.to : (!route.oneWay && route.to === runtime.current ? route.from : undefined);
        if (!toId) return [];
        const toLocation = allInWorld.find(loc => loc.id === toId);
        const toRealm = realmOfLocation(fullMap, toId, runtime);
        if (!toLocation || !toRealm || toRealm.id === activeRealmId) return [];
        const tier = Math.trunc(Number(preparedState?.玩家?.当前段位索引) || 0);
        const unlocked = route.requires?.minTier === undefined || tier >= route.requires.minTier;
        return [{ route, toLocation, toRealmName: toRealm.name, unlocked }];
      })
    : undefined;
  return {
    config: map,
    theme: config.theme,
    mode: atlas ? 'atlas' : 'play',
    title: map.title || world?.name || '世界舆图',
    ...(current ? { current } : {}),
    ...(macroCurrent ? { macroCurrent } : {}),
    locations: views,
    routes,
    regions,
    trail,
    locationNames: Object.fromEntries(allInWorld.map(loc => [loc.id, loc.name])),
    ...(runtime ? { runtime } : {}),
    stats: {
      known: views.filter(view => view.status !== 'unknown').length,
      visited: views.filter(view => visited.has(view.location.id)).length,
      total: views.length,
    },
    links: {
      stats: config.stats, survival: config.survival, dice: config.dice, combat: config.combat,
      progression: config.progression, profession: config.profession, business: config.business,
    },
    ...(activeRealmId ? { activeRealmId } : {}),
    ...(realms ? { realms } : {}),
    ...(portalExits?.length ? { portalExits } : {}),
  };
}

/** 从当前位置到目标的赶路预估（与 map.travel 的结算口径一致，随机结果除外）。 */
export function planMapTravel(world: WorldDef | undefined, state: GameState, targetId: string): TravelPlanView {
  const empty: TravelPlanView = { ok: false, nodes: [], minutes: 0, minutesLabel: '', stamina: 0, danger: 0, legs: [] };
  const config = mapModuleConfigFor(world);
  if (!config) return { ...empty, reason: '这个世界没有地图' };
  const host = createGameplayHost(world, state);
  const prepared = host.prepare(state);
  const runtime = mapStateOf(prepared);
  const here = currentLocationOf(config.map, runtime);
  if (!runtime || !here) return { ...empty, reason: '还不知道你在哪' };
  if (here.id === targetId) return { ...empty, reason: '你就在这里' };
  if (!runtime.discovered.includes(targetId)) return { ...empty, reason: '还不知道这个地方在哪' };
  const graph = buildGraph(config.map, runtime, { knownOnly: true });
  const modifiers = host.modifierQuery(prepared);
  const context = legContextFor(config, (key, base) => modifiers.apply(key, base));
  const path = shortestPath(graph, here.id, targetId, context);
  if (!path) return { ...empty, reason: '没有已知的路通往这里' };
  const read = (fact: string) => host.facts.read(prepared, fact);
  const legs = path.legs.map(planned => {
    const leg = estimateLeg(graph, planned.route, planned.from, context);
    const blocked = routeRequirementBlock(prepared, config, leg.route, read);
    return {
      from: leg.from, to: leg.to, toName: graph.locations.get(leg.to)?.name ?? leg.to,
      routeName: leg.route.name || routeKindLabel(leg.route.kind, config.theme), kind: leg.route.kind,
      minutes: leg.minutes, stamina: leg.stamina, danger: leg.danger, dc: leg.dc,
      checkLabel: config.statNames[leg.checkStat] ?? leg.checkStat,
      currency: leg.currency,
      supplies: config.survival ? Object.entries(leg.resources).map(([id, amount]) => ({ name: config.resourceNames[id] ?? id, amount: Math.max(0.5, Math.round(amount * 2) / 2) })) : [],
      ...(blocked ? { blocked } : {}),
    };
  });
  const stamina = Number(read('player.stamina') ?? 0);
  const firstBlock = legs[0]?.blocked;
  const tooTired = config.stats && legs[0] && legs[0].stamina > stamina ? `${config.staminaName}不足（需要 ${legs[0].stamina}，现有 ${Math.floor(stamina)}）` : undefined;
  return {
    ok: !firstBlock && !tooTired,
    ...(firstBlock || tooTired ? { reason: firstBlock ?? tooTired } : {}),
    nodes: path.nodes,
    minutes: path.minutes,
    minutesLabel: formatMinutes(path.minutes),
    stamina: path.stamina,
    danger: path.danger,
    legs,
  };
}

export { formatMinutes, resolveMapTheme };
