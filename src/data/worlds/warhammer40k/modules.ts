import type { WorldModule } from '../../worlds-schema';

export const WARHAMMER_40K_MODULES: WorldModule[] = [
  {
    moduleId: 'stat',
    name: '战锤属性',
    description: '生命、灵能/精力与帝皇战士六维素质',
    enabled: true,
    moduleConfig: {
      pointScale: 1.2,
      attrA: { name: '生命', max: 200 },
      attrB: { name: '灵能/精力', max: 150 },
      dim1: { name: '战技', range: [0, 100] },
      dim2: { name: '坚韧', range: [0, 100] },
      dim3: { name: '敏捷', range: [0, 100] },
      dim4: { name: '心智', range: [0, 100] },
      dim5: { name: '意志', range: [0, 100] },
      dim6: { name: '运气', range: [0, 100] },
      special: [
        {
          id: 'warp_corruption',
          name: '亚空间腐化',
          range: [0, 100],
          description: '受混沌四神低语、禁忌遗物与失控灵能侵蚀的程度；过高易招致异变与审判庭清洗。',
        },
        {
          id: 'imperial_renown',
          name: '帝国威望',
          range: [0, 100],
          description: '你在星界军、战团、国教、机械神教与审判庭中的忠诚声望与影响力。',
        },
      ],
    },
    initialState: {
      attrA: 100,
      attrB: 0,
      dim1: 0,
      dim2: 0,
      dim3: 0,
      dim4: 0,
      dim5: 0,
      dim6: 0,
      special: {
        warp_corruption: 0,
        imperial_renown: 0,
      },
    },
  },
  {
    moduleId: 'progression',
    name: '银河阶位',
    description: '从巢都底层凡民一路晋升至原体级半神与银河主宰的十阶战力体系',
    enabled: true,
    moduleConfig: {
      mode: 'tiered',
      xpFormula: {
        baseXP: 120,
        exponent: 2.0,
        scaleFactor: 1.0,
      },
      pointsPerTier: {
        attribute: 3,
        skill: 1,
      },
      tiers: [
        {
          name: '巢都凡民',
          description: '在钢铁塔楼与战火阴影下挣扎求生的普通公民，全凭谨慎与运气活下去。',
          xpRequired: 0,
          statBonuses: { attrAMax: 200, attrBMax: 150, dim1Max: 70, dim2Max: 70, dim3Max: 70, dim4Max: 70, dim5Max: 70, dim6Max: 70 },
        },
        {
          name: '军团新兵',
          description: '刚踏入星界军、教派或战团训练营的新手，学会操作镭射枪与服从铁血军令。',
          xpRequired: 120,
          statBonuses: { attrAMax: 260, attrBMax: 240, dim1Max: 85, dim2Max: 85, dim3Max: 85, dim4Max: 90, dim5Max: 85, dim6Max: 85 },
        },
        {
          name: '资深老兵',
          description: '从数场惨烈绞肉战中幸存的骨干战士，面对异形与炮火依然沉着冷静。',
          xpRequired: 600,
          statBonuses: { attrAMax: 380, attrBMax: 420, dim1Max: 110, dim2Max: 110, dim3Max: 110, dim4Max: 120, dim5Max: 110, dim6Max: 105 },
        },
        {
          name: '精锐冠军',
          description: '配发精良装备或受过深度改造的精锐尖兵，足以在战线上独当一面。',
          xpRequired: 1680,
          statBonuses: { attrAMax: 560, attrBMax: 680, dim1Max: 145, dim2Max: 145, dim3Max: 145, dim4Max: 160, dim5Max: 145, dim6Max: 130 },
        },
        {
          name: '战团老兵/连长',
          description: '阿斯塔特老兵连骨干或帝国高阶军官，统领突击连队改变关键战役走向。',
          xpRequired: 3600,
          statBonuses: { attrAMax: 820, attrBMax: 1050, dim1Max: 190, dim2Max: 190, dim3Max: 190, dim4Max: 215, dim5Max: 190, dim6Max: 160 },
        },
        {
          name: '圣选者/审判官',
          description: '手握审判玫瑰徽记、圣洁神迹或混沌重赐的权力核心，左右数颗星球的存亡。',
          xpRequired: 6600,
          statBonuses: { attrAMax: 1180, attrBMax: 1550, dim1Max: 245, dim2Max: 245, dim3Max: 245, dim4Max: 280, dim5Max: 245, dim6Max: 195 },
        },
        {
          name: '战团长/舰队上将',
          description: '统帅千人战团或远征打击舰队的银河名将，可与异形霸主与叛乱巨头正面交锋。',
          xpRequired: 10920,
          statBonuses: { attrAMax: 1680, attrBMax: 2250, dim1Max: 315, dim2Max: 315, dim3Max: 315, dim4Max: 360, dim5Max: 315, dim6Max: 235 },
        },
        {
          name: '活圣人/恶魔王子',
          description: '超脱凡俗生死的信仰神迹化身或四神升魔宠儿，足以撕裂常规战争法则。',
          xpRequired: 16800,
          statBonuses: { attrAMax: 2350, attrBMax: 3200, dim1Max: 400, dim2Max: 400, dim3Max: 400, dim4Max: 460, dim5Max: 400, dim6Max: 285 },
        },
        {
          name: '原体级存在',
          description: '堪比基因原体的半神级统帅与战士，一人便可扭转整片星域的千年命运。',
          xpRequired: 24480,
          statBonuses: { attrAMax: 3200, attrBMax: 4400, dim1Max: 500, dim2Max: 500, dim3Max: 500, dim4Max: 580, dim5Max: 500, dim6Max: 340 },
        },
        {
          name: '银河主宰',
          description: '立于帝国、亚空间与异形万族最顶点的终极传说存在，一言定夺银河纪元兴衰。',
          xpRequired: 34200,
          statBonuses: { attrAMax: 4300, attrBMax: 6000, dim1Max: 620, dim2Max: 620, dim3Max: 620, dim4Max: 720, dim5Max: 620, dim6Max: 420 },
        },
      ],
      narrativeStyle: {
        upgradeDesc: '硝烟与熏香弥漫的圣殿中，战痕与荣誉徽记铭刻于陶钢甲壳之上。你的意志如黄金王座般更加沉稳，足以承担更为残酷的星际使命。',
        keywords: ['授勋', '晋升', '升阶', '改造', '原铸', '圣迹', '升魔'],
      },
    },
    initialState: {
      currentTierIndex: 0,
      currentXP: 0,
    },
  },
  {
    moduleId: 'profession',
    name: '战锤道途',
    description: '引用战锤40K道途典藏；含 12 大帝国/混沌/异形道途、100 项金字塔天赋与 16 项自由技艺。',
    enabled: true,
    moduleConfig: {
      packIds: ['warhammer40k-paths'],
      professionsEnabled: true,
    },
  },
  {
    moduleId: 'dice',
    name: '骰子检定',
    description: '用于交火、审判、维修机魂、抵御腐化与灵能施法等风险判定',
    enabled: true,
  },
  {
    moduleId: 'combat',
    name: '战术交锋',
    description: '支持爆弹火拼、动力刃白刃战、灵能惩击与轨道打击的回合交锋',
    enabled: true,
  },
  {
    moduleId: 'simulation',
    name: '银河局势',
    description: '牵动帝国存亡、亚空间潮汐与诸天异形狂潮的三重银河态势轴',
    enabled: true,
    moduleConfig: {
      worldStateRules: [],
      worldStateAxes: {
        '帝国局势': ['黄金远征', '军团内战', '黄金王座', '守望黄昏', '不屈远征'],
        '亚空间局势': ['相对平静', '风暴酝酿', '叛乱狂潮', '黑石压制', '大裂隙撕裂'],
        '异形威胁': ['边境零星', '绿潮肆虐', '虫潮阴影', '死灵苏醒', '四面围城'],
      },
      narrativeGuardrails: {
        maxDeltaPerStat: { '*': 20 },
        maxDeltaPerResource: {},
        setAllowedVars: [],
        allowCreateResources: false,
      },
    },
  },
];
