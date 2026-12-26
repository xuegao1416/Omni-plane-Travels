// ═══════════════════════════════════════════════════════════════
//  世界书管理器 — 维护当前世界的条目，按插入位置组织扫描结果
// ═══════════════════════════════════════════════════════════════

import {
  scanWorldInfoDetailed,
  type WorldBookTurnRecord,
  world_info_position,
  type WorldInfoEntry,
  type WorldInfoScanOptions,
} from './worldInfoEngine';
import {
  shouldSuppressCharacterWorldBookEntry,
} from './npcWorldbook';

// ─── 公共转换：WorldBookEntryDef → WorldBookEntry ─────────────────

import type { WorldBookEntryDef, WorldBookPosition, WorldBookRole } from '../data/worlds-schema';
import { parseWorldBookImport } from '../utils/worldBookImport';
import { normalizeEntryPosition, POSITION_IDS } from './positions';
export { normalizeEntryPosition } from './positions';

export interface WorldBookEntry extends Omit<WorldBookEntryDef,
  'uid' | 'key' | 'keysecondary' | 'exclude_key' | 'disable' | 'order' | 'entryType' | 'meta'> {
  id: number;
  uid?: string;
  bookId?: string;
  enabled: boolean;
  selective: boolean;
  keys: string[];
  secondaryKeys: string[];
  excludeKeys?: string[];
  position: WorldBookPosition;
  insertionOrder: number;
  order?: number;
  entryType?: string;
  meta?: Record<string, unknown>;
}

export interface WorldBookInjection {
  beforeChar?: string;
  afterChar?: string;
  anTop?: string;
  anBottom?: string;
  emTop?: string;
  emBottom?: string;
  atDepthEntries: Array<{ depth: number; content: string; role?: WorldBookRole }>;
}

export interface ScanInjectionResult extends WorldBookInjection {
  beforeChar: string;
  afterChar: string;
  activatedEntries: WorldBookEntry[];
  record: WorldBookTurnRecord;
}

export interface InjectionOptions extends WorldInfoScanOptions {
  additionalEntries?: WorldBookEntry[];
}

/** 负 id 只用于管理器内的编辑。计时和日志按稳定的来源与 uid 寻址。 */
export function convertWorldBookDefsToEntries(defs: WorldBookEntryDef[], bookId = 'world'): WorldBookEntry[] {
  return defs.map(({ uid, key, keysecondary, exclude_key, disable, ...entry }, idx) => ({
    ...entry,
    id: -(idx + 1),
    uid: bookId === 'world' ? String(uid ?? idx) : `${bookId}:${uid ?? idx}`,
    bookId,
    enabled: !disable,
    selective: entry.selective ?? true,
    keys: key ?? [],
    secondaryKeys: keysecondary ?? [],
    excludeKeys: exclude_key ?? [],
    position: normalizeEntryPosition(entry.position),
    insertionOrder: entry.order ?? 0,
    meta: entry.meta as Record<string, unknown> | undefined,
  }));
}

// ─── WorldBookManager 接口 ─────────────────────────────

export interface WorldBookManager {
  entries: WorldBookEntry[];
  getConstantEntries(): WorldBookEntry[];
  getActiveEntries(userInput: string): WorldBookEntry[];
  getEnabledEntries(): WorldBookEntry[];
  toggleEntry(id: number): void;
  enableEntry(id: number): void;
  disableEntry(id: number): void;
  enableEntriesByPrefix(prefix: string): void;
  disableEntriesByPrefix(prefix: string): void;
  enableOnlyEntry(prefix: string, targetId: number): void;
  getEntriesByPrefix(prefix: string): WorldBookEntry[];
  addEntries(newEntries: WorldBookEntry[]): void;
  /** 返回当前所有条目（实时快照，非初始数组） */
  getAllEntries(): WorldBookEntry[];
  /** 替换所有 non‑constant 条目，保留 constant 条目不变（游戏内编辑用） */
  replaceNonConstantEntries(newEntries: WorldBookEntry[]): void;
  /** 清除所有运行时注入的世界专属条目（负 ID），保留其他已注册条目。 */
  clearWorldEntries(): void;

  /** 将当前世界和本轮挂载的附加书一起扫描、计费和分配槽位。 */
  scanAndBuildInjection(
    chatHistory: Array<{ role?: string; content?: string }>,
    userText: string,
    options?: InjectionOptions,
  ): ScanInjectionResult;
}

// ─── 解析 ─────────────────────────────────────────

export function parseWorldBook(cardData: unknown): WorldBookEntry[] {
  return convertWorldBookDefsToEntries(parseWorldBookImport(cardData).entries);
}

function toWorldInfoEntry(entry: WorldBookEntry): WorldInfoEntry {
  return {
    ...entry,
    uid: entry.uid ?? String(entry.id),
    order: entry.order ?? entry.insertionOrder,
    position: POSITION_IDS[entry.position],
  };
}

/** 分批加载的旧书可能复用 uid。给冲突项分配稳定后缀，停用其中一条时其余条目的计时不变。 */
function uniqueEntryUids(entries: WorldBookEntry[]): WorldBookEntry[] {
  const used = new Set<string>();
  const suffixes = new Map<string, number>();
  return entries.map(entry => {
    const base = entry.uid ?? String(entry.id);
    let uid = base;
    if (used.has(base)) {
      let suffix = suffixes.get(base) ?? 2;
      do { uid = `${base}#${suffix++}`; } while (used.has(uid));
      suffixes.set(base, suffix);
    }
    used.add(uid);
    return uid === base ? entry : { ...entry, uid };
  });
}

// ─── 创建管理器 ─────────────────────────────────────────

export function createWorldBookManager(initialEntries: WorldBookEntry[]): WorldBookManager {
  let entries = uniqueEntryUids(initialEntries);

  return {
    get entries() { return entries; },

    getConstantEntries() {
      return entries
        .filter(e => e.constant && e.enabled)
        .sort((a, b) => a.insertionOrder - b.insertionOrder);
    },

    getActiveEntries(userInput: string) {
      return this.scanAndBuildInjection([], userInput).activatedEntries.filter(e => !e.constant);
    },

    getEnabledEntries() {
      return entries.filter(e => e.enabled);
    },

    toggleEntry(id: number) {
      entries = entries.map(e =>
        e.id === id ? { ...e, enabled: !e.enabled } : e
      );
    },

    enableEntry(id: number) {
      entries = entries.map(e => e.id === id ? { ...e, enabled: true } : e);
    },

    disableEntry(id: number) {
      entries = entries.map(e => e.id === id ? { ...e, enabled: false } : e);
    },

    enableEntriesByPrefix(prefix: string) {
      entries = entries.map(e =>
        e.comment.includes(prefix) ? { ...e, enabled: true } : e
      );
    },

    disableEntriesByPrefix(prefix: string) {
      entries = entries.map(e =>
        e.comment.includes(prefix) ? { ...e, enabled: false } : e
      );
    },

    enableOnlyEntry(prefix: string, targetId: number) {
      entries = entries.map(e => {
        if (!e.comment.includes(prefix)) return e;
        return { ...e, enabled: e.id === targetId };
      });
    },

    getEntriesByPrefix(prefix: string) {
      return entries.filter(e => e.comment.includes(prefix));
    },

    addEntries(newEntries: WorldBookEntry[]) {
      // 负 ID 用于编辑当前世界的条目，批次之间撞号时重新分配。
      const usedIds = new Set(entries.map(e => e.id));
      let nextId = entries.reduce((min, e) => Math.min(min, e.id), 0) - 1;
      const allocate = (): number => {
        while (usedIds.has(nextId)) nextId -= 1;
        usedIds.add(nextId);
        return nextId;
      };
      const toAdd = newEntries.map(e => {
        if (e.id < 0 && !usedIds.has(e.id)) {
          usedIds.add(e.id);
          return e;
        }
        return { ...e, id: allocate() };
      });
      entries = uniqueEntryUids([...entries, ...toAdd]);
    },

    getAllEntries(): WorldBookEntry[] {
      return [...entries];
    },

    replaceNonConstantEntries(newEntries: WorldBookEntry[]): void {
      const constantOnes = entries.filter(e => e.constant);
      entries = uniqueEntryUids([...constantOnes, ...newEntries]);
    },

    clearWorldEntries(): void {
      // 保留其他已注册条目，清除运行时注入的世界专属条目（负 ID）
      entries = entries.filter(e => e.id >= 0);
    },

    // ── v2 扫描注入 ──
    scanAndBuildInjection(
      chatHistory: Array<{ role?: string; content?: string }>,
      userText: string,
      options: InjectionOptions = {},
    ): ScanInjectionResult {
      const sources = [...entries, ...(options.additionalEntries ?? [])].filter(e => e.enabled);
      const info = sources.map(toWorldInfoEntry);
      const sourceByUid = new Map(info.map((entry, i) => [entry.uid, sources[i]]));
      const { entries: activated, record } = scanWorldInfoDetailed(chatHistory, { entries: info }, userText, {
        ...options,
        suppressCharacterEntry: options.suppressCharacterEntry ?? shouldSuppressCharacterWorldBookEntry,
      });

      const block = (position: number) => activated.filter(e => e.position === position).map(e => e.content).join('\n\n');
      const pos = world_info_position;
      return {
        beforeChar: block(pos.before),
        afterChar: block(pos.after),
        anTop: block(pos.ANTop),
        anBottom: block(pos.ANBottom),
        emTop: block(pos.EMTop),
        emBottom: block(pos.EMBottom),
        atDepthEntries: activated.filter(e => e.position === pos.atDepth).map(e => ({
          depth: Number.isFinite(e.depth) ? Math.max(0, Math.trunc(e.depth!)) : 4,
          role: e.role ?? 'user',
          content: e.content,
        })),
        activatedEntries: activated.map(e => sourceByUid.get(e.uid)!),
        record,
      };
    },
  };
}
