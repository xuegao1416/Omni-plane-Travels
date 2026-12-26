import type { WorldBookEntryDef } from '../../worlds-schema';
import { WARHAMMER_40K_ITEMS_WEAPONS } from './worldbook/itemsWeapons';
import { WARHAMMER_40K_ITEMS_ARMOR_VEHICLES } from './worldbook/itemsArmorVehicles';
import { WARHAMMER_40K_ITEMS_RELICS_XENOS } from './worldbook/itemsRelicsXenos';

/**
 * 战锤40K 武器、动力甲、载具、泰坦、虚空战舰与神话遗物百科（72 条）。
 * UID 范围：401–472。
 */
export const WARHAMMER_40K_WORLDBOOK_ITEMS: WorldBookEntryDef[] = [
  ...WARHAMMER_40K_ITEMS_WEAPONS,
  ...WARHAMMER_40K_ITEMS_ARMOR_VEHICLES,
  ...WARHAMMER_40K_ITEMS_RELICS_XENOS,
];
