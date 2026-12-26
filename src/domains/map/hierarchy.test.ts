import { describe, expect, test } from 'bun:test';
import { macroParentOf, placeNear } from './graph';
import { shouldPlaceLocally } from './module';
import { createTerrainField } from './terrain';
import type { MapLocation, MapModuleSchema } from './types';
import { WORLDS, compactBuiltinCopy } from '../../data/worldLoader';
import { portableAssetData } from '../../workshop/localAssets';

const COAST_MAP: MapModuleSchema = {
  version: 1,
  theme: 'ancient',
  scale: 'world',
  landform: 'coast',
  width: 1000,
  height: 700,
  seed: 42,
  regions: [
    { id: 'central', name: '中原', terrain: 'plains', x: 380, y: 340, radius: 260 },
    { id: 'east_sea', name: '东海', terrain: 'sea', x: 860, y: 420, radius: 260 },
  ],
  locations: [
    { id: 'caizhou', name: '蔡州城', kind: 'city', x: 560, y: 410, regionId: 'central', known: true },
  ],
  routes: [],
};

describe('two-tier map & terrain-aware placement', () => {
  test('placeNear keeps land locations out of sea even when direction points into water', () => {
    const field = createTerrainField(COAST_MAP);
    const anchor = COAST_MAP.locations[0]!;
    const pos = placeNear(COAST_MAP, COAST_MAP.locations, anchor, {
      direction: '东',
      distance: '远',
      seed: 123,
      kind: 'town',
    });
    const sample = field.sample(pos.x, pos.y);
    expect(sample.h).toBeGreaterThanOrEqual(0);
    expect(sample.biome).not.toBe('sea');
    expect(sample.biome).not.toBe('lake');
  });

  test('shouldPlaceLocally routes micro/local places into local map and keeps macro cities on world map', () => {
    const caizhou = COAST_MAP.locations[0]!;
    expect(shouldPlaceLocally(COAST_MAP, {
      hasExplicitParent: false,
      anchor: caizhou,
      macroAnchor: caizhou,
      name: '柳家渡',
      kind: 'port',
      distanceText: '十里许',
    })).toBe(true);

    expect(shouldPlaceLocally(COAST_MAP, {
      hasExplicitParent: false,
      anchor: caizhou,
      macroAnchor: caizhou,
      name: '村尾铁匠铺',
      kind: 'village',
      distanceText: '',
    })).toBe(true);

    expect(shouldPlaceLocally(COAST_MAP, {
      scope: 'world',
      hasExplicitParent: false,
      anchor: caizhou,
      macroAnchor: caizhou,
      name: '扬州城',
      kind: 'city',
      distanceText: '远',
    })).toBe(false);

    expect(shouldPlaceLocally(COAST_MAP, {
      hasExplicitParent: false,
      anchor: caizhou,
      macroAnchor: caizhou,
      name: '襄阳城',
      kind: 'city',
      distanceText: '远',
    })).toBe(false);
  });

  test('macroParentOf walks parentId chain safely to top-level macro anchor', () => {
    const locations: MapLocation[] = [
      { id: 'caizhou', name: '蔡州城', kind: 'city', x: 560, y: 410 },
      { id: 'story_1', name: '柳家渡', kind: 'port', x: 560, y: 410, parentId: 'caizhou' },
      { id: 'story_2', name: '渡口乌篷船', kind: 'landmark', x: 560, y: 410, parentId: 'story_1' },
    ];
    expect(macroParentOf(locations[2], locations)?.id).toBe('caizhou');
    expect(macroParentOf(locations[0], locations)?.id).toBe('caizhou');
  });

  test('workshop portableAssetData preserves map config for compacted builtin world copies', async () => {
    const builtinWithMap = WORLDS.find(world => world.modules?.some(m => m.moduleId === 'map' && m.moduleConfig));
    expect(builtinWithMap).toBeDefined();
    const compacted = compactBuiltinCopy(builtinWithMap!);
    const compactedMap = compacted.modules?.find(m => m.moduleId === 'map');
    expect(compactedMap?.moduleConfig).toBeUndefined();

    const exported = await portableAssetData('world_package', compacted) as typeof builtinWithMap;
    const exportedMap = exported?.modules?.find(m => m.moduleId === 'map');
    expect(exportedMap?.moduleConfig).toBeDefined();
  });
});
