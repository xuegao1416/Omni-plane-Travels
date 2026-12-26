/**
 * 凡人修仙传 · 双界独立古卷全图（按原著地理方位重绘 + 2D 古卷安全边距防裁切/防重叠）。
 * - 人界全图（renjie · 凡人山海全图）：
 *   大陆主体在西：极北冰原（最北）→ 庞大大晋王朝（中北腹地，面积远大于天南）→ 慕兰草原（大晋与天南过渡带）→ 天南大陆（西南/南端偏隅）。
 *   东隔辽阔无边海为乱星海群岛：内星海居中，外星海在深海，界壁空间节点位于东海裂隙（留足右侧工具栏安全边距）。
 * - 灵界全图（lingjie · 风元沧溟灵界图）：
 *   三块超级大陆隔海呈鼎足三角分布：风元大陆（西/西南，含人妖边缘、飞灵百族与蛮荒界域）、雷鸣大陆（东北）、血天大陆（东南，最小独立大陆）；
 *   沧溟灵海居中分布人妖圣岛与陇家真灵圣域，北天浮岛为飞升仙台（避开顶部标题横幅与右下角罗盘）。
 */
import type { MapFeature, MapModuleSchema, MapRealmSchema } from '../../domains/map/types';
import { area, blob, border, label, land, river, water, wobble, type P } from './draw';

function buildMortalRealm(): MapRealmSchema {
  const features: MapFeature[] = [];

  // ── 西部主大陆（极北冰原 + 庞大大晋王朝 + 慕兰草原过渡带 + 南端偏隅天南）──
  const mainContinent: P[] = wobble([
    [36, 40], [548, 36], [568, 108], [546, 188], [508, 266],
    [462, 342], [408, 392], [362, 418], [360, 472], [386, 522],
    [356, 592], [292, 642], [198, 660], [96, 646], [42, 610], [32, 420],
  ], 7, 8811, 13);
  features.push(land([...mainContinent, [36, 40]]));

  // ── 乱星海诸岛（与天南隔辽阔无边海相望，右侧留出工具栏安全边距）──
  features.push(land(blob(696, 396, 32, 22, 8815, 0.24, 28, 0.2), 'island')); // 天星圣山
  features.push(land(blob(592, 456, 22, 16, 8816, 0.26, 24, -0.3), 'island')); // 魁星岛
  features.push(land(blob(636, 342, 18, 13, 8817, 0.28, 22, 0.3), 'island')); // 妙音门岛
  features.push(land(blob(792, 336, 20, 14, 8818, 0.28, 22, 0.4), 'island')); // 极阴岛
  features.push(land(blob(814, 468, 19, 14, 8819, 0.3, 22, 0.1), 'island')); // 虚天殿海眼礁岛
  features.push(land(blob(712, 586, 34, 20, 8820, 0.28, 28, -0.2), 'island')); // 奇渊岛（外星海）
  features.push(land(blob(858, 236, 18, 13, 8821, 0.32, 18), 'island')); // 空间节点礁屿
  features.push(land(blob(544, 542, 10, 8, 8822, 0.3, 14), 'island'));
  features.push(land(blob(862, 396, 11, 7, 8823, 0.28, 14), 'island'));
  features.push(land(blob(822, 610, 12, 7, 8824, 0.28, 14), 'island'));

  // ── 湖泽 ──
  features.push(water(blob(292, 238, 26, 13, 8831, 0.22, 22, -0.15), 'lake')); // 大晋大泽
  features.push(water(blob(206, 534, 16, 9, 8830, 0.25, 18, 0.15), 'lake')); // 镜州灵湖

  // ── 地貌分区（严格符合：极北 → 大晋 → 慕兰草原 → 天南）──
  features.push(area(wobble([[44, 48], [540, 46], [532, 126], [380, 142], [200, 138], [46, 130]], 6, 8836, 11, true), 'snow')); // 极北冰原
  features.push(area(wobble([[82, 166], [404, 162], [434, 286], [312, 314], [116, 302], [68, 230]], 5, 8838, 11, true), 'farmland')); // 庞大大晋腹地
  features.push(area(wobble([[378, 184], [496, 180], [506, 254], [412, 272]], 4, 8837, 9, true), 'mountains')); // 昆吾群山
  features.push(area(wobble([[56, 326], [384, 322], [372, 398], [60, 396]], 5, 8832, 11, true), 'plains')); // 慕兰/天澜草原
  features.push(area(wobble([[58, 444], [208, 450], [224, 566], [122, 586], [54, 526]], 4, 8834, 9, true), 'forest')); // 越国灵田林地
  features.push(area(wobble([[182, 422], [316, 424], [336, 502], [224, 508]], 4, 8833, 9, true), 'mountains')); // 太岳与云梦山脉
  features.push(area(wobble([[186, 560], [334, 554], [352, 616], [232, 642], [168, 610]], 5, 8835, 9, true), 'mountains')); // 溪国与坠魔谷

  // ── 江河 ──
  features.push(river(wobble([[76, 198], [186, 218], [292, 238], [408, 260], [492, 274]], 2.4, 8842, 7), 3.2, '大晋通天河'));
  features.push(river(wobble([[78, 492], [150, 514], [206, 534], [298, 526], [374, 520]], 2.1, 8841, 7), 2.6, '天南灵江'));

  // ── 疆域界线 ──
  features.push(border(wobble([[44, 316], [206, 318], [418, 314]], 4, 8845, 11), 'region', '大晋草原界'));
  features.push(border(wobble([[44, 408], [198, 404], [358, 408]], 4, 8846, 11), 'region', '天南边关'));

  // ── 精简海域注记（避开所有地区与地标文字，避免 2D 叠字）──
  features.push(
    label(498, 520, '无 边 海', 'water'),
    label(712, 646, '外 星 海', 'water'),
  );

  return {
    id: 'renjie',
    name: '人界',
    title: '凡人山海全图',
    description: '按原著方位绘就：大陆西北与中北为极北冰原及辽阔大晋王朝，中南过渡为慕兰/天澜草原，西南隅为天南大陆；东隔无边海为乱星海诸岛。',
    theme: 'ancient',
    landform: 'continent',
    scale: 'world',
    metersPerUnit: 2800,
    seed: 88109,
    width: 1000,
    height: 700,
    startLocationId: 'qixuanmen',
    regions: [
      { id: 'yueguo', name: '越国修仙界', terrain: 'forest', x: 146, y: 522, radius: 105, danger: 1, faction: '越国七派', color: '#2e7d5b', description: '天南南端边陲修仙小国，七玄门与越国七派盘踞于此，亦是凡人问道的起点。' },
      { id: 'tiannan_heart', name: '天南腹地', terrain: 'mountains', x: 274, y: 522, radius: 110, danger: 3, faction: '九国盟与天道盟', color: '#6b4a2f', encounters: ['魔修暗哨', '坠魔谷裂风'], description: '含元武国、溪国与云梦山脉，落云宗、天道城与上古绝地坠魔谷皆在此域。' },
      { id: 'mulan_region', name: '慕兰草原', terrain: 'plains', x: 212, y: 362, radius: 120, danger: 3, faction: '慕兰法士', color: '#8a6a1f', encounters: ['慕兰草原斥候'], description: '横亘于天南与大晋之间的广袤草原过渡带，慕兰与突兀法士世代盘踞。' },
      { id: 'dajin', name: '大晋王朝', terrain: 'farmland', x: 286, y: 222, radius: 185, danger: 3, faction: '大晋正魔十宗', color: '#8c3b2f', minTier: 3, encounters: ['大晋巡界魔修'], description: '人界最核心、面积十倍于天南的修仙圣地，晋京、佛宗、阴罗宗与昆吾山皆在于此。' },
      { id: 'jibei', name: '极北冰原', terrain: 'snow', x: 286, y: 106, radius: 155, danger: 4, faction: '小极宫', color: '#3a6f8f', minTier: 4, effects: [{ target: 'map.travel.time', mode: 'mult', value: 1.2, label: '冰原风雪' }], encounters: ['寒冰妖兽'], description: '大晋更北侧万里冰封之极北寒地，隐居着拥有太阴寒焰的小极宫。' },
      { id: 'neixinghai', name: '内星海', terrain: 'sea', x: 696, y: 416, radius: 145, danger: 3, faction: '星宫', color: '#25608a', minTier: 2, encounters: ['星海劫修'], description: '天南以东无边海深处的星海核心海域，天星城二十六圣山拱卫四周。' },
      { id: 'waixinghai', name: '外星海', terrain: 'sea', x: 712, y: 586, radius: 120, danger: 4, color: '#1e4260', minTier: 3, encounters: ['化形海妖', '外海猎妖队'], description: '高阶妖兽横行的无尽外海，奇渊岛乃人族猎妖补给核心。' },
    ],
    locations: [
      // ── 开局已知（越国 · 天南南端）──
      { id: 'qixuanmen', name: '七玄门', aliases: ['彩霞山', '神手谷'], kind: 'academy', x: 118, y: 522, regionId: 'yueguo', known: true, danger: 1, services: ['rest', 'train', 'heal'], restPrice: 0, links: { events: [{ eventId: 'green_bottle', packId: 'world:fanren_xiuxian:events' }] }, description: '镜州彩霞山江湖大派，后山神手谷乃主角修习长春功、偶得神秘绿瓶的起点。' },
      { id: 'jiayuancheng', name: '嘉元城', aliases: ['墨府', '惊蛟会', '镜州'], kind: 'city', x: 148, y: 584, regionId: 'yueguo', known: true, danger: 1, services: ['rest', 'trade', 'supply'], restPrice: 6, description: '镜州繁华凡人巨城，墨府与惊蛟会扎根于此，仙凡之隔在此悄然落幕。' },
      { id: 'tainangu', name: '太南谷', aliases: ['太南山', '太南小会'], kind: 'market', x: 138, y: 468, regionId: 'yueguo', known: true, danger: 2, services: ['rest', 'trade', 'supply'], restPrice: 12, links: { events: [{ eventId: 'tainan_market', packId: 'world:fanren_xiuxian:events' }] }, description: '隐匿于越国群山的散修坊市与升仙大会驻地。' },
      // ── 越国七派与边界 ──
      { id: 'huangfenggu', name: '黄枫谷', aliases: ['太岳山脉', '百药园'], kind: 'temple', x: 196, y: 458, regionId: 'yueguo', danger: 2, services: ['train', 'rest', 'trade', 'heal'], restPrice: 0, links: { events: [{ eventId: 'ascension_arena', packId: 'world:fanren_xiuxian:events' }] }, description: '越国七派之一，百药园静谧幽深，持升仙令拜入并成功筑基的宗门。' },
      { id: 'yanyuezong', name: '掩月宗', aliases: ['掩月山'], kind: 'temple', x: 256, y: 468, regionId: 'yueguo', danger: 2, services: ['train', 'rest', 'heal'], restPrice: 0, description: '越国七派实力最盛之宗，素女轮回功与南宫婉出身之地。' },
      { id: 'xuese_jindi', name: '血色禁地', aliases: ['墨蛟殿'], kind: 'wild', x: 304, y: 496, regionId: 'yueguo', danger: 4, minTier: 1, links: { events: [{ eventId: 'blood_forbidden_trial', packId: 'world:fanren_xiuxian:events' }] }, description: '越国七派五年一开的试炼禁地，盛产筑基丹主药，深藏二级墨蛟。' },
      { id: 'yanjiabao', name: '燕家堡', aliases: ['金鼓原'], kind: 'fortress', x: 186, y: 538, regionId: 'yueguo', danger: 3, minTier: 1, links: { events: [{ eventId: 'magic_invasion', packId: 'world:fanren_xiuxian:events' }] }, description: '越国老牌修仙世家堡垒，魔道六宗入侵的第一处烽烟导火索。' },
      // ── 天南腹地、云梦山与慕兰草原过渡带 ──
      { id: 'gu_chuansong', name: '元武古传送阵', aliases: ['元武国', '古传送阵'], kind: 'ruin', x: 344, y: 540, regionId: 'tiannan_heart', danger: 3, minTier: 1, description: '荒废在元武国矿洞底部的上古跨海传送阵，经修补可横跨无边海直抵乱星海魁星岛。' },
      { id: 'luoyunzong', name: '落云宗', aliases: ['云梦山'], kind: 'temple', x: 222, y: 424, regionId: 'tiannan_heart', danger: 2, minTier: 2, services: ['train', 'rest', 'trade', 'heal'], restPrice: 0, description: '天南云梦三宗之一，重返天南后于此碎丹成婴。' },
      { id: 'tiandaocheng', name: '天道城', aliases: ['九国盟盟城'], kind: 'capital', x: 306, y: 422, regionId: 'tiannan_heart', danger: 2, minTier: 3, services: ['rest', 'trade', 'supply', 'heal'], restPrice: 18, links: { events: [{ eventId: 'mulan_battlefield', packId: 'world:fanren_xiuxian:events' }] }, description: '天南正魔与九国盟抵御慕兰法士的边疆重城，紧邻慕兰草原南缘。' },
      { id: 'zhuimo_gu', name: '坠魔谷', aliases: ['灵烛果谷'], kind: 'wild', x: 264, y: 602, regionId: 'tiannan_heart', danger: 5, minTier: 4, links: { events: [{ eventId: 'fallen_demon_valley', packId: 'world:fanren_xiuxian:events' }] }, description: '上古魔界入侵遗留绝地，空间裂缝纵横交错，内生灵烛果等罕见奇药。' },
      { id: 'mulan_steppe', name: '慕兰草原', aliases: ['法士圣地', '天澜草原'], kind: 'camp', x: 212, y: 362, regionId: 'mulan_region', danger: 4, minTier: 3, services: ['supply'], description: '夹于天南与大晋之间的广袤草原缓冲带，自天南西北横穿此地即可踏入大晋王朝。' },
      // ── 庞大大晋王朝（中北腹地）与极北冰原 ──
      { id: 'jinjing', name: '晋京', aliases: ['大晋皇城', '大晋叶家'], kind: 'capital', x: 248, y: 216, regionId: 'dajin', danger: 2, minTier: 3, services: ['rest', 'trade', 'supply', 'heal'], restPrice: 25, description: '大晋王朝第一巨城，凡俗皇权叶家与正魔巨擘交错共存，顶级拍卖会云集。' },
      { id: 'dajin_fozong', name: '大晋佛宗圣刹', aliases: ['雷音寺', '苦行僧'], kind: 'temple', x: 344, y: 258, regionId: 'dajin', danger: 2, minTier: 3, services: ['heal', 'rest', 'train'], restPrice: 0, description: '大晋佛道顶级圣刹，精修佛门金身与明王诀克制天下魔煞。' },
      { id: 'yinluozong', name: '阴罗宗总坛', aliases: ['天魔宗', '鬼道大宗'], kind: 'fortress', x: 148, y: 204, regionId: 'dajin', danger: 4, minTier: 3, description: '大晋魔道十宗巨头之一，阴罗鬼煞与炼尸血炼秘术令正道忌惮。' },
      { id: 'kunwu_shan', name: '昆吾山', aliases: ['昆吾殿', '古封山'], kind: 'landmark', x: 446, y: 222, regionId: 'dajin', danger: 5, minTier: 4, links: { events: [{ eventId: 'kunwu_seal', packId: 'world:fanren_xiuxian:events' }] }, description: '大晋东境第一奇山，数千年封印松动，镇压着魔界元刹圣祖分魂与通天灵宝。' },
      { id: 'xiaojigong', name: '小极宫', aliases: ['寒焰殿'], kind: 'fortress', x: 286, y: 112, regionId: 'jibei', danger: 4, minTier: 4, services: ['rest', 'train'], restPrice: 0, links: { events: [{ eventId: 'xiaoji_ice_flame', packId: 'world:fanren_xiuxian:events' }] }, description: '大晋以北极北冰原绝顶宗门，守卫玄冰灵脉与太阴寒焰。' },
      // ── 乱星海（天南以东无边海深处）──
      { id: 'kuixing_dao', name: '魁星岛', aliases: ['海猿岛'], kind: 'port', x: 592, y: 456, regionId: 'neixinghai', danger: 2, minTier: 1, services: ['rest', 'trade', 'supply'], restPrice: 12, description: '乱星海外围大岛，元武国古传送阵出口所在地，初入星海蛰伏之港。' },
      { id: 'miaoyin_dao', name: '妙音门岛', aliases: ['妙音门坊市'], kind: 'market', x: 636, y: 342, regionId: 'neixinghai', danger: 2, minTier: 2, services: ['rest', 'trade', 'supply'], restPrice: 15, description: '妙音门驻地与海上情报商贸枢纽，门主紫灵以此周旋星宫与魔道之间。' },
      { id: 'tianxing_cheng', name: '天星城', aliases: ['圣山', '星宫总坛'], kind: 'capital', x: 696, y: 396, regionId: 'neixinghai', danger: 2, minTier: 2, services: ['rest', 'trade', 'supply', 'train', 'heal'], restPrice: 20, description: '矗立于二十六座圣山上的巨型修仙圣城，天星双圣坐镇，灵脉洞府林立。' },
      { id: 'jiyin_dao', name: '极阴岛', aliases: ['玄阴魔岛'], kind: 'fortress', x: 792, y: 336, regionId: 'neixinghai', danger: 4, minTier: 3, description: '乱星海魔道巨头极阴老祖老巢，玄阴煞气弥漫。' },
      { id: 'xutian_dian', name: '虚天殿', aliases: ['冰火道', '极妙幻境'], kind: 'ruin', x: 814, y: 468, regionId: 'neixinghai', danger: 5, minTier: 3, links: { events: [{ eventId: 'xutian_palace', packId: 'world:fanren_xiuxian:events' }] }, description: '三百年一现的乱星海第一秘境，深藏虚天鼎与乾蓝冰焰。' },
      { id: 'qiyuan_dao', name: '奇渊岛', aliases: ['外星海坊市'], kind: 'market', x: 712, y: 586, regionId: 'waixinghai', danger: 3, minTier: 3, services: ['rest', 'trade', 'supply'], restPrice: 18, links: { events: [{ eventId: 'outer_sea_hunt', packId: 'world:fanren_xiuxian:events' }] }, description: '外星海最大的人族散修据点大岛，出海猎取化形海妖必经之地。' },
      // ── 飞升节点（留足右侧安全边距）──
      { id: 'space_node', name: '空间节点·界壁裂缝', aliases: ['界面通道', '偷渡节点'], kind: 'cave', x: 858, y: 236, regionId: 'neixinghai', danger: 5, minTier: 5, links: { events: [{ eventId: 'space_node_crossing', packId: 'world:fanren_xiuxian:events' }] }, description: '人界与灵界之间的致命空间裂缝。唯有化神绝巅备足护身宝物，方可从此处偷渡飞升灵界！' },
    ],
    routes: [
      { id: 'fr_r_qixuan_jiayuan', from: 'qixuanmen', to: 'jiayuancheng', kind: 'road', name: '镜州官道', minutes: 120 },
      { id: 'fr_r_qixuan_tainan', from: 'qixuanmen', to: 'tainangu', kind: 'mountain', name: '彩霞山道', danger: 1, minutes: 150 },
      { id: 'fr_r_qixuan_yanjiabao', from: 'qixuanmen', to: 'yanjiabao', kind: 'road', name: '越国南道', danger: 2 },
      { id: 'fr_r_jiayuan_yanjiabao', from: 'jiayuancheng', to: 'yanjiabao', kind: 'road', name: '金鼓驿道', danger: 1 },
      { id: 'fr_r_tainan_huangfeng', from: 'tainangu', to: 'huangfenggu', kind: 'trail', name: '升仙山径', danger: 1 },
      { id: 'fr_r_huangfeng_yanyue', from: 'huangfenggu', to: 'yanyuezong', kind: 'road', name: '七派官道', danger: 1 },
      { id: 'fr_r_huangfeng_yanjiabao', from: 'huangfenggu', to: 'yanjiabao', kind: 'road', name: '七派军道', danger: 2 },
      { id: 'fr_r_huangfeng_luoyun', from: 'huangfenggu', to: 'luoyunzong', kind: 'mountain', name: '云梦古道', danger: 2 },
      { id: 'fr_r_yanyue_xuese', from: 'yanyuezong', to: 'xuese_jindi', kind: 'mountain', name: '禁地封径', danger: 3, check: { stat: 'dim4', dc: 12 } },
      { id: 'fr_r_xuese_portal', from: 'xuese_jindi', to: 'gu_chuansong', kind: 'mountain', name: '元武荒径', danger: 3 },
      { id: 'fr_r_yanjiabao_portal', from: 'yanjiabao', to: 'gu_chuansong', kind: 'mountain', name: '矿洞秘径', danger: 3, check: { stat: 'dim3', dc: 13 } },
      { id: 'fr_r_yanjiabao_zhuimo', from: 'yanjiabao', to: 'zhuimo_gu', kind: 'mountain', name: '溪国险道', danger: 4, check: { stat: 'dim4', dc: 14 } },
      { id: 'fr_r_portal_zhuimo', from: 'gu_chuansong', to: 'zhuimo_gu', kind: 'trail', name: '古修残径', danger: 4 },
      { id: 'fr_r_luoyun_tiandao', from: 'luoyunzong', to: 'tiandaocheng', kind: 'road', name: '边关驰道', danger: 2 },
      { id: 'fr_r_luoyun_mulan', from: 'luoyunzong', to: 'mulan_steppe', kind: 'road', name: '草原南道', danger: 3, check: { stat: 'dim5', dc: 13 } },
      { id: 'fr_r_tiandao_mulan', from: 'tiandaocheng', to: 'mulan_steppe', kind: 'road', name: '天南战线', danger: 3 },
      { id: 'fr_r_mulan_jinjing', from: 'mulan_steppe', to: 'jinjing', kind: 'road', name: '横跨草原北上大晋道', danger: 3 },
      { id: 'fr_r_jinjing_yinluo', from: 'jinjing', to: 'yinluozong', kind: 'road', name: '晋西魔道', danger: 3 },
      { id: 'fr_r_jinjing_fozong', from: 'jinjing', to: 'dajin_fozong', kind: 'road', name: '晋中佛道', danger: 1 },
      { id: 'fr_r_jinjing_xiaoji', from: 'jinjing', to: 'xiaojigong', kind: 'mountain', name: '极北雪道', danger: 4, check: { stat: 'dim2', dc: 14 } },
      { id: 'fr_r_fozong_kunwu', from: 'dajin_fozong', to: 'kunwu_shan', kind: 'mountain', name: '昆吾朝圣道', danger: 4, check: { stat: 'dim5', dc: 14 } },
      { id: 'fr_r_kunwu_xiaoji', from: 'kunwu_shan', to: 'xiaojigong', kind: 'mountain', name: '北境冰脊', danger: 4 },
      { id: 'fr_r_portal_kuixing', from: 'gu_chuansong', to: 'kuixing_dao', kind: 'warp', name: '上古跨海传送阵', hidden: true, danger: 2, minutes: 60, cost: { currency: 50 } },
      { id: 'fr_r_kuixing_miaoyin', from: 'kuixing_dao', to: 'miaoyin_dao', kind: 'sea', name: '妙音商航', danger: 2, cost: { currency: 15 } },
      { id: 'fr_r_kuixing_tianxing', from: 'kuixing_dao', to: 'tianxing_cheng', kind: 'sea', name: '内星海主航', danger: 2, cost: { currency: 20 } },
      { id: 'fr_r_miaoyin_tianxing', from: 'miaoyin_dao', to: 'tianxing_cheng', kind: 'sea', name: '圣山近航', danger: 1 },
      { id: 'fr_r_tianxing_jiyin', from: 'tianxing_cheng', to: 'jiyin_dao', kind: 'sea', name: '玄阴暗航', danger: 4, check: { stat: 'dim4', dc: 13 } },
      { id: 'fr_r_tianxing_xutian', from: 'tianxing_cheng', to: 'xutian_dian', kind: 'sea', name: '虚天海眼航路', danger: 4, check: { stat: 'dim6', dc: 14 } },
      { id: 'fr_r_jiyin_xutian', from: 'jiyin_dao', to: 'xutian_dian', kind: 'sea', name: '魔修秘航', danger: 4 },
      { id: 'fr_r_kuixing_qiyuan', from: 'kuixing_dao', to: 'qiyuan_dao', kind: 'sea', name: '外星海渡航', danger: 3, cost: { currency: 25 } },
      { id: 'fr_r_qiyuan_xutian', from: 'qiyuan_dao', to: 'xutian_dian', kind: 'sea', name: '外海漩涡线', danger: 4 },
      { id: 'fr_r_kunwu_node', from: 'kunwu_shan', to: 'space_node', kind: 'air', name: '界壁寻缝航道', danger: 5, requires: { minTier: 4 }, check: { stat: 'dim4', dc: 15 } },
      { id: 'fr_r_jiyin_node', from: 'jiyin_dao', to: 'space_node', kind: 'sea', name: '无边海裂隙航', danger: 5, requires: { minTier: 4 } },
    ],
    features,
  };
}

function buildSpiritRealm(): MapRealmSchema {
  const features: MapFeature[] = [];

  // ── 灵界三大陆鼎足三角布局（全部留足画幅四边安全边距）──
  // 1. 风元大陆（西/西南超级大陆）
  const fengyuan: P[] = wobble([
    [48, 128], [218, 98], [368, 140], [442, 248], [426, 386],
    [446, 514], [366, 616], [212, 636], [64, 608], [38, 520],
  ], 7, 8911, 14);
  features.push(land([...fengyuan, [48, 128]]));

  // 2. 雷鸣大陆（东北超级大陆）
  const leiming: P[] = wobble([
    [640, 82], [818, 66], [924, 126], [920, 294], [834, 336], [692, 312], [622, 212],
  ], 7, 8913, 13, true);
  features.push(land(leiming));

  // 3. 血天大陆（东南独立大陆，三大陆中面积最小）
  const xuetian: P[] = wobble([
    [662, 424], [824, 404], [912, 464], [902, 588], [798, 626], [686, 584], [644, 498],
  ], 6, 8916, 12, true);
  features.push(land(xuetian));

  // ── 沧溟灵海中央圣岛与飞升仙台 ──
  features.push(land(blob(546, 336, 38, 26, 8914, 0.24, 26, 0.12), 'island')); // 人妖圣岛
  features.push(land(blob(544, 216, 26, 20, 8915, 0.25, 22, -0.2), 'island')); // 陇家真灵圣域
  features.push(land(blob(548, 122, 22, 16, 8918, 0.28, 20), 'island')); // 飞升仙台浮岛

  // ── 地貌分区 ──
  features.push(area(wobble([[72, 144], [254, 134], [292, 240], [186, 274], [68, 244]], 5, 8920, 10, true), 'mountains')); // 飞灵山脉
  features.push(area(wobble([[268, 248], [412, 244], [416, 408], [282, 418]], 5, 8922, 10, true), 'farmland')); // 人妖疆域
  features.push(area(wobble([[78, 462], [306, 444], [358, 558], [228, 616], [68, 578]], 6, 8921, 10, true), 'wasteland')); // 蛮荒界域
  features.push(area(wobble([[688, 108], [868, 106], [892, 268], [728, 286], [666, 200]], 5, 8924, 10, true), 'mountains')); // 雷鸣雷霆山脉
  features.push(area(wobble([[692, 464], [878, 456], [886, 576], [718, 592]], 5, 8923, 10, true), 'wasteland')); // 血天魔渊与广寒边缘

  // ── 星河 ──
  features.push(river(wobble([[112, 186], [234, 274], [346, 342], [428, 370]], 2.4, 8930, 7), 3.0, '风元星河'));
  features.push(river(wobble([[698, 142], [794, 200], [876, 250]], 2.2, 8931, 7), 2.8, '雷鸣天河'));

  // ── 地理界线与极简海域注记（无叠字）──
  features.push(border(wobble([[536, 68], [520, 208], [538, 386], [528, 622]], 4, 8935, 14), 'region', '沧溟灵海'));
  features.push(
    label(548, 448, '沧 溟 灵 海', 'water'),
  );

  return {
    id: 'lingjie',
    name: '灵界',
    title: '风元沧溟灵界图',
    description: '按原著鼎足三角分布绘就：风元大陆居西/西南（人妖边缘、飞灵百族与蛮荒界域），雷鸣大陆居东北，最小且独立的血天大陆居东南，中间隔沧溟灵海。',
    theme: 'ancient',
    landform: 'continent',
    scale: 'world',
    metersPerUnit: 5000,
    seed: 88209,
    width: 1000,
    height: 700,
    startLocationId: 'tianyuan_cheng',
    unlock: {
      minTier: 6,
      flags: ['已飞升灵界'],
      directorStages: ['stage_spirit_ascension', 'stage_mahayana_tribulation'],
    },
    regions: [
      { id: 'fengyuan_core', name: '风元人妖疆域', terrain: 'farmland', x: 336, y: 318, radius: 120, danger: 3, faction: '天渊城与人妖两族', color: '#2b6d6e', minTier: 5, description: '风元大陆边缘人妖两族核心疆域，灵气较人界浓郁十倍。' },
      { id: 'feiling_tribes', name: '飞灵百族域', terrain: 'mountains', x: 182, y: 196, radius: 120, danger: 4, faction: '飞灵族与天云十三族', color: '#4f6b26', minTier: 5, encounters: ['异族巡哨', '飞灵卫队'], description: '飞灵族、天鹏圣族与百族林立的争锋之域。' },
      { id: 'manhuang_region', name: '蛮荒古兽界', terrain: 'wasteland', x: 204, y: 540, radius: 135, danger: 5, faction: '蛮荒世界八大妖王', color: '#7a542e', minTier: 6, encounters: ['蛮荒太古凶兽'], description: '延展于风元大陆边缘的原始荒原，盘踞八大真灵王与太古凶兽。' },
      { id: 'shengdao_region', name: '人妖圣岛', terrain: 'mountains', x: 546, y: 268, radius: 105, danger: 4, faction: '人妖圣岛与真灵世家', color: '#8c2f1c', minTier: 6, description: '沧溟灵海中央两族圣岛与真灵世家镇守之地。' },
      { id: 'xuetian_leiming', name: '雷鸣与血天域', terrain: 'hills', x: 786, y: 262, radius: 155, danger: 4, minTier: 6, encounters: ['异界魔探', '海王族强修'], description: '隔海遥望的雷鸣巨陆（角蚩、海王族）与独立血天大陆（宗门割据）。' },
      { id: 'guanghan_demon', name: '广寒与魔渊', terrain: 'wasteland', x: 792, y: 534, radius: 115, danger: 5, faction: '圣界魔族', color: '#5a2d5e', minTier: 7, encounters: ['魔界圣族大军', '广寒古兽'], description: '广寒秘境入口与魔界裂隙交汇的死战前线，直面圣界始祖锋芒。' },
    ],
    locations: [
      { id: 'xilingchi', name: '洗灵池', aliases: ['飞升洗灵池', '飞灵边界'], kind: 'temple', x: 288, y: 268, regionId: 'fengyuan_core', known: true, danger: 2, services: ['heal', 'rest'], restPrice: 0, description: '下界化神偷渡灵界后重塑灵躯、转化灵界混元灵力的必经之地。' },
      { id: 'tianyuan_cheng', name: '天渊城', aliases: ['青冥卫', '风元人妖城'], kind: 'capital', x: 364, y: 318, regionId: 'fengyuan_core', known: true, danger: 3, services: ['rest', 'trade', 'supply', 'train', 'heal'], restPrice: 40, links: { events: [{ eventId: 'spirit_realm_tribulation', packId: 'world:fanren_xiuxian:events' }] }, description: '灵界风元大陆人妖两族铁血巨城，青冥卫驻守边疆，战功换宝公允。' },
      { id: 'qingyuangong', name: '青元宫旧址', aliases: ['青元子洞府'], kind: 'ruin', x: 348, y: 422, regionId: 'fengyuan_core', danger: 4, minTier: 6, description: '青元剑诀始祖青元子在灵界留下的剑道传承古宫。' },
      { id: 'feiling_city', name: '飞灵圣城', aliases: ['飞灵族主城'], kind: 'city', x: 168, y: 168, regionId: 'feiling_tribes', danger: 4, minTier: 5, services: ['rest', 'trade', 'supply'], restPrice: 35, description: '飞灵族核心巨城，汇聚五色圣禽血脉强修与灵界异族商贸。' },
      { id: 'tianyun_tribes', name: '天云十三族域', aliases: ['天云晶族'], kind: 'town', x: 268, y: 152, regionId: 'feiling_tribes', danger: 4, minTier: 6, services: ['trade'], description: '天云十三族盘踞之地，盛产珍稀雷属性灵材与古修阵图。' },
      { id: 'tianpeng_peak', name: '天鹏圣山', aliases: ['天鹏族'], kind: 'landmark', x: 126, y: 274, regionId: 'feiling_tribes', danger: 4, minTier: 6, description: '飞灵族支脉天鹏圣族圣地，隐藏着鲲鹏真灵血脉传承。' },
      { id: 'manhuang', name: '蛮荒荒原', aliases: ['八大妖王领地'], kind: 'wild', x: 204, y: 540, regionId: 'manhuang_region', danger: 5, minTier: 6, description: '位于风元大陆边缘的蛮荒界域，八大真灵王制定《蛮荒法典》共治。' },
      { id: 'shengdao', name: '人妖圣岛', aliases: ['灵界圣岛'], kind: 'fortress', x: 546, y: 336, regionId: 'shengdao_region', danger: 5, minTier: 7, services: ['rest', 'heal', 'supply'], restPrice: 50, description: '沧溟灵海中央的人妖两族圣岛，大乘老祖联手镇守的魔劫主战场。' },
      { id: 'longjia_domain', name: '陇家真灵圣域', aliases: ['真灵世家'], kind: 'fortress', x: 544, y: 216, regionId: 'shengdao_region', danger: 4, minTier: 7, services: ['trade', 'rest'], restPrice: 45, description: '灵界顶尖真灵世家陇家驻地，掌控上古真灵契约与飞升资源。' },
      { id: 'leiming_ruins', name: '雷鸣大陆古墟', aliases: ['雷鸣大陆'], kind: 'ruin', x: 800, y: 196, regionId: 'xuetian_leiming', danger: 5, minTier: 7, description: '灵界表面实力最强的雷鸣大陆遗墟，角蚩族与海王族盘踞，暗藏蟹道人昔年因果。' },
      { id: 'xuetian_port', name: '血天大陆渡口', aliases: ['血天大陆'], kind: 'port', x: 716, y: 472, regionId: 'xuetian_leiming', danger: 4, minTier: 6, services: ['rest', 'trade', 'supply'], restPrice: 40, description: '三大陆中面积最小、以血魔宗门割据的血天大陆跨海传送枢纽。' },
      { id: 'guanghan_front', name: '广寒界入口', aliases: ['广寒界', '广寒令'], kind: 'cave', x: 774, y: 538, regionId: 'guanghan_demon', danger: 5, minTier: 7, links: { events: [{ eventId: 'guanghan_ruins', packId: 'world:fanren_xiuxian:events' }] }, description: '百年开启一次的上古广寒秘境入口，玄天之宝与仙界掌天瓶真相在此浮现。' },
      { id: 'demon_rift', name: '圣界魔隙前线', aliases: ['魔界裂缝', '魔渊'], kind: 'wild', x: 848, y: 562, regionId: 'guanghan_demon', danger: 5, minTier: 8, description: '圣界魔族三大始祖撕裂灵界壁障的绝死战场。' },
      { id: 'ascension_altar', name: '飞升仙台', aliases: ['大天劫台', '真仙之门'], kind: 'landmark', x: 548, y: 122, regionId: 'shengdao_region', danger: 5, minTier: 8, description: '大乘圆满修士迎战九重飞升大天劫、推开真仙界之门的无上仙台。' },
    ],
    routes: [
      { id: 'fr_s_xiling_tianyuan', from: 'xilingchi', to: 'tianyuan_cheng', kind: 'road', name: '青冥接引道', danger: 2 },
      { id: 'fr_s_xiling_feiling', from: 'xilingchi', to: 'feiling_city', kind: 'air', name: '飞灵航链', danger: 3 },
      { id: 'fr_s_xiling_tianyun', from: 'xilingchi', to: 'tianyun_tribes', kind: 'road', name: '北境天云道', danger: 3 },
      { id: 'fr_s_feiling_tianyun', from: 'feiling_city', to: 'tianyun_tribes', kind: 'air', name: '百族传送阵', danger: 3 },
      { id: 'fr_s_feiling_tianpeng', from: 'feiling_city', to: 'tianpeng_peak', kind: 'mountain', name: '圣禽山径', danger: 3 },
      { id: 'fr_s_tianpeng_manhuang', from: 'tianpeng_peak', to: 'manhuang', kind: 'trail', name: '蛮荒边界', danger: 5, check: { stat: 'dim3', dc: 15 } },
      { id: 'fr_s_tianyuan_qingyuan', from: 'tianyuan_cheng', to: 'qingyuangong', kind: 'road', name: '青元古道', danger: 3 },
      { id: 'fr_s_qingyuan_manhuang', from: 'qingyuangong', to: 'manhuang', kind: 'trail', name: '蛮荒探秘道', danger: 5 },
      { id: 'fr_s_tianyuan_shengdao', from: 'tianyuan_cheng', to: 'shengdao', kind: 'air', name: '人妖传送阵链', danger: 3 },
      { id: 'fr_s_shengdao_longjia', from: 'shengdao', to: 'longjia_domain', kind: 'air', name: '真灵阵链', danger: 3 },
      { id: 'fr_s_longjia_ascend', from: 'longjia_domain', to: 'ascension_altar', kind: 'air', name: '飞升天阶', danger: 5, requires: { minTier: 8 } },
      { id: 'fr_s_longjia_leiming', from: 'longjia_domain', to: 'leiming_ruins', kind: 'sea', name: '雷鸣跨海传送', danger: 4 },
      { id: 'fr_s_shengdao_xuetian', from: 'shengdao', to: 'xuetian_port', kind: 'sea', name: '沧溟渡航', danger: 4 },
      { id: 'fr_s_leiming_xuetian', from: 'leiming_ruins', to: 'xuetian_port', kind: 'sea', name: '东海跨陆阵', danger: 4 },
      { id: 'fr_s_xuetian_guanghan', from: 'xuetian_port', to: 'guanghan_front', kind: 'trail', name: '广寒险径', danger: 5 },
      { id: 'fr_s_guanghan_demon', from: 'guanghan_front', to: 'demon_rift', kind: 'mountain', name: '魔渊死线', danger: 5, check: { stat: 'dim4', dc: 16 } },
    ],
    features,
  };
}

export function buildFanrenMap(): MapModuleSchema {
  const mortal = buildMortalRealm();
  const spirit = buildSpiritRealm();
  return {
    version: 1,
    title: mortal.title,
    theme: 'ancient',
    landform: 'continent',
    scale: 'world',
    metersPerUnit: mortal.metersPerUnit,
    seed: mortal.seed,
    width: 1000,
    height: 700,
    fog: true,
    travel: { minutesPerUnit: 1.5, staminaPerHour: 1.5 },
    startLocationId: mortal.startLocationId,
    regions: mortal.regions,
    locations: mortal.locations,
    routes: mortal.routes,
    features: mortal.features,
    realms: [mortal, spirit],
    realmPortals: [
      {
        id: 'fr_portal_ascend_xilingchi',
        from: 'space_node',
        to: 'xilingchi',
        kind: 'warp',
        name: '偷渡空间节点·飞升洗灵池',
        danger: 5,
        minutes: 120,
        oneWay: true,
        requires: { minTier: 5 },
        check: { stat: 'dim2', dc: 16 },
      },
      {
        id: 'fr_portal_ascend_tianyuan',
        from: 'space_node',
        to: 'tianyuan_cheng',
        kind: 'warp',
        name: '空间节点直坠天渊城',
        danger: 5,
        minutes: 180,
        oneWay: true,
        requires: { minTier: 5 },
        check: { stat: 'dim2', dc: 17 },
      },
    ],
  };
}
