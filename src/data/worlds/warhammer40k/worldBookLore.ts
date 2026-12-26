import type { WorldBookEntryDef } from '../../worlds-schema';
import { WARHAMMER_40K_LORE_UNIFIED } from './worldbook/loreUnified';
import { WARHAMMER_40K_LORE_RIFT } from './worldbook/loreRift';
import { WARHAMMER_40K_LORE_GALAXY } from './worldbook/loreGalaxy';

/**
 * 战锤40K 银河地理与地标档案（66 条）。
 * 前 30 条精确同名对齐 src/data/worldMaps/warhammer40k.ts（完整银河 18 ＋ 暗黑帝国 12），
 * 另增 36 条著名母星、铸造世界、历史战场与银河禁区。
 * UID 范围：301–366。
 */
export const WARHAMMER_40K_WORLDBOOK_LORE: WorldBookEntryDef[] = [
  ...WARHAMMER_40K_LORE_UNIFIED,
  ...WARHAMMER_40K_LORE_RIFT,
  ...WARHAMMER_40K_LORE_GALAXY,
];
