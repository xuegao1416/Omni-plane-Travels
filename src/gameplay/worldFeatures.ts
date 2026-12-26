import type { WorldDef } from '../data/worlds-schema';
import type { GameState } from '../schema/variables';
import { isProfessionModuleEnabled } from './profession/featureGate';
import { synchronizeV3FeatureFlagsForWorld, type CombatRiskMode } from './protocols';

/** 老世界曾用字符串标记模块。显式停用的对象配置不能被同名内置默认值覆盖。 */
export function hasCombatModule(world?: WorldDef): boolean {
  return world?.modules?.some(module => typeof module === 'string'
    ? module === 'combat'
    : module.moduleId === 'combat' && module.enabled) === true;
}

export function isGraphicalCombatEnabled(world: WorldDef | undefined, state: GameState): boolean {
  return hasCombatModule(world) && state.v3?.featureFlags?.combatEnabled === true;
}

/** 旅程创建、读档和回滚都以实际绑定的世界为准，难度沿用旅程的选择。 */
export function synchronizeWorldFeatures(state: GameState, world?: WorldDef, fallbackRiskMode?: CombatRiskMode): GameState {
  return synchronizeV3FeatureFlagsForWorld(state, {
    professionsEnabled: isProfessionModuleEnabled(world),
    combatEnabled: hasCombatModule(world),
    fallbackRiskMode,
  });
}
