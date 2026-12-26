import { describe,expect,test } from 'bun:test';
import { hasEnabledSystemModule } from './WorldHallView';
import { BUILTIN_WORLD_ORDER,planeCode } from './orrery/worldVisuals';
import type { WorldModule } from '../../data/worlds-schema';
import { WORLDS } from '../../data/worldLoader';

describe('world systems tab visibility', () => {
  test('shows the systems tab for normalized enabled module objects', () => {
    expect(hasEnabledSystemModule({ modules: [{ moduleId: 'stat', name: '属性', enabled: true }] } as unknown as import('../../data/worldLoader').WorldDef)).toBe(true);
  });

  test('does not show the systems tab for an empty module list', () => {
    expect(hasEnabledSystemModule({ modules: [] } as unknown as import('../../data/worldLoader').WorldDef)).toBe(false);
  });
});

describe('built-in world source data', () => {
  test('keeps the canonical display name for desire_metropolis', () => {
    expect(WORLDS.find((world) => world.id === 'desire_metropolis')?.name).toBe('烟火人间');
  });

  test('places warhammer_40k and fanren_xiuxian first and second across built-in ordering and plane codes', () => {
    expect(BUILTIN_WORLD_ORDER.slice(0, 2)).toEqual(['warhammer_40k', 'fanren_xiuxian']);
    expect(WORLDS.slice(0, 2).map((world) => world.id)).toEqual(['warhammer_40k', 'fanren_xiuxian']);
    expect(planeCode(0)).toBe('P-01');
    expect(planeCode(1)).toBe('P-02');
  });

  test('keeps structured system configuration for all eight built-in worlds', () => {
    expect(WORLDS).toHaveLength(8);
    expect(WORLDS.find((world) => world.id === 'fanren_xiuxian')?.directorSource).toEqual({
      definitionId: 'builtin:fanren_xiuxian',
      version: '1.0.0',
      startStageId: 'stage_qixuan',
    });
    expect(WORLDS.find((world) => world.id === 'warhammer_40k')?.directorSource).toEqual({
      definitionId: 'builtin:warhammer_40k',
      version: '1.0.0',
      startStageId: 'stage_m41_twilight',
    });
    for (const world of WORLDS) {
      expect(world.modules?.every((module) => typeof module !== 'string' && module.enabled)).toBe(true);
      expect(world.modules?.some((module) => typeof module !== 'string' && (module.moduleConfig || module.initialState))).toBe(true);
    }
  });
});
