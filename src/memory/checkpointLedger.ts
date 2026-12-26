import type {
  NarrativeCheckpoint,
  NarrativeCheckpointLedger,
  NarrativeMemoryRuntime,
  NarrativeSourceEvent,
  SummarySaveRecord,
} from './types';

/**
 * 检查点账本压缩。
 *
 * 每轮都会为回滚建一个记忆检查点。原文账本（每轮完整的玩家输入与正文）和摘要历史只会追加，
 * 以前却在每个检查点里各存一整份：158 轮的存档里，63 个检查点占了 4 千多万字符。
 * 现在检查点只记「截至账本第几条」，回滚时从当前账本截取；派生缓存（编译结果、检索规划等）不再保存。
 */

export function summaryRecordKey(record: Pick<SummarySaveRecord, 'id' | 'savedAt' | 'sourceStartIndex' | 'sourceEndIndex'>): string {
  return record.id || `${record.savedAt}|${record.sourceStartIndex ?? ''}|${record.sourceEndIndex ?? ''}`;
}

export function checkpointLedger(runtime: Pick<NarrativeMemoryRuntime, 'sourceEvents' | 'summarySaveHistory'>): NarrativeCheckpointLedger {
  const lastSource = runtime.sourceEvents.at(-1);
  const lastSummary = runtime.summarySaveHistory.at(-1);
  return {
    sourceEventCount: runtime.sourceEvents.length,
    lastSourceEventId: lastSource?.id ?? null,
    lastSourceEventRound: lastSource?.round ?? null,
    summaryCount: runtime.summarySaveHistory.length,
    lastSummaryKey: lastSummary ? summaryRecordKey(lastSummary) : null,
    lastSummarySavedAt: lastSummary?.savedAt ?? null,
  };
}

/** 去掉检查点里可从账本还原或可重新派生的部分。 */
export function compactCheckpointSnapshot<T extends Partial<NarrativeMemoryRuntime>>(snapshot: T): T {
  return {
    ...snapshot,
    sourceEvents: [],
    summarySaveHistory: [],
    lastSummarySave: null,
    lastCompiledContext: null,
    lastRuntimeFlow: null,
    lastRetrievePlan: null,
    writeDebugLogs: [],
    retrieveDebugLogs: [],
    compileDebugLogs: [],
    checkpoints: [],
  };
}

function prefixByKey<T>(items: readonly T[], count: number, lastKey: string | null, keyOf: (item: T) => string, fallback: (item: T) => boolean): T[] {
  if (count <= 0 || lastKey === null) return [];
  if (items.length >= count && keyOf(items[count - 1]) === lastKey) return items.slice(0, count);
  // 摘要历史有长度上限，头部可能已被裁掉；按最后一条的标识定位。
  const index = items.findIndex(item => keyOf(item) === lastKey);
  if (index >= 0) return items.slice(0, index + 1);
  return items.filter(fallback);
}

/** 按检查点记录的位置截取当前账本，得到回滚后应有的原文账本与摘要历史。 */
export function restoreCheckpointLedgers(
  current: Pick<NarrativeMemoryRuntime, 'sourceEvents' | 'summarySaveHistory'>,
  ledger: NarrativeCheckpointLedger,
): { sourceEvents: NarrativeSourceEvent[]; summarySaveHistory: SummarySaveRecord[] } {
  const sourceEvents = prefixByKey(current.sourceEvents, ledger.sourceEventCount, ledger.lastSourceEventId, event => event.id,
    event => ledger.lastSourceEventRound != null && event.round <= ledger.lastSourceEventRound);
  const summarySaveHistory = prefixByKey(current.summarySaveHistory, ledger.summaryCount, ledger.lastSummaryKey, summaryRecordKey,
    record => ledger.lastSummarySavedAt != null && record.savedAt <= ledger.lastSummarySavedAt);
  return { sourceEvents: structuredClone(sourceEvents), summarySaveHistory: structuredClone(summarySaveHistory) };
}

function isPrefix<T>(prefix: readonly T[], full: readonly T[], keyOf: (item: T) => string): boolean {
  return prefix.length <= full.length && prefix.every((item, index) => keyOf(item) === keyOf(full[index]));
}

/**
 * 读档时把旧格式检查点换成账本位置：只有当它保存的账本确实是当前账本的前缀时才转换，
 * 否则（例如来自已被回滚掉的分支）保持原样，回滚结果与以前完全一致。
 */
export function compactLegacyCheckpoint(checkpoint: NarrativeCheckpoint, runtime: Pick<NarrativeMemoryRuntime, 'sourceEvents' | 'summarySaveHistory'>): NarrativeCheckpoint {
  const snapshot = checkpoint.snapshot;
  if (!snapshot || checkpoint.ledger) return checkpoint;
  const sourceEvents = Array.isArray(snapshot.sourceEvents) ? snapshot.sourceEvents : [];
  const summaries = Array.isArray(snapshot.summarySaveHistory) ? snapshot.summarySaveHistory : [];
  if (!isPrefix(sourceEvents, runtime.sourceEvents, event => event.id)) return checkpoint;
  if (!isPrefix(summaries, runtime.summarySaveHistory, summaryRecordKey)) return checkpoint;
  return {
    ...checkpoint,
    ledger: checkpointLedger({ sourceEvents, summarySaveHistory: summaries }),
    snapshot: compactCheckpointSnapshot(snapshot),
  };
}
