import type { WorldBookEntryDef } from '../../worlds-schema';

/**
 * 双界 38 处地标档案：人界 24 处（UID 201–224）＋ 灵界 14 处（UID 225–238）。
 * 每一条 comment 与 src/data/worldMaps/fanren.ts 中的 location.name 100% 精确同名对应。
 */
export const FANREN_WORLDBOOK_LORE: WorldBookEntryDef[] = [
  // ── 人界 24 地标 ──
  { uid: 201, key: ['七玄门', '神手谷', '彩霞山'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '七玄门', content: '镜州彩霞山江湖大派七玄门，后山神手谷云雾缭绕、药香氤氲。韩立在此随墨居仁修习长春功、结交厉飞雨、偶得神秘绿瓶，亦在此反杀夺舍踏上仙途。' },
  { uid: 202, key: ['嘉元城', '墨府', '惊蛟会'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '嘉元城', content: '镜州繁华凡人巨城，城内有墨府与惊蛟会盘踞。韩立在此履行墨居仁遗嘱、照拂墨彩环并了结凡尘旧缘。' },
  { uid: 203, key: ['太南谷', '太南小会'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '太南谷', content: '隐匿越国荒山的散修聚会之地。坊市内交易符箓法器与低阶灵药，外围则是散修初次领略杀人夺宝铁律之险地。' },
  { uid: 204, key: ['黄枫谷', '太岳山脉', '百药园'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '黄枫谷', content: '越国太岳山脉正道大派。门内僻静的百药园灵气充沛，曾为韩立绝佳的绿液催熟灵草与炼丹遮掩之地。' },
  { uid: 205, key: ['掩月宗', '掩月山'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '掩月宗', content: '越国七派中实力最盛的宗门，以清幽灵峰与《素女轮回功》著称，乃是南宫婉出身之地。' },
  { uid: 206, key: ['血色禁地', '墨蛟殿'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '血色禁地', content: '越国七派五年一开的试炼禁地，禁制封锁、妖兽横行，盛产筑基丹三大主药。核心墨蛟殿是韩立与南宫婉结缘之处。' },
  { uid: 207, key: ['燕家堡', '金鼓原'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '燕家堡', content: '越国老牌修仙世家堡垒，魔道六宗联姻密谋暴露后，金鼓原烽烟由此点燃，越国七派彻底倾覆。' },
  { uid: 208, key: ['元武古传送阵', '古传送阵', '元武国'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '元武古传送阵', content: '深藏元武国废弃矿洞下的上古跨海传送阵，经辛如音修补重光，可将修士瞬息传送至万里之外乱星海魁星岛。' },
  { uid: 209, key: ['落云宗', '云梦山'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '落云宗', content: '天南溪国云梦山脉正道大宗，灵脉丰饶、门风务实。韩立重返天南后于此碎丹成婴、成为大长老。' },
  { uid: 210, key: ['天道城', '九国盟盟城'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '天道城', content: '天南正魔两道与九国盟抵御慕兰法士南侵的边境枢纽巨城，魏无涯等元婴后期大修士常年坐镇。' },
  { uid: 211, key: ['坠魔谷', '灵烛果'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '坠魔谷', content: '上古魔界入侵遗址，谷内空间裂缝纵横切割万物，却也生有灵烛果与太古残宝，元婴老祖亦视若死地。' },
  { uid: 212, key: ['慕兰草原', '草原边疆'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '慕兰草原', content: '天南西北广袤无垠的草原，慕兰与突兀法士世代繁衍，风沙与圣禽战鼓常年回荡于边境线。' },
  { uid: 213, key: ['晋京', '大晋皇城'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '晋京', content: '大晋王朝第一巨城，凡俗皇权叶家与顶级正魔势力交错共存，高阶拍卖会云集通天灵宝残件。' },
  { uid: 214, key: ['大晋佛宗圣刹', '雷音寺'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '大晋佛宗圣刹', content: '大晋佛道至高圣刹，金身梵音绵延千年，克制天下鬼煞魔修。' },
  { uid: 215, key: ['阴罗宗总坛', '阴罗宗'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '阴罗宗总坛', content: '大晋魔道十宗巨头之一的总坛所在，阴气遮天、炼尸鬼道禁制密布，正道修士不敢轻踏。' },
  { uid: 216, key: ['昆吾山', '昆吾殿'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '昆吾山', content: '大晋第一奇山，数千年封印松动后释出魔界元刹圣祖分魂与大量上古通天灵宝，震动整个人界化神棋局。' },
  { uid: 217, key: ['小极宫', '寒焰殿'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '小极宫', content: '极北冰原绝顶宗门，冰封万载灵脉奇寒。宫中太阴寒焰令无数大能垂涎，亦牵出北极元光线索。' },
  { uid: 218, key: ['魁星岛', '海猿岛'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '魁星岛', content: '乱星海外围大岛，元武国古传送阵出口所在。初入星海者常于此隐藏身份、猎杀妖兽积蓄结丹资粮。' },
  { uid: 219, key: ['妙音门岛', '妙音门坊市'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '妙音门岛', content: '妙音门海上驻地与商贸情报中心，紫灵以此周旋星宫、极阴与逆星盟夹缝之间。' },
  { uid: 220, key: ['天星城', '圣山'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '天星城', content: '拔海而起的二十六座圣山组成人界第一修仙都会，灵脉洞府按层出租，星宫双圣坐镇其中。' },
  { uid: 221, key: ['极阴岛', '玄阴魔岛'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '极阴岛', content: '乱星海魔道巨头极阴老祖巢穴，玄阴鬼雾笼罩、戒备森严。' },
  { uid: 222, key: ['虚天殿', '冰火道', '极妙幻境'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '虚天殿', content: '三百年一现的乱星海第一古修秘境，内含鬼怨之地、极妙幻境、冰火道、补天丹与核心宝物虚天鼎。' },
  { uid: 223, key: ['奇渊岛', '外星海坊市'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '奇渊岛', content: '外星海最大的人族散修据点大岛，四周妖风卷浪，出岛猎杀化形海妖者皆在此补给易物。' },
  { uid: 224, key: ['空间节点', '界壁裂缝', '界面通道'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '空间节点·界壁裂缝', content: '横亘人界与灵界之间的致命空间裂缝。唯有化神绝巅备足防御重宝与北极元光，方可九死一生偷渡飞升灵界。' },

  // ── 灵界 14 地标 ──
  { uid: 225, key: ['洗灵池', '飞灵边界'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '洗灵池', content: '下界化神偷渡灵界后重塑灵躯、转化灵力属性为灵界混元灵力的必经之地。' },
  { uid: 226, key: ['天渊城', '青冥卫', '风元人妖城'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '天渊城', content: '灵界风元大陆人妖两族核心铁城，青冥卫守御异族侵袭，是飞升修士踏足灵界的第一处落脚圣地。' },
  { uid: 227, key: ['青元宫旧址', '青元宫'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '青元宫旧址', content: '《青元剑诀》创派大乘青元子在灵界留下的古老道场，暗藏高阶剑诀与本命剑道真解。' },
  { uid: 228, key: ['飞灵圣城', '飞灵族主城'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '飞灵圣城', content: '灵界飞灵族核心巨城，汇聚五色圣禽血脉强修与灵界百族珍奇商贸。' },
  { uid: 229, key: ['天云十三族域', '天云晶族'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '天云十三族域', content: '风元大陆强横异族天云十三族盘踞疆域，盛产高阶雷属性灵材与古阵图。' },
  { uid: 230, key: ['天鹏圣山', '天鹏族'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '天鹏圣山', content: '飞灵族支脉天鹏圣族圣地，深藏鲲鹏真灵血脉传承与极速遁术秘密。' },
  { uid: 231, key: ['蛮荒荒原', '蛮荒'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '蛮荒荒原', content: '八大太古妖王盘踞的凶险荒原，灵药遍地却连合体修士都九死一生。' },
  { uid: 232, key: ['人妖圣岛', '灵界圣岛', '圣岛'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '人妖圣岛', content: '人妖两族合体大乘联合坐镇的最高防卫圣岛，魔劫爆发之际直面圣界始祖锋芒。' },
  { uid: 233, key: ['陇家真灵圣域', '真灵世家'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '陇家真灵圣域', content: '灵界顶尖真灵世家陇家祖地，掌控上古真灵血脉秘约与跨大陆顶级资源。' },
  { uid: 234, key: ['血天大陆渡口', '血天大陆'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '血天大陆渡口', content: '连接风元与血天、雷鸣两大大陆的巨型传送枢纽，异族密探与高阶散修鱼龙混杂。' },
  { uid: 235, key: ['雷鸣大陆古墟', '雷鸣大陆'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '雷鸣大陆古墟', content: '雷鸣大陆上古雷修遗墟，暗藏圣傀门蟹道人昔年因果与绝世雷道秘宝。' },
  { uid: 236, key: ['广寒界入口', '广寒界', '广寒令'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '广寒界入口', content: '百年开启一次的上古广寒秘境入口，玄天之宝与仙界掌天瓶真相在此逐层浮出水面。' },
  { uid: 237, key: ['圣界魔隙前线', '魔界裂缝', '魔渊'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '圣界魔隙前线', content: '圣界三大始祖撕裂灵界壁障掀起魔劫的绝死前线，一战关乎两界亿万生灵存亡。' },
  { uid: 238, key: ['飞升仙台', '大天劫台', '真仙之门'], constant: false, order: 7, position: 'before_char', entryType: 'lore', comment: '飞升仙台', content: '大乘圆满修士迎战九重飞升大天劫、蜕凡成仙推开真仙界之门的无上仙台。' },
];
