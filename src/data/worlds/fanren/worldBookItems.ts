import type { WorldBookEntryDef } from '../../worlds-schema';

/**
 * 原著至宝、功法、丹药、奇虫、傀儡与阵法符宝百科（24 条，全为 entryType: 'items'）。
 * UID 范围：250–299。
 */
export const FANREN_WORLDBOOK_ITEMS: WorldBookEntryDef[] = [
  { uid: 251, key: ['掌天瓶', '小绿瓶', '神秘绿瓶', '绿液', '参天造化露'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '掌天瓶（神秘绿瓶）', content: '贯穿全书的无上仙界至宝，前期仅显露出墨绿古拙、七日凝聚催熟灵草“绿液”的逆天功效。蕴含时间法则本源，乃真仙界垂涎之物，怀璧其罪绝不可外泄。' },
  { uid: 252, key: ['金阙玉书', '金页'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '金阙玉书', content: '散落人灵两界的仙界金篆文残页，载有《梵圣真魔功》《百脉炼宝诀》《炼神术》等诸多震古烁今的逆天秘术。' },
  { uid: 253, key: ['玄天斩灵剑', '玄天之宝', '玄天果实'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '玄天斩灵剑与玄天之宝', content: '灵界至高法则神器，每件皆含混沌法则残丝。韩立凭掌天瓶催熟玄天果实炼成“玄天斩灵剑”，一剑斩出可撕裂虚空与大乘护体法相。' },
  { uid: 254, key: ['虚天鼎', '乾蓝冰焰', '紫罗极火'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '虚天鼎与两大灵焰', content: '虚天殿压轴通天灵宝虚天鼎，内藏至寒“乾蓝冰焰”；若与温天仁之“紫罗极火”融合，威能足以重创化神乃至合体强敌。' },
  { uid: 255, key: ['青竹蜂云剑', '大庚剑阵', '金雷竹'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '青竹蜂云剑与大庚剑阵', content: '以万年“金雷竹”炼制的七十二口成套本命飞剑，内蕴克尽魔魂邪煞的“辟邪神雷”，结成“大庚剑阵”可化万千金丝剑网绞杀强敌。' },
  { uid: 256, key: ['风雷翅', '雷遁'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '风雷翅', content: '九级裂风兽风希炼制的绝世飞行至宝，瞬息千里兼备雷遁之速，助韩立无数次从元婴后期与化神围剿下脱身。' },
  { uid: 257, key: ['平山印', '乾坤塔', '八灵尺'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '平山印、乾坤塔与八灵尺', content: '人界昆吾山与大晋赫赫有名的三大仿制/通天重宝：平山印镇压万钧，乾坤塔护体收物，八灵尺灵光扫荡破法无双。' },
  { uid: 258, key: ['山河珠', '五子同心魔', '黑风旗'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '山河珠、五子同心魔与黑风旗', content: '上古魔道与灵界异宝：五子同心魔乃极阴老祖杀手锏般的群魔重宝；山河珠蕴含重山空间威能；黑风旗刮起遮天阴风困杀元婴。' },
  { uid: 259, key: ['破灭法目', '明清灵眼', '灵目神通'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '明清灵眼与破灭法目', content: '修仙界罕见的瞳术神通：明清灵眼可看破隐匿敛息与阵法幻境破绽；破灭法目更能释放毁灭灵光洞穿敌修防御。' },
  { uid: 260, key: ['宝物品阶', '法器', '符宝', '古宝', '法宝', '通天灵宝'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '修仙宝物品阶大全', content: '法器（炼气筑基）→ 符宝（封印法宝一击之威）→ 法宝 / 本命法宝（结丹元婴温养）→ 古宝（上古遗宝、威力霸道）→ 通天灵宝（仿制玄天）→ 玄天之宝（灵界至高法则宝物）。' },
  { uid: 261, key: ['长春功', '青元剑诀', '三转重元功'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '长春功与青元剑诀', content: '《长春功》乃七玄门起手木属性基础功法；《青元剑诀》配“三转重元功”散功重修虽极耗岁月，却令法力精纯远超同阶，奠定大道根基。' },
  { uid: 262, key: ['大衍决', '炼神术', '神识秘术'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '大衍决与炼神术', content: '大衍神君所创《大衍决》专修分化神念，可同时驭使成套飞剑与傀儡大军；灵界禁术《炼神术》以重塑神识著称，威力逆天。' },
  { uid: 263, key: ['梵圣真魔功', '明王诀'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '梵圣真魔功与明王诀', content: '结合佛门金身与魔道霸体的至高炼体功法，修至大成可化三头六臂金银法相，正面肉搏灵界大乘。' },
  { uid: 264, key: ['惊蛰十二变', '鲲鹏变', '天凤变', '巨猿变'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '惊蛰十二变', content: '集太古真灵（鲲鹏、天凤、山岳巨猿等）精血神通于一身的无上秘术，兼顾狂暴体魄与极速遁法。' },
  { uid: 265, key: ['托天魔功', '六极真魔功'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '托天魔功与六极真魔功', content: '蛮胡子纵横星海的《托天魔功》力大无穷；圣界六极圣祖一脉的《六极真魔功》更蕴含遮天魔煞威压。' },
  { uid: 266, key: ['玄阴经', '天都尸火'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '玄阴经与天都尸火', content: '极阴岛秘传的阴毒鬼道魔功，配套阴冷诡谲的“天都尸火”，专蚀修士灵光与元神。' },
  { uid: 267, key: ['素女轮回功'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '素女轮回功', content: '掩月宗南宫婉主修的绝世功法，威力惊世却伴随轮回散功之凶险，每每需重修以登更高巅峰。' },
  { uid: 268, key: ['百脉炼宝诀', '元磁神光', '北极元光'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '百脉炼宝诀、元磁神光与北极元光', content: '《百脉炼宝诀》可将本命宝物融炼经脉之中；星宫“元磁神光”克尽五行法宝；“北极元光”乃偷渡空间节点保命至宝神通。' },
  { uid: 269, key: ['黄龙丹', '金髓丸', '筑基丹', '筑基主药'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '黄龙丹、金髓丸与筑基丹', content: '炼气期日常倚重黄龙丹与金髓丸苦修积攒；而炼气冲关筑基必备的“筑基丹”需血色禁地玉髓芝、紫猴花、天灵果三大主药。' },
  { uid: 270, key: ['降尘丹', '凝金丹', '培婴丹', '万年灵乳', '补天丹'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '凝金丹、培婴丹、万年灵乳与补天丹', content: '破境核心神丹体系：结丹倚赖凝金丹/降尘丹；结婴倚赖九曲灵参、碧焰酒与雪魄丸；万年灵乳瞬间补足海量法力；补天丹能洗髓补足灵根缺憾。' },
  { uid: 271, key: ['噬金虫', '虫王'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '噬金虫（上古奇虫王）', content: '位列上古奇虫榜前列的无物不噬奇虫，成熟体噬金虫王足以令大乘始祖与魔界魔尊闻之色变。' },
  { uid: 272, key: ['啼魂', '六翼霜蚣', '血玉蜘蛛', '豹麟兽'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '啼魂兽、六翼霜蚣与豹麟兽', content: '啼魂兽天生克制一切鬼魂阴邪；六翼霜蚣寒毒刺骨不断蜕变；血玉蜘蛛吐丝破禁；豹麟兽则乃灵界强悍真灵血脉战兽。' },
  { uid: 273, key: ['大衍傀儡', '元婴傀儡', '炼尸'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '大衍傀儡与曲魂炼尸', content: '依循大衍机关道炼制的成群战傀，乃至媲美元婴修士的元婴战傀与炼尸曲魂，替本体探路挡劫、围剿强敌屡建奇功。' },
  { uid: 274, key: ['颠倒五行阵', '两仪微尘阵', '天雷子', '万里神行符'], constant: false, order: 6, position: 'before_char', entryType: 'items', comment: '颠倒五行阵、两仪微尘阵与天雷子', content: '辛如音传下的“颠倒五行阵”令结丹修士亦难轻易脱困；古修“两仪微尘阵”威震天南；“天雷子”与“万里神行符”则是斗法阴人与跑路绝佳消耗杀器。' },
];
