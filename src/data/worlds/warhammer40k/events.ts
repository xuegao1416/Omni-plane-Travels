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
      id: `wf-wh40k_${id}`,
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

export const WARHAMMER_40K_EVENT_PACKS: EmbeddedEventPack[] = [
  {
    id: 'world:warhammer_40k:events',
    name: '战锤40K·银河战纪事件',
    type: 'card',
    permissions: ['modify_world_state', 'add_card'],
    events: [
      makeCardEvent(
        'inquisition_purity_audit',
        '审判庭·纯洁审查',
        '两名披着漆黑斗篷的审判庭侍从封锁了廊道出口。玫瑰徽记在冷光下闪烁，领队审判官声音如冰：「你的灵能记录与近期航线存在疑点，现在回答我——你是否仍绝对忠诚于黄金王座？」',
        [
          {
            label: '挺胸背诵帝国信条，坦然接受测谎仪检测',
            aiNote: '以坚定信仰与清晰逻辑正面回应审判庭审查',
            check: { stat: 'dim5', dc: 12 },
            success: {
              effects: [{ stat: 'imperial_renown', delta: 4 }, { stat: 'dim5', delta: 2 }],
              note: '审判官收回审视目光，在通行文书上烙下临时免检火漆印。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -12 }, { stat: 'dim5', delta: 1 }],
              note: '一番苛刻盘问后你虽洗脱罪名，却仍遭严厉警告与软禁数日。',
            },
          },
          {
            label: '暗中呈上一份关于异端走私者的线索换取放行',
            aiNote: '以情报交易巧妙转移审判庭视线',
            check: { stat: 'dim4', dc: 12 },
            success: {
              effects: [{ stat: 'imperial_renown', delta: 3 }, { stat: 'dim6', delta: 2 }],
              note: '审判官对这份意外情报颇感兴趣，不仅放行还留下一枚秘密联络暗号。',
            },
            failure: {
              effects: [{ stat: 'imperial_renown', delta: -2 }, { stat: 'attrA', delta: -10 }],
              note: '对方怀疑你与走私者同流合污，重重处罚后才准离开。',
            },
          },
          {
            label: '沉默退后，设法借人群与管道脱身',
            aiNote: '拒绝审查并冒极大风险摆脱追踪',
            check: { stat: 'dim3', dc: 14 },
            success: {
              effects: [{ stat: 'dim3', delta: 2 }, { stat: 'warp_corruption', delta: 1 }],
              note: '你借货运电梯与维护管线惊险脱身，但已被录入嫌疑名单。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -25 }, { stat: 'imperial_renown', delta: -4 }],
              note: '电击棍与封锁火力逼停了你，付出惨重代价才逃出审查区。',
            },
          },
        ],
        { on: ['deck'], cooldownTurns: 6 },
        'warning',
      ),

      makeCardEvent(
        'mechanicus_stc_fragment',
        '火星遗迹·STC 残片异动',
        '铸造厂地底崩塌出一间被铅层封存万年的古老库房，一截刻满黄金时代二进制铭文的金属储存芯在暗绿微光下嗡鸣。机械神教的巡查伺服颅骨将在五分钟后抵达此处。',
        [
          {
            label: '恭敬封锁现场并立刻上呈机械神教大贤者',
            aiNote: '严格遵循帝国科技信条赢取火星信任',
            check: { stat: 'dim4', dc: 11 },
            success: {
              effects: [{ stat: 'imperial_renown', delta: 5 }, { item: '机械神教嘉奖徽', delta: 1 }],
              note: '大贤者赞许你的虔诚，慷慨赐予精良护甲修补与机械祷文。',
            },
            failure: {
              effects: [{ stat: 'imperial_renown', delta: 2 }],
              note: '神教接管了一切，仅给予你最低限度的口头嘉奖。',
            },
          },
          {
            label: '冒死快速转录核心参数后再交出残片',
            aiNote: '暗中窃取部分黄金时代蓝图数据',
            check: { stat: 'dim4', dc: 14 },
            success: {
              effects: [{ item: 'STC 残缺数据板', delta: 1 }, { stat: 'dim4', delta: 3 }],
              note: '你在警报响起前成功导出珍贵合金配方，却不敢对任何人提起。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -15 }, { stat: 'attrB', delta: -10 }, { stat: 'warp_corruption', delta: 2 }],
              note: '机魂反噬电弧击穿手套，残片瞬间锁死自毁。',
            },
          },
        ],
        { on: ['deck'], once: true },
        'success',
      ),

      makeCardEvent(
        'cadia_blackstone_stand',
        '卡迪亚要塞·黑石防线告急',
        '防空警报撕裂紫红苍穹，恐惧之眼边缘涌出遮天蔽日的混沌战舰。前沿一座黑石方尖碑的供能阵地被炮火掀翻，指挥官嘶哑大吼：「谁去补上缺口？」',
        [
          {
            label: '率突击队冲入弹雨强行守住黑石碑',
            aiNote: '卡迪亚屹立不倒，死守关键亚空间抑制阵列',
            check: { stat: 'dim1', dc: 13 },
            success: {
              effects: [{ stat: 'imperial_renown', delta: 6 }, { stat: 'dim1', delta: 2 }, { stat: 'dim2', delta: 2 }],
              note: '防线稳固如铁！幸存的卡迪亚老兵齐声敲击枪托向你致敬。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -28 }, { stat: 'imperial_renown', delta: 2 }],
              note: '炮弹掀飞了掩体，你在血泊中拼死拖住敌军直到援军赶来。',
            },
          },
          {
            label: '掩护伤员与核心技术员有序撤至后方堡垒',
            aiNote: '以战术保全为优先，保存有生力量',
            check: { stat: 'dim3', dc: 12 },
            success: {
              effects: [{ stat: 'dim5', delta: 2 }, { stat: 'imperial_renown', delta: 3 }],
              note: '伤兵与黑石技师顺利撤回二线，保住了关键维护力量。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -18 }, { stat: 'attrB', delta: -8 }],
              note: '撤离途中遭遇侧翼炮火覆盖，勉强保住性命。',
            },
          },
        ],
        { on: ['deck'], cooldownTurns: 5 },
        'danger',
      ),

      makeCardEvent(
        'chaos_whisper_temptation',
        '恐惧之眼·四神低语',
        '盖勒力场发出一阵令人牙酸的颤鸣。黑暗的舱壁仿佛渗出温热鲜血与甜蜜熏香，某个低沉温柔却非人的声音直接在你脑海回响：「凡人，黄金王座救不了你……接纳一丝恩赐，便可拥有超越原体的力量。」',
        [
          {
            label: '紧握帝国鹰徽高声祷告，死守理智防线',
            aiNote: '严词拒绝混沌腐化，坚守帝皇忠诚',
            check: { stat: 'dim5', dc: 13 },
            success: {
              effects: [{ stat: 'dim5', delta: 3 }, { stat: 'imperial_renown', delta: 3 }],
              note: '信仰如炽热利剑驱散耳畔魔音，灵台澄明如初。',
            },
            failure: {
              effects: [{ stat: 'warp_corruption', delta: 3 }, { stat: 'attrB', delta: -10 }],
              note: '虽然撑过了这一波冲击，但低语的回声仍悄悄钻进了梦境缝隙。',
            },
          },
          {
            label: '窃听低语中隐藏的敌情，代价自负',
            aiNote: '危险地利用亚空间低语获取力量或情报',
            effects: [{ stat: 'warp_corruption', delta: 4 }, { stat: 'dim4', delta: 2 }, { stat: 'attrB', delta: 12 }],
          },
        ],
        { on: ['deck'], cooldownTurns: 6 },
        'danger',
      ),

      makeCardEvent(
        'heresy_isstvan_betrayal',
        '伊斯塔万·背叛的炮火',
        '轨道上的友军舰队突然调转炮口！通讯频道内充斥着惊恐的质问与癫狂的狞笑——曾经并肩作战的兄弟，如今正向地表忠诚派阵地倾泻毁灭性的病毒炸弹与轨道轰炸。',
        [
          {
            label: '率残部抢占地下掩体并死守忠诚军团旗帜',
            aiNote: '在绝望叛乱中誓死捍卫人类帝国',
            check: { stat: 'dim2', dc: 13 },
            success: {
              effects: [{ stat: 'imperial_renown', delta: 6 }, { stat: 'dim2', delta: 2 }, { stat: 'dim5', delta: 2 }],
              note: '在末日般的毒雾与火海里，你硬生生扛出了第一波反攻火种。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -32 }, { stat: 'dim5', delta: 2 }],
              note: '防线几乎崩溃，浑身焦黑地爬出废墟，从此铭记这场滔天背叛。',
            },
          },
          {
            label: '顺势叛入战帅阵营以换取生路与黑暗晋升',
            aiNote: '倒向荷鲁斯叛乱阵营',
            effects: [{ stat: 'warp_corruption', delta: 5 }, { stat: 'imperial_renown', delta: -6 }, { stat: 'dim1', delta: 3 }],
          },
        ],
        { on: ['deck'], once: true },
        'danger',
      ),

      makeCardEvent(
        'tyranid_shadow_in_warp',
        '亚空间阴影·虫潮前锋',
        '星语者捂住双耳痛苦惨叫，整座星区的亚空间通讯骤然化作令人窒息的死寂。大气层边缘落下数以万计的孢子舱，利维坦虫巢的先锋兽群正扑向防御高墙。',
        [
          {
            label: '集结火焰与热熔火力封锁高墙缺口',
            aiNote: '以烈焰阻止虫巢生物质蔓延',
            check: { stat: 'dim1', dc: 12 },
            success: {
              effects: [{ stat: 'imperial_renown', delta: 4 }, { stat: 'dim1', delta: 2 }],
              note: '灼热火墙硬生生焚尽了第一波石像鬼与刀虫狂潮！',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -24 }, { stat: 'attrB', delta: -8 }],
              note: '虫群酸液与利爪撕开了侧翼，苦战良久方才勉强稳住阵地。',
            },
          },
          {
            label: '趁虫群主潮分散之际潜杀其突触指挥兽',
            aiNote: '斩首战术瓦解虫巢意志联系',
            check: { stat: 'dim3', dc: 14 },
            success: {
              effects: [{ stat: 'dim3', delta: 2 }, { stat: 'imperial_renown', delta: 5 }],
              note: '伴随虫巢武士倒下，外围低阶虫兽顿时陷入自相混乱。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -30 }],
              note: '差点陷入虫群包围圈，凭狠辣反击侥幸捡回性命。',
            },
          },
        ],
        { on: ['deck'], cooldownTurns: 5 },
        'danger',
      ),

      makeCardEvent(
        'ork_waaagh_barrage',
        'WAAAGH! · 绿皮狂潮袭来',
        '粗糙刺耳的金属喇叭震天响起：「打架咯！」，数千名嗷嗷叫的欧克兽人架着涂成亮红色的拼装战车撞破街垒，废料火箭弹在头顶肆意横飞！',
        [
          {
            label: '冷静瞄准油箱与头目发起精准阻击',
            aiNote: '打乱兽人冲锋气势并瓦解头目威望',
            check: { stat: 'dim4', dc: 12 },
            success: {
              effects: [{ stat: 'imperial_renown', delta: 4 }, { stat: 'dim4', delta: 1 }, { item: '欧克战利品牙齿', delta: 2 }],
              note: '老大刚倒下，后排绿皮就自己打成了一团！',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -20 }],
              note: '一颗偏飞的粗制炮弹炸翻了掩体，好在及时滚开逃生。',
            },
          },
          {
            label: '跟着喊出战吼，以更狂暴的近战硬撼冲锋',
            aiNote: '正面肉搏震慑欧克狂潮',
            check: { stat: 'dim1', dc: 13 },
            success: {
              effects: [{ stat: 'dim1', delta: 3 }, { stat: 'imperial_renown', delta: 3 }],
              note: '连蛮横的兽人都对你这狠角色露出几分敬畏！',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -26 }, { stat: 'dim2', delta: 1 }],
              note: '被大砍刀劈得浑身发麻，但终究没有退后半步。',
            },
          },
        ],
        { on: ['deck'], cooldownTurns: 4 },
        'warning',
      ),

      makeCardEvent(
        'commorragh_raid',
        '科摩罗阴影·网道突袭',
        '现实空气骤然泛起诡异涟漪，漆黑纤细的掠夺艇无声自虚空裂隙疾掠而下。黑暗灵族尖锐的狞笑与神经毒镖同时笼罩整支运输队！',
        [
          {
            label: '立刻开启照明闪光并结成背靠背交叉火网',
            aiNote: '反制黑暗灵族高速游击与隐匿伏击',
            check: { stat: 'dim3', dc: 13 },
            success: {
              effects: [{ stat: 'imperial_renown', delta: 4 }, { stat: 'dim3', delta: 2 }],
              note: '突袭失去出其不意之利，掠夺者迅速遁回阴影裂隙。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -24 }, { stat: 'attrB', delta: -12 }],
              note: '数道淬毒刀刃擦过肩甲，剧痛几乎令你失去知觉。',
            },
          },
          {
            label: '丢出一枚假货引诱对方转向后乘机脱身',
            aiNote: '以诡诈智慧保命脱身',
            check: { stat: 'dim6', dc: 12 },
            success: {
              effects: [{ stat: 'dim6', delta: 2 }],
              note: '你借着混乱悄然滑入货运舱死角，躲过一劫。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -18 }],
              note: '对方险些识破诡计，付出负伤代价才摆脱追踪。',
            },
          },
        ],
        { on: ['deck'], cooldownTurns: 6 },
        'danger',
      ),

      makeCardEvent(
        'necron_tomb_awakening',
        '古墓苏醒·绿光高斯阵列',
        '深埋千年的冰冷金属地砖寸寸裂开，幽绿色光柱照亮穹顶。数排沉默无声的活体金属骷髅战士缓缓起身，手中高斯剥离枪发出令人毛骨悚然的低鸣。',
        [
          {
            label: '趁其系统尚未完全重启，爆破中枢方尖碑',
            aiNote: '果断斩断古墓能源节点阻止全面苏醒',
            check: { stat: 'dim4', dc: 13 },
            success: {
              effects: [{ item: '活性黑石碎块', delta: 1 }, { stat: 'imperial_renown', delta: 5 }],
              note: '绿光一阵闪烁后骤然熄灭，墓穴暂时重新沉入死寂。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -28 }, { stat: 'attrB', delta: -10 }],
              note: '爆炸只炸毁了外层护盾，你在高斯射线扫射下狼狈撤出。',
            },
          },
          {
            label: '高举古老信物试图与墓穴主脑交涉',
            aiNote: '尝试与具备高智商的死灵领主对话',
            check: { stat: 'dim5', dc: 14 },
            success: {
              effects: [{ stat: 'dim4', delta: 2 }, { stat: 'dim6', delta: 3 }],
              note: '「有趣的收藏品候选。」一道机械嗓音放行了你的小队。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -22 }],
              note: '毫无情感的冷光直接击碎了你身旁的岩石掩体。',
            },
          },
        ],
        { on: ['deck'], cooldownTurns: 6 },
        'warning',
      ),

      makeCardEvent(
        'great_rift_rupture',
        '大裂隙撕裂银河（M42 剧变）',
        '卡迪亚黑石方尖碑的最后一束微光湮灭。整片银河夜空仿佛被一只不可名状的巨手生生撕开，猩红而狂暴的亚空间大裂隙横亘星海，星炬光芒在北方瞬间熄灭！',
        [
          {
            label: '立誓守护帝国圣域与暗面火种，迎接不屈远征',
            aiNote: '大裂隙全面开启，正式进入暗黑帝国（M42）纪元',
            effects: [
              { flag: '大裂隙已开启', value: true },
              { stat: 'imperial_renown', delta: 5 },
              { stat: 'dim5', delta: 2 },
            ],
          },
          {
            label: '趁星海失序暗中集结私军，在暗面谋求割据',
            aiNote: '大裂隙开启，选择实用主义割据求生',
            effects: [
              { flag: '大裂隙已开启', value: true },
              { stat: 'warp_corruption', delta: 2 },
              { stat: 'dim6', delta: 3 },
            ],
          },
        ],
        { on: ['deck'], once: true },
        'danger',
      ),

      makeCardEvent(
        'hive_underhive_ambush',
        '下巢暗巷·帮派火拼',
        '排污管道轰隆作响，酸雾掩映之下几名纹着骷髅刺青的下巢暴徒封死了窄桥，手中土制短管枪泛着冷光：「交出配给券和弹药，或者沉进废液池。」',
        [
          {
            label: '先发制人开火压制，杀出一条血路',
            aiNote: '以果断暴力震慑下巢暴徒',
            check: { stat: 'dim1', dc: 11 },
            success: {
              effects: [{ stat: 'dim1', delta: 1 }, { item: '帝国配给券', delta: 3 }],
              note: '三两声枪响后暴徒四散奔逃，顺手缴获了几枚弹匣与配给券。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -14 }],
              note: '虽然击退对手，却也被流弹擦伤手臂。',
            },
          },
          {
            label: '亮出上级徽记或黑市门路吓退对方',
            aiNote: '借势压人避免无谓消耗',
            check: { stat: 'dim5', dc: 11 },
            success: {
              effects: [{ stat: 'dim6', delta: 2 }],
              note: '对方掂量了片刻，收枪悻悻让开去路。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -10 }],
              note: '对方根本不吃这一套，混战中仓促脱身。',
            },
          },
        ],
        { on: ['deck'], cooldownTurns: 4 },
        'info',
      ),

      makeCardEvent(
        'warp_translation_storm',
        '亚空间跃迁风暴',
        '导航者突然鼻血狂涌，警告整艘战舰正被拖入突如其来的亚空间漩涡。时间仪表开始疯狂倒转，低沉撞击声自船壳外侧不断传来。',
        [
          {
            label: '亲自协助工程组稳定盖勒力场反应堆',
            aiNote: '抢修力场防止恶魔撕裂现实气泡',
            check: { stat: 'dim4', dc: 12 },
            success: {
              effects: [{ stat: 'imperial_renown', delta: 3 }, { stat: 'dim4', delta: 1 }],
              note: '随着最后一枚保险阀锁定，舰体终于艰难跃出风暴重归现实星海。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -16 }, { stat: 'warp_corruption', delta: 2 }],
              note: '力场短暂闪烁了一刹，船舱内至今仍留着诡异寒意。',
            },
          },
          {
            label: '持枪镇守甲板，清剿任何异常幻象与失控船员',
            aiNote: '铁腕维持舰内秩序渡过跃迁风暴',
            check: { stat: 'dim5', dc: 12 },
            success: {
              effects: [{ stat: 'dim5', delta: 2 }],
              note: '严明军令稳住了濒临崩溃的船员士气。',
            },
            failure: {
              effects: [{ stat: 'attrA', delta: -18 }, { stat: 'attrB', delta: -10 }],
              note: '混乱骚动耗尽了体力与弹药，勉强撑到航程结束。',
            },
          },
        ],
        { on: ['deck'], cooldownTurns: 5 },
        'warning',
      ),
    ],
  },
];
