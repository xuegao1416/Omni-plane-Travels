// ═══════════════════════════════════════════════════════════════
//  世界书导入兼容层
//  统一解析各种来源的世界书 JSON：
//  - 本应用导出格式：{ worldBookEntries: [...] }（数组）
//  - 站内通用 / SillyTavern 世界书：{ entries: { "0": {...}, "1": {...} } }（对象）
//  - 顶层键大小写不敏感（entries / ENTRIES / Entries / worldBookEntries 均可）
//  - 角色卡内嵌：{ data: { character_book: { entries } } } / { character_book: { entries } }
//  - 裸数组：[...]
// ═══════════════════════════════════════════════════════════════

import type { WorldBookEntryDef, WorldBookEntryType } from '../data/worlds-schema';
import type { WorldBookBudget } from '../worldbook/budget';
import { normalizeEntryPosition, normalizeEntryRole } from '../worldbook/positions';
import { parseKeywordInput } from './formatNormalize';

// ─── 工具函数 ─────────────────────────────────────────

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** 键名归一化：去空白/下划线/连字符 + 转小写，用于大小写不敏感匹配 */
function normalizeKeyName(name: string): string {
  return String(name || '').replace(/[\s_-]/g, '').toLowerCase();
}

/** 顶层条目容器键（归一化后） */
const TOP_LEVEL_ENTRY_KEYS = new Set(['worldbookentries', 'entries', 'items']);

function firstText(...values: unknown[]): string {
  for (const value of values) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
      continue;
    }
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  }
  return '';
}

function toFiniteNumber(value: unknown): number | undefined {
  if (value == null || value === '' || typeof value === 'boolean') return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

// ─── 单条目归一化 ─────────────────────────────────────────

function normalizeWorldBookEntry(
  item: unknown,
  index: number,
  nextUid: () => number,
): WorldBookEntryDef | null {
  // 纯字符串条目：无关键词、无触发途径 → 按常驻处理（保持旧行为：始终可见）
  if (typeof item === 'string') {
    const content = item.trim();
    if (!content) return null;
    return {
      uid: nextUid(),
      key: [],
      comment: `条目 ${index + 1}`,
      content,
      constant: true,
      order: index + 1,
      position: 'after_char',
    };
  }
  if (!isPlainObject(item)) return null;

  const content = firstText(item.content, item.text, item.body, item.description, item.desc, item.内容);
  if (!content) return null;

  const uidValue = toFiniteNumber(item.uid ?? item.id ?? item.entryId);
  const key = parseKeywordInput(item.key ?? item.keys ?? item.keywords ?? item.keyStr ?? item.keysStr ?? item.关键词);
  const keysecondary = parseKeywordInput(
    item.keysecondary ?? item.secondary_keys ?? item.secondaryKeys ?? item.secondaryKeysStr ?? item.secondarykeys,
  );
  const exclude_key = parseKeywordInput(
    item.exclude_key ?? item.excludeKeys ?? item.exclude_keys ?? item.excludeKeysStr ?? item.excludekeys,
  );
  const rawComment = firstText(item.comment, item.name, item.title, item.memo, item.条目名);
  // 角色卡 v2/v3：真实 ST position/depth 藏在 extensions 里（顶层 position 只有 spec 的 before/after 字符串）
  const ext = isPlainObject(item.extensions) ? item.extensions : {};
  const field = (key: string) => {
    const snake = key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase());
    return item[key] ?? item[snake] ?? ext[key] ?? ext[snake];
  };
  const rawPosition = ext.position ?? ext.insertion_position ?? item.position ?? field('insertionPosition');
  const position = normalizeEntryPosition(rawPosition);
  const entry: WorldBookEntryDef = {
    uid: uidValue !== undefined ? uidValue : nextUid(),
    key,
    comment: rawComment && rawComment !== '空条目' ? rawComment : `条目 ${index + 1}`,
    content,
    constant: item.constant === true,
    selectiveLogic: toFiniteNumber(field('selectiveLogic')),
    order: toFiniteNumber(item.order ?? item.insertionOrder ?? item.insertion_order) ?? index + 1,
    position,
    disable: item.disable === true || item.enabled === false,
  };

  // 可选字段：仅在存在时写入
  if (keysecondary.length > 0) entry.keysecondary = keysecondary;
  if (exclude_key.length > 0) entry.exclude_key = exclude_key;

  const role = normalizeEntryRole(field('role'));
  if (role) entry.role = role;
  else if (position === 'at_depth' && Number(rawPosition) === 4) entry.role = 'system';

  // false、0 与缺省含义不同，尤其是概率开关、插入深度和 null 的扫描深度。
  for (const key of ['selective', 'useProbability', 'caseSensitive', 'matchWholeWords', 'excludeRecursion',
    'preventRecursion', 'ignoreBudget', 'useGroupScoring', 'vectorized'] as const) {
    const value = field(key);
    if (typeof value === 'boolean') entry[key] = value;
  }
  for (const key of ['depth', 'scanDepth', 'sticky', 'cooldown', 'delay', 'groupWeight', 'probability'] as const) {
    const value = toFiniteNumber(field(key));
    if (value !== undefined) entry[key] = Math.max(0, key === 'probability' ? Math.min(100, value) : Math.trunc(value));
  }
  const recursion = field('delayUntilRecursion');
  if (typeof recursion === 'boolean') entry.delayUntilRecursion = recursion;
  else if (toFiniteNumber(recursion) !== undefined) entry.delayUntilRecursion = Math.max(0, Math.trunc(Number(recursion)));
  const group = field('group');
  if (typeof group === 'string' && group.trim()) entry.group = group.trim();

  // 本应用扩展字段：保留 entryType / meta，避免原生格式往返丢失
  if (typeof item.entryType === 'string') entry.entryType = item.entryType as WorldBookEntryType;
  if (isPlainObject(item.meta)) entry.meta = item.meta as WorldBookEntryDef['meta'];
  const origin = item.novelProvenance;
  if (isPlainObject(origin) && typeof origin.datasetId === 'string'
    && typeof origin.sourceKey === 'string' && typeof origin.generatedHash === 'string'
    && typeof origin.analysisVersion === 'number' && Number.isFinite(origin.analysisVersion)) {
    entry.novelProvenance = origin as unknown as WorldBookEntryDef['novelProvenance'];
  }

  return entry;
}

// ─── 顶层结构探测 ─────────────────────────────────────────

export interface WorldBookImportResult {
  /** 解析并归一化后的条目列表（跳过无正文的条目） */
  entries: WorldBookEntryDef[];
  budget?: WorldBookBudget;
  /**
   * true = 本应用导出的原生格式（顶层恰好是 worldBookEntries 数组，uid 可信，
   *        可按 uid 与现有条目做替换合并）；
   * false = 外部格式（SillyTavern / 站内通用 / 角色卡），uid 不可信，
   *         调用方应重新分配 uid 避免与现有条目冲突。
   */
  native: boolean;
}

/** 从容器对象里取出条目列表（数组或对象值均可），取不到返回 null */
function extractEntryList(container: unknown): unknown[] | null {
  if (Array.isArray(container)) return container;
  if (isPlainObject(container)) {
    const values = Object.values(container);
    // 对象值必须整体像"条目集合"（值都是对象/字符串），防止误吞无关对象
    if (values.length > 0 && values.every(v => isPlainObject(v) || typeof v === 'string')) {
      return values;
    }
  }
  return null;
}

/** 角色卡内嵌世界书：data.character_book.entries / character_book.entries / book.entries */
function extractFromCharacterBook(data: Record<string, unknown>) {
  const containers: Array<Record<string, unknown> | null> = [data, isPlainObject(data.data) ? data.data : null];
  for (const container of containers) {
    if (!container) continue;
    const book = container.character_book ?? container.characterBook ?? container.worldbook ?? container.worldBook;
    if (book === undefined || book === null) continue;
    if (Array.isArray(book)) return { list: book, book: container };
    if (isPlainObject(book)) {
      const inner = book.entries ?? book.Entries ?? book.worldBookEntries;
      const list = extractEntryList(inner);
      if (list) return { list, book };
    }
  }
  return null;
}

/** 判断对象本身是否就是一条世界书条目（有正文的兜底路径） */
function looksLikeSingleEntry(data: Record<string, unknown>): boolean {
  return Boolean(firstText(data.content, data.text, data.body, data.description));
}

/**
 * 解析任意常见格式的世界书 JSON。
 *
 * @param data JSON.parse 的结果（数组或对象）
 * @param uidBase 外部格式条目缺 uid / uid 冲突时重新分配的起始值
 */
export function parseWorldBookImport(data: unknown, uidBase = Date.now()): WorldBookImportResult {
  const makeUidFactory = () => {
    let next = Math.max(1, Math.floor(uidBase));
    return () => next++;
  };

  let rawList: unknown[] | null = null;
  let book: Record<string, unknown> = {};
  let native = false;

  if (Array.isArray(data)) {
    rawList = data;
  } else if (isPlainObject(data)) {
    book = data;
    // 1. 原生格式：精确匹配 worldBookEntries 数组
    if (Array.isArray(data.worldBookEntries)) {
      rawList = data.worldBookEntries;
      native = true;
    } else {
      // 2. 顶层键大小写不敏感匹配（entries / ENTRIES / Entries / worldbookEntries / items...）
      for (const [key, value] of Object.entries(data)) {
        if (!TOP_LEVEL_ENTRY_KEYS.has(normalizeKeyName(key))) continue;
        const list = extractEntryList(value);
        if (list && list.length > 0) {
          rawList = list;
          break;
        }
      }
      // 3. 角色卡内嵌世界书
      if (!rawList) {
        const embedded = extractFromCharacterBook(data);
        if (embedded) { rawList = embedded.list; book = embedded.book; }
      }
      // 4. 兜底：对象本身是一条条目
      if (!rawList && looksLikeSingleEntry(data)) rawList = [data];
    }
  }

  if (!rawList || rawList.length === 0) return { entries: [], native: false };

  const nextUid = makeUidFactory();
  const entries: WorldBookEntryDef[] = [];
  const scanDepth = toFiniteNumber(book.scan_depth ?? book.scanDepth);
  const recursionOff = (book.recursive_scanning ?? book.recursiveScanning) === false;
  for (let i = 0; i < rawList.length; i += 1) {
    const normalized = normalizeWorldBookEntry(rawList[i], i, nextUid);
    if (!normalized) continue;
    if (scanDepth != null && scanDepth >= 0) normalized.scanDepth ??= Math.trunc(scanDepth);
    if (recursionOff) {
      normalized.excludeRecursion ??= true;
      normalized.preventRecursion ??= true;
    }
    entries.push(normalized);
  }
  const settings = isPlainObject(book.worldBookBudget) ? book.worldBookBudget : book;
  const tokenBudget = toFiniteNumber(settings.token_budget ?? settings.tokenBudget);
  const contextPercent = toFiniteNumber(settings.contextPercent ?? settings.context_percent);
  const budget: WorldBookBudget = {};
  if (tokenBudget != null && (tokenBudget > 0 || (native && tokenBudget === 0))) budget.tokenBudget = Math.floor(tokenBudget);
  if (contextPercent != null && contextPercent > 0) budget.contextPercent = Math.min(100, contextPercent);
  return { entries, native, ...(Object.keys(budget).length ? { budget } : {}) };
}

// ─── 导入合并 ─────────────────────────────────────────

export interface WorldBookMergeResult {
  merged: WorldBookEntryDef[];
  added: number;
  replaced: number;
}

/**
 * 把解析结果合并进现有条目列表。
 * - 原生格式：按 uid 替换已有条目（支持 导出→修改→再导入 的工作流）
 * - 外部格式：uid 可能与现有条目冲突（如 SillyTavern 从 0 开始编号），
 *   统一重新分配 uid，全部作为新增
 */
export function mergeWorldBookEntries(
  prev: WorldBookEntryDef[],
  parsed: WorldBookImportResult,
): WorldBookMergeResult {
  const merged = [...prev];
  if (parsed.native) {
    const indexByUid = new Map(prev.map((entry, i) => [entry.uid, i]));
    let added = 0;
    let replaced = 0;
    for (const item of parsed.entries) {
      const existingIndex = indexByUid.get(item.uid);
      if (existingIndex !== undefined) {
        merged[existingIndex] = { ...item };
        replaced += 1;
      } else {
        indexByUid.set(item.uid, merged.length);
        merged.push({ ...item });
        added += 1;
      }
    }
    return { merged, added, replaced };
  }

  let nextUid = merged.reduce((max, entry) => Math.max(max, entry.uid), 0) + 1;
  for (const item of parsed.entries) {
    merged.push({ ...item, uid: nextUid++ });
  }
  return { merged, added: parsed.entries.length, replaced: 0 };
}
