import type { WorldDef } from '../../worlds-schema';
import { WARHAMMER_40K_MODULES } from './modules';
import { WARHAMMER_40K_EVENT_PACKS } from './events';
import { WARHAMMER_40K_WORLDBOOK_CORE } from './worldBookCore';
import { WARHAMMER_40K_WORLDBOOK_FACTIONS } from './worldBookFactions';
import { WARHAMMER_40K_WORLDBOOK_NPCS } from './worldBookNpcs';
import { WARHAMMER_40K_WORLDBOOK_LORE } from './worldBookLore';
import { WARHAMMER_40K_WORLDBOOK_ITEMS } from './worldBookItems';

export const WARHAMMER_40K_WORLD: WorldDef = {
  id: 'warhammer_40k',
  narrativeFlags: { 大裂隙已开启: '大裂隙已开启' },
  name: '战锤40K',
  description: '黑暗科幻哥特史诗：四纪元可选时间线（M30大远征 / M31荷鲁斯之乱 / M41黄昏 / M42暗黑帝国）、双幅银河星图（18+12星系）、12大道途100项金字塔天赋与361条原著百科。',
  icon: 'Shield',
  coverColor: '#b83227',
  tags: ['战锤40K', '科幻哥特', '多时间线', '双银河星图'],
  difficulty: 'hard',
  author: 'Omni-plane Builtin',
  version: '1.0.0',
  directorSource: {
    definitionId: 'builtin:warhammer_40k',
    version: '1.0.0',
    startStageId: 'stage_m41_twilight',
  },
  timelines: [
    {
      id: 'm30_great_crusade',
      name: '大远征末期',
      eraLabel: 'M30 · 998年',
      subtitle: '帝皇与十八原体横扫银河，帝国真理高照，叛乱阴影尚潜于暗处。',
      description: '这是人类自长夜纪元崛起后最辉煌的年代。星际战士尚以完整军团编制远征星海，机械神教刚与泰拉结盟，而荷鲁斯刚被任命为战帅——命运的裂痕才刚刚在暗处滋生。',
      highlights: ['完整军团编制', '帝皇尚行于世', '荷鲁斯刚任战帅'],
      accentColor: '#d4a84f',
      clockOverride: {
        eraName: 'M30',
        start: { year: 998, month: 1, day: 1, hour: 8, minute: 0 },
      },
      initialWeather: '轨道金光晴明',
      mapRealmId: 'galaxy_unified',
      startLocationId: 'terra_holy',
      worldState: {
        '帝国局势': { 当前阶段: '黄金远征' },
        '亚空间局势': { 当前阶段: '相对平静' },
        '异形威胁': { 当前阶段: '边境零星' },
      },
      directorStageId: 'stage_great_crusade',
      aiContext: '当前处于 M30 大远征末期：帝皇尚未坐上黄金王座，国教尚未形成，帝国推行世俗理性的「帝国真理」。荷鲁斯之乱尚未爆发，十八支军团仍以完整规模征战。',
    },
    {
      id: 'm31_horus_heresy',
      name: '荷鲁斯之乱',
      eraLabel: 'M31 · 005年',
      subtitle: '伊斯塔万的背叛撕裂了兄弟情谊，九支叛乱军团兵锋直指神圣泰拉。',
      description: '曾经最伟大的战帅堕入混沌低语，伊斯塔万三号与五号的鲜血染红星海。忠诚派与叛乱军团在燃烧的银河中展开史无前例的骨肉相残，帝国的未来危在旦夕。',
      highlights: ['伊斯塔万登录场屠杀', '原体对决爆发', '泰拉围城前夕'],
      accentColor: '#c0392b',
      clockOverride: {
        eraName: 'M31',
        start: { year: 5, month: 6, day: 12, hour: 18, minute: 0 },
      },
      initialWeather: '亚空间灰烬风暴',
      mapRealmId: 'galaxy_unified',
      startLocationId: 'isstvan_system',
      worldState: {
        '帝国局势': { 当前阶段: '军团内战' },
        '亚空间局势': { 当前阶段: '叛乱狂潮' },
        '异形威胁': { 当前阶段: '边境零星' },
      },
      directorStageId: 'stage_horus_heresy',
      aiContext: '当前处于 M31 荷鲁斯之乱全面爆发期：伊斯塔万惨案刚刚发生，帝国军团一分为二陷入全面内战。国教尚未成形，混沌力量初次大举现身现实宇宙。',
    },
    {
      id: 'm41_twilight',
      name: '第四十一千年黄昏',
      eraLabel: 'M41 · 999年',
      subtitle: '第十三次黑色远征兵临卡迪亚之门，人类帝国在四面围城中迎来黄昏。',
      description: '万年之后，帝皇长眠黄金王座，国教与审判庭主宰帝国秩序。阿巴顿率黑色军团叩击卡迪亚，绿皮、虫巢与太空死灵四方蠢动——大裂隙前的最后时刻，亦是无数英雄燃尽光辉的舞台。',
      highlights: ['经典 40K 氛围', '卡迪亚保卫战前夜', '大裂隙尚未降临'],
      accentColor: '#b83227',
      recommended: true,
      clockOverride: {
        eraName: 'M41',
        start: { year: 999, month: 1, day: 1, hour: 8, minute: 0 },
      },
      initialWeather: '星域战云压境',
      mapRealmId: 'galaxy_unified',
      startLocationId: 'cadia_gate',
      worldState: {
        '帝国局势': { 当前阶段: '守望黄昏' },
        '亚空间局势': { 当前阶段: '风暴酝酿' },
        '异形威胁': { 当前阶段: '四面围城' },
      },
      directorStageId: 'stage_m41_twilight',
      aiContext: '当前处于 M41.999 第四十一千年黄昏：卡迪亚尚未陨落，大裂隙尚未撕裂银河；阿巴顿的第十三次黑色远征已抵近恐惧之眼出口，帝国正处于极度紧绷的经典战锤40K氛围中。',
    },
    {
      id: 'm42_dark_imperium',
      name: '暗黑帝国·大裂隙',
      eraLabel: 'M42 · 012年',
      subtitle: '大裂隙把银河一分为二，摄政王基里曼复苏率不屈远征力挽狂澜。',
      description: '卡迪亚已成废墟，猩红大裂隙阻断了半数星域的星炬光芒。南方圣域依托原铸战士发起不屈远征，北方暗面在战团长丹特率领下于绝望长夜中死守人类火种。',
      highlights: ['直接开启暗黑帝国星图', '原铸战士与基里曼', '纳克蒙德走廊绞杀'],
      accentColor: '#8e44ad',
      clockOverride: {
        eraName: 'M42',
        start: { year: 12, month: 3, day: 1, hour: 12, minute: 0 },
      },
      initialWeather: '猩红裂隙极光',
      mapRealmId: 'galaxy_rift',
      startLocationId: 'macragge_indomitus',
      initialFlags: { '大裂隙已开启': true },
      worldState: {
        '帝国局势': { 当前阶段: '不屈远征' },
        '亚空间局势': { 当前阶段: '大裂隙撕裂' },
        '异形威胁': { 当前阶段: '虫潮阴影' },
      },
      directorStageId: 'stage_indomitus',
      aiContext: '当前处于 M42 暗黑帝国纪元：卡迪亚已经陨落，猩红大裂隙将银河撕裂为「帝国圣域」与「帝国暗面」。罗保特·基里曼已复苏担任帝国摄政王并推行原铸星际战士与不屈远征；地图已切换为「暗黑帝国」星图。',
    },
  ],
  modules: WARHAMMER_40K_MODULES,
  eventPacks: WARHAMMER_40K_EVENT_PACKS,
  worldBookEntries: [
    ...WARHAMMER_40K_WORLDBOOK_CORE,
    ...WARHAMMER_40K_WORLDBOOK_FACTIONS,
    ...WARHAMMER_40K_WORLDBOOK_NPCS,
    ...WARHAMMER_40K_WORLDBOOK_LORE,
    ...WARHAMMER_40K_WORLDBOOK_ITEMS,
  ],
};
