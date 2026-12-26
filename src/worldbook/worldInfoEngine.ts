// ═══════════════════════════════════════════════════════════════
//  世界书扫描引擎
//  对齐 SillyTavern (public/scripts/world-info.js) 的核心行为
// ═══════════════════════════════════════════════════════════════

import type { WorldBookRole } from '../data/worlds-schema';
import { parseKeywordInput } from '../utils/formatNormalize';
import { world_info_position } from './positions';
import { estimateWorldBookTokens, WorldBookBudgetTracker, type WorldBookBudget } from './budget';
export { world_info_position } from './positions';

/** 选择逻辑枚举 */
export const world_info_logic = {
  AND_ANY: 0,   // 次级关键词命中任意一个
  NOT_ALL: 1,   // 次级关键词不能全部命中
  NOT_ANY: 2,   // 次级关键词不能命中任意一个
  AND_ALL: 3,   // 次级关键词必须全部命中
} as const;

export const WI_DEFAULT_SCAN_DEPTH = 4;
export const WI_MAX_RECURSION_STEPS = 10;
export const WI_MAX_SCAN_DEPTH = 100;

// ─── 工具函数 ─────────────────────────────────────────

function toFiniteNumber(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function getSendPositionRank(entry: WorldInfoEntry): number {
  const position = toFiniteNumber(entry?.position ?? entry?.insertion_position, world_info_position.before);
  return [0, 1, 4, 5, 6, 2, 3][position] ?? 1;
}

/**
 * 按发送顺序排序世界书条目。
 * Before Char 先发，非 depth 的 After 次之，At Depth 插入聊天历史内。
 */
export function compareWorldInfoEntriesBySendOrder(a: WorldInfoEntry, b: WorldInfoEntry): number {
  const rankA = getSendPositionRank(a);
  const rankB = getSendPositionRank(b);
  const rankDiff = rankA - rankB;
  if (rankDiff !== 0) return rankDiff;

  if (rankA === 6) {
    const depthDiff = toFiniteNumber(b?.depth, 4) - toFiniteNumber(a?.depth, 4);
    if (depthDiff !== 0) return depthDiff;
  }

  const orderDiff = toFiniteNumber(a?.order, 100) - toFiniteNumber(b?.order, 100);
  if (orderDiff !== 0) return orderDiff;

  const nameA = String(a?.comment || a?.name || a?.uid || a?.id || '');
  const nameB = String(b?.comment || b?.name || b?.uid || b?.id || '');
  return nameA.localeCompare(nameB, 'zh-Hans');
}

function escapeRegex(s: string): string {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ─── 世界书条目类型 ─────────────────────────────────────

/** 世界书条目（兼容 SillyTavern 字段） */
export interface WorldInfoEntry {
  id?: number;
  uid?: string;
  bookId?: string;
  role?: WorldBookRole;
  sticky?: number;
  cooldown?: number;
  delay?: number;
  ignoreBudget?: boolean;
  vectorized?: boolean;
  name?: string;
  comment?: string;
  content: string;

  // 启用/禁用
  enabled?: boolean;
  disable?: boolean;
  constant?: boolean;
  selective?: boolean;

  // 关键词（多别名兼容）
  key?: string[];
  keys?: string[];
  keywords?: string[];
  keysStr?: string;
  keysecondary?: string[];
  secondary_keys?: string[];
  secondaryKeys?: string[];
  secondaryKeysStr?: string;
  exclude_key?: string[];
  excludeKeys?: string[];
  exclude_keys?: string[];
  excludeKeysStr?: string;

  // 选择逻辑
  selectiveLogic?: number;

  // 匹配选项
  scanDepth?: number;
  caseSensitive?: boolean;
  matchWholeWords?: boolean;

  // 概率
  probability?: number;
  useProbability?: boolean;

  // 递归控制
  excludeRecursion?: boolean;
  preventRecursion?: boolean;
  delayUntilRecursion?: boolean | number;

  // 分组互斥
  group?: string;
  useGroupScoring?: boolean;
  groupWeight?: number;

  // 插入位置
  position?: number;
  insertion_position?: number;
  order?: number;
  depth?: number;
  insertionOrder?: number;
}

/** 聊天消息（扫描用） */
interface ScanMessage {
  role?: string;
  content?: string;
}

/** 世界书包 */
interface WorldInfoPack {
  entries: WorldInfoEntry[];
  settings?: Record<string, unknown>;
}

export interface WorldInfoSettings extends WorldBookBudget {
  scanDepth?: number;
  maxRecursion?: number;
  minActivations?: number;
  maxScanDepth?: number;
}

export type ActivationReason = 'constant' | 'keyword' | 'sticky' | 'recursive' | 'vector';
export type SkipReason = 'budget' | 'group' | 'probability' | 'npc' | 'cooldown' | 'delay';
export interface WorldBookTurnRecord {
  turn: number;
  limit: number;
  used: number;
  exempt: number;
  hits: Array<{ uid: string; reason: ActivationReason; tokens: number }>;
  skipped: Array<{ uid: string; reason: SkipReason }>;
  /** 只保留还在生效的首次命中轮次。随正文进入存档，回滚时一起撤销。 */
  timers: Array<[string, number]>;
  warning?: string;
}

export interface WorldInfoScanOptions extends WorldInfoSettings {
  surroundingNpcNames?: string[];
  contextSize?: number;
  bookBudgets?: ReadonlyMap<string, WorldBookBudget>;
  previousTurn?: WorldBookTurnRecord;
  /** 仅旧存档在没有 previousTurn 时使用。 */
  turn?: number;
  vectorMatches?: ReadonlySet<string>;
  resolveContent?: (text: string) => string;
  random?: () => number;
  /** NPC 世界书去重回调（可选注入，避免硬依赖 npcWorldbook） */
  suppressCharacterEntry?: (entry: WorldInfoEntry, surroundingNpcNames: string[]) => boolean;
}

// ─── 关键词读取 ─────────────────────────────────────────

const KEY_ALIASES: Record<string, string[]> = {
  key: ['key', 'keys', 'keywords', 'keysStr'],
  keysecondary: ['keysecondary', 'secondary_keys', 'secondaryKeys', 'secondaryKeysStr'],
  exclude_key: ['exclude_key', 'excludeKeys', 'exclude_keys', 'excludeKeysStr'],
};

/** 把 entry 上的关键词字段（兼容多别名）规整成数组。 */
export function readEntryKeyList(entry: WorldInfoEntry, primaryKey = 'key'): string[] {
  if (!entry) return [];
  const aliases = KEY_ALIASES[primaryKey] || [primaryKey];
  for (const name of aliases) {
    const value = (entry as unknown as Record<string, unknown>)[name];
    if (!value) continue;
    const arr = parseKeywordInput(value);
    if (arr.length > 0) return arr;
  }
  return [];
}

// ─── 关键词匹配 ─────────────────────────────────────────

/**
 * 单条关键词匹配。
 *  - 正则：/pattern/flags
 *  - 全词匹配（matchWholeWords）：ASCII 词字符两侧才算"词内"，对中文兼容
 *  - 大小写敏感（caseSensitive）：默认 false
 */
export function matchWorldInfoKey(text: string, key: string, entry: WorldInfoEntry, lowerText?: string): boolean {
  if (!key) return false;
  const rawKey = String(key);

  // 正则关键词
  const regexMatch = rawKey.match(/^\/(.+)\/([a-z]*)$/i);
  if (regexMatch) {
    try {
      const regex = new RegExp(regexMatch[1], regexMatch[2]);
      return regex.test(text || '');
    } catch {
      console.warn('[WorldInfo] 无法解析正则关键词:', rawKey);
      return false;
    }
  }

  let haystack = text || '';
  let needle = rawKey.trim();
  if (!needle) return false;

  if (!entry?.caseSensitive) {
    haystack = lowerText ?? haystack.toLowerCase();
    needle = needle.toLowerCase();
  }

  if (entry?.matchWholeWords) {
    try {
      const escaped = escapeRegex(needle);
      const regex = new RegExp(
        `(?:^|[^A-Za-z0-9_])${escaped}(?:$|[^A-Za-z0-9_])`,
        entry?.caseSensitive ? '' : 'i'
      );
      return regex.test(text || '');
    } catch {
      return haystack.includes(needle);
    }
  }

  return haystack.includes(needle);
}

// ─── 扫描器 ─────────────────────────────────────────

function count(value: unknown, fallback = 0): number {
  return Math.max(0, Math.trunc(toFiniteNumber(value ?? fallback, fallback)));
}

function matchesSecondary(entry: WorldInfoEntry, keys: string[], matches: (key: string) => boolean): boolean {
  if (entry.selective === false || !keys.length) return true;
  switch (entry.selectiveLogic) {
    case world_info_logic.NOT_ALL: return !keys.every(matches);
    case world_info_logic.NOT_ANY: return !keys.some(matches);
    case world_info_logic.AND_ALL: return keys.every(matches);
    default: return keys.some(matches);
  }
}

interface Candidate {
  entry: WorldInfoEntry;
  primary: string[];
  secondary: string[];
  excluded: string[];
  uid: string;
  group: string;
  sticky: boolean;
  level: number;
  depth?: number;
}

function priority(a: Candidate, b: Candidate): number {
  return Number(b.sticky) - Number(a.sticky)
    || Number(!!b.entry.constant) - Number(!!a.entry.constant)
    || toFiniteNumber(b.entry.order, 100) - toFiniteNumber(a.entry.order, 100);
}

/** 组内默认按优先级选取，启用权重的组只抽一次。已粘滞的成员优先。 */
function groupWinners(matches: Candidate[], random: () => number): Candidate[] {
  const groups = new Map<string, Candidate[]>();
  const winners: Candidate[] = [];
  for (const item of matches.sort(priority)) {
    if (!item.group) winners.push(item);
    else if (groups.has(item.group)) groups.get(item.group)!.push(item);
    else groups.set(item.group, [item]);
  }
  for (const members of groups.values()) {
    let winner = members[0];
    if (!winner.sticky && members.length > 1 && members.some(m => m.entry.useGroupScoring)) {
      const weights = members.map(m => Math.max(0, toFiniteNumber(m.entry.groupWeight, 100)));
      let ticket = random() * weights.reduce((a, b) => a + b, 0);
      for (let i = 0; i < members.length; i++) {
        ticket -= weights[i];
        if (ticket < 0) { winner = members[i]; break; }
      }
    }
    winners.push(winner);
  }
  return winners.sort(priority);
}

export interface WorldInfoScanResult {
  entries: WorldInfoEntry[];
  record: WorldBookTurnRecord;
}

/** 历史按时间正序传入，不含本轮用户输入。扫描不改变上轮记录，提交由正文成功路径负责。 */
export function scanWorldInfoDetailed(
  chatHistory: ScanMessage[],
  worldInfoPack: WorldInfoPack,
  globalScanData = '',
  options: WorldInfoScanOptions = {},
): WorldInfoScanResult {
  const settings = { ...worldInfoPack?.settings, ...options };
  const budget = new WorldBookBudgetTracker(settings, options.contextSize, options.bookBudgets);
  const turn = options.previousTurn ? options.previousTurn.turn + 1 : Math.max(1, count(options.turn, 1));
  const previous = new Map(options.previousTurn?.timers);
  const timers = new Map<string, number>();
  const hits: WorldBookTurnRecord['hits'] = [];
  const skipped: WorldBookTurnRecord['skipped'] = [];
  const activated: WorldInfoEntry[] = [];
  const done = new Set<string>();
  const takenGroups = new Set<string>();
  const random = options.random ?? Math.random;
  const skip = (uid: string, reason: SkipReason) => {
    done.add(uid);
    skipped.push({ uid, reason });
  };

  const candidates: Candidate[] = [];
  const levels = new Set<number>();
  const entries = worldInfoPack?.entries ?? [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry || entry.disable || entry.enabled === false) continue;
    const uid = String(entry.uid ?? entry.id ?? `__idx_${i}`);
    const start = previous.get(uid);
    const age = start === undefined ? Infinity : turn - start;
    const duration = Math.max(1, count(entry.sticky));
    const sticky = age < duration;
    if (start !== undefined && age < duration + count(entry.cooldown)) {
      timers.set(uid, start);
      if (!sticky) { skip(uid, 'cooldown'); continue; }
    }
    if (turn <= count(entry.delay)) { skip(uid, 'delay'); continue; }
    if (options.suppressCharacterEntry?.(entry, options.surroundingNpcNames ?? [])) { skip(uid, 'npc'); continue; }
    const level = sticky ? 0 : count(entry.delayUntilRecursion);
    if (level) levels.add(level);
    candidates.push({ entry, uid, group: entry.group?.trim() ?? '', sticky, level,
      primary: readEntryKeyList(entry), secondary: readEntryKeyList(entry, 'keysecondary'),
      excluded: readEntryKeyList(entry, 'exclude_key'),
      depth: entry.scanDepth == null ? undefined : count(entry.scanDepth) });
  }

  const history = chatHistory.map(m => m?.content ?? '').filter(Boolean).reverse();
  if (globalScanData) history.unshift(globalScanData);
  const recursive: string[] = [];
  let depth = count(settings.scanDepth, WI_DEFAULT_SCAN_DEPTH);
  const maxDepth = Math.min(history.length, count(settings.maxScanDepth, WI_MAX_SCAN_DEPTH));
  const min = count(settings.minActivations);
  const maxPasses = Math.max(1, count(settings.maxRecursion, WI_MAX_RECURSION_STEPS));
  const delayedLevels = [...levels].sort((a, b) => a - b);
  let levelIndex = 0;
  let passes = 0;

  // 每次扫描按深度复用文本，避免每个条目各自拼一次长历史和递归正文。
  function sweep(mode: 'initial' | 'recursive' | 'expand'): boolean {
    const texts = new Map<number, { raw: string; lower: string }>();
    const matches: Candidate[] = [];
    const isRecursive = mode === 'recursive';
    const bufferSize = recursive.length;
    for (const item of candidates) {
      const { entry, uid, group, sticky, level } = item;
      if (done.has(uid) || (group && takenGroups.has(group))) continue;
      if (isRecursive && entry.excludeRecursion) continue;
      if (level && (!isRecursive || level > delayedLevels[levelIndex])) continue;
      if (mode === 'expand' && item.depth != null) continue;
      const size = item.depth ?? depth;
      if (!texts.has(size)) {
        const parts = history.slice(0, size);
        if (isRecursive) parts.push(...recursive);
        const raw = parts.join('\n');
        texts.set(size, { raw, lower: raw.toLowerCase() });
      }
      const text = texts.get(size)!;
      const matchesKey = (key: string) => matchWorldInfoKey(text.raw, key, entry, text.lower);
      if (item.excluded.some(matchesKey)) continue;
      const vector = entry.vectorized && options.vectorMatches?.has(uid);
      if (!sticky && !entry.constant) {
        if (!vector && !item.primary.some(matchesKey)) continue;
        if (!matchesSecondary(entry, item.secondary, matchesKey)) continue;
      }
      // 同一轮只投一次概率，不能被递归或扩窗反复重抽。显式关闭优先于历史概率值。
      const prob = toFiniteNumber(entry.probability ?? 100, 100);
      if (!sticky && entry.useProbability !== false && prob < 100 && (prob <= 0 || random() * 100 >= prob)) {
        skip(uid, 'probability');
        continue;
      }
      matches.push(item);
    }

    for (const { entry, uid, group, sticky } of groupWinners(matches, random)) {
      if (done.has(uid)) continue;
      const content = options.resolveContent?.(entry.content) ?? entry.content;
      done.add(uid);
      if (!content.trim()) continue;
      const tokens = estimateWorldBookTokens(content, entry.position === world_info_position.atDepth);
      if (!budget.admit(entry.bookId ?? 'world', tokens, entry.ignoreBudget === true)) {
        skip(uid, 'budget');
        continue;
      }
      if (group) takenGroups.add(group);
      const reason = sticky ? 'sticky' : entry.constant ? 'constant'
        : entry.vectorized && options.vectorMatches?.has(uid) ? 'vector' : isRecursive ? 'recursive' : 'keyword';
      hits.push({ uid, reason, tokens });
      activated.push(content === entry.content ? entry : { ...entry, content });
      if (!sticky && (count(entry.sticky) > 1 || count(entry.cooldown))) timers.set(uid, turn);
      if (!entry.preventRecursion) recursive.push(content);
    }
    for (const { uid } of matches) if (!done.has(uid)) skip(uid, 'group');
    return recursive.length > bufferSize;
  }

  let hasSeeds = sweep('initial');
  while (true) {
    // 一条阻止下游递归的条目只收回自己的正文，不影响同轮其他链。
    while (hasSeeds && ++passes < maxPasses) {
      hasSeeds = sweep('recursive');
      if (!hasSeeds && levelIndex + 1 < delayedLevels.length) {
        levelIndex++;
        hasSeeds = true;
      }
    }
    if (activated.length >= min || depth >= maxDepth) break;
    depth++;
    hasSeeds = sweep('expand');
  }

  return {
    entries: activated.sort(compareWorldInfoEntriesBySendOrder),
    record: { turn, limit: budget.limit, used: budget.used, exempt: budget.exempt, hits, skipped, timers: [...timers] },
  };
}

export function scanWorldInfo(
  chatHistory: ScanMessage[],
  worldInfoPack: WorldInfoPack,
  globalScanData = '',
  options: WorldInfoScanOptions = {},
): WorldInfoEntry[] {
  return scanWorldInfoDetailed(chatHistory, worldInfoPack, globalScanData, options).entries;
}
