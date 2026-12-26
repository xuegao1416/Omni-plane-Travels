import { describe, expect, test } from 'bun:test';
import { WORLDS, withBuiltinUpdates } from '../data/worldLoader';
import { createDefaultMemorySystemConfig } from '../memory/memoryConfig';
import { parseWorldBookImport } from '../utils/worldBookImport';
import { DEFAULT_WORLD_BOOK_BUDGET, estimateWorldBookTokens } from './budget';
import { convertWorldBookDefsToEntries, createWorldBookManager } from './index';
import { isBookActive, libraryScanOptions, type AttachedBook, type WorldBookLibrary } from './library';
import { matchWorldBookVectors } from './vectorTrigger';
import { scanWorldInfoDetailed, type WorldInfoEntry, type WorldInfoScanOptions } from './worldInfoEngine';

function scan(entries: WorldInfoEntry[], options?: WorldInfoScanOptions, text = '开始', history: string[] = []) {
  return scanWorldInfoDetailed(history.map(content => ({ content })), { entries }, text, options);
}
const hit = (uid: string, extra?: Partial<WorldInfoEntry>): WorldInfoEntry =>
  ({ uid, key: ['开始'], content: '甲乙丙', ...extra });
const ids = (result: ReturnType<typeof scan>) => result.entries.map(e => e.uid);

describe('世界书预算与优先级', () => {
  test('常驻优先、同批按高 order 取舍、整条跳过、实际发送按低 order 在前', () => {
    const result = scan([
      hit('low', { order: 2 }), hit('high', { order: 20 }), hit('constant', { constant: true, order: 1 }),
      hit('huge', { order: 40, content: '甲'.repeat(100) }), hit('free', { order: 30, ignoreBudget: true }),
    ], { tokenBudget: 8 });
    expect(ids(result)).toEqual(['constant', 'high', 'free']);
    expect(result.record).toMatchObject({ limit: 8, used: 8, exempt: 4 });
    expect(result.record.skipped).toEqual([{ uid: 'huge', reason: 'budget' }, { uid: 'low', reason: 'budget' }]);
  });
  test('深度条目与角色区共用预算。没有额度时仅保留显式豁免', () => {
    const entries = [hit('depth', { order: 10, position: 4 }), hit('normal', { order: 1 }), hit('free', { ignoreBudget: true })];
    expect(ids(scan(entries, { tokenBudget: 7 }))).toEqual(['free', 'depth']);
    expect(ids(scan(entries, { tokenBudget: 0 }))).toEqual(['free']);
    expect(estimateWorldBookTokens('abcd')).toBe(2);
    expect(estimateWorldBookTokens('测试', true)).toBe(6);
  });
  test('上下文占比和固定上限取小，未配置上下文时安全回退', () => {
    expect(scan([], { tokenBudget: 30, contextPercent: 2, contextSize: 1099 }).record.limit).toBe(21);
    expect(scan([], { tokenBudget: 30, contextPercent: 2, contextSize: 9999 }).record.limit).toBe(30);
    expect(scan([], { contextPercent: 10 }).record.limit).toBe(DEFAULT_WORLD_BOOK_BUDGET);
  });
  test('超预算条目不会成为递归来源，也不会开始粘滞或冷却', () => {
    const result = scan([hit('oversize', { content: '线索'.repeat(20), sticky: 8, cooldown: 2 }), hit('child', { key: ['线索'] })],
      { tokenBudget: 5 });
    expect(result.entries).toHaveLength(0);
    expect(result.record.timers).toEqual([]);
  });
  test('全部内置世界空输入仅常驻，战锤全词同时触发仍受限', () => {
    for (const world of WORLDS) {
      const defs = world.worldBookEntries ?? [];
      const manager = createWorldBookManager(convertWorldBookDefsToEntries(defs));
      const empty = manager.scanAndBuildInjection([], '');
      expect(empty.activatedEntries.length).toBe(defs.filter(e => e.constant && !e.disable).length);
      if (world.id !== 'warhammer_40k') continue;
      expect(empty.activatedEntries).toHaveLength(4);
      const burst = manager.scanAndBuildInjection([], defs.flatMap(e => e.key).join(' '));
      expect(burst.record.used).toBeLessThanOrEqual(DEFAULT_WORLD_BOOK_BUDGET);
      expect(burst.record.skipped.some(e => e.reason === 'budget')).toBe(true);
      expect(burst.activatedEntries.filter(e => e.constant)).toHaveLength(4);
    }
  });
  test('旧内置副本只给未改动的原条目补防递归，显式 false 与导入条目不变', () => {
    const world = WORLDS.find(w => w.id === 'warhammer_40k')!;
    const [a, b, c] = world.worldBookEntries!;
    const copy = { ...world, worldBookEntries: [{ ...a, preventRecursion: undefined },
      { ...b, preventRecursion: false }, { ...c, preventRecursion: undefined, content: '自编正文' }] };
    expect(withBuiltinUpdates(copy).worldBookEntries.map(e => e.preventRecursion)).toEqual([true, false, undefined]);
  });
});

describe('递归、概率与时间', () => {
  test('文本关键词导入和重新编辑保留正则内部的逗号与竖线', () => {
    const parsed = parseWorldBookImport([{ key: '甲, /(?:ab|cd){1,3}/i，乙|丙', content: '命中' }]);
    expect(parsed.entries[0].key).toEqual(['甲', '/(?:ab|cd){1,3}/i', '乙', '丙']);
    const manager = createWorldBookManager(convertWorldBookDefsToEntries(parsed.entries));
    expect(manager.scanAndBuildInjection([], 'CDab').afterChar).toBe('命中');
    expect(manager.scanAndBuildInjection([], '3').afterChar).toBe('');
  });
  test('阻断只作用于本条，排除递归不影响向下触发，仅递归条目不参加首轮', () => {
    const entries = [
      hit('left', { content: '仅左', preventRecursion: true }),
      hit('right', { content: '仅右', excludeRecursion: true }),
      hit('blocked', { key: ['仅左'] }),
      hit('excluded', { key: ['仅右'], excludeRecursion: true }),
      hit('ok', { key: ['仅右'], delayUntilRecursion: true, content: '更深' }),
      hit('deep', { key: ['更深'], delayUntilRecursion: 2 }),
    ];
    expect(ids(scan(entries)).sort()).toEqual(['deep', 'left', 'ok', 'right']);
    expect(ids(scan(entries, { maxRecursion: 1 })).sort()).toEqual(['left', 'right']);
    expect(ids(scan([hit('late', { delayUntilRecursion: true })]))).toEqual([]);
  });
  test('递归环每条只进一次，同组落选者不能通过下一次扫描复活', () => {
    const entries = [hit('a', { group: 'g', order: 10, content: '第二' }), hit('b', { group: 'g', order: 1 }),
      hit('c', { key: ['第二'], content: '开始' }), hit('d', { key: ['第二'], group: 'g' })];
    expect(ids(scan(entries)).sort()).toEqual(['a', 'c']);
  });
  test('0% 即便随机数为 0 也不触发。显式关闭优先，旧概率值有效，递归不重抽', () => {
    let rolls = 0;
    const entries = [hit('source'), hit('zero', { useProbability: true, probability: 0 }),
      hit('off', { useProbability: false, probability: 0 }), hit('legacy', { probability: 30 })];
    const result = scan(entries, { random: () => ++rolls === 1 ? 0.8 : 0 });
    expect(ids(result).sort()).toEqual(['off', 'source']);
    expect(rolls).toBe(1);
    expect(ids(scan([entries[1]], { random: () => 0 }))).toEqual([]);
  });
  test('开局延迟、粘滞和冷却按已提交的回合计数。回滚和重复评估不延长计时', () => {
    const entries = [hit('timed', { delay: 1, sticky: 3, cooldown: 2, probability: 50 })];
    const first = scan(entries);
    expect(first.record.skipped[0].reason).toBe('delay');
    const start = scan(entries, { previousTurn: first.record, random: () => 0 });
    const stored = structuredClone(start.record);
    const next = scan(entries, { previousTurn: stored, random: () => 1 }, '');
    expect(scan(entries, { previousTurn: stored }, '').record).toEqual(next.record);
    const last = scan(entries, { previousTurn: next.record }, '');
    expect([start, next, last].map(r => r.record.hits[0].reason)).toEqual(['keyword', 'sticky', 'sticky']);
    const cooling = scan(entries, { previousTurn: last.record });
    const still = scan(entries, { previousTurn: cooling.record });
    expect([cooling, still].every(r => r.record.skipped[0].reason === 'cooldown')).toBe(true);
    expect(ids(scan(entries, { previousTurn: still.record, random: () => 0 }))).toEqual(['timed']);
    expect(stored).toEqual(start.record);
  });
  test('回查只增加全局深度，零深度不扫完整历史，最少激活不突破最大深度', () => {
    const entries = [hit('fixed', { scanDepth: 1 }), hit('zero', { scanDepth: 0 }), hit('normal')];
    const history = ['开始', '最近'];
    expect(ids(scan(entries, { scanDepth: 1, minActivations: 1, maxScanDepth: 2 }, '现在', history))).toEqual([]);
    expect(ids(scan(entries, { scanDepth: 1, minActivations: 1, maxScanDepth: 3 }, '现在', history))).toEqual(['normal']);
  });
  test('仅回查新历史时不混入递归正文，新命中仍可触发后续链', () => {
    const entries = [hit('root', { content: '密钥' }), hit('old', { key: ['旧事'], content: '找到' }),
      hit('child', { key: ['找到'] }), hit('no', { key: ['密钥'], keysecondary: ['旧事'], excludeRecursion: true })];
    expect(ids(scan(entries, { minActivations: 2, scanDepth: 1 }, '开始', ['旧事'])).sort()).toEqual(['child', 'old', 'root']);
  });
});

describe('附加书与向量召回', () => {
  const target = { worldId: 'w', saveId: 's', character: '甲' };
  const defs = parseWorldBookImport([{ uid: 0, key: ['开始'], content: '甲乙丙', vectorized: true }]).entries;
  const book: AttachedBook = { id: 'other', name: '附加', scope: 'save', target, entries: defs };
  test('分批添加同编号的条目后各自命中，单独停用第一条不会重置第二条的粘滞', () => {
    const manager = createWorldBookManager([]);
    manager.addEntries(convertWorldBookDefsToEntries(defs));
    manager.addEntries(convertWorldBookDefsToEntries([{ ...defs[0], content: '第二条', sticky: 2 }]));
    const first = manager.scanAndBuildInjection([], '开始');
    expect(first.activatedEntries.map(e => e.content)).toEqual(['甲乙丙', '第二条']);
    expect(new Set(first.record.hits.map(h => h.uid)).size).toBe(2);
    manager.disableEntry(manager.entries[0].id);
    const next = manager.scanAndBuildInjection([], '', { previousTurn: first.record });
    expect(next.afterChar).toBe('第二条');
    expect(next.record.hits[0].reason).toBe('sticky');
  });
  test('按世界、角色、存档隔离，不向主书写入。各书 uid 相同也能独立计费', () => {
    const library: WorldBookLibrary = { settings: { tokenBudget: 10 }, books: [book], worldBudgets: {} };
    const manager = createWorldBookManager(convertWorldBookDefsToEntries(defs));
    const run = () => manager.scanAndBuildInjection([], '开始', libraryScanOptions(library, target)).record;
    expect(run().hits.map(h => h.uid)).toEqual(['0', 'other:0']);
    expect(manager.entries.length).toBe(1);
    library.worldBudgets.w = { tokenBudget: 2 };
    expect(run().hits.map(h => h.uid)).toEqual(['other:0']);
    library.books = [{ ...book, budget: { tokenBudget: 1 } }];
    expect(run().hits).toHaveLength(0);
    expect(isBookActive(book, { ...target, saveId: 'other' })).toBe(false);
    expect(isBookActive({ ...book, scope: 'character' }, { ...target, character: '乙' })).toBe(false);
    expect(isBookActive({ ...book, scope: 'world' }, { worldId: 'other' })).toBe(false);
    expect(isBookActive({ ...book, scope: 'global' }, { worldId: 'other' })).toBe(true);
  });
  test('仅已启用的向量条目参与，语义命中仍受次级词、概率和预算限制', async () => {
    const entries = convertWorldBookDefsToEntries([...defs, { ...defs[0], uid: 2, content: '其他' }]);
    const memory = createDefaultMemorySystemConfig();
    const client = { embed: async (texts: string[]) => texts.map(text => text.includes('其他') ? [0, 1] : [1, 0]) };
    const vector = await matchWorldBookVectors(entries, '近义问法', { vectorEnabled: true }, memory, undefined, client);
    expect([...vector.matches!]).toEqual(['0']);
    const manager = createWorldBookManager(entries);
    const options = { vectorMatches: vector.matches };
    expect(manager.scanAndBuildInjection([], '近义问法', options).record.hits[0].reason).toBe('vector');
    expect(manager.scanAndBuildInjection([], '近义问法', { ...options, tokenBudget: 0 }).record.hits).toHaveLength(0);
    entries[0].secondaryKeys = ['附加条件'];
    expect(manager.scanAndBuildInjection([], '近义问法', options).record.hits).toHaveLength(0);
    entries[0].probability = 0;
    expect(manager.scanAndBuildInjection([], '附加条件', options).record.hits).toHaveLength(0);
    expect(await matchWorldBookVectors(entries, '近义问法', {}, memory, undefined, client)).toEqual({});
  });
});
