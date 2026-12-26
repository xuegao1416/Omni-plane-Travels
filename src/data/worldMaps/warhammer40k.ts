/**
 * 战锤40K · 双重银河星图（scifi / space）。
 * - 完整银河（galaxy_unified · M30–M41 帝国星图）：6 大星域、18 处核心星系。
 * - 暗黑帝国（galaxy_rift · M42 大裂隙星图）：5 大星域、12 处星系（由大裂隙旗标或 M42 时间线/导演阶段解锁）。
 * 所有坐标收拢在 115..865 × 115..615 安全区间内，避开顶部横幅与右侧缩放栏。
 */
import type { MapFeature, MapModuleSchema, MapRealmSchema } from '../../domains/map/types';
import { blob, border, label, wobble } from './draw';

function buildUnifiedGalaxy(): MapRealmSchema {
  const features: MapFeature[] = [
    border(wobble([[100, 120], [320, 105], [520, 140], [680, 125], [880, 160]], 5, 4011, 12), 'region', '远东星域航界'),
    border(wobble([[110, 355], [340, 365], [580, 345], [860, 380]], 5, 4012, 12), 'region', '风暴星域分界'),
    { kind: 'area', terrain: 'nebula', points: blob(205, 195, 76, 56, 4015, 0.25, 22) },
    label(205, 130, '恐 惧 之 眼', 'range'),
    label(510, 628, '银 河 边 疆 虚 空', 'water'),
  ];

  return {
    id: 'galaxy_unified',
    name: '完整银河',
    title: '帝国完整星图（M30–M41）',
    description: '太阳星域、大远征远征航路、卡迪亚之门、奥特拉玛五百世界与恐惧之眼航域共存的完整银河星图。',
    theme: 'scifi',
    landform: 'space',
    scale: 'world',
    metersPerUnit: 8000,
    seed: 40100,
    width: 1000,
    height: 700,
    startLocationId: 'terra_holy',
    regions: [
      { id: 'segmentum_solar', name: '太阳星域', terrain: 'nebula', x: 350, y: 315, radius: 135, danger: 1, faction: '人类帝国中枢', color: '#d4a84f', description: '人类帝国的心脏地带，神圣泰拉、火星与泰坦星皆坐落于此。' },
      { id: 'eye_of_terror', name: '恐惧之眼航域', terrain: 'void', x: 205, y: 205, radius: 120, danger: 5, faction: '混沌四神与叛乱军团', color: '#a8446c', encounters: ['混沌掠夺者', '亚空间恶魔'], description: '现实宇宙与亚空间交汇的巨大裂口，卡迪亚要塞死守门户。' },
      { id: 'segmentum_obscurus', name: '暗面与北疆星域', terrain: 'asteroid', x: 455, y: 165, radius: 120, danger: 3, faction: '太空野狼与帝国北境', color: '#5c8fb8', encounters: ['海盗战帮', '混沌舰队'], description: '冰雪星系芬里斯与风暴肆虐的北部边疆。' },
      { id: 'ultima_segmentum', name: '极限星域', terrain: 'nebula', x: 690, y: 300, radius: 145, danger: 3, faction: '极限战士与圣血天使', color: '#3b73b8', encounters: ['虫巢侦察舰', '兽人掠夺舰'], description: '银河最辽阔的星域，马库拉格、巴尔与钛星帝国边疆皆在于此。' },
      { id: 'segmentum_tempestus', name: '风暴星域', terrain: 'asteroid', x: 310, y: 505, radius: 130, danger: 3, faction: '星界军与铸造世界', color: '#8f6b47', encounters: ['绿皮掠夺者', '异端暴乱'], description: '阿米吉多顿、克里格与卡塔昌等铁血兵源世界星罗棋布。' },
      { id: 'eastern_fringe', name: '远东异形边疆', terrain: 'void', x: 750, y: 505, radius: 130, danger: 4, faction: '异形帝国与古墓王朝', color: '#59a68b', encounters: ['太空死灵巡逻舰', '灵族幽影舰'], description: '远离星炬光辉的未知星域，灵族、钛星帝国与死灵墓穴交错。' },
    ],
    locations: [
      { id: 'terra_holy', name: '神圣泰拉', aliases: ['泰拉', '黄金王座'], kind: 'capital', x: 342, y: 316, regionId: 'segmentum_solar', known: true, danger: 1, services: ['rest', 'trade', 'supply', 'train', 'heal'], restPrice: 0, links: { events: [{ eventId: 'inquisition_purity_audit', packId: 'world:warhammer_40k:events' }] }, description: '人类帝皇坐镇黄金王座的帝国首都，星炬光芒照耀银河的终极圣地。' },
      { id: 'mars_forge', name: '火星铸造世界', aliases: ['火星', '万机之神殿'], kind: 'fortress', x: 394, y: 274, regionId: 'segmentum_solar', known: true, danger: 2, services: ['trade', 'supply', 'train'], restPrice: 20, links: { events: [{ eventId: 'mechanicus_stc_fragment', packId: 'world:warhammer_40k:events' }] }, description: '机械神教祖庭，奥林匹亚圣峰之下铸造出帝国最精良的泰坦与星舰。' },
      { id: 'titan_grey', name: '泰坦星·灰骑士要塞', aliases: ['泰坦', '恶魔审判庭'], kind: 'temple', x: 294, y: 276, regionId: 'segmentum_solar', danger: 2, minTier: 2, services: ['train', 'heal'], restPrice: 0, description: '土星轨道上的绝密卫星要塞，第666战团灰骑士的圣殿。' },
      { id: 'cadia_gate', name: '卡迪亚要塞', aliases: ['卡迪亚', '卡迪亚之门'], kind: 'fortress', x: 238, y: 224, regionId: 'eye_of_terror', known: true, danger: 4, services: ['rest', 'supply', 'train', 'heal'], restPrice: 10, links: { events: [{ eventId: 'cadia_blackstone_stand', packId: 'world:warhammer_40k:events' }] }, description: '抵御恐惧之眼黑色远征的万年铁壁，「卡迪亚屹立不倒！」' },
      { id: 'eye_warp_lane', name: '恐惧之眼航域', aliases: ['恐惧之眼', '亚空间裂口'], kind: 'wild', x: 162, y: 174, regionId: 'eye_of_terror', danger: 5, minTier: 3, links: { events: [{ eventId: 'chaos_whisper_temptation', packId: 'world:warhammer_40k:events' }] }, description: '现实法则崩坏的混沌风暴星海，叛乱军团与恶魔王子盘踞其中。' },
      { id: 'isstvan_system', name: '伊斯塔万星系', aliases: ['伊斯塔万三号', '伊斯塔万五号'], kind: 'ruin', x: 168, y: 296, regionId: 'eye_of_terror', danger: 5, minTier: 2, links: { events: [{ eventId: 'heresy_isstvan_betrayal', packId: 'world:warhammer_40k:events' }] }, description: '荷鲁斯之乱大叛乱爆发与登录场屠杀的惨烈星系。' },
      { id: 'fenris_world', name: '芬里斯', aliases: ['狼牙堡', '太空野狼母星'], kind: 'fortress', x: 432, y: 148, regionId: 'segmentum_obscurus', danger: 3, services: ['rest', 'train', 'heal'], restPrice: 0, description: '冰火交替的死亡世界，太空野狼军团/战团的母星。' },
      { id: 'caliban_ruins', name: '卡利班遗墟', aliases: ['巨石要塞'], kind: 'ruin', x: 526, y: 196, regionId: 'segmentum_obscurus', danger: 4, minTier: 2, description: '暗黑天使昔日母星破碎后的废墟星域，秘密与赎罪交织。' },
      { id: 'macragge_world', name: '马库拉格', aliases: ['奥特拉玛', '赫拉要塞'], kind: 'capital', x: 658, y: 282, regionId: 'ultima_segmentum', known: true, danger: 2, services: ['rest', 'trade', 'supply', 'train', 'heal'], restPrice: 15, description: '极限战士母星与奥特拉玛五百世界首府，秩序与纪律的楷模。' },
      { id: 'baal_world', name: '巴尔', aliases: ['圣血天使母星'], kind: 'fortress', x: 752, y: 248, regionId: 'ultima_segmentum', danger: 3, minTier: 2, services: ['rest', 'train', 'heal'], restPrice: 0, links: { events: [{ eventId: 'tyranid_shadow_in_warp', packId: 'world:warhammer_40k:events' }] }, description: '辐射红沙肆虐的双卫星世界，圣血天使世代守望之地。' },
      { id: 'ryza_forge', name: '瑞扎锻炉世界', aliases: ['瑞扎'], kind: 'station', x: 572, y: 318, regionId: 'ultima_segmentum', danger: 3, services: ['trade', 'supply'], restPrice: 20, description: '以等离子武器与重装甲铸造闻名的帝国核心锻炉世界。' },
      { id: 'armageddon_world', name: '阿米吉多顿', aliases: ['哈迪斯巢都'], kind: 'city', x: 386, y: 468, regionId: 'segmentum_tempestus', danger: 4, services: ['rest', 'supply', 'heal'], restPrice: 12, links: { events: [{ eventId: 'ork_waaagh_barrage', packId: 'world:warhammer_40k:events' }] }, description: '经历多次欧克大远征血战的工业巢都世界，钢铁军团与政委亚里克名震银河。' },
      { id: 'krieg_world', name: '克里格死亡世界', aliases: ['克里格'], kind: 'camp', x: 256, y: 472, regionId: 'segmentum_tempestus', danger: 4, services: ['supply', 'train'], restPrice: 0, description: '核辐射焦土上的赎罪军工世界，源源不断向帝国输送无畏死亡的堑壕兵团。' },
      { id: 'catachan_world', name: '卡塔昌丛林世界', aliases: ['卡塔昌'], kind: 'wild', x: 318, y: 562, regionId: 'segmentum_tempestus', danger: 5, services: ['supply'], description: '万物皆具剧毒与杀意的死亡丛林星球，孕育银河最彪悍的丛林斗士。' },
      { id: 'ulthwe_craftworld', name: '方舟世界·乌斯维', aliases: ['乌斯维', '先知议会'], kind: 'station', x: 642, y: 446, regionId: 'eastern_fringe', danger: 3, services: ['trade', 'heal'], restPrice: 30, description: '游弋于恐惧之眼边缘的古老灵族方舟世界，先知以命运丝线干预银河。' },
      { id: 'commorragh_gate', name: '科摩罗网道裂口', aliases: ['科摩罗', '暗影网道'], kind: 'cave', x: 794, y: 404, regionId: 'eastern_fringe', danger: 5, minTier: 3, links: { events: [{ eventId: 'commorragh_raid', packId: 'world:warhammer_40k:events' }] }, description: '通往黑暗灵族永恒堕落之城科摩罗的危险网道裂隙。' },
      { id: 'tau_border', name: '钛星帝国边疆', aliases: ['塔乌星域', '至高善'], kind: 'city', x: 822, y: 526, regionId: 'eastern_fringe', danger: 3, services: ['trade', 'supply', 'rest'], restPrice: 18, description: '奉行「至高善」的新兴异形帝国疆界，等离子光束与战斗服驰骋其间。' },
      { id: 'solemnace_tomb', name: '索勒姆纳斯墓穴世界', aliases: ['索勒姆纳斯', '塔拉辛画廊'], kind: 'ruin', x: 688, y: 576, regionId: 'eastern_fringe', danger: 4, minTier: 3, links: { events: [{ eventId: 'necron_tomb_awakening', packId: 'world:warhammer_40k:events' }] }, description: '太空死灵收藏家无尽者塔拉辛的活体金属画廊与沉睡墓穴。' },
    ],
    routes: [
      { id: 'wh_u_terra_mars', from: 'terra_holy', to: 'mars_forge', kind: 'air', name: '太阳轨道航线', danger: 1, minutes: 30 },
      { id: 'wh_u_terra_titan', from: 'terra_holy', to: 'titan_grey', kind: 'secret', name: '泰坦密航', danger: 2, minutes: 45 },
      { id: 'wh_u_terra_cadia', from: 'terra_holy', to: 'cadia_gate', kind: 'warp', name: '卡迪亚远征航路', danger: 2, minutes: 90 },
      { id: 'wh_u_terra_armageddon', from: 'terra_holy', to: 'armageddon_world', kind: 'warp', name: '风暴补给航线', danger: 2, minutes: 80 },
      { id: 'wh_u_terra_ryza', from: 'terra_holy', to: 'ryza_forge', kind: 'warp', name: '锻炉军工航路', danger: 2, minutes: 75 },
      { id: 'wh_u_cadia_eye', from: 'cadia_gate', to: 'eye_warp_lane', kind: 'warp', name: '裂口突入航线', danger: 5 },
      { id: 'wh_u_cadia_isstvan', from: 'cadia_gate', to: 'isstvan_system', kind: 'warp', name: '古战航路', danger: 4 },
      { id: 'wh_u_cadia_fenris', from: 'cadia_gate', to: 'fenris_world', kind: 'warp', name: '北境狼群航道', danger: 3 },
      { id: 'wh_u_mars_fenris', from: 'mars_forge', to: 'fenris_world', kind: 'warp', name: '远征北航线', danger: 2 },
      { id: 'wh_u_fenris_caliban', from: 'fenris_world', to: 'caliban_ruins', kind: 'warp', name: '暗影边疆线', danger: 3 },
      { id: 'wh_u_caliban_macragge', from: 'caliban_ruins', to: 'macragge_world', kind: 'warp', name: '极限东航道', danger: 2 },
      { id: 'wh_u_ryza_macragge', from: 'ryza_forge', to: 'macragge_world', kind: 'warp', name: '奥特拉玛主航道', danger: 2 },
      { id: 'wh_u_macragge_baal', from: 'macragge_world', to: 'baal_world', kind: 'warp', name: '圣血航路', danger: 3 },
      { id: 'wh_u_armageddon_krieg', from: 'armageddon_world', to: 'krieg_world', kind: 'warp', name: '铁血征兵线', danger: 3 },
      { id: 'wh_u_krieg_catachan', from: 'krieg_world', to: 'catachan_world', kind: 'warp', name: '死亡世界航道', danger: 4 },
      { id: 'wh_u_armageddon_catachan', from: 'armageddon_world', to: 'catachan_world', kind: 'warp', name: '南境增援航道', danger: 3 },
      { id: 'wh_u_ryza_ulthwe', from: 'ryza_forge', to: 'ulthwe_craftworld', kind: 'warp', name: '星炬微光航线', danger: 3 },
      { id: 'wh_u_ulthwe_commorragh', from: 'ulthwe_craftworld', to: 'commorragh_gate', kind: 'secret', name: '网道裂隙航线', danger: 5 },
      { id: 'wh_u_macragge_commorragh', from: 'macragge_world', to: 'commorragh_gate', kind: 'warp', name: '东方警备航道', danger: 4 },
      { id: 'wh_u_ulthwe_solemnace', from: 'ulthwe_craftworld', to: 'solemnace_tomb', kind: 'warp', name: '古墓暗航', danger: 4 },
      { id: 'wh_u_solemnace_tau', from: 'solemnace_tomb', to: 'tau_border', kind: 'warp', name: '达摩克利斯边疆', danger: 3 },
      { id: 'wh_u_commorragh_tau', from: 'commorragh_gate', to: 'tau_border', kind: 'warp', name: '远东外缘航道', danger: 4 },
    ],
    features,
  };
}

function buildRiftGalaxy(): MapRealmSchema {
  const features: MapFeature[] = [
    // 横亘银河的巨大猩红亚空间大裂隙（Cicatrix Maledictum）
    { kind: 'border', level: 'national', name: '大裂隙', points: wobble([[90, 385], [270, 352], [470, 326], [690, 294], [890, 240]], 5, 4099, 14) },
    { kind: 'area', terrain: 'nebula', points: blob(470, 326, 130, 36, 4098, 0.25, 22, -0.15) },
    label(230, 140, '帝 国 暗 面', 'country'),
    label(500, 610, '帝 国 圣 域', 'country'),
  ];

  return {
    id: 'galaxy_rift',
    name: '暗黑帝国',
    title: '暗黑帝国星图（M42 大裂隙）',
    description: '卡迪亚陨落后大裂隙撕裂银河：南方为星炬尚照的帝国圣域，北方为陷入无边暗夜的帝国暗面，唯纳克蒙德走廊勉强贯通两岸。',
    theme: 'scifi',
    landform: 'space',
    scale: 'world',
    metersPerUnit: 9000,
    seed: 40200,
    width: 1000,
    height: 700,
    startLocationId: 'macragge_indomitus',
    unlock: {
      flags: ['大裂隙已开启'],
      directorStages: ['stage_indomitus', 'stage_nihilus_crusade'],
    },
    regions: [
      { id: 'sanctus_core', name: '帝国圣域中枢', terrain: 'nebula', x: 380, y: 495, radius: 155, danger: 2, faction: '摄政王基里曼与圣域帝国', color: '#d4a84f', description: '仍沐浴于泰拉星炬余辉的半个银河，不屈远征舰队在此集结。' },
      { id: 'nachmund_gauntlet', name: '纳克蒙德走廊', terrain: 'asteroid', x: 425, y: 318, radius: 105, danger: 4, faction: '双方殊死争夺区', color: '#c45b43', encounters: ['黑色军团伏击', '掠夺舰队'], description: '大裂隙中极少数可供航行的脆弱通道，维吉鲁斯扼守咽喉。' },
      { id: 'nihilus_north', name: '帝国暗面', terrain: 'void', x: 350, y: 175, radius: 155, danger: 5, faction: '暗面摄政丹特与混沌群雄', color: '#82468a', encounters: ['混沌舰队', '叛乱军团'], description: '失联于星炬之外的无尽暗面，无数世界在黑暗中孤军死守。' },
      { id: 'scourge_leviathan', name: '瘟疫与虫潮前线', terrain: 'nebula', x: 720, y: 430, radius: 135, danger: 5, faction: '泰伦虫族与死亡守卫', color: '#6b9443', encounters: ['利维坦虫群', '纳垢瘟疫舰'], description: '纳垢瘟疫军团与泰伦利维坦虫巢触须交错侵蚀的血肉前线。' },
      { id: 'pariah_nexus', name: '帕利亚黑石域', terrain: 'void', x: 735, y: 205, radius: 120, danger: 5, faction: '太空死灵与寂静王', color: '#40a894', encounters: ['死灵幽灵舰队'], description: '寂静王萨雷赫布下的死寂黑石力场，灵魂与亚空间信号尽皆沉寂。' },
    ],
    locations: [
      { id: 'terra_sanctus', name: '泰拉·圣域中枢', aliases: ['神圣泰拉', '不屈起点'], kind: 'capital', x: 265, y: 495, regionId: 'sanctus_core', known: true, danger: 2, services: ['rest', 'trade', 'supply', 'train', 'heal'], restPrice: 0, description: '卡迪亚陨落后仍屹立不倒的帝国圣域心脏，基里曼自此重启不屈远征。' },
      { id: 'macragge_indomitus', name: '马库拉格·不屈舰队港', aliases: ['马库拉格', '不屈远征'], kind: 'capital', x: 528, y: 505, regionId: 'sanctus_core', known: true, danger: 2, services: ['rest', 'trade', 'supply', 'train', 'heal'], restPrice: 10, description: '摄政王基里曼统筹不屈远征与瘟疫战争的核心枢纽。' },
      { id: 'vigilus_corridor', name: '维吉鲁斯·纳克蒙德走廊', aliases: ['维吉鲁斯', '纳克蒙德'], kind: 'fortress', x: 386, y: 336, regionId: 'nachmund_gauntlet', known: true, danger: 5, services: ['supply', 'heal'], restPrice: 25, links: { events: [{ eventId: 'great_rift_rupture', packId: 'world:warhammer_40k:events' }] }, description: '扼守纳克蒙德走廊的绝命星系，阿巴顿与帝国舰队展开世纪绞杀。' },
      { id: 'cadia_ruins', name: '卡迪亚废墟星域', aliases: ['卡迪亚废墟'], kind: 'ruin', x: 222, y: 298, regionId: 'nihilus_north', danger: 5, description: '黑石要塞坠毁后支离破碎的星域残骸，大裂隙便自此处撕裂扩张。' },
      { id: 'baal_nihilus', name: '巴尔·暗面摄政堡垒', aliases: ['巴尔', '暗面中枢'], kind: 'fortress', x: 536, y: 186, regionId: 'nihilus_north', danger: 4, services: ['rest', 'supply', 'train', 'heal'], restPrice: 0, description: '战团长丹特率领残部在暗面扛起人类火种的钢铁堡垒。' },
      { id: 'nihilus_outpost', name: '帝国暗面孤星', aliases: ['暗面孤星'], kind: 'station', x: 182, y: 192, regionId: 'nihilus_north', danger: 5, services: ['supply'], description: '星炬熄灭后仍在绝望中向虚空发送求援信标的边缘星站。' },
      { id: 'prospero_sorcery', name: '普罗斯佩罗·巫师之星', aliases: ['巫师之星', '千子母星'], kind: 'ruin', x: 338, y: 154, regionId: 'nihilus_north', danger: 5, description: '红魔马格努斯重构的亚空间巫术行星，灵能风暴肆虐不休。' },
      { id: 'plague_stars', name: '瘟疫星区', aliases: ['纳垢瘟疫星'], kind: 'wild', x: 668, y: 472, regionId: 'scourge_leviathan', danger: 5, description: '莫塔里安的死亡守卫以三颗腐化星系织就的疫病前线。' },
      { id: 'leviathan_front', name: '利维坦虫巢前线', aliases: ['利维坦'], kind: 'wild', x: 774, y: 406, regionId: 'scourge_leviathan', danger: 5, links: { events: [{ eventId: 'tyranid_shadow_in_warp', packId: 'world:warhammer_40k:events' }] }, description: '第四次泰伦战争主战场，遮蔽星光的虫巢意志正向圣域吞噬而来。' },
      { id: 'commorragh_rift', name: '科摩罗暗影裂隙', aliases: ['科摩罗裂隙'], kind: 'cave', x: 658, y: 274, regionId: 'pariah_nexus', danger: 5, description: '被混沌裂痕撕开一角的网道暗城入口，阴谋与掠夺无处不在。' },
      { id: 'pariah_blackstone', name: '帕利亚黑石枢纽', aliases: ['帕利亚黑石域'], kind: 'landmark', x: 776, y: 204, regionId: 'pariah_nexus', danger: 5, links: { events: [{ eventId: 'necron_tomb_awakening', packId: 'world:warhammer_40k:events' }] }, description: '死灵黑石方尖碑构成的死寂之域，连恶魔与灵能都在此沉默。' },
      { id: 'emperor_shrine_end', name: '帝皇圣迹终末所', aliases: ['圣迹终末所'], kind: 'temple', x: 422, y: 576, regionId: 'sanctus_core', danger: 3, services: ['heal', 'rest'], restPrice: 0, description: '活圣人塞莱斯汀与国教信徒守望帝皇神迹的银河圣所。' },
    ],
    routes: [
      { id: 'wh_r_terra_macragge', from: 'terra_sanctus', to: 'macragge_indomitus', kind: 'warp', name: '圣域主干航道', danger: 2 },
      { id: 'wh_r_terra_shrine', from: 'terra_sanctus', to: 'emperor_shrine_end', kind: 'warp', name: '朝圣航路', danger: 2 },
      { id: 'wh_r_macragge_shrine', from: 'macragge_indomitus', to: 'emperor_shrine_end', kind: 'warp', name: '圣迹驰援道', danger: 2 },
      { id: 'wh_r_terra_vigilus', from: 'terra_sanctus', to: 'vigilus_corridor', kind: 'warp', name: '纳克蒙德补给线', danger: 4 },
      { id: 'wh_r_macragge_vigilus', from: 'macragge_indomitus', to: 'vigilus_corridor', kind: 'warp', name: '不屈增援线', danger: 4 },
      { id: 'wh_r_vigilus_cadia', from: 'vigilus_corridor', to: 'cadia_ruins', kind: 'warp', name: '废墟探航', danger: 5 },
      { id: 'wh_r_vigilus_baal', from: 'vigilus_corridor', to: 'baal_nihilus', kind: 'warp', name: '暗面生命线', danger: 4 },
      { id: 'wh_r_cadia_nihilus', from: 'cadia_ruins', to: 'nihilus_outpost', kind: 'warp', name: '暗夜求生道', danger: 5 },
      { id: 'wh_r_nihilus_prospero', from: 'nihilus_outpost', to: 'prospero_sorcery', kind: 'warp', name: '巫术风暴线', danger: 5 },
      { id: 'wh_r_prospero_baal', from: 'prospero_sorcery', to: 'baal_nihilus', kind: 'warp', name: '暗面防线', danger: 5 },
      { id: 'wh_r_macragge_plague', from: 'macragge_indomitus', to: 'plague_stars', kind: 'warp', name: '瘟疫反攻线', danger: 5 },
      { id: 'wh_r_plague_leviathan', from: 'plague_stars', to: 'leviathan_front', kind: 'warp', name: '虫潮死线', danger: 5 },
      { id: 'wh_r_baal_commorragh', from: 'baal_nihilus', to: 'commorragh_rift', kind: 'warp', name: '裂隙边缘航道', danger: 4 },
      { id: 'wh_r_commorragh_pariah', from: 'commorragh_rift', to: 'pariah_blackstone', kind: 'warp', name: '黑石绝航', danger: 5 },
      { id: 'wh_r_pariah_leviathan', from: 'pariah_blackstone', to: 'leviathan_front', kind: 'warp', name: '死寂战线', danger: 5 },
    ],
    features,
  };
}

export function buildWarhammer40kMap(): MapModuleSchema {
  const unified = buildUnifiedGalaxy();
  const rift = buildRiftGalaxy();
  return {
    version: 1,
    title: unified.title,
    theme: 'scifi',
    landform: 'space',
    scale: 'world',
    metersPerUnit: unified.metersPerUnit,
    seed: unified.seed,
    width: 1000,
    height: 700,
    fog: true,
    travel: { minutesPerUnit: 1.5, staminaPerHour: 1.5 },
    startLocationId: unified.startLocationId,
    regions: unified.regions,
    locations: unified.locations,
    routes: unified.routes,
    features: unified.features,
    realms: [unified, rift],
    realmPortals: [
      {
        id: 'wh_portal_cadia_rift',
        from: 'cadia_gate',
        to: 'cadia_ruins',
        kind: 'warp',
        name: '卡迪亚陨落·跨越大裂隙',
        danger: 5,
        minutes: 120,
        oneWay: true,
        check: { stat: 'dim5', dc: 14 },
      },
      {
        id: 'wh_portal_terra_rift',
        from: 'terra_holy',
        to: 'terra_sanctus',
        kind: 'warp',
        name: '步入暗黑帝国纪元（M42）',
        danger: 3,
        minutes: 60,
        oneWay: true,
      },
    ],
  };
}
