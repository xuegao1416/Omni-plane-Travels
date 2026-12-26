import type { WorldDef, WorldTimelineDef } from '../data/worlds-schema';
import type { GameState } from '../schema/variables';
import { allRealmLocations, findRealmById } from '../domains/map/realms';
import type { MapModuleSchema, MapRuntimeState } from '../domains/map/types';
import {
  formatWorldClock,
  getTimeSystemFromWorld,
  normalizeTimeSystemConfig,
  type WorldClockConfig,
} from './worldClock';

export function getWorldTimelines(world?: WorldDef | null): WorldTimelineDef[] {
  return Array.isArray(world?.timelines) ? world!.timelines!.filter(Boolean) : [];
}

export function resolveWorldTimeline(
  world?: WorldDef | null,
  timelineId?: string,
): WorldTimelineDef | undefined {
  const timelines = getWorldTimelines(world);
  if (!timelines.length) return undefined;
  if (timelineId) {
    const matched = timelines.find(item => item.id === timelineId);
    if (matched) return matched;
  }
  return timelines.find(item => item.recommended) ?? timelines[0];
}

/** Era code and the rest of an era label: "M41 · 999年" → ["M41", "999年"]. */
export function splitEraLabel(label: string): [string, string] {
  const [code, ...rest] = label.split('·').map(part => part.trim());
  return [code || label, rest.join(' · ')];
}

export function applyTimelineToWorldClockConfig(
  base: WorldClockConfig,
  timeline?: WorldTimelineDef,
): WorldClockConfig {
  if (!timeline?.clockOverride) return base;
  const override = timeline.clockOverride;
  return normalizeTimeSystemConfig({
    ...base,
    ...override,
    start: override.start ? { ...base.start, ...override.start } : base.start,
    months: override.months ?? base.months,
    weekdays: override.weekdays ?? base.weekdays,
    timeOfDayLabels: override.timeOfDayLabels ?? base.timeOfDayLabels,
    eras: override.eras ?? base.eras,
  });
}

export function applyTimelineToGameState(
  state: GameState,
  world: WorldDef | undefined,
  timeline: WorldTimelineDef | undefined,
): WorldClockConfig | undefined {
  if (!timeline) return undefined;

  state.世界 = state.世界 ?? {
    时间系统: { 当前时间: '', 当前天气: '' },
    空间定位: { 当前位置: '' },
  };
  state.世界.当前时间线 = {
    id: timeline.id,
    name: timeline.name,
    eraLabel: timeline.eraLabel,
    summary: timeline.subtitle,
    ...(timeline.aiContext ? { aiContext: timeline.aiContext } : {}),
  };

  // Apply timeline clock epoch cleanly
  const clockConfig = applyTimelineToWorldClockConfig(getTimeSystemFromWorld(world), timeline);
  const startClock = { schemaVersion: 2 as const, elapsedMinutes: 0 };
  state.世界.时间系统 = {
    ...(state.世界.时间系统 ?? { 当前时间: '', 当前天气: '' }),
    时钟: startClock,
    当前时间: formatWorldClock(startClock, clockConfig),
    ...(timeline.initialWeather ? { 当前天气: timeline.initialWeather } : {}),
  };

  // Apply initial flags
  if (timeline.initialFlags && Object.keys(timeline.initialFlags).length > 0) {
    state.flags = { ...(state.flags ?? {}), ...timeline.initialFlags };
  }

  // Merge initial world state axes without wiping existing axes
  if (timeline.worldState && Object.keys(timeline.worldState).length > 0) {
    const nextAxes: Record<string, Record<string, string>> = {};
    for (const [axis, fields] of Object.entries(state.世界.状态轴 ?? {})) {
      nextAxes[axis] = { ...fields };
    }
    for (const [axis, fields] of Object.entries(timeline.worldState)) {
      nextAxes[axis] = { ...(nextAxes[axis] ?? {}), ...fields };
    }
    state.世界.状态轴 = nextAxes;
  }

  // Unlock target map realm & place initial location
  if (world && (timeline.mapRealmId || timeline.startLocationId)) {
    const mapCfg = world.modules?.find(m => m.moduleId === 'map' && m.enabled)?.moduleConfig as MapModuleSchema | undefined;
    if (mapCfg) {
      const targetRealm = timeline.mapRealmId ? findRealmById(mapCfg, timeline.mapRealmId) : undefined;
      const unlockFlag = targetRealm?.unlock?.flags?.[0];
      if (unlockFlag) {
        state.flags = { ...(state.flags ?? {}), [unlockFlag]: true };
      }
      const allLocs = allRealmLocations(mapCfg);
      const startLoc = (timeline.startLocationId ? allLocs.find(loc => loc.id === timeline.startLocationId) : undefined)
        ?? (targetRealm?.startLocationId ? targetRealm.locations.find(loc => loc.id === targetRealm.startLocationId) : undefined)
        ?? targetRealm?.locations[0];
      if (startLoc) {
        state.世界.空间定位 = { ...(state.世界.空间定位 ?? { 当前位置: '' }), 当前位置: startLoc.name };
        const holder = state as GameState & { map?: MapRuntimeState };
        holder.map = {
          version: 1,
          current: startLoc.id,
          discovered: [startLoc.id],
          visited: [startLoc.id],
          routes: [],
          extraLocations: [],
          extraRoutes: [],
          trail: [{ to: startLoc.id, turn: 0, minutes: 0, via: 'start' }],
          fired: [],
        };
      }
    }
  }

  return clockConfig;
}

export function formatTimelineForPrompt(timeline?: WorldTimelineDef): string {
  if (!timeline) return '';
  const lines = [
    `【选定时间线 / 纪元】${timeline.name}（${timeline.eraLabel}）`,
    `【纪元概述】${timeline.subtitle}`,
  ];
  if (timeline.aiContext?.trim()) {
    lines.push(`【时代铁律】${timeline.aiContext.trim()}`);
  }
  return lines.join('\n');
}
