import type { WorldBookEntryDef } from '../../worlds-schema';

/**
 * 核心常驻设定、经济历法、关系、岁时大事、文化风俗铁律、十阶境界与模块规则。
 * 仅 4 条精炼常驻（setting / rules / highlights / 成长体系规则），其余全部按关键词精准触发。
 */
export const FANREN_WORLDBOOK_CORE: WorldBookEntryDef[] = [
  // ── 常驻核心（3 条）──
  {
    uid: 1,
    key: [],
    constant: true,
    order: 1,
    position: 'before_char',
    entryType: 'setting',
    comment: '世界设定',
    content: '天南修仙界、无边乱星海、灵气鼎盛的大晋王朝，乃至飞升之上的浩瀚灵界风元、血天与雷鸣大陆，共同构成忘语笔下冷峻真实的《凡人修仙传》世界。大道无情，灵根定先天、资源定生死、算计定存亡。一介资质平庸的凡人少年自越国七玄门神手谷出发，凭谨慎心性、神秘掌天绿瓶与步步后手，历正魔大战、星海虚天殿、坠魔谷与大晋昆吾山，终偷渡空间节点飞升灵界天渊城，历魔劫、证大乘、叩开真仙界之门。',
    meta: {
      genre: '凡人流古典修仙（人界＋灵界双篇）',
      location: '人界（天南·乱星海·大晋·极北）＋ 灵界（风元·飞灵·蛮荒·圣岛·血天雷鸣）',
      timePeriod: '天南修仙历 · 人灵双篇全纪元',
      atmosphere: '冷峻克制、资源稀缺、杀伐果决、步步为营',
      conflict: '凡人灵根与资源匮乏之争、正魔异族倾轧、飞升天道与灵界圣祖魔劫',
      estimatedPlaytime: '40-150+ 小时',
      recommendedFor: ['原著考据党', '喜欢双界独立舆图与稳健发育', '长线从凡人修至大乘飞升'],
      avoidIf: ['偏好无脑开挂碾压一切', '不喜欢资源筹划与境界瓶颈'],
      narrativeStyle: {
        tone: '沉稳克制、世故真实、重利弊权衡与伏笔后手',
        pacing: '慢热扎实，闭关积累与险境爆发交替',
        contentWarnings: ['修仙界残酷争斗', '夺舍与炼尸血修设定', '弱肉强食'],
      },
    },
  },
  {
    uid: 2,
    key: [],
    constant: true,
    order: 2,
    position: 'before_char',
    entryType: 'rules',
    comment: '世界规则',
    content: '力量体系：凡人→炼气(十三层)→筑基→结丹→元婴→化神（人界绝巅）→炼虚→合体→大乘→真仙（灵界与飞升）。\n社会结构：人界由正道宗门、魔道巨擘、修仙世家与散修坊市割据；灵界由人妖两族依托天渊城与圣岛对抗异族与圣界魔族。\n核心铁律：灵根决定吐纳快慢与前期瓶颈；高一阶修士通常对低阶具碾压威压；杀人夺宝与隐匿修为乃常态；一人一生仅可夺舍一次且无法强夺高修为者；人界天地灵气稀薄，化神须寻空间节点九死一生偷渡灵界并经洗灵池重塑灵躯。',
    meta: {
      powerSystem: '十阶修仙体系（凡人→炼气→筑基→结丹→元婴→化神→炼虚→合体→大乘→真仙）',
      socialStructure: '人界正魔宗门与散修坊市割据；灵界人妖两族、蛮荒百族与圣界并立',
      specialRules: [
        '灵根铁律：五/四属性伪灵根最苦却最熬心志，异灵根凌厉特殊，天灵根结丹前几无瓶颈',
        '夺舍铁律：元婴方可夺舍，一人一生仅限一次，且须压制对方神识',
        '双界铁律：人界化神受天地压制，唯有穿越空间节点方可飞升灵界开启灵界舆图',
        '生存准则：不轻信陌生修士、坊市交易防尾随、斗法先备遁法与后手',
      ],
    },
  },
  {
    uid: 3,
    key: [],
    constant: true,
    order: 6,
    position: 'before_char',
    entryType: 'highlights',
    comment: '核心特色',
    content: '1. 人灵双界独立古卷全图：人界「凡人山海全图」（7大域24地标）与灵界「风元沧溟灵界图」（6大域14地标），随飞升动态切换！\n2. 十二大修仙道途＋全灵根特殊体质：剑、刀、体、丹、器、符、阵、御兽、蛊虫、血修、魂修、魔修 12 道途，10 种灵根、8 种特殊体质、4 项神技与 16 项修仙百艺。\n3. 百科级原著世界书：全面收录人灵两界宗门、人物、地标、法宝功法丹药与奇虫阵法。\n4. 内置原著导演主线：8 阶段 24 因果节点 24 位可扮演原著人物，选卷七/八灵界起点可直接降临天渊城。',
    meta: {
      highlights: [
        '独立人界/灵界双全幅舆图，随飞升突破与空间节点动态切换',
        '十二修仙道途＋十种灵根＋八种特殊体质＋十六项修仙百艺',
        '百科级原著世界书覆盖人界与灵界百余核心势力、人物与至宝',
        '内置原著导演主线支持 24 位原著角色扮演与 8 大卷起点开局',
      ],
    },
  },

  // ── 经济与历法（UID 4–6）──
  {
    uid: 4,
    key: ['灵石', '下品灵石', '中品灵石', '上品灵石', '极品灵石', '货币', '价格', '时间', '历法'],
    constant: false,
    order: 5,
    position: 'before_char',
    entryType: 'economy',
    comment: '灵石换算与修仙历法',
    content: '修仙界硬通货为灵石，按灵气精纯分下品、中品、上品、极品，官价通常一比百递进，实际交易中高阶灵石有价无市（可用于快速恢复法力、驱动古传送阵与布设大阵）。凡间银两对修士几无用处。闭关动辄数年乃至数十年，叙事时间按天南修仙历推进。',
    meta: {
      currency: { name: '灵石', symbol: '灵', description: '修仙界通行货币，亦是修炼、布阵与驱动古传送阵的核心能量源。' },
      priceLevel: '普通法器数十至百余下品灵石；筑基丹常炒至数百至上千灵石；古宝与寿元灵药多以物易物。',
      calendar: '天南修仙历',
      startTime: '天南修仙历 1 年 正月 1 日 辰时',
      timeSpeed: '日常交涉按时辰计，赶路与闭关可跨月跨年',
      timeSystem: {
        mode: 'custom',
        calendarName: '天南修仙历',
        eraName: '仙历',
        start: { year: 1, month: 1, day: 1, hour: 8, minute: 0 },
        months: [
          { name: '正月', days: 30 }, { name: '二月', days: 30 }, { name: '三月', days: 30 },
          { name: '四月', days: 30 }, { name: '五月', days: 30 }, { name: '六月', days: 30 },
          { name: '七月', days: 30 }, { name: '八月', days: 30 }, { name: '九月', days: 30 },
          { name: '十月', days: 30 }, { name: '冬月', days: 30 }, { name: '腊月', days: 30 },
        ],
        weekdays: ['甲日', '乙日', '丙日', '丁日', '戊日', '己日', '庚日'],
        defaultTurnMinutes: 60,
        timeOfDayLabels: [
          { name: '子夜', startMinute: 0 },
          { name: '寅卯', startMinute: 4 * 60 },
          { name: '辰巳', startMinute: 8 * 60 },
          { name: '正午', startMinute: 12 * 60 },
          { name: '申酉', startMinute: 15 * 60 },
          { name: '黄昏', startMinute: 18 * 60 },
          { name: '亥夜', startMinute: 21 * 60 },
        ],
      },
    },
  },
  {
    uid: 5,
    key: ['坊市', '拍卖会', '黑市', '宗门俸禄', '妖丹', '丹药行情', '以物易物'],
    constant: false,
    order: 5,
    position: 'before_char',
    entryType: 'economy',
    comment: '丹药法宝行情与宗门俸禄',
    content: '宗门每月发放的灵石俸禄远不足以支撑修炼，修士须通过任务、采药、猎杀妖兽或修仙百艺自谋资粮。乱星海以五级以上海兽妖丹与天南千年灵药同列硬通重宝；大晋与灵界的高阶交换会往往只认稀有材料、残缺灵宝或上古丹方。',
    meta: {
      currency: { name: '灵石 / 妖丹', symbol: '灵', description: '乱星海与高阶交换会常以妖丹、万年灵药和珍稀矿材硬通易物。' },
      priceLevel: '筑基修士年俸数十灵石；天星城圣山灵脉洞府租金昂贵。',
    },
  },
  {
    uid: 6,
    key: ['军功', '青冥卫俸禄', '天渊城功勋', '洗灵丹药', '真灵晶'],
    constant: false,
    order: 5,
    position: 'before_char',
    entryType: 'economy',
    comment: '灵界战功与天渊城交易',
    content: '灵界灵气浓郁，普通下品灵石价值暴跌，高阶交易普遍以极品灵石、天地元材及势力“军功贡献”结算。在天渊城青冥卫，猎杀蛮荒异族与完成边塞任务所得军功可兑换炼神丹方、通天灵宝仿制品乃至合体瓶颈灵药。',
    meta: {
      currency: { name: '极品灵石 / 青冥军功', symbol: '功', description: '灵界高阶核心流通体系，军功可直接换取天渊城密库至宝。' },
      priceLevel: '炼虚级资源动辄数千军功，合体与玄天残宝有价无市。',
    },
  },

  // ── 关系与阶层（UID 7–9）──
  {
    uid: 7,
    key: ['师徒', '道侣', '盟约', '血契', '双修', '人情', '恩怨'],
    constant: false,
    order: 9,
    position: 'before_char',
    entryType: 'relationships',
    comment: '师徒道侣与修仙盟约',
    content: '修仙界关系冷峻现实：师徒间既有衣钵传承也有暗藏夺舍；同门在秘境常因一株灵药反目；结为双修道侣多求大道互补与互托后背（如韩立与南宫婉）；临时组队必以心魔誓约或血契约束，但利益足够大时仍须留三手后招。',
    meta: {
      relationships: {
        description: '以利益、信任与神魂誓约为核心的人际网络。',
        mechanics: '好感与信任需患难验证；口头承诺在顶级机缘面前极为脆弱。',
        types: [
          { name: '师徒', description: '衣钵倚仗，亦可能暗藏算计。' },
          { name: '道侣', description: '长生路上彼此托付后背、共参大道。' },
          { name: '临时盟友', description: '因秘境或强敌暂时联手，须靠实力制衡。' },
          { name: '宿敌仇家', description: '夺宝结仇不死不休，须斩草除根。' },
        ],
      },
    },
  },
  {
    uid: 8,
    key: ['辈分', '称呼', '师叔', '师祖', '前辈', '道友', '晚辈'],
    constant: false,
    order: 9,
    position: 'before_char',
    entryType: 'relationships',
    comment: '辈分与达者为先',
    content: '修仙界遵循“达者为先，境界为尊”，无关年龄大小：炼气称筑基师叔/前辈，筑基称结丹师祖，结丹遇元婴必执晚辈大礼；同阶不论正魔多互称“道友”。一旦突破大境界，昔日尊长亦可能改口称道友。',
    meta: {
      relationships: {
        description: '跨境界执晚辈礼，同阶互称道友；实力改变即重塑一切称谓。',
        types: [
          { name: '同阶道友', description: '表面客气拱手，暗地各留底牌。' },
          { name: '高阶前辈', description: '掌生杀大权，言辞恭顺。' },
        ],
      },
    },
  },
  {
    uid: 9,
    key: ['飞升同乡', '仙凡之隔', '墨彩环之问', '寿元差距'],
    constant: false,
    order: 9,
    position: 'before_char',
    entryType: 'relationships',
    comment: '仙凡永隔与飞升同乡',
    content: '一入仙门，便与凡尘亲友渐行渐远。百年弹指，昔日故人多已化作黄土，唯有同界飞升至灵界的老友（如韩立与冰凤、南宫婉、紫灵）方可在漫长千载孤独求道中彼此印证过往。',
    meta: {
      relationships: {
        description: '寿元拉锯决定长生路上的聚散离合。',
        types: [
          { name: '凡尘故人', description: '寿元难逾百载，往往一面成永别。' },
          { name: '飞升同乡', description: '灵界异族环伺下最稀缺的互信羁绊。' },
        ],
      },
    },
  },

  // ── 岁时大事（UID 10）──
  {
    uid: 10,
    key: ['升仙大会', '血色禁地', '虚天殿', '慕兰', '昆吾', '魔劫', '大天劫', '大事件'],
    constant: false,
    order: 10,
    position: 'before_char',
    entryType: 'events',
    comment: '人灵双篇岁时大事',
    content: '修仙界重大节点：十年一次升仙大会、五年一次血色禁地、魔道六宗入侵越国、三百年一现虚天殿、慕兰法士南侵、大晋昆吾山破封、小极宫太阴寒焰之乱、化神偷渡空间节点、百年广寒界开启、圣界魔劫决战与大乘飞升大天劫。',
    meta: {
      events: [
        { name: '升仙大会', trigger: '十年一次', description: '越国七派散修生死擂台，胜者得筑基丹入宗。', significance: 'minor' },
        { name: '血色禁地开启', trigger: '五年一次', description: '炼气弟子搏杀夺取筑基丹主药的绝险试炼。', significance: 'major' },
        { name: '魔道六宗入侵越国', trigger: '人界前期', description: '越国七派崩裂，元武古传送阵开启逃亡乱星海之路。', significance: 'major' },
        { name: '虚天殿现世', trigger: '三百年一次', description: '乱星海第一秘境破海而出，正魔老怪齐聚夺鼎。', significance: 'major' },
        { name: '慕兰法士南侵', trigger: '人界中期', description: '天南正魔被迫联手抗敌，元婴大能血战边关。', significance: 'major' },
        { name: '昆吾山破封', trigger: '人界后期', description: '大晋昆吾封印松动，魔界元刹圣祖分魂现世。', significance: 'major' },
        { name: '小极宫寒焰之争', trigger: '人界后期', description: '极北冰原内乱与化神博弈，牵引北极元光线索。', significance: 'major' },
        { name: '空间节点飞升', trigger: '化神期', description: '强渡致命界面风暴偷渡灵界风元大陆。', significance: 'major' },
        { name: '灵界圣岛魔劫', trigger: '灵界高潮', description: '圣界三大始祖率魔军入侵，人妖两族决战圣岛。', significance: 'major' },
        { name: '飞升大天劫', trigger: '大乘圆满', description: '迎战九重天劫蜕凡成仙，推开真仙界之门。', significance: 'major' },
      ],
    },
  },

  // ── 文化风俗与核心铁律（10 条，UID 11–20）──
  { uid: 11, key: ['灵根', '五属性', '伪灵根', '真灵根', '异灵根', '天灵根', '风灵根', '雷灵根', '冰灵根', '暗灵根', '五行圆满'], constant: false, order: 8, position: 'before_char', entryType: 'culture', comment: '灵根全谱系与特殊体质', content: '身具灵根者万中无一：四五属性为“伪灵根”（修炼极慢却最磨心性）；二三属性为“真灵根”（宗门中坚）；风、雷、冰、暗为“变异异灵根”（战力凌厉）；单一纯净属性为“天灵根”（结丹前全无瓶颈）；传说另有“五行圆满灵根”。此外还有玄阴之体、纯阳之体、龙吟之体、天生媚骨、明清灵体、先天剑体、辟邪雷骨等罕见特殊体质。' },
  { uid: 12, key: ['夺舍', '元婴出窍', '借尸还魂'], constant: false, order: 8, position: 'before_char', entryType: 'culture', comment: '夺舍铁律', content: '修仙界严苛铁律：唯有神识极强或元婴期以上修士方可施展夺舍重生。受天道反噬限制，一名修士一生只能成功夺舍一次，且绝无法夺舍修为高于自身的目标，否则神魂反而灰飞烟灭。' },
  { uid: 13, key: ['黑市', '杀人夺宝', '易容', '敛息', '尾随', '散修'], constant: false, order: 8, position: 'before_char', entryType: 'culture', comment: '坊市暗规与杀人夺宝', content: '所有修仙坊市护阵之内严禁私斗，但踏出十里即成无主法外之地。露财必招杀身之祸，老辣修士入市必改容貌、运敛息术并绕路甩脱眼线；散修行事狠辣多变，最不容轻视。' },
  { uid: 14, key: ['天劫', '心魔', '雷劫', '瓶颈', '闭关', '走火入魔'], constant: false, order: 8, position: 'before_char', entryType: 'culture', comment: '心魔劫与天雷渡劫', content: '结丹凝婴必经心魔拷问，往昔杀伐执念与凡尘遗憾皆化幻象袭扰识海；迈入化神、炼虚、合体与大乘后更有周期性小天劫与九重飞升大天劫，无数寿元将尽的老怪皆陨落雷云之下。' },
  { uid: 15, key: ['洞府', '灵脉', '护府阵法', '药园', '聚灵阵'], constant: false, order: 8, position: 'before_char', entryType: 'culture', comment: '洞府灵脉与闭关礼俗', content: '高阶灵脉洞府乃安身立命之本。无论是租住天星城圣山还是荒山自辟石府，首要皆是布下隐匿、防护、预警复合阵法，并常于洞府深处开辟地下药园与炼丹室，一闭动辄十余载。' },
  { uid: 16, key: ['洗灵池', '飞升者', '灵界规则', '混元灵气'], constant: false, order: 8, position: 'before_char', entryType: 'culture', comment: '灵界洗灵池与飞升者处境', content: '下界化神偷渡灵界后，须在“洗灵池”重塑凡躯、转化灵力属性方可适应狂暴的灵界天地元气。灵界百族林立、大乘如云，刚飞升的人界绝巅须收起锋芒重新积蓄。' },
  { uid: 17, key: ['银蝌文', '金篆文', '玉简', '功法传承', '仙文'], constant: false, order: 8, position: 'before_char', entryType: 'culture', comment: '银蝌文与金篆文', content: '普通功法刻于玉简以神识扫之即明；涉及灵界通天功法与仙界残篇者往往采用蕴含法则韵律的“银蝌文”或“金篆文”，神识不足强读反遭神魂反噬。' },
  { uid: 18, key: ['血修', '魂修', '魔修', '鬼道', '邪修', '蛊修', '正邪'], constant: false, order: 8, position: 'before_char', entryType: 'culture', comment: '正魔百道与血魂魔修', content: '修仙并无绝对善恶，正道宗门亦常弃子保本，魔道六宗与阴罗宗也有守诺枭雄。除剑、刀、体、丹、器、符、阵、御兽正统外，蛊虫修、血修、魂修、魔修各走偏锋，威力霸道却多伴心魔或天雷反噬。' },
  { uid: 19, key: ['奇虫榜', '真灵榜', '上古奇虫', '真灵'], constant: false, order: 8, position: 'before_char', entryType: 'culture', comment: '奇虫榜与真灵谱系', content: '上古奇虫榜收录噬金虫、六翼霜蚣、血玉蜘蛛等逆天异虫，培育至成熟期足以吞噬法宝乃至重创大乘。真灵则是灵界与仙界血脉顶端的太古神兽（真龙、天凤、鲲鹏、山岳巨猿等），一滴精血便引发两界血战。' },
  { uid: 20, key: ['空间节点', '界面风暴', '偷渡灵界', '界壁'], constant: false, order: 8, position: 'before_char', entryType: 'culture', comment: '空间节点与偷渡法则', content: '人界飞升通道久闭，化神修士无法借上古飞升台安然升界，只能遍寻薄弱“空间节点”顶着足以撕碎法身的界面风暴强渡。百不存一之局，须备齐北极元光、玄玉护盾与强悍肉身。' },

  // ── 十阶境界详述（UID 21–30）──
  { uid: 21, key: ['凡人境', '凡人', '未引气'], constant: false, order: 52, position: 'after_char', entryType: 'module_rule', comment: '凡人境', content: '【凡人境】\n寿元不过百载，世俗武功在炼气一张火球符面前脆弱如纸。当此境遇，唯有隐忍、学医辨药、结交义士并借机叩开仙门。' },
  { uid: 22, key: ['炼气期', '炼气', '升仙'], constant: false, order: 52, position: 'after_char', entryType: 'module_rule', comment: '炼气期', content: '【炼气期（共十三层）】\n引天地灵气入体运转周天，可施基础五行法术、驱使法器与绘制低阶符箓，仍需五谷饮食，寿元百余岁。炼气后期必争筑基丹。' },
  { uid: 23, key: ['筑基期', '筑基', '辟谷', '真元'], constant: false, order: 52, position: 'after_char', entryType: 'module_rule', comment: '筑基期', content: '【筑基期（初/中/后）】\n服筑基丹化气为液，从此辟谷延寿二百余载，灵识外放御剑飞行，宗门内可任执事或独霸小族。' },
  { uid: 24, key: ['结丹期', '结丹', '金丹', '本命法宝'], constant: false, order: 52, position: 'after_char', entryType: 'module_rule', comment: '结丹期', content: '【结丹期（初/中/后）】\n液态真元凝结金丹，寿元五百载。自此方可祭炼威能远胜法器的本命法宝与掌控丹火，在越国与星海称雄一方。' },
  { uid: 25, key: ['元婴期', '元婴', '碎丹成婴', '老祖'], constant: false, order: 52, position: 'after_char', entryType: 'module_rule', comment: '元婴期', content: '【元婴期（初/中/后）】\n碎丹成婴，可瞬移、元婴出窍远遁与夺舍重生，寿元千载，堪称人界天南与乱星海一宗定海神针“老祖”。' },
  { uid: 26, key: ['化神期', '化神', '人界绝巅'], constant: false, order: 52, position: 'after_char', entryType: 'module_rule', comment: '化神期', content: '【化神期（初/中/后）】\n初步调动天地间丝缕元气，乃人界绝顶存在，寿元近两千载。受人界灵气匮乏限制，须寻空间节点偷渡灵界。' },
  { uid: 27, key: ['炼虚期', '炼虚', '五色法相'], constant: false, order: 52, position: 'after_char', entryType: 'module_rule', comment: '炼虚期', content: '【炼虚期（初/中/后）】\n飞升灵界经洗灵池淬炼后方可冲击之境，元婴凝成五色法相，已能自由驾驭庞大灵界天地元气。' },
  { uid: 28, key: ['合体期', '合体', '天渊长老'], constant: false, order: 52, position: 'after_char', entryType: 'module_rule', comment: '合体期', content: '【合体期（初/中/后）】\n法相与灵躯彻底相融，可驾驭玄天残宝与高阶通天灵宝，在灵界各族中已是威震一方的实权长老。' },
  { uid: 29, key: ['大乘期', '大乘', '圣祖', '魔劫'], constant: false, order: 52, position: 'after_char', entryType: 'module_rule', comment: '大乘期', content: '【大乘期（初/中/后）】\n灵界金字塔最巅峰的存在，寿元近万载，可镇压一族气运、直面圣界始祖与魔界大军。' },
  { uid: 30, key: ['真仙境', '真仙', '飞升真仙', '仙元力'], constant: false, order: 52, position: 'after_char', entryType: 'module_rule', comment: '真仙境', content: '【真仙境】\n大乘圆满渡过九重飞升大天劫、蜕凡灵之力为仙元力后踏入的无上仙境，超脱灵界推开真仙界之门。' },

  // ── 模块规则（UID -2..-5）──
  { uid: -2, key: ['气血', '法力', '体魄', '根骨', '遁速', '神识', '道心', '机缘', '功法造诣', '修仙百艺', '属性', '数值', '状态'], constant: false, order: 51, position: 'after_char', entryType: 'module_rule', comment: '[模块] 数值属性 - 规则', content: '【修仙属性更新规则】\n只输出实际发生变化的属性：\n- 气血（生命类，attrA，初上限200）\n- 法力（能量类，attrB，初上限150）\n- 六维属性：体魄(dim1)、根骨(dim2)、遁速(dim3)、神识(dim4)、道心(dim5)、机缘(dim6)\n- 特色属性：功法造诣(mana_purity)、修仙百艺(craft_mastery)\n约束：不得超过当前境界上限，不得低于 0。' },
  { uid: -3, key: [], constant: true, order: 53, position: 'after_char', entryType: 'module_rule', comment: '[模块] 成长体系 - 规则', content: '【修仙境界体系（十阶）】\n1. 凡人 → 2. 炼气期 → 3. 筑基期 → 4. 结丹期 → 5. 元婴期 → 6. 化神期（人界绝巅·可偷渡空间节点飞升灵界）→ 7. 炼虚期 → 8. 合体期 → 9. 大乘期 → 10. 真仙境。\n\n叙事基调：重瓶颈苦修、丹药辅助与机缘破境，严禁无代价连续跳境。' },
  { uid: -4, key: ['掷骰', '检定', '判定', 'd20', '骰子', '难度', 'DC'], constant: false, order: 56, position: 'after_char', entryType: 'module_rule', comment: '[模块] 骰子检定', content: '【骰子检定系统】\n规则：掷 1d20 + 属性修正值 vs 难度等级 (DC)。\n使用本世界真实属性名称（体魄、根骨、遁速、神识、道心、机缘、功法造诣、修仙百艺）。' },
  { uid: -5, key: ['职业', '道途', '剑修', '刀修', '体修', '丹修', '器修', '符修', '阵修', '御兽修', '蛊虫修', '血修', '魂修', '魔修', '灵根', '百艺'], constant: false, order: 57, position: 'after_char', entryType: 'module_rule', comment: '[模块] 职业体系 - 叙事规则', content: '【修仙道途与灵根体质体系】\n- 十二大道途：剑修、刀修、体修、丹修、器修、符修、阵修、御兽修、蛊虫修、血修、魂修、魔修。\n- 十种灵根与八种特殊体质于开局确定，不可随意更改。\n- 炼丹、炼器、制符、阵法、傀儡、灵草、灵兽、养蛊、银蝌金篆、望气、敛息、采矿、鉴宝、血炼、魂道温养、洞府禁制共十六项属于修仙百艺自由技能。' },
];
