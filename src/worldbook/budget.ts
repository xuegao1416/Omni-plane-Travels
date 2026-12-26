/** 世界书按整条取舍。比例与固定上限同时设置时取较小值。 */
export interface WorldBookBudget {
  tokenBudget?: number;
  contextPercent?: number;
}

export const DEFAULT_WORLD_BOOK_BUDGET = 4096;

export function resolveTokenBudget(
  budget: WorldBookBudget,
  contextSize?: number,
  fallback = DEFAULT_WORLD_BOOK_BUDGET,
): number {
  const fixed = Number(budget.tokenBudget);
  const percent = Number(budget.contextPercent);
  const relative = contextSize && Number.isFinite(contextSize) && contextSize > 0 && percent > 0 && Number.isFinite(percent)
    ? Math.floor(contextSize * Math.min(100, percent) / 100) : undefined;
  if (Number.isFinite(fixed) && fixed >= 0) return Math.min(Math.floor(fixed), relative ?? Infinity);
  return relative ?? fallback;
}

/** 中文和其他非 ASCII 字符按一个 token，ASCII 按四个一组。另留分隔符或独立消息的开销。 */
export function estimateWorldBookTokens(content: string, atDepth = false): number {
  if (!content) return 0;
  let units = 0;
  for (let i = 0; i < content.length; i++) units += content.charCodeAt(i) > 127 ? 4 : 1;
  return Math.ceil(units / 4) + (atDepth ? 4 : 1);
}

export class WorldBookBudgetTracker {
  readonly limit: number;
  used = 0;
  exempt = 0;
  private byBook = new Map<string, number>();

  constructor(
    budget: WorldBookBudget,
    private readonly contextSize?: number,
    private readonly bookBudgets?: ReadonlyMap<string, WorldBookBudget>,
  ) {
    this.limit = resolveTokenBudget(budget, contextSize);
  }

  admit(bookId: string, tokens: number, ignoreBudget = false): boolean {
    if (ignoreBudget) {
      this.exempt += tokens;
      return true;
    }
    const used = this.byBook.get(bookId) ?? 0;
    const local = this.bookBudgets?.get(bookId);
    if (this.used + tokens > this.limit || (local && used + tokens > resolveTokenBudget(local, this.contextSize, Infinity))) return false;
    this.used += tokens;
    this.byBook.set(bookId, used + tokens);
    return true;
  }
}
