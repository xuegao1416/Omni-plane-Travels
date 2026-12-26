import type { DirectorDefinition } from '../../director/definitionTypes';

interface StageSeed {
  id: string;
  title: string;
  description: string;
  nodeIds: string[];
  failurePolicy?: 'stop' | 'continue';
}

interface NodeSeed {
  id: string;
  stageId: string;
  title: string;
  intent: string;
  excerpt: string;
  actorIds: string[];
  execution: 'foreground' | 'offscreen' | 'either';
  dependsOn: string[];
  conditions: Array<{ id: string; description: string }>;
  constraints: string[];
  referenceOutcome: string;
}

const CHARACTERS: DirectorDefinition['characters'] = [
  { id: 'emperor', name: '人类帝皇', aliases: ['帝皇', '黄金王座之主'] },
  { id: 'horus', name: '荷鲁斯', aliases: ['战帅', '荷鲁斯·卢佩卡尔'] },
  { id: 'guilliman', name: '罗保特·基里曼', aliases: ['基里曼', '摄政王'] },
  { id: 'sanguinius', name: '圣吉列斯', aliases: ['大天使', '圣血之父'] },
  { id: 'rogal_dorn', name: '罗格·多恩', aliases: ['多恩', '泰拉铁壁'] },
  { id: 'lion', name: '莱恩·艾尔庄森', aliases: ['莱恩', '雄狮'] },
  { id: 'leman_russ', name: '黎曼·鲁斯', aliases: ['狼王'] },
  { id: 'malcador', name: '马尔卡多', aliases: ['掌印者'] },
  { id: 'abaddon', name: '阿巴顿', aliases: ['掠夺者阿巴顿', '黑色战帅'] },
  { id: 'mortarion', name: '莫塔里安', aliases: ['苍白之主'] },
  { id: 'magnus', name: '马格努斯', aliases: ['红魔'] },
  { id: 'angron', name: '安格隆', aliases: ['赤红天使'] },
  { id: 'dante', name: '丹特', aliases: ['指挥官丹特', '暗面摄政'] },
  { id: 'calgar', name: '卡加', aliases: ['玛尔涅斯·卡加'] },
  { id: 'cawl', name: '贝利撒留·考尔', aliases: ['考尔', '大贤者'] },
  { id: 'eisenhorn', name: '艾森霍恩', aliases: ['审判官艾森霍恩'] },
  { id: 'creed', name: '克里德', aliases: ['总司令克里德'] },
  { id: 'celestine', name: '塞莱斯汀', aliases: ['活圣人'] },
  { id: 'yarrick', name: '亚里克', aliases: ['政委亚里克'] },
  { id: 'trazyn', name: '塔拉辛', aliases: ['无尽者塔拉辛'] },
];

const STAGES: StageSeed[] = [
  {
    id: 'stage_great_crusade',
    title: '第一幕·大远征末期（M30）',
    description: '帝皇亲率十八军团横扫银河，乌拉诺尔凯旋之后将战帅重任托付荷鲁斯，盛世表象之下裂痕已现。',
    nodeIds: ['n_ullanor_triumph', 'n_council_of_nikaea', 'n_horus_whisper'],
    failurePolicy: 'continue',
  },
  {
    id: 'stage_horus_heresy',
    title: '第二幕·荷鲁斯之乱（M31）',
    description: '达文之祸引爆大叛乱，伊斯塔万三号病毒清洗与五号登录场屠杀击碎了忠诚军团的幻想，全面内战爆发。',
    nodeIds: ['n_isstvan_three', 'n_dropsite_massacre', 'n_prospero_burn'],
    failurePolicy: 'continue',
  },
  {
    id: 'stage_siege_of_terra',
    title: '第三幕·泰拉围城（M31.014）',
    description: '叛军大军压境神圣泰拉。多恩死守皇宫，马尔卡多坐镇黄金王座，最终在复仇之魂号上演父子终局死斗。',
    nodeIds: ['n_terra_wall', 'n_eternity_gate', 'n_vengeful_spirit'],
    failurePolicy: 'continue',
  },
  {
    id: 'stage_m41_twilight',
    title: '第四幕·第四十一千年黄昏（M41）',
    description: '万年腐朽后的帝国面临四面围城：阿米吉多顿兽人狂潮、异端审判风云与阿巴顿第十三次黑色远征兵临卡迪亚。',
    nodeIds: ['n_armageddon_war', 'n_inquisition_shadow', 'n_cadia_stands'],
    failurePolicy: 'continue',
  },
  {
    id: 'stage_indomitus',
    title: '第五幕·大裂隙与不屈远征（M42）',
    description: '卡迪亚陨落撕裂大裂隙，考尔与伊芙琳唤醒罗保特·基里曼，原铸星际战士随不屈舰队驰援圣域并抗击瘟疫战争。',
    nodeIds: ['n_great_rift_opens', 'n_guilliman_rises', 'n_plague_war'],
    failurePolicy: 'continue',
  },
  {
    id: 'stage_nihilus_crusade',
    title: '第六幕·帝国暗面死守（M42+）',
    description: '维吉鲁斯纳克蒙德走廊烽火连天，丹特孤军镇守帝国暗面，而利维坦虫巢与黑石枢纽正逼近银河终局。',
    nodeIds: ['n_vigilus_meatgrinder', 'n_baal_nihilus', 'n_pariah_convergence'],
    failurePolicy: 'continue',
  },
];

const NODE_SEEDS: NodeSeed[] = [
  {
    id: 'n_ullanor_triumph',
    stageId: 'stage_great_crusade',
    title: '乌拉诺尔大阅兵',
    intent: '展现大远征顶峰气象与帝皇将战帅权杖交给荷鲁斯的转折瞬间。',
    excerpt: '乌拉诺尔凯旋阅兵之上，人类帝皇宣布重返神圣泰拉筹备秘密计划，将大远征统帅权交付荷鲁斯·卢佩卡尔。',
    actorIds: ['emperor', 'horus', 'sanguinius', 'rogal_dorn'],
    execution: 'foreground',
    dependsOn: [],
    conditions: [{ id: 'c_ull_attend', description: '亲历乌拉诺尔阅兵或听闻战帅册封诏令' }],
    constraints: ['保持 M30 世俗理性氛围，尚无国教与帝皇崇拜'],
    referenceOutcome: '荷鲁斯受封战帅，暗流自各原体之间悄然扩散。',
  },
  {
    id: 'n_council_of_nikaea',
    stageId: 'stage_great_crusade',
    title: '尼凯亚会议之辩',
    intent: '围绕灵能者是否应被禁用的激烈争论，埋下千子与野狼决裂伏笔。',
    excerpt: '尼凯亚圆形议事厅内，马格努斯与黎曼·鲁斯为灵能之道针锋相对，帝皇最终颁布严厉的灵能禁令。',
    actorIds: ['emperor', 'magnus', 'leman_russ', 'malcador'],
    execution: 'either',
    dependsOn: ['n_ullanor_triumph'],
    conditions: [{ id: 'c_nikaea_verdict', description: '知悉或参与灵能禁令裁决风波' }],
    constraints: ['不得提前将马格努斯写成彻底恶魔化的叛徒'],
    referenceOutcome: '帝皇颁布尼凯亚敕令，千子军团心生怨怼。',
  },
  {
    id: 'n_horus_whisper',
    stageId: 'stage_great_crusade',
    title: '达文暗伤与低语',
    intent: '荷鲁斯受异端魔刃所伤并于亚空间幻境中被混沌低语腐蚀。',
    excerpt: '达文腐化卫星一役，战帅遭诡秘瘟疫之刃重创，在亚空间幻象里看到了帝国未来化作神权废墟的假象。',
    actorIds: ['horus', 'abaddon'],
    execution: 'offscreen',
    dependsOn: ['n_council_of_nikaea'],
    conditions: [{ id: 'c_dav_omen', description: '察觉战帅性情骤变或军团内秘密结社动向' }],
    constraints: ['混沌腐蚀必须带有悲剧与欺骗性'],
    referenceOutcome: '荷鲁斯内心倒向叛乱，伊斯塔万清洗悄然备战。',
  },
  {
    id: 'n_isstvan_three',
    stageId: 'stage_horus_heresy',
    title: '伊斯塔万三号清洗',
    intent: '叛乱军团率先清除内部忠诚兄弟，大叛乱正式撕破伪装。',
    excerpt: '伊斯塔万三号地表，轨道上的昔日兄弟突然倾泻病毒炸弹，幸存的忠诚战士在焦土中吹响反击号角。',
    actorIds: ['horus', 'abaddon', 'mortarion', 'angron'],
    execution: 'foreground',
    dependsOn: ['n_horus_whisper'],
    conditions: [{ id: 'c_iss3_survive', description: '在背叛炮火中存活并传递叛乱警讯' }],
    constraints: ['凸显背叛的残酷与忠诚派孤立无援'],
    referenceOutcome: '大叛乱真相震惊泰拉，忠诚派集结七支军团准备讨伐。',
  },
  {
    id: 'n_dropsite_massacre',
    stageId: 'stage_horus_heresy',
    title: '伊斯塔万五号登录场屠杀',
    intent: '第二波援军集体倒戈，将忠诚军团拖入史无前例的惨烈包围圈。',
    excerpt: '伊斯塔万五号黑色沙原之上，原本应协同包夹的四支军团骤然调转枪口，惨烈背叛几乎斩断了忠诚派主力。',
    actorIds: ['horus', 'angron', 'mortarion', 'abaddon'],
    execution: 'foreground',
    dependsOn: ['n_isstvan_three'],
    conditions: [{ id: 'c_iss5_choice', description: '在屠杀中决定死战护旗、突围求援或倒向战帅' }],
    constraints: ['允许玩家站队忠诚或叛乱分支，后果清晰可感'],
    referenceOutcome: '银河彻底陷入全面军团内战。',
  },
  {
    id: 'n_prospero_burn',
    stageId: 'stage_horus_heresy',
    title: '焚烧普罗斯佩罗',
    intent: '马格努斯误碎网道封印，太空野狼奉命讨伐千子酿成悲剧。',
    excerpt: '狼群扑向书香圣星普罗斯佩罗，马格努斯在绝望与烈火中彻底投入奸奇怀抱，带领千子残部遁入亚空间。',
    actorIds: ['magnus', 'leman_russ', 'malcador'],
    execution: 'either',
    dependsOn: ['n_dropsite_massacre'],
    conditions: [{ id: 'c_prospero_end', description: '见证普罗斯佩罗陷落或拦截相关巫术情报' }],
    constraints: ['展现双方均被荷鲁斯利用的宿命感'],
    referenceOutcome: '千子彻底叛变，叛军通往泰拉的道路再无后顾之忧。',
  },
  {
    id: 'n_terra_wall',
    stageId: 'stage_siege_of_terra',
    title: '泰拉外墙血战',
    intent: '叛军大举登陆泰拉轨道与皇宫外墙，多恩率忠诚军民拼死阻截。',
    excerpt: '天空被叛军战舰与亚空间血云遮蔽，罗格·多恩于太阳城墙之上调度最后防线，寸土必争。',
    actorIds: ['rogal_dorn', 'sanguinius', 'malcador', 'mortarion'],
    execution: 'foreground',
    dependsOn: ['n_prospero_burn'],
    conditions: [{ id: 'c_terra_hold', description: '协助守御泰拉外墙防线或突破城防节点' }],
    constraints: ['强调战争规模庞大与牺牲惨烈'],
    referenceOutcome: '防线节节收缩至皇宫内门，决战一触即发。',
  },
  {
    id: 'n_eternity_gate',
    stageId: 'stage_siege_of_terra',
    title: '永恒之门死守',
    intent: '圣吉列斯独战恶魔与群潮，以无上荣耀撑起人类最后的防线。',
    excerpt: '永恒之门高阶之前，大天使圣吉列斯振翼斩落安格隆，以自身光辉为泰拉争取了决定胜负的宝贵喘息。',
    actorIds: ['sanguinius', 'angron', 'rogal_dorn'],
    execution: 'foreground',
    dependsOn: ['n_terra_wall'],
    conditions: [{ id: 'c_gate_witness', description: '坚守永恒之门阵地直至撤入内庭' }],
    constraints: ['保留大天使史诗悲壮的英雄气概'],
    referenceOutcome: '叛军暂缓破门，帝皇准备突袭复仇之魂号。',
  },
  {
    id: 'n_vengeful_spirit',
    stageId: 'stage_siege_of_terra',
    title: '复仇之魂号终局',
    intent: '荷鲁斯伏诛、圣吉列斯陨落、帝皇重伤坐上黄金王座的万年起点。',
    excerpt: '马尔卡多于黄金王座燃尽最后一丝生命，帝皇斩灭堕落战帅后亦身受重创，自此永镇泰拉点亮星炬。',
    actorIds: ['emperor', 'horus', 'sanguinius', 'malcador', 'abaddon'],
    execution: 'foreground',
    dependsOn: ['n_eternity_gate'],
    conditions: [{ id: 'c_vs_finale', description: '见证或参与荷鲁斯之乱终局之战' }],
    constraints: ['不可随意违背黄金王座这一核心纪元锚点'],
    referenceOutcome: '荷鲁斯之乱终结，帝国迈入漫长黑暗的万年守望。',
  },
  {
    id: 'n_armageddon_war',
    stageId: 'stage_m41_twilight',
    title: '阿米吉多顿钢铁防线',
    intent: '展现 M41 时期星界军与欧克绿潮的经典绞肉大战。',
    excerpt: '毒云翻滚的哈迪斯巢都之外，老政委亚里克挺立残垣，号令钢铁军团死守每一座弹药库与城墙缺口。',
    actorIds: ['yarrick'],
    execution: 'foreground',
    dependsOn: [],
    conditions: [{ id: 'c_arma_line', description: '在阿米吉多顿战役中稳住防线或完成关键破袭' }],
    constraints: ['突出凡人星界军直面怪物的无畏与惨烈'],
    referenceOutcome: '绿潮暂时受挫，但整个银河的战火却越燃越旺。',
  },
  {
    id: 'n_inquisition_shadow',
    stageId: 'stage_m41_twilight',
    title: '审判庭暗影调查',
    intent: '体验帝国内部异端邪教渗透、纯洁审查与清教/激进路线抉择。',
    excerpt: '艾森霍恩的密函揭开一座忠诚世界下的混沌暗网，查出幕后黑手还是借用禁忌之力，全在一念之间。',
    actorIds: ['eisenhorn'],
    execution: 'either',
    dependsOn: ['n_armageddon_war'],
    conditions: [{ id: 'c_inq_case', description: '侦破或掩盖一宗威胁星域稳定的混沌邪教阴谋' }],
    constraints: ['强调怀疑、代价与道德灰度'],
    referenceOutcome: '阴谋线头竟指向恐惧之眼边门卡迪亚。',
  },
  {
    id: 'n_cadia_stands',
    stageId: 'stage_m41_twilight',
    title: '卡迪亚保卫战',
    intent: '第十三次黑色远征全面叩关，阿巴顿、克里德、塞莱斯汀与塔拉辛齐聚。',
    excerpt: '黑石要塞阴影遮蔽卡迪亚苍穹，克里德吼出最后军令，活圣人金翼照亮夜空，塔拉辛却在暗中启动未知方尖碑。',
    actorIds: ['abaddon', 'creed', 'celestine', 'trazyn'],
    execution: 'foreground',
    dependsOn: ['n_inquisition_shadow'],
    conditions: [{ id: 'c_cadia_battle', description: '参加卡迪亚黑石防线决战并见证星球剧变' }],
    constraints: ['高潮必须凸显「卡迪亚先于星辰陨落」的史诗情绪'],
    referenceOutcome: '卡迪亚地表崩溃，亚空间能量失去最后枷锁。',
  },
  {
    id: 'n_great_rift_opens',
    stageId: 'stage_indomitus',
    title: '大裂隙撕裂银河',
    intent: '开启暗黑帝国星图并交代帝国一分为二后的绝望格局。',
    excerpt: '猩红的亚空间大裂隙横贯银河中轴，无数世界瞬间失联于星炬之外，幸存者只得在暗夜里各自为战。',
    actorIds: ['abaddon', 'celestine', 'cawl'],
    execution: 'foreground',
    dependsOn: [],
    conditions: [{ id: 'c_rift_seen', description: '置身大裂隙降临剧变并确认银河二分新局' }],
    constraints: ['触发后确保大裂隙已开启旗标与暗黑帝国星图语境一致'],
    referenceOutcome: '暗黑帝国（M42）纪元全面开启。',
  },
  {
    id: 'n_guilliman_rises',
    stageId: 'stage_indomitus',
    title: '摄政王复苏与不屈远征',
    intent: '基里曼苏醒整顿泰拉、启用原铸星际战士并发起不屈远征。',
    excerpt: '大贤者考尔献上万年秘藏的原铸军团，摄政王罗保特·基里曼拔出帝皇之剑，挥师驰援濒危的帝国圣域。',
    actorIds: ['guilliman', 'cawl', 'calgar', 'celestine'],
    execution: 'foreground',
    dependsOn: ['n_great_rift_opens'],
    conditions: [{ id: 'c_indomitus_join', description: '响应不屈远征号召或与摄政王舰队汇合' }],
    constraints: ['表现基里曼面对腐朽国教帝国时的清醒与苦闷'],
    referenceOutcome: '不屈舰队启航，帝国圣域防线暂获生机。',
  },
  {
    id: 'n_plague_war',
    stageId: 'stage_indomitus',
    title: '奥特拉玛瘟疫战争',
    intent: '基里曼与莫塔里安正面交锋，抗击纳垢瘟疫腐化。',
    excerpt: '死亡守卫携腐朽毒雾逼近奥特拉玛五百世界，摄政王率舰队与瘟疫军团在腐化星区展开生死拉锯。',
    actorIds: ['guilliman', 'mortarion', 'calgar'],
    execution: 'foreground',
    dependsOn: ['n_guilliman_rises'],
    conditions: [{ id: 'c_plague_repel', description: '阻截死亡守卫蔓延或护住关键补给枢纽' }],
    constraints: ['纳垢瘟疫须兼顾生理与心灵腐化压迫感'],
    referenceOutcome: '瘟疫战争告一段落，目光转向唯一航道纳克蒙德走廊。',
  },
  {
    id: 'n_vigilus_meatgrinder',
    stageId: 'stage_nihilus_crusade',
    title: '维吉鲁斯纳克蒙德绞肉机',
    intent: '围绕贯通圣域与暗面的唯一走廊展开多方惨烈混战。',
    excerpt: '维吉鲁斯星系烽烟蔽日，卡加率极限战士死堵走廊咽喉，阿巴顿的黑色军团如潮水般轮番猛攻。',
    actorIds: ['calgar', 'abaddon', 'guilliman'],
    execution: 'foreground',
    dependsOn: ['n_plague_war'],
    conditions: [{ id: 'c_vigilus_stand', description: '守住或突破纳克蒙德走廊防线' }],
    constraints: ['突出走廊战略命脉价值与多势力混战紧张感'],
    referenceOutcome: '走廊勉强未被彻底切断，暗面仍存微弱补给希望。',
  },
  {
    id: 'n_baal_nihilus',
    stageId: 'stage_nihilus_crusade',
    title: '巴尔暗面孤守',
    intent: '丹特作为暗面摄政在无星炬长夜中维系圣血与人类火种。',
    excerpt: '经历了虫潮劫后余生的巴尔星系化作暗面孤灯，年迈疲惫的丹特披挂金甲再次迎向无尽黑夜。',
    actorIds: ['dante', 'guilliman', 'lion'],
    execution: 'either',
    dependsOn: ['n_vigilus_meatgrinder'],
    conditions: [{ id: 'c_baal_contact', description: '与巴尔暗面摄政堡垒建立联络或并肩抗敌' }],
    constraints: ['展现丹特跨越千五百年疲惫却绝不屈服的高贵品格'],
    referenceOutcome: '暗面战线得以整合，雄狮回归的传闻亦悄然散播。',
  },
  {
    id: 'n_pariah_convergence',
    stageId: 'stage_nihilus_crusade',
    title: '黑石域终局会战',
    intent: '帕利亚黑石枢纽与虫潮前线双重危机交汇，迎向 M42 开放式终局。',
    excerpt: '死灵黑石力场令亚空间彻底沉寂，虫巢触须正逼近星域西缘；帝国、死灵、混沌与异形的终极棋局此刻落下新子。',
    actorIds: ['guilliman', 'dante', 'trazyn', 'abaddon', 'cawl'],
    execution: 'foreground',
    dependsOn: ['n_baal_nihilus'],
    conditions: [{ id: 'c_pariah_end', description: '介入黑石枢纽博弈并留下属于自己的银河印记' }],
    constraints: ['保持开放史诗余韵，呼应「在遥远的未来，唯有战争」'],
    referenceOutcome: '主角在黑暗银河中立下不朽功勋或掀开新纪元序幕。',
  },
];

function buildWarhammer40kDirectorDefinition(): DirectorDefinition {
  let cursor = 0;
  const paragraphs: string[] = [];
  const refs = new Map<string, string>();
  for (const seed of NODE_SEEDS) {
    const start = cursor;
    paragraphs.push(seed.excerpt);
    const end = start + seed.excerpt.length;
    refs.set(seed.id, `author:${start}:${end}`);
    cursor = end + 1;
  }
  const sourceText = paragraphs.join('\n');

  return {
    schemaVersion: 1,
    id: 'builtin:warhammer_40k',
    version: '1.0.0',
    title: '战锤40K·四纪元银河史诗',
    source: {
      kind: 'author',
      text: sourceText,
    },
    coreConflict: '横跨 M30 大远征至 M42 暗黑帝国的人类存亡战争：在背叛、信仰狂热、亚空间腐化与诸天异形围攻之中抉择忠诚、力量与牺牲的代价。',
    anchors: [
      '严格遵循当前选定时间线的纪元语境：M30/M31 尚无国教与原铸战士，M42 银河已被大裂隙分为圣域与暗面。',
      '保持战锤40K 冷峻庄严与高代价感：低阶凡人不可无代价击败原体或大恶魔，力量赐福必伴腐化或信仰考校。',
      '玩家既可捍卫黄金王座，也可走向异形外交、行商浪人割据或混沌堕落分支，原著角色依因果反应。',
    ],
    stages: STAGES.map(stage => ({
      id: stage.id,
      title: stage.title,
      description: stage.description,
      nodeIds: [...stage.nodeIds],
      completion: { mode: 'all' as const, nodeIds: [...stage.nodeIds] },
      failurePolicy: stage.failurePolicy ?? 'continue',
    })),
    nodes: NODE_SEEDS.map(seed => ({
      id: seed.id,
      stageId: seed.stageId,
      title: seed.title,
      intent: seed.intent,
      actorIds: [...seed.actorIds],
      execution: seed.execution,
      conditions: seed.conditions.map(c => ({ id: c.id, description: c.description })),
      dependsOn: [...seed.dependsOn],
      constraints: [...seed.constraints],
      sourceRefs: [refs.get(seed.id)!],
      referenceOutcome: seed.referenceOutcome,
    })),
    characters: CHARACTERS.map(c => ({ id: c.id, name: c.name, aliases: [...c.aliases] })),
    coverage: {
      complete: true,
      gaps: [],
      boundary: '覆盖 M30 大远征末期、M31 荷鲁斯之乱与泰拉围城、M41 第四十一千年黄昏以及 M42 暗黑帝国与黑石枢纽终局。',
    },
    createdAt: Date.UTC(2026, 11, 19),
    editedByAuthor: false,
  };
}

export const WARHAMMER_40K_DIRECTOR_DEFINITION: DirectorDefinition = buildWarhammer40kDirectorDefinition();
