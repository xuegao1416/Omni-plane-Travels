import { describe, expect, test } from 'bun:test';
import type { PresetPack } from '../../data/builtinPresets';
import { createDefaultMemorySystemConfig } from '../../memory/memoryConfig';
import { parseWorldBookImport } from '../../utils/worldBookImport';
import { parsePresetJSON } from '../../utils/presetIO';
import { extractVariableRules } from '../../api/auxiliaryApi';
import { WorldBookBudgetTracker } from '../../worldbook/budget';
import { convertWorldBookDefsToEntries, createWorldBookManager } from '../../worldbook';
import type { WorldBookLibrary } from '../../worldbook/library';
import type { ChatMessage } from '../types';
import { composeMainPrompt, type MainPromptInput } from './prompt';
import { prepareWorldBookScan } from './worldBook';

function base(): MainPromptInput {
  const preset: PresetPack = {
    id: 'test', name: 'test', regexScripts: [],
    prompts: [
      { identifier: 'dialogueExamples', name: '示例', content: '示例正文', order: 1, enabled: true, role: 'system' },
      { identifier: 'authorsNote', name: '作者', content: '作者正文', order: 2, enabled: true, role: 'system' },
      { identifier: 'snapshot', name: '快照', content: '{{VAR_SNAPSHOT}}', order: 3, enabled: true, role: 'system' },
    ],
  };
  return {
    preset, userText: '出发', round: 2, imageConfig: {}, graphicalCombatEnabled: false, internalContinuation: false,
    playerProfile: { name: '甲', gender: '', age: '', background: '', personality: '', appearance: '', career: '',
      socialClass: '', organization: '', specialIdentity: '', perspective: '第三人称', initialSkills: {}, initialItems: {}, customNpcs: [] },
    varSnapshot: '', compiledMemoryContext: '', directorBrief: '导演正文', settledFacts: '', playerDecisionContext: '',
    chatHistory: [{ role: 'user', content: '之前' }, { role: 'assistant', content: '收到' }],
  };
}

async function compose(entries: unknown[], input = base(), messages: ChatMessage[] = [], settings: WorldBookLibrary['settings'] = {}) {
  const defs = parseWorldBookImport({ entries }, 1).entries;
  const manager = createWorldBookManager(convertWorldBookDefsToEntries(defs));
  const worldBook = await prepareWorldBookScan(manager, {
    worldId: 'w', messages, round: input.round, userText: input.userText,
    contextSize: 4096, presetContext: input.preset.max_context, memory: createDefaultMemorySystemConfig(),
    library: { settings, books: [], worldBudgets: {} },
  });
  return composeMainPrompt({ ...input, worldBook });
}

function message(role: ChatMessage['role'], round: number, rawText: string): ChatMessage {
  return { id: role + round, rawText, round, role, timestamp: round };
}

describe('从世界书文件到正文请求', () => {
  test('角色卡的书级设置保留到条目，单书上限与全局预算同时生效', async () => {
    const parsed = parseWorldBookImport({ character_book: {
      scan_depth: 5, token_budget: 4, recursive_scanning: false,
      entries: [{ keys: ['出发'], content: '甲乙丙' }, { keys: ['出发'], content: '丁', scanDepth: 1, order: 0 }],
    } });
    expect(parsed.budget?.tokenBudget).toBe(4);
    expect(parsed.entries[0]).toMatchObject({ scanDepth: 5, preventRecursion: true, excludeRecursion: true });
    expect(parsed.entries[1].scanDepth).toBe(1);
    const scan = await prepareWorldBookScan(createWorldBookManager(convertWorldBookDefsToEntries(parsed.entries)), {
      worldId: 'w', messages: [], round: 1, userText: '出发', memory: createDefaultMemorySystemConfig(),
      importedBudget: parsed.budget, library: { books: [], settings: { tokenBudget: 20 }, worldBudgets: {} },
    });
    expect(scan(text => text, '').afterChar).toBe('甲乙丙');
  });
  test('变量接口独立限制专用规则，不能被超长附带规则撑爆', () => {
    const rules = ['甲', '乙', '丙'.repeat(5000)].map((content, order) => ({ comment: '[mvu_update]', content, order, enabled: true }));
    expect(extractVariableRules(rules, new WorldBookBudgetTracker({ tokenBudget: 2 }))).toBe('乙');
    expect(extractVariableRules(rules)).toBe('甲\n\n乙');
  });
  test('第三方预设导入后仍保留用于定位的空示例槽', async () => {
    const preset = parsePresetJSON(JSON.stringify({ name: '测试', prompts: [
      { identifier: 'head', content: '预设头部' }, { identifier: 'dialogueExamples', marker: true },
      { identifier: 'tail', content: '预设尾部' },
    ] }));
    if (!preset.ok) throw new Error(preset.error);
    const result = await compose([{ constant: true, position: 5, content: '示例段落' }], { ...base(), preset: preset.data });
    expect(result.systemPrompt).toContain('预设头部\n\n示例段落\n\n预设尾部');
  });
  test('扩展字段和显式关闭的选项在原生导出再导入后仍然存在', () => {
    const imported = parseWorldBookImport({ data: { character_book: { entries: [{
      id: 0, keys: ['x'], secondary_keys: ['y'], content: '正文', position: 'after_char', selective: false,
      extensions: { position: 4, role: 0, depth: 0, scan_depth: null, probability: 0, useProbability: false,
        selective_logic: 2, ignore_budget: true, exclude_recursion: false, prevent_recursion: true, delayUntilRecursion: 2,
        sticky: 3, cooldown: 5, delay: 2, vectorized: true, group: 'test', group_weight: 42, match_whole_words: true },
    }] } } });
    expect(imported.entries[0]).toMatchObject({ uid: 0, key: ['x'], keysecondary: ['y'], selective: false, content: '正文',
      position: 'at_depth', role: 'system', depth: 0, probability: 0, useProbability: false, selectiveLogic: 2,
      ignoreBudget: true, excludeRecursion: false, preventRecursion: true, delayUntilRecursion: 2,
      sticky: 3, cooldown: 5, delay: 2, vectorized: true, group: 'test', groupWeight: 42, matchWholeWords: true });
    expect(imported.entries[0].scanDepth).toBeUndefined();
    expect(parseWorldBookImport({ worldBookEntries: imported.entries }).entries).toEqual(imported.entries);
  });
  test('角色两侧、示例对话、作者注释各自落位，宏取实际玩家名', async () => {
    const prompt = await compose(['角色前{{user}}', '角色后{{user}}', '注前', '注后', '', '例前', '例后']
      .map((content, position) => ({ constant: true, content, position })));
    const order = ['角色前甲', '<PlayerProfile>', '</PlayerProfile>', '角色后甲', '例前', '示例正文', '例后', '注前', '作者正文', '注后'];
    let last = -1;
    for (const item of order) {
      const index = prompt.systemPrompt.indexOf(item);
      expect(index).toBeGreaterThan(last);
      last = index;
      expect(prompt.systemPrompt.split(item)).toHaveLength(2);
    }
  });
  test('无 AN / EM 预设槽时，示例在档案后，作者注释包围导演指导', async () => {
    const input = base();
    input.preset.prompts = [];
    const result = await compose([2, 3, 5, 6].map(position => ({ position, constant: true, content: '槽' + position })), input);
    expect(result.systemPrompt).toMatch(/<\/PlayerProfile>\s+槽5\s+槽6[\s\S]*槽2\s+导演正文\s+槽3/);
  });
  test('0 深度、同深度、多种角色和越界深度按原始消息定位，预设标签独立保留', async () => {
    const input = base();
    input.preset.prompts.push({ identifier: 'tail', role: 'system', name: '尾部', content: '预设',
      injectionPosition: 1, injectionDepth: 0, injectionLabel: '尾部', order: 4, enabled: true });
    const result = await compose([
      { position: '4', depth: 0, role: 1, content: '末尾{{user}}', constant: true },
      { position: 4, depth: 1, role: 0, content: '系统二', order: 20, constant: true },
      { position: 'at_depth', depth: 1, role: 'system', content: '系统一', order: 10, constant: true },
      { position: 4, depth: 99, role: 2, content: '开头', constant: true },
      { position: 4, depth: 2, role: 'assistant', content: '中间', constant: true },
    ], input);
    expect(result.apiMessages.slice(1)).toEqual([
      { role: 'assistant', content: '开头' }, { role: 'user', content: '之前' }, { role: 'assistant', content: '中间' },
      { role: 'assistant', content: '收到' }, { role: 'system', content: '系统一' }, { role: 'system', content: '系统二' },
      { role: 'user', content: '出发' }, { role: 'user', content: '末尾甲' }, { role: 'user', content: '[尾部 - depth:0]\n预设' },
    ]);
    expect(result.systemPrompt).not.toContain('末尾甲');
  });
  test('按宏展开后的实际长度取舍，超额候选不得写入变量或递归触发，比例取可用上下文较小值', async () => {
    const input = base();
    input.userText = '长'.repeat(150);
    input.preset.max_context = 1000;
    const result = await compose([
      { content: '{{setvar::leak::错误}}密文哨兵Q86{{lastUserMessage}}', constant: true, order: 100 },
      { content: '有效{{getvar::leak}}', constant: true },
      { content: '不应出现', key: ['密文哨兵Q86'] },
    ], input, [], { contextPercent: 10 });
    expect(result.assembleResult.worldBookRecord).toMatchObject({ limit: 100, used: 3, skipped: [{ uid: '1', reason: 'budget' }] });
    expect(result.systemPrompt).toContain('有效');
    expect(result.systemPrompt).not.toMatch(/密文哨兵Q86|有效错误|不应出现/);
  });
  test('只抑制实际快照中在场的同名人物书，离场、同姓、被裁掉和普通条目保留', async () => {
    const input = base();
    input.varSnapshot = '### 【在场人物】\n[NPC] 张三 | 职业:商人\n### 【离场人物】\n[NPC] 李四 | 离场';
    const entries = ['张三', '李四', '张三丰'].map(name => ({ key: [name, '人物书专用'], constant: true, content: '人物书' + name }));
    const result = await compose([...entries, { key: ['张三'], constant: true, content: '普通词条' }], input);
    expect(result.assembleResult.worldBookRecord?.skipped).toEqual([{ uid: '1', reason: 'npc' }]);
    expect(result.systemPrompt).toContain('普通词条');
    input.varSnapshot = '太长'.repeat(2300) + '\n' + input.varSnapshot;
    expect((await compose(entries, input)).systemPrompt).toContain('人物书张三');
    input.preset.prompts = [];
    expect((await compose(entries, input)).assembleResult.worldBookRecord?.hits).toHaveLength(3);
  });
  test('本轮输入只计一次，不扫描空占位与隐藏思考；读档后按既有记录继续，回滚后不沿用未来计时', async () => {
    const input = base();
    const entries = [{ key: ['上文'], content: '承接', sticky: 2, cooldown: 1, scanDepth: 2 },
      { key: ['隐藏', '占位'], content: '误触发' }];
    const history = [message('assistant', 1, '<thinking>隐藏</thinking><contenttext>上文</contenttext>'),
      message('user', 2, '出发'), message('assistant', 2, '占位')];
    const now = await compose(entries, input, history);
    expect(now.assembleResult.worldBookRecord?.hits).toEqual([{ uid: '1', reason: 'keyword', tokens: 3 }]);
    const saved = { ...message('assistant', 2, '其他内容'), worldBook: structuredClone(now.assembleResult.worldBookRecord) };
    const after = await compose(entries, { ...input, round: 3 }, [saved, message('assistant', 2, '[已停止生成]')]);
    expect(after.assembleResult.worldBookRecord?.hits[0].reason).toBe('sticky');
    expect((await compose(entries, input, [])).assembleResult.worldBookRecord?.hits).toEqual([]);
  });
});
