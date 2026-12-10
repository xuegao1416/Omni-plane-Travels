import { describe, expect, test } from 'bun:test';
import { findWorldDef } from '../data/worldLoader';
import { createDefaultGameState, type GameState, type NPCData } from '../schema/variables';
import { createPipelineStatus } from '../engine/pipelineTypes';
import { recentTurnActivity, settleAcceptedTurn, type TurnSettlementInput } from '../engine/turnSettlement';
import { demoteAbsentNpcs, isNpcNamed, npcActivitySignatures } from './npcHelpers';

function npc(name: string, category: NPCData['人物分类'], important = false): NPCData {
  return {
    姓名: name, 种族: '人类', 性别: '', 年龄: '', 生存状态: { 血量: 100, 体力值: 100 },
    社会身份: { 职业: '', 社会地位: '' }, 关系数据: { 好感度: 0, 关系类型: '陌生人' },
    个人信息: { 外貌: '', 表性格: '', 里性格: '', 当前想法: '', 当前穿着: '', 当前位置: '', 当前状态: '', 备注: '' },
    重要NPC: important, _关注: false, $time: 0, 人物分类: category, 人物事迹: [],
  };
}

function stateWith(npcs: Record<string, NPCData>): GameState {
  const state = createDefaultGameState();
  state.人物档案 = npcs;
  return state;
}

/** 三次回复后的指纹都一样：这几个人物一直没有动静。 */
const unchanged = (state: GameState) => [npcActivitySignatures(state), npcActivitySignatures(state), npcActivitySignatures(state)];

describe('在场人物离场判定', () => {
  test('连续三次回复档案没变、正文也没写名字的在场人物移到离场；泛称不算写到', () => {
    const state = stateWith({
      得月楼小二: npc('得月楼小二', '在场'),
      沈记小二: npc('沈记小二', '在场'),
      小乞丐: npc('阿九', '在场'),
      阿朱: npc('阿朱', '在场', true),
      慕容复: npc('慕容复', '重点'),
      老周: npc('老周', '离场'),
    });
    const history = unchanged(state);
    // 得月楼小二这一轮刚被提取更新过。
    state.人物档案.得月楼小二.个人信息.当前状态 = '端上一盘狮子头';
    const narratives = ['你在街口站了一会儿。', '阿九蹲在墙根，朝你咧嘴一笑。', '小二迎上来替你牵马。'];

    expect(demoteAbsentNpcs(state, narratives, history)).toEqual(['沈记小二']);
    expect(state.人物档案.沈记小二.人物分类).toBe('离场');
    expect(state.人物档案.得月楼小二.人物分类).toBe('在场');
    expect(state.人物档案.小乞丐.人物分类).toBe('在场');
    expect(state.人物档案.阿朱.人物分类).toBe('在场');
    expect(state.人物档案.慕容复.人物分类).toBe('重点');
    expect(state.人物档案.老周.人物分类).toBe('离场');
  });

  test('三次回复里档案变过就保留；回复不足三次时谁都不移', () => {
    const state = stateWith({ 顺子: npc('顺子', '在场') });
    const history = unchanged(state);
    expect(demoteAbsentNpcs(state, ['夜深了。', '你睡下。'], history)).toEqual([]);
    expect(demoteAbsentNpcs(state, ['夜深了。', '你睡下。', '天亮了。'], history.slice(1))).toEqual([]);

    const earlier = structuredClone(state);
    earlier.人物档案.顺子.个人信息.当前想法 = '得把马刷干净';
    expect(demoteAbsentNpcs(state, ['夜深了。', '你睡下。', '天亮了。'], [...history.slice(0, 2), npcActivitySignatures(earlier)])).toEqual([]);
    expect(demoteAbsentNpcs(state, ['夜深了。', '你睡下。', '天亮了。'], history)).toEqual(['顺子']);
  });

  test('档案键、去掉 npc_ 前缀的键和姓名都算写到', () => {
    expect(isNpcNamed('npc_wang', '王掌柜', '王掌柜点了点头。')).toBe(true);
    expect(isNpcNamed('npc_wang', '王掌柜', 'wang 来了。')).toBe(true);
    expect(isNpcNamed('锦绣祥二掌柜', '锦绣祥二掌柜', '二掌柜拨着算盘。')).toBe(false);
    expect(isNpcNamed('顺子', '顺子', '')).toBe(false);
  });
});

describe('回合结算里的离场判定', () => {
  const quiet = stateWith({ 顺子: npc('顺子', '在场') });
  const messages = [
    { id: 'u1', role: 'user', rawText: '去马厩' },
    { id: 'a1', role: 'assistant', rawText: '<contenttext>顺子替你刷马。</contenttext>', snapshot: quiet },
    { id: 'u2', role: 'user', rawText: '回房' },
    { id: 'a2', role: 'assistant', rawText: '<contenttext>你回到房里。</contenttext>', snapshot: quiet },
    { id: 'u3', role: 'user', rawText: '睡觉' },
    { id: 'a3', role: 'assistant', rawText: '<contenttext>窗外起了风。</contenttext>', snapshot: quiet },
    { id: 'a4', role: 'assistant', rawText: '' },
  ];

  test('取本回合之前最近两轮正文和三次回复后的人物指纹，旧的在前', () => {
    const activity = recentTurnActivity(messages, 'a4');
    expect(activity.recentNarratives).toEqual(['你回到房里。', '窗外起了风。']);
    expect(activity.recentNpcSignatures).toHaveLength(3);
    expect(recentTurnActivity(messages, 'a3').recentNarratives).toEqual(['顺子替你刷马。', '你回到房里。']);
    expect(recentTurnActivity(messages, 'a3').recentNpcSignatures).toHaveLength(2);
  });

  function settle(input: Partial<TurnSettlementInput>, content: string) {
    const state = structuredClone(quiet);
    const status = createPipelineStatus(4);
    status.stages.main.status = 'success';
    status.stages.variable.status = 'success';
    const settlement = { world: structuredClone(findWorldDef('stranded_island')), narrativeDecisionRequest: { saveId: 'test', decisionIds: [] },
      internalContinuation: false, mechanicalTickSettled: true, done: false, ...input } as TurnSettlementInput;
    return settleAcceptedTurn(state, settlement, { status, mainResult: { text: `<contenttext>${content}</contenttext>`, parsed: { content, thinking: '' } } }, 'a4', 4, '睡觉').state;
  }

  test('三次回复都没有动静、本轮正文也没写到的在场人物在结算时离场', () => {
    const activity = recentTurnActivity(messages, 'a4');
    expect(settle(activity, '天亮了。').人物档案.顺子.人物分类).toBe('离场');
    expect(settle(activity, '顺子在门外敲门。').人物档案.顺子.人物分类).toBe('在场');
    expect(settle({ ...activity, internalContinuation: true }, '天亮了。').人物档案.顺子.人物分类).toBe('在场');
    // 旧版回合恢复记录里没有这些字段，补交时不做离场判定。
    expect(settle({}, '天亮了。').人物档案.顺子.人物分类).toBe('在场');
  });
});
