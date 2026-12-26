import { STORAGE_KEYS } from '../config/storageKeys';
import type { WorldBookEntryDef } from '../data/worlds-schema';
import { safeSetItem } from '../storage/safeStorage';
import type { WorldBookBudget } from './budget';
import { convertWorldBookDefsToEntries, type InjectionOptions } from './index';
import type { WorldInfoSettings } from './worldInfoEngine';

export interface BookContext {
  worldId: string;
  saveId?: string | null;
  character?: string;
}
export type BookScope = 'off' | 'global' | 'world' | 'character' | 'save';

export interface AttachedBook {
  id: string;
  name: string;
  entries: WorldBookEntryDef[];
  scope: BookScope;
  target?: BookContext;
  budget?: WorldBookBudget;
}

export interface WorldBookLibrary {
  settings: WorldInfoSettings & {
    vectorEnabled?: boolean;
    vectorThreshold?: number;
    vectorLimit?: number;
  };
  worldBudgets: Record<string, WorldBookBudget>;
  books: AttachedBook[];
}

export function loadWorldBookLibrary(): WorldBookLibrary {
  const empty: WorldBookLibrary = { settings: {}, worldBudgets: {}, books: [] };
  if (typeof localStorage === 'undefined') return empty;
  const raw = localStorage.getItem(STORAGE_KEYS.WORLD_BOOK_LIBRARY);
  if (!raw) return empty;
  const parsed: WorldBookLibrary = JSON.parse(raw);
  if (!parsed?.settings || !parsed.worldBudgets || !Array.isArray(parsed.books)
    || !parsed.books.every(book => book?.id && Array.isArray(book.entries))) {
    throw new Error('附加书库格式无效，未覆盖原数据');
  }
  return parsed;
}

export function saveWorldBookLibrary(library: WorldBookLibrary) {
  safeSetItem(STORAGE_KEYS.WORLD_BOOK_LIBRARY, JSON.stringify(library));
}

export function isBookActive(book: AttachedBook, context: BookContext): boolean {
  if (book.scope === 'global') return true;
  if (book.target?.worldId !== context.worldId) return false;
  switch (book.scope) {
    case 'world': return true;
    case 'character': return !!context.character && book.target.character === context.character;
    case 'save': return !!context.saveId && book.target.saveId === context.saveId;
    default: return false;
  }
}

/** 附加书只在本次扫描叠加，绝不写进基础世界或切换旅程后的管理器。 */
export function libraryScanOptions(library: WorldBookLibrary, context: BookContext, importedBudget?: WorldBookBudget): InjectionOptions {
  const bookBudgets = new Map<string, WorldBookBudget>();
  const base = library.worldBudgets[context.worldId] ?? importedBudget;
  if (base) bookBudgets.set('world', base);
  const additionalEntries = library.books.filter(book => isBookActive(book, context)).flatMap(book => {
    if (book.budget) bookBudgets.set(book.id, book.budget);
    return convertWorldBookDefsToEntries(book.entries, book.id);
  });
  return { ...library.settings, bookBudgets, additionalEntries };
}
