import type { EmbeddedEventPack } from '../../worlds-schema';
import type { CardOptionSpec } from '../../../events/types';

function makeCardEvent(
  id: string,
  name: string,
  text: string,
  options: CardOptionSpec[],
  trigger: { on: string[]; once?: boolean; cooldownTurns?: number; when?: any },
  style: 'info' | 'warning' | 'danger' | 'success' = 'info',
): NonNullable<EmbeddedEventPack['events']>[number] {
  return {
    id,
    name,
    trigger,
    workflow: {
      version: 1,
      id: `wf-fr_${id}`,
      name,
      nodes: [
        {
          id: `${id}_title`,
          typeId: 'narrative.title' as const,
          position: { x: 0, y: 0 },
          widgetValues: { title: name, style },
        },
        {
          id: `${id}_text`,
          typeId: 'narrative.text' as const,
          position: { x: 0, y: 100 },
          widgetValues: { text },
        },
        {
          id: `${id}_choice`,
          typeId: 'choice.static' as const,
          position: { x: 0, y: 220 },
          widgetValues: { options: JSON.stringify(options) },
        },
      ],
      connections: [
        { id: 'c1', sourceNodeId: `${id}_title`, sourceSocketKey: 'flow_out', targetNodeId: `${id}_text`, targetSocketKey: 'flow_in' },
        { id: 'c2', sourceNodeId: `${id}_text`, sourceSocketKey: 'flow_out', targetNodeId: `${id}_choice`, targetSocketKey: 'flow_in' },
      ],
    },
  };
}

export const FANREN_EVENT_PACKS: EmbeddedEventPack[] = [
  {
    id: 'world:fanren_xiuxian:events',
    name: '凡人修仙传·原著奇遇事件',
    type: 'card',
    permissions: ['modify_world_state', 'add_card'],
    events: [
      makeCardEvent(
        'green_bottle',
        '神手谷·神秘绿瓶',
        '夜凉如水，你在山道乱石间踢到一个覆满铜绿与神秘花纹的墨绿小瓶。瓶塞纹丝不动，但在月华倾泻之下，瓶身隐隐泛出极其微弱的翡翠幽光。',
        [
          {
            label: '暗中藏好，等夜深月圆再试',
            aiNote: '谨慎观察绿瓶凝聚绿液的规律，绝不向旁人泄露半字',
            check: { stat: 'dim5', dc: 11 },
            success: {
              effects: [{ flag: '掌握神秘绿瓶', value: true }, { stat: 'dim6', delta: 3 }, { stat: 'craft_mastery', delta: 3 }],
              note: '月光聚露，七日竟凝出一滴催熟百年灵草的神秘绿液！',
            },
            failure: {
              effects: [{ stat: 'dim5', delta: 2 }, { flag: '掌握神秘绿瓶', value: true }],
              note: '一时未能窥破妙用，但你仍将小瓶贴身藏严，未惹任何注意。',
            },
          },
          {
            label: '滴血祭炼试试能否认主',
            aiNote: '贸然用精血试探未知异宝',
            check: { stat: 'dim4', dc: 13 },
            effects: [{ stat: 'attrA', delta: -10 }],
            success: {
              effects: [{ flag: '掌握神秘绿瓶', value: true }, { stat: 'mana_purity', delta: 4 }],
              note: '鲜血滑落瓶身毫无反应，反倒震得识海微鸣，你立刻醒悟此物非同寻常。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -20 }, { stat: 'attrB', delta: -10 }],
              note: '一股怪力反噬指尖，好在瓶身并未引来旁人窥探。',
            },
          },
          {
            label: '原样掩回碎石，先观周围有没有埋伏',
            aiNote: '怀疑是墨居仁或敌手设下的陷阱',
            effects: [{ stat: 'dim5', delta: 3 }, { stat: 'dim4', delta: 2 }],
          },
        ],
        { on: ['deck'], once: true },
        'success',
      ),

      makeCardEvent(
        'tainan_market',
        '太南小会·古宝残片',
        '青石街市雾气弥漫，一位斗笠遮面的散修压低声音，悄悄摊开一块漆黑残缺的铁片，称是古修洞府遗物，开价六十块下品灵石，只卖不赊。',
        [
          {
            label: '运起神识暗辨真伪后买下',
            aiNote: '以灵石购入神秘残片并查明来历',
            requires: { fact: 'player.currency', op: '>=', value: 60 },
            requiresText: '灵石不足 60',
            check: { stat: 'dim4', dc: 12 },
            effects: [{ currency: -60 }],
            success: {
              effects: [{ item: '残缺古宝铁片', delta: 1 }, { stat: 'craft_mastery', delta: 4 }, { fact: 'flags.修仙声望', delta: 1 }],
              note: '铁片内藏一道银蝌文残印，虽破损不堪却价值远超所付。',
            },
            failure: {
              effects: [{ stat: 'dim5', delta: 2 }],
              note: '买回细看方知是件耗尽灵性的废器，权当花钱买了份眼力。',
            },
          },
          {
            label: '假意还价，套问对方来源与黑市风声',
            aiNote: '不掏灵石，借机探听坊市与升仙令消息',
            check: { stat: 'dim5', dc: 11 },
            success: {
              effects: [{ stat: 'dim6', delta: 2 }, { currency: 30 }],
              note: '你敏锐避开对方设下的暗桩，还顺势转手卖掉几份普通药草赚了一笔。',
            },
            failure: {
              effects: [{ stat: 'dim3', delta: 1 }],
              note: '斗笠修士冷哼收摊，你隐约觉察暗处有人盯上了你的储物袋。',
            },
          },
          {
            label: '转身混入人群，立刻换条偏巷离开',
            aiNote: '谨防坊市尾随截杀',
            effects: [{ stat: 'dim3', delta: 2 }, { stat: 'dim5', delta: 2 }],
          },
        ],
        { on: ['deck'], cooldownTurns: 6 },
        'info',
      ),

      makeCardEvent(
        'blood_forbidden_trial',
        '血色禁地·灵药争锋',
        '瘴雾翻涌的石涧深处，一株三百年份的玉髓芝迎风微颤，而数丈外的岩缝里，两名敌对宗门弟子正与一头二级初阶妖兽僵持不下，血腥气弥漫四周。',
        [
          {
            label: '暗布阵旗与符箓，渔翁得利夺药即走',
            aiNote: '算计时机偷取主药并迅速遁离',
            check: { stat: 'dim3', dc: 12 },
            effects: [{ stat: 'attrB', delta: -15 }],
            success: {
              effects: [{ item: '玉髓芝', delta: 1 }, { currency: 80 }, { stat: 'craft_mastery', delta: 3 }],
              note: '你趁双方两败俱伤掠走灵芝与一只遗落储物袋，几个起落便消失在雾中。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -25 }],
              note: '妖兽骤然暴起扫尾，你硬接一击吐血远遁，所幸保全性命。',
            },
          },
          {
            label: '祭出法器正面击杀妖兽震慑两人',
            aiNote: '展露真实战力强取灵药',
            check: { stat: 'dim1', dc: 13 },
            effects: [{ stat: 'attrB', delta: -20 }],
            success: {
              effects: [{ item: '玉髓芝', delta: 1 }, { fact: 'flags.修仙声望', delta: 2 }, { stat: 'mana_purity', delta: 3 }],
              note: '雷光符与飞剑齐出斩落妖兽，余下两人骇然退走不敢造次。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -35 }],
              note: '三人竟临时联手反扑，你被迫舍下战利品狼狈撤离。',
              next: 'qi_deviation',
            },
          },
          {
            label: '收敛气息绕道而行，另寻偏僻灵涧',
            aiNote: '不争一时之利，稳妥采药求生',
            effects: [{ stat: 'dim5', delta: 2 }, { currency: 40 }],
          },
        ],
        { on: ['deck'], cooldownTurns: 8 },
        'danger',
      ),

      makeCardEvent(
        'magic_invasion',
        '魔道入侵·金鼓烽烟',
        '天边骤然涌来漫天血云，鬼灵门与合欢宗的战舟如乌云压境。越国七派传讯玉简急促震颤——金鼓原前线告急，低阶弟子却似乎被暗中留作断后棋子。',
        [
          {
            label: '看穿宗门算计，趁乱收拢物资远遁边界',
            aiNote: '保存实力，寻元武国古传送阵线索',
            check: { stat: 'dim6', dc: 12 },
            success: {
              effects: [{ currency: 120 }, { flag: '知晓古传送阵线索', value: true }, { stat: 'dim3', delta: 2 }],
              note: '你绕开魔道合围，从一名散修遗囊里翻出了元武国古传送阵残图。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -20 }, { stat: 'dim3', delta: 1 }],
              note: '半路撞上魔修斥候追杀，苦战脱身后仍损了不少护身符箓。',
            },
          },
          {
            label: '留守前线支援同门，博取宗门战功',
            aiNote: '参与金鼓原守战换取高阶功法丹药',
            check: { stat: 'dim1', dc: 14 },
            effects: [{ stat: 'attrB', delta: -25 }],
            success: {
              effects: [{ fact: 'flags.修仙声望', delta: 3 }, { currency: 150 }, { stat: 'mana_purity', delta: 4 }],
              note: '你斩杀数名魔道精锐立下战功，领得一瓶珍贵灵丹与护身古宝残片。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -35 }],
              note: '敌方结丹威压碾过防线，你九死一生才从尸山血海间逃出。',
            },
          },
          {
            label: '伪装散修混入逃难车队暗观局势',
            aiNote: '敛息易容静待正魔大局明朗',
            effects: [{ stat: 'dim5', delta: 3 }, { stat: 'dim4', delta: 1 }],
          },
        ],
        { on: ['deck'], once: true, when: { fact: 'turn', op: '>=', value: 8 } },
        'danger',
      ),

      makeCardEvent(
        'xutian_palace',
        '虚天殿·冰火夺鼎',
        '寒焰冲天，极妙幻境散去，冰火道尽头的祭坛上静静悬浮着星海第一古宝虚天鼎。极阴老祖狞笑逼近，玄骨上人眼神阴鸷，四周数名元婴暗流涌动。',
        [
          {
            label: '祭出傀儡与奇虫搅乱阵局，暗中牵引宝鼎',
            aiNote: '不正面硬拼元婴，借多方混战智取重宝',
            check: { stat: 'dim4', dc: 14 },
            effects: [{ stat: 'attrB', delta: -25 }],
            success: {
              effects: [{ flag: '虚天鼎机缘', value: true }, { item: '乾蓝冰焰火种', delta: 1 }, { stat: 'dim6', delta: 4 }],
              note: '各方老祖彼此猜忌缠斗之际，你成功截下一缕乾蓝冰焰并借密道逃出生天！',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -35 }],
              note: '玄骨上人反手偷袭震裂护体灵罩，你被迫燃耗灵符远遁。',
              next: 'qi_deviation',
            },
          },
          {
            label: '与困境中的同行者联手护持撤退',
            aiNote: '暂弃夺鼎野心，结下元瑶紫灵善缘',
            check: { stat: 'dim5', dc: 12 },
            success: {
              effects: [{ stat: 'dim5', delta: 3 }, { currency: 140 }, { fact: 'flags.修仙声望', delta: 2 }],
              note: '你护住同行修士退入古修秘廊，对方慷慨相赠妖丹与上古丹方以谢救命之恩。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -15 }],
              note: '寒气侵体虽添轻伤，好在人皆安全脱离冰火道。',
            },
          },
          {
            label: '收刮外殿寿元果与残卷后即刻撤离',
            aiNote: '知难而退，落袋为安',
            effects: [{ currency: 180 }, { stat: 'craft_mastery', delta: 2 }],
          },
        ],
        { on: ['deck'], once: true, when: { fact: 'turn', op: '>=', value: 14 } },
        'warning',
      ),

      makeCardEvent(
        'fallen_demon_valley',
        '坠魔谷·空间裂缝',
        '谷底狂风骤停，半空如碎裂琉璃般浮现出一道道漆黑细丝——那是吞噬万物的上古空间裂缝。裂缝另一端灵光闪烁，隐约有一枚赤红灵烛果垂悬崖壁。',
        [
          {
            label: '先放出傀儡探路，再借遁法险摘灵果',
            aiNote: '以谨慎手段规避空间裂缝切割',
            check: { stat: 'dim3', dc: 13 },
            effects: [{ stat: 'attrB', delta: -20 }],
            success: {
              effects: [{ item: '灵烛果', delta: 1 }, { stat: 'mana_purity', delta: 4 }, { stat: 'dim4', delta: 2 }],
              note: '两具傀儡瞬间化为齑粉，你却精准卡住裂缝收缩一瞬摘走灵烛果！',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -30 }],
              note: '衣角擦过裂缝边缘顿时血肉翻飞，惊出一身冷汗急忙后撤。',
            },
          },
          {
            label: '静心参悟裂缝逸散的空间法则波动',
            aiNote: '为日后偷渡空间节点积攒底蕴',
            check: { stat: 'dim4', dc: 13 },
            success: {
              effects: [{ stat: 'dim4', delta: 4 }, { flag: '参悟空间裂缝波动', value: true }],
              note: '神识微颤间，你竟捕捉到几缕空间节点兴衰的至理。',
            },
            failure: {
              effects: [{ stat: 'attrB', delta: -15 }],
              note: '空间乱流反震识海，暂且记下地形图后退回谷外。',
            },
          },
          {
            label: '果断退离内谷，绝不拿性命赌灵果',
            aiNote: '保命为先',
            effects: [{ stat: 'dim5', delta: 3 }],
          },
        ],
        { on: ['deck'], cooldownTurns: 10 },
        'danger',
      ),

      makeCardEvent(
        'kunwu_seal',
        '昆吾山·古封异动',
        '大晋昆吾山上古封禁轰鸣震颤，魔气冲霄而起，正魔十宗长老皆惊疑不定。残破石阶前散落着一枚泛着金篆微光的古老令牌，不知通往哪座秘殿。',
        [
          {
            label: '辨识金篆古文后谨慎踏入侧殿',
            aiNote: '依托银蝌金篆造诣寻觅真宝',
            check: { stat: 'craft_mastery', dc: 12 },
            success: {
              effects: [{ item: '梵圣真魔残卷', delta: 1 }, { stat: 'dim2', delta: 3 }, { currency: 120 }],
              note: '你避开魔族血祭主阵，在冷清侧殿里寻到一卷淬炼金身的古功残篇。',
            },
            failure: {
              effects: [{ stat: 'attrB', delta: -20 }],
              note: '破禁失误触发古阵雷弧，消耗大半法力才勉强脱身。',
            },
          },
          {
            label: '将令牌暗中转卖给大晋宗门高人',
            aiNote: '借势脱身换取海量灵石资源',
            effects: [{ currency: 240 }, { stat: 'dim5', delta: 2 }],
          },
          {
            label: '远远观望魔气消长，待老怪拼完再动',
            aiNote: '坐收局势情报',
            effects: [{ stat: 'dim6', delta: 2 }, { stat: 'dim4', delta: 2 }],
          },
        ],
        { on: ['deck'], once: true, when: { fact: 'turn', op: '>=', value: 18 } },
        'warning',
      ),

      makeCardEvent(
        'pill_refining',
        '洞府开炉·丹火淬炼',
        '静室禁制全开，青铜丹炉内灵药已融为七彩药液，正值凝丹关键一瞬。窗外灵脉波动却忽然不稳，一缕丹香已隐隐将要逸出炉盖。',
        [
          {
            label: '稳压心神，全力施展丹诀收火凝丹',
            aiNote: '追求更高成丹品质与丹纹',
            check: { stat: 'craft_mastery', dc: 11 },
            effects: [{ stat: 'attrB', delta: -12 }],
            success: {
              effects: [{ item: '精纯灵丹', delta: 2 }, { stat: 'craft_mastery', delta: 3 }, { stat: 'mana_purity', delta: 2 }],
              note: '炉盖轻鸣，数枚灵气盈溢的极品灵丹滚入玉瓶之中。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -15 }],
              note: '炉火略躁炸成焦渣，好在护府阵法及时拦下余波。',
            },
          },
          {
            label: '投入一块中品灵石稳住地脉灵火',
            aiNote: '稳妥护炉确保不炸炉',
            requires: { fact: 'player.currency', op: '>=', value: 50 },
            requiresText: '灵石不足 50',
            effects: [{ currency: -50 }, { item: '回元丹', delta: 1 }, { stat: 'craft_mastery', delta: 2 }],
          },
          {
            label: '提前熄火封存药液，日后再择良机',
            aiNote: '宁可折损药性也不冒险走火',
            effects: [{ stat: 'dim5', delta: 2 }],
          },
        ],
        { on: ['deck'], cooldownTurns: 5 },
        'success',
      ),

      makeCardEvent(
        'spirit_realm_tribulation',
        '灵界魔劫·天渊军令',
        '青冥卫传讯玉牌赤红灼手，边疆裂隙涌出滚滚魔气，天渊城紧急征调各路修士赴圣岛一线协防。军令之后，赫然标着极为丰厚的高阶功勋与洗灵丹药赏格。',
        [
          {
            label: '应征领下斥候令，趁战局谋取异族宝材',
            aiNote: '以谨慎斥候姿态立功并搜刮魔族战利品',
            check: { stat: 'dim4', dc: 13 },
            effects: [{ stat: 'attrB', delta: -20 }],
            success: {
              effects: [{ currency: 220 }, { fact: 'flags.修仙声望', delta: 3 }, { stat: 'dim1', delta: 3 }],
              note: '你先一步识破魔族伏兵回报军情，获赏天渊城高阶战功与珍稀炼体灵材。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -30 }],
              note: '巡边遭遇圣界魔修追击，几经周折方才冲回天渊禁制之内。',
            },
          },
          {
            label: '上交一批灵丹与符阵换取免征并稳守后方',
            aiNote: '以百艺资源代役保存实力',
            requires: { fact: 'player.currency', op: '>=', value: 100 },
            requiresText: '灵石不足 100',
            effects: [{ currency: -100 }, { stat: 'craft_mastery', delta: 4 }, { stat: 'dim5', delta: 2 }],
          },
          {
            label: '暗中联系圣岛故交，先探清魔劫始祖底细',
            aiNote: '掌握局势再定去留',
            effects: [{ stat: 'dim6', delta: 3 }, { stat: 'dim4', delta: 2 }],
          },
        ],
        { on: ['deck'], cooldownTurns: 10, when: { fact: 'turn', op: '>=', value: 22 } },
        'danger',
      ),

      makeCardEvent(
        'qi_deviation',
        '心魔反噬·走火入魔',
        '丹田灵力骤然逆冲经脉，往日斩杀强敌的血腥念头与凡尘执念齐齐涌入识海，化作心魔幻象不断叩问你的长生道心。',
        [
          {
            label: '紧守本心，强运大衍神念碾碎心魔',
            aiNote: '以道心与神识正面抵御反噬',
            check: { stat: 'dim5', dc: 12 },
            effects: [{ stat: 'attrB', delta: -20 }],
            success: {
              effects: [{ stat: 'dim5', delta: 4 }, { stat: 'dim4', delta: 2 }],
              note: '你冷哼一声斩断执念幻象，识海反而比往昔更澄澈数分。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -25 }, { stat: 'mana_purity', delta: -2 }],
              note: '灵力逆流震伤经脉，需闭关静养多日方能复原。',
            },
          },
          {
            label: '耗费灵石布设静心聚灵阵镇压气机',
            aiNote: '借外物稳妥压制反噬',
            requires: { fact: 'player.currency', op: '>=', value: 60 },
            requiresText: '灵石不足 60',
            effects: [{ currency: -60 }, { stat: 'attrA', delta: 10 }, { stat: 'dim5', delta: 2 }],
          },
          {
            label: '强行散去一丝法力泄压保住经脉',
            aiNote: '舍小保大',
            effects: [{ stat: 'attrB', delta: -30 }, { stat: 'attrA', delta: -10 }, { stat: 'dim2', delta: 1 }],
          },
        ],
        { on: ['deck'], cooldownTurns: 10 },
        'warning',
      ),

      makeCardEvent(
        'ascension_arena',
        '升仙大会·擂台争锋',
        '越国七派太岳山麓人声鼎沸，白玉擂台周围禁制光幕熠熠生辉。台上炼气后期散修杀招频出，只为争那一枚能拜入大派、求取筑基丹的宝贵名额。',
        [
          {
            label: '隐匿锋芒，借符箓与身法稳胜晋级',
            aiNote: '不露压箱底神通，以最省力手段拿下入派资格',
            check: { stat: 'dim3', dc: 11 },
            effects: [{ stat: 'attrB', delta: -12 }],
            success: {
              effects: [{ fact: 'flags.修仙声望', delta: 2 }, { currency: 60 }, { stat: 'dim5', delta: 2 }],
              note: '你卡住对手换气一瞬以火弹连符逼其认输，顺利赢得大派执事青睐。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -18 }],
              note: '对手暗藏一张极品符宝偷袭，你被迫退下擂台养伤待机。',
            },
          },
          {
            label: '祭出压箱法器一击定鼎震慑全场',
            aiNote: '强势夺魁博取结丹长老看重',
            check: { stat: 'dim1', dc: 13 },
            effects: [{ stat: 'attrB', delta: -20 }],
            success: {
              effects: [{ fact: 'flags.修仙声望', delta: 3 }, { item: '黄龙丹', delta: 2 }, { stat: 'mana_purity', delta: 2 }],
              note: '飞剑破空斩落护身光罩，高台长老微微颔首赏下培元灵丹。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -24 }, { stat: 'dim3', delta: 1 }],
              note: '底牌过早暴露反被敌对世家暗中记恨。',
            },
          },
          {
            label: '亮出升仙令暗走侧门，免招众修觊觎',
            aiNote: '效仿韩立低调拜入黄枫谷避开擂台是非',
            effects: [{ stat: 'dim5', delta: 3 }, { stat: 'craft_mastery', delta: 1 }],
          },
        ],
        { on: ['deck'], once: true, when: { fact: 'turn', op: '>=', value: 3 } },
        'info',
      ),

      makeCardEvent(
        'outer_sea_hunt',
        '外星海·猎杀化形海妖',
        '铅灰乌云低垂无边外海，浊浪排空之间一道青色妖风掠海而来——一头八级初阶化形海妖正携着本命妖气逼近孤礁，其内丹足以令无数结丹修士拼死相搏。',
        [
          {
            label: '联手散修设下颠倒五行阵围杀海妖',
            aiNote: '借阵法削弱海妖妖力后再伺机摘取内丹',
            check: { stat: 'craft_mastery', dc: 13 },
            effects: [{ stat: 'attrB', delta: -25 }],
            success: {
              effects: [{ item: '八级海妖妖丹', delta: 1 }, { currency: 180 }, { stat: 'dim1', delta: 2 }],
              note: '阵光困锁妖风半刻，你一剑洞穿妖丹要害，分得丰厚外海战利品。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -32 }],
              note: '海妖骤然狂化冲破一角阵旗，你断臂弃宝方才遁回奇渊岛。',
            },
          },
          {
            label: '佯装牵制，待海妖与同伙两败俱伤后远遁夺材',
            aiNote: '防人之心不可无，谨防同行猎妖队黑吃黑',
            check: { stat: 'dim5', dc: 13 },
            success: {
              effects: [{ item: '风属性妖翎', delta: 1 }, { currency: 140 }, { stat: 'dim3', delta: 2 }],
              note: '你顺手取走珍稀风属性妖材，在队友反目之前早已遁出百里之外。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -20 }, { stat: 'attrB', delta: -15 }],
              note: '算计被老辣同伴察觉，一番虚与委蛇后无功而返。',
            },
          },
          {
            label: '立即催动遁光折返奇渊岛避开妖潮',
            aiNote: '外海凶险异常，绝不贸然死战',
            effects: [{ stat: 'dim5', delta: 2 }, { stat: 'dim3', delta: 1 }],
          },
        ],
        { on: ['deck'], cooldownTurns: 9, when: { fact: 'turn', op: '>=', value: 12 } },
        'danger',
      ),

      makeCardEvent(
        'mulan_battlefield',
        '天南边关·慕兰圣禽压境',
        '黄沙卷地，天道城外战鼓如雷。慕兰法士驱动遮天圣禽法相压向边境防线，天南正魔与九国盟众位元婴老祖难得并肩而立，急征精锐破阵斩首。',
        [
          {
            label: '率大衍傀儡与成套飞剑奇袭法士中军',
            aiNote: '以神识压制与阵剑撕开慕兰阵脚',
            check: { stat: 'dim4', dc: 14 },
            effects: [{ stat: 'attrB', delta: -25 }],
            success: {
              effects: [{ fact: 'flags.修仙声望', delta: 4 }, { currency: 220 }, { stat: 'dim1', delta: 3 }],
              note: '剑阵合围斩落一名慕兰神师副手，天南诸宗从此皆闻你之名号。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -35 }],
              note: '圣禽火浪倾泻而下，你的护体傀儡损毁过半，勉强退回城内。',
            },
          },
          {
            label: '坐镇后方炼丹制符，稳定天道城补给防线',
            aiNote: '避开正面绞肉，借战争刚需累积海量战功与灵石',
            check: { stat: 'craft_mastery', dc: 12 },
            success: {
              effects: [{ currency: 200 }, { stat: 'craft_mastery', delta: 4 }, { stat: 'dim5', delta: 2 }],
              note: '前线高价抢购你炼制的疗伤丹药与破禁符箓，身家暴涨。',
            },
            failure: {
              effects: [{ stat: 'attrB', delta: -15 }],
              note: '日夜赶工心神透支，只换得微薄军功。',
            },
          },
          {
            label: '借战乱浑水摸鱼搜寻慕兰古宝残件',
            aiNote: '趁两军焦灼捡漏遗宝',
            effects: [{ item: '草原古宝残片', delta: 1 }, { stat: 'dim6', delta: 2 }],
          },
        ],
        { on: ['deck'], once: true, when: { fact: 'turn', op: '>=', value: 16 } },
        'danger',
      ),

      makeCardEvent(
        'xiaoji_ice_flame',
        '小极宫·太阴寒焰之争',
        '极北万里玄冰封天，小极宫寒焰殿内蔚蓝寒火骤然狂暴。妖族寒凤、冰魄巨头与人族元婴齐聚一堂，每双眼睛都死死盯着寒池中央那缕足以冰封元婴的太阴寒焰。',
        [
          {
            label: '暗运辟邪神雷与自身灵焰强行收拢寒焰',
            aiNote: '在众目睽睽之下以雷火之威抢夺一丝寒焰本源',
            check: { stat: 'mana_purity', dc: 14 },
            effects: [{ stat: 'attrB', delta: -25 }],
            success: {
              effects: [{ item: '太阴寒焰火种', delta: 1 }, { stat: 'dim4', delta: 3 }, { flag: '获北极元光线索', value: true }],
              note: '寒火入体险些冻裂经脉，终被你镇入丹田并顺势窥得北极元光奥妙！',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -35 }],
              note: '寒毒反噬经脉结霜，被迫交出部分灵药换取冰魄解冻。',
              next: 'qi_deviation',
            },
          },
          {
            label: '与冰凤立下互利契约，合力应对强敌围攻',
            aiNote: '结交妖族强者为日后偷渡空间节点铺路',
            check: { stat: 'dim5', dc: 13 },
            success: {
              effects: [{ flag: '与冰凤结盟', value: true }, { stat: 'dim6', delta: 3 }, { currency: 160 }],
              note: '你与冰凤达成暗中约定，彼此掌握了一处极隐秘的界面空间节点位置。',
            },
            failure: {
              effects: [{ stat: 'attrB', delta: -15 }],
              note: '对方仍对你人族身份多有忌惮，未肯吐露全部实情。',
            },
          },
          {
            label: '退守冰原外围收割玄冰灵玉，绝不轻入化神棋局',
            aiNote: '明哲保身',
            effects: [{ currency: 180 }, { stat: 'dim5', delta: 2 }],
          },
        ],
        { on: ['deck'], once: true, when: { fact: 'turn', op: '>=', value: 20 } },
        'warning',
      ),

      makeCardEvent(
        'space_node_crossing',
        '空间节点·偷渡灵界',
        '漆黑虚空撕裂出一条细若发丝却咆哮着毁灭罡风的裂缝——这便是人界与灵界之间的薄弱空间节点。一旦踏入，若非底蕴深厚，哪怕化神尊者也将瞬间化作虚无！',
        [
          {
            label: '全开护体灵宝与北极元光，硬闯空间风暴飞升灵界',
            aiNote: '破釜沉舟完成偷渡飞升，开启灵界全图',
            check: { stat: 'dim2', dc: 15 },
            effects: [{ stat: 'attrA', delta: -30 }, { stat: 'attrB', delta: -30 }],
            success: {
              effects: [{ flag: '已飞升灵界', value: true }, { stat: 'mana_purity', delta: 6 }, { stat: 'dim5', delta: 4 }],
              note: '九死一生冲破界面罡风！十倍于人界的浩瀚灵气迎面扑来，你已正式飞升灵界，灵界全图为你展开！',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -40 }, { stat: 'dim2', delta: 2 }],
              note: '护身宝物接连崩碎，你在最后关头被狂风卷回裂隙边缘，需重整底牌再图偷渡。',
              next: 'qi_deviation',
            },
          },
          {
            label: '消耗海量灵石临时加固护身空间符阵后再行闯关',
            aiNote: '以资源换取更稳妥的偷渡成功率',
            requires: { fact: 'player.currency', op: '>=', value: 300 },
            requiresText: '灵石不足 300',
            check: { stat: 'dim2', dc: 12 },
            effects: [{ currency: -300 }, { stat: 'attrB', delta: -20 }],
            success: {
              effects: [{ flag: '已飞升灵界', value: true }, { stat: 'dim6', delta: 4 }, { stat: 'mana_purity', delta: 5 }],
              note: '重重符阵替你卸去大半空间乱流，稳稳坠入灵界洗灵池近郊！',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -25 }],
              note: '符阵未能顶住余波，但你仍保住元神与储物袋退回节点之外。',
            },
          },
          {
            label: '记下节点衰弱周期，暂缓飞升继续积攒保命至宝',
            aiNote: '凡人稳健之道：未有七成把握绝不踏出这一步',
            effects: [{ stat: 'dim5', delta: 3 }, { stat: 'dim4', delta: 2 }],
          },
        ],
        { on: ['deck'], once: true, when: { fact: 'turn', op: '>=', value: 21 } },
        'danger',
      ),

      makeCardEvent(
        'guanghan_ruins',
        '广寒界·玄天仙踪',
        '百年一开的广寒界星光倾泻，古殿残垣间隐隐流转着超越灵界常理的混沌法则。前方玉台之上浮现一缕玄天圣果的气息，而阴影中已有数名合体异族悄然锁定了你的背影。',
        [
          {
            label: '祭出雷属性战傀与噬金虫群强夺玄天圣果',
            aiNote: '力压群修摘取炼制玄天之宝的无上主材',
            check: { stat: 'dim4', dc: 15 },
            effects: [{ stat: 'attrB', delta: -30 }],
            success: {
              effects: [{ item: '玄天果实', delta: 1 }, { flag: '玄天斩灵剑机缘', value: true }, { stat: 'dim1', delta: 4 }],
              note: '雷弧与虫云震散异族合围，你成功采获玄天果实，隐约窥见掌天瓶的仙界真貌！',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -35 }],
              note: '秘境古禁与异族联手夹击，你被迫舍弃圣果破禁撤离。',
            },
          },
          {
            label: '潜入冷僻藏经偏阁参悟古仙界法则残碑',
            aiNote: '避开明面血战，暗中积累炼神与法则底蕴',
            check: { stat: 'craft_mastery', dc: 14 },
            success: {
              effects: [{ stat: 'dim4', delta: 4 }, { stat: 'mana_purity', delta: 4 }, { currency: 260 }],
              note: '银蝌金篆闪烁间，你悟得一丝空间与时间法则的玄奥余韵。',
            },
            failure: {
              effects: [{ stat: 'attrB', delta: -20 }],
              note: '残碑法则晦涩无比，仅录得数张残图便遭秘境排斥传出。',
            },
          },
          {
            label: '顺手搜刮外围万年灵药后提前退离广寒界',
            aiNote: '见好就收，静待大乘天劫机缘',
            effects: [{ currency: 300 }, { stat: 'dim5', delta: 3 }],
          },
        ],
        { on: ['deck'], once: true, when: { fact: 'turn', op: '>=', value: 24 } },
        'success',
      ),
    ],
  },
];
