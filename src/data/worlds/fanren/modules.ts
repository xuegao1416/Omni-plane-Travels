import type { WorldModule } from '../../worlds-schema';

export const FANREN_MODULES: WorldModule[] = [
  {
    moduleId: 'stat',
    name: '修仙属性',
    description: '气血、法力储备与修士六维根基',
    enabled: true,
    moduleConfig: {
      pointScale: 1.2,
      attrA: { name: '气血', max: 200 },
      attrB: { name: '法力', max: 150 },
      dim1: { name: '体魄', range: [0, 100] },
      dim2: { name: '根骨', range: [0, 100] },
      dim3: { name: '遁速', range: [0, 100] },
      dim4: { name: '神识', range: [0, 100] },
      dim5: { name: '道心', range: [0, 100] },
      dim6: { name: '机缘', range: [0, 100] },
      special: [
        {
          id: 'mana_purity',
          name: '功法造诣',
          range: [0, 100],
          description: '对长春功、青元剑诀、大衍决、梵圣真魔功等主修功法的精纯运转与融合程度。',
        },
        {
          id: 'craft_mastery',
          name: '修仙百艺',
          range: [0, 100],
          description: '炼丹、炼器、制符、阵法、傀儡与灵虫培育等修仙副职的综合火候。',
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
        mana_purity: 0,
        craft_mastery: 0,
      },
    },
  },
  {
    moduleId: 'progression',
    name: '修仙境界',
    description: '覆盖人界与灵界双篇，从一介凡人一路问鼎大乘飞升真仙十阶大道',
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
          name: '凡人',
          description: '未通吐纳法门，寿元不过百载，面对修仙者如同蝼蚁，全凭心志与机缘叩开仙门。',
          xpRequired: 0,
          statBonuses: { attrAMax: 200, attrBMax: 150, dim1Max: 70, dim2Max: 70, dim3Max: 70, dim4Max: 70, dim5Max: 70, dim6Max: 70 },
        },
        {
          name: '炼气期',
          description: '引天地灵气入体，分十三层；可御使基础法器、灵符与五行法术，寿元约百余岁。',
          xpRequired: 120,
          statBonuses: { attrAMax: 260, attrBMax: 240, dim1Max: 85, dim2Max: 85, dim3Max: 85, dim4Max: 90, dim5Max: 85, dim6Max: 85 },
        },
        {
          name: '筑基期',
          description: '服筑基丹化气为液，辟谷延寿二百余载，灵识外放可御剑飞行、炼制本命法器前基。',
          xpRequired: 600,
          statBonuses: { attrAMax: 380, attrBMax: 420, dim1Max: 110, dim2Max: 110, dim3Max: 110, dim4Max: 120, dim5Max: 110, dim6Max: 105 },
        },
        {
          name: '结丹期',
          description: '灵液凝丹，法宝随心而发，寿元五百载，足以开宗立派或在星海城池称霸一方。',
          xpRequired: 1680,
          statBonuses: { attrAMax: 560, attrBMax: 680, dim1Max: 145, dim2Max: 145, dim3Max: 145, dim4Max: 160, dim5Max: 145, dim6Max: 130 },
        },
        {
          name: '元婴期',
          description: '碎丹成婴，可瞬移保命并夺舍重生，寿元千载，堪称人界天南与乱星海一方老祖。',
          xpRequired: 3600,
          statBonuses: { attrAMax: 820, attrBMax: 1050, dim1Max: 190, dim2Max: 190, dim3Max: 190, dim4Max: 215, dim5Max: 190, dim6Max: 160 },
        },
        {
          name: '化神期',
          description: '元婴化神初步调动天地元气，乃人界绝巅存在；受灵气稀薄制约，需寻空间节点偷渡灵界。',
          xpRequired: 6600,
          statBonuses: { attrAMax: 1180, attrBMax: 1550, dim1Max: 245, dim2Max: 245, dim3Max: 245, dim4Max: 280, dim5Max: 245, dim6Max: 195 },
        },
        {
          name: '炼虚期',
          description: '飞升灵界重塑仙躯后踏入，元婴凝练成五色法相，已能自由驾驭广袤灵界天地元气。',
          xpRequired: 10920,
          statBonuses: { attrAMax: 1680, attrBMax: 2250, dim1Max: 315, dim2Max: 315, dim3Max: 315, dim4Max: 360, dim5Max: 315, dim6Max: 235 },
        },
        {
          name: '合体期',
          description: '元婴法相与肉身灵躯彻底相融，威震天渊城与异族疆域，一举一动皆可移山填海。',
          xpRequired: 16800,
          statBonuses: { attrAMax: 2350, attrBMax: 3200, dim1Max: 400, dim2Max: 400, dim3Max: 400, dim4Max: 460, dim5Max: 400, dim6Max: 285 },
        },
        {
          name: '大乘期',
          description: '灵界金字塔最顶端的绝世存在，寿元近万载，可直面魔界始祖、镇压一族气运。',
          xpRequired: 24480,
          statBonuses: { attrAMax: 3200, attrBMax: 4400, dim1Max: 500, dim2Max: 500, dim3Max: 500, dim4Max: 580, dim5Max: 500, dim6Max: 340 },
        },
        {
          name: '真仙境',
          description: '渡过飞升大天劫、斩断凡尘羁绊，化凡俗灵力为仙元力，超脱灵界飞升真仙界。',
          xpRequired: 34200,
          statBonuses: { attrAMax: 4300, attrBMax: 6000, dim1Max: 620, dim2Max: 620, dim3Max: 620, dim4Max: 720, dim5Max: 620, dim6Max: 420 },
        },
      ],
      narrativeStyle: {
        upgradeDesc: '静室禁制嗡鸣作响，药香与灵石碎屑在周身化作旋涡。苦熬数十载的瓶颈终于松动一线，神识与丹田灵液陡然暴涨，天地灵机清晰了数分。',
        keywords: ['冲关', '破境', '筑基', '结丹', '碎丹成婴', '化神', '天劫', '飞升'],
      },
    },
    initialState: {
      currentTierIndex: 0,
      currentXP: 0,
    },
  },
  {
    moduleId: 'profession',
    name: '修仙道途',
    description: '引用凡人修仙道途典藏；含剑/刀/体/丹/器/符/阵/御兽/蛊虫/血/魂/魔十二大道途，108 项灵根、体质、通用与传说神技天赋及 16 项修仙百艺。',
    enabled: true,
    moduleConfig: {
      packIds: ['fanren-cultivation'],
      professionsEnabled: true,
    },
  },
  {
    moduleId: 'dice',
    name: '骰子检定',
    description: '用于斗法、炼丹、破阵、辨识古籍与逃遁等风险判定',
    enabled: true,
  },
  {
    moduleId: 'simulation',
    name: '修仙界局势',
    description: '牵动人界天南、乱星海与灵界魔劫的三重时代大势',
    enabled: true,
    moduleConfig: {
      worldStateRules: [],
      worldStateAxes: {
        '天南局势': ['七派鼎立', '魔道蠢动', '魔道入侵', '慕兰南侵', '正魔重塑'],
        '乱星海局势': ['星宫独尊', '逆星暗涌', '虚天现世', '星海大乱'],
        '灵界局势': ['灵界承平', '魔气初现', '魔劫降临', '圣岛决战'],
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
