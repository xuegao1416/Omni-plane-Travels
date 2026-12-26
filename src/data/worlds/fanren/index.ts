import type { WorldDef } from '../../worlds-schema';
import { FANREN_MODULES } from './modules';
import { FANREN_EVENT_PACKS } from './events';
import { FANREN_WORLDBOOK_CORE } from './worldBookCore';
import { FANREN_WORLDBOOK_FACTIONS } from './worldBookFactions';
import { FANREN_WORLDBOOK_NPCS } from './worldBookNpcs';
import { FANREN_WORLDBOOK_LORE } from './worldBookLore';
import { FANREN_WORLDBOOK_ITEMS } from './worldBookItems';

export const FANREN_XIUXIAN_WORLD: WorldDef = {
  id: 'fanren_xiuxian',
  narrativeFlags: {
    掌握神秘绿瓶: '已取得神秘绿瓶，具体用途以已发现的线索为准',
    知晓古传送阵线索: '已知晓古传送阵线索',
    虚天鼎机缘: '曾在虚天鼎争夺中截取乾蓝冰焰',
    参悟空间裂缝波动: '曾参悟空间裂缝波动',
    获北极元光线索: '已获得北极元光线索',
    与冰凤结盟: '已与冰凤结盟',
    已飞升灵界: '已飞升灵界',
    玄天斩灵剑机缘: '曾采获玄天果实',
  },
  name: '凡人修仙传',
  description: '凡人流仙侠正统长卷：双界独立古卷舆图（人界24地标＋灵界14地标，飞升动态切换）、12条修仙道途与120项天赋、166条原著百科词条与24节点主线导演剧本。',
  icon: 'Mountain',
  coverColor: '#2d7a64',
  tags: ['凡人修仙传', '修仙', '双界全图', '原著还原'],
  difficulty: 'hard',
  author: 'Omni-plane Builtin',
  version: '1.0.0',
  directorSource: {
    definitionId: 'builtin:fanren_xiuxian',
    version: '1.0.0',
    startStageId: 'stage_qixuan',
  },
  modules: FANREN_MODULES,
  eventPacks: FANREN_EVENT_PACKS,
  worldBookEntries: [
    ...FANREN_WORLDBOOK_CORE,
    ...FANREN_WORLDBOOK_FACTIONS,
    ...FANREN_WORLDBOOK_NPCS,
    ...FANREN_WORLDBOOK_LORE,
    ...FANREN_WORLDBOOK_ITEMS,
  ],
};
