import type { WorldBookEntryDef } from '../../worlds-schema';
import { WARHAMMER_40K_NPCS_PRIMARCHS } from './worldbook/npcsPrimarchs';
import { WARHAMMER_40K_NPCS_IMPERIUM } from './worldbook/npcsImperium';
import { WARHAMMER_40K_NPCS_CHAOS } from './worldbook/npcsChaos';
import { WARHAMMER_40K_NPCS_XENOS } from './worldbook/npcsXenos';

/**
 * 战锤40K 核心人物档案（80 条，完整覆盖帝皇、全部 18 原体、帝国传奇、混沌战帅/大恶魔与异形霸主）。
 * UID 范围：201–280。
 */
export const WARHAMMER_40K_WORLDBOOK_NPCS: WorldBookEntryDef[] = [
  ...WARHAMMER_40K_NPCS_PRIMARCHS,
  ...WARHAMMER_40K_NPCS_IMPERIUM,
  ...WARHAMMER_40K_NPCS_CHAOS,
  ...WARHAMMER_40K_NPCS_XENOS,
];
