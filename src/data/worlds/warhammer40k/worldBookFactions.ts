import type { WorldBookEntryDef } from '../../worlds-schema';
import { WARHAMMER_40K_FACTIONS_IMPERIUM } from './worldbook/factionsImperium';
import { WARHAMMER_40K_FACTIONS_ASTARTES } from './worldbook/factionsAstartes';
import { WARHAMMER_40K_FACTIONS_CHAOS } from './worldbook/factionsChaos';
import { WARHAMMER_40K_FACTIONS_XENOS } from './worldbook/factionsXenos';

/**
 * 战锤40K 核心势力档案（64 条，完整覆盖帝国中枢、忠诚九军团/名团、混沌九叛军、诸大异形帝国）。
 * UID 范围：101–164。
 */
export const WARHAMMER_40K_WORLDBOOK_FACTIONS: WorldBookEntryDef[] = [
  ...WARHAMMER_40K_FACTIONS_IMPERIUM,
  ...WARHAMMER_40K_FACTIONS_ASTARTES,
  ...WARHAMMER_40K_FACTIONS_CHAOS,
  ...WARHAMMER_40K_FACTIONS_XENOS,
];
