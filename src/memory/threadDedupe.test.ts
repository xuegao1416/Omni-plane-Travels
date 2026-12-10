import { describe, expect, test } from 'bun:test';
import { applyIngestToRuntime } from './memoryPipeline';
import { collapseDuplicateThreads, isCurrentMemory } from './threadDedupe';
import type { NarrativeArchiveCard, NarrativeMemoryRuntime, NarrativeThread } from './types';

function thread(id: string, title: string, round: number, patch: Partial<NarrativeThread> = {}): NarrativeThread {
  return {
    id, title, summary: '', goal: '', status: 'open', priority: 3, blockingReason: '',
    relatedEntities: [], relatedItems: [], relatedLocations: [], deadline: '',
    sourceStartIndex: round, sourceEndIndex: round, validFromRound: round, validUntilRound: null,
    sourceType: 'plot_fact', layer: 'fact', confidence: 0.5, conflictStatus: 'none', sourceEventIds: [`turn_${round}`],
    updatedAt: round,
    ...patch,
  };
}

function runtimeWith(threads: NarrativeThread[]): NarrativeMemoryRuntime {
  return {
    version: 'compiled_context_v2', bankId: '', lastIngestCursor: 0, lastIngestAttemptAt: 0, lastIngestSuccessAt: 0,
    lastIngestFailure: null, lastRebuildAt: 0, entityCanonicalVersion: 2, sceneAnchor: null,
    activeThreads: threads, stateSlots: [], relationEdges: [], relationNetwork: [], eventCards: [], entityCards: [],
    archiveCards: [], mutationLog: [], checkpoints: [], lastCompiledContext: null, lastRuntimeFlow: null,
    lastSummarySave: null, summarySaveHistory: [], lastRetrievePlan: null, writeDebugLogs: [], retrieveDebugLogs: [],
    compileDebugLogs: [], vectorMemory: [], sourceEvents: [], offscreenFacts: [],
  } as NarrativeMemoryRuntime;
}

const current = (threads: NarrativeThread[]) => threads.filter(isCurrentMemory);

describe('narrative thread de-duplication', () => {
  test('a thread re-emitted under a new id replaces the old copy instead of piling up open duplicates', () => {
    const runtime = runtimeWith([thread('thread_xiaojie_cleanup', '处理咬人小乞丐', 141)]);
    applyIngestToRuntime(runtime, { threadUpserts: [{ ...thread('thread_xiaojie_gou', '处理咬人小乞丐', 143), goal: '弄清来历' }] }, ['turn_143'], 143);
    applyIngestToRuntime(runtime, { threadUpserts: [{ ...thread('thread_ajiu_done', '处理咬人小乞丐', 150), status: 'resolved' }] }, ['turn_150'], 150);

    const live = current(runtime.activeThreads);
    expect(live).toHaveLength(1);
    expect(live[0]).toMatchObject({ id: 'thread_ajiu_done', status: 'resolved' });
    // 历史版本仍保留，只是不再当作当前状态。
    expect(runtime.activeThreads.filter(item => item.conflictStatus === 'superseded')).toHaveLength(2);
    expect(new Set(runtime.activeThreads.map(item => item.id)).size).toBe(runtime.activeThreads.length);
  });

  test('ingest also folds copies that an older save already duplicated', () => {
    const runtime = runtimeWith([
      thread('thread_kill_dingchunqiu', '清理门户：诛杀丁春秋', 46, { priority: 5 }),
      thread('thread_purge_ding_chunqiu', '清理门户：诛杀丁春秋', 109, { priority: 5 }),
      thread('thread_travel_south', '独自南下江南游玩', 136),
    ]);
    applyIngestToRuntime(runtime, { threadUpserts: [{ ...thread('thread_qingli', '清理门户：诛杀丁春秋', 112), status: 'resolved' }] }, ['turn_112'], 112);

    const live = current(runtime.activeThreads);
    expect(live.map(item => item.title).sort()).toEqual(['清理门户：诛杀丁春秋', '独自南下江南游玩'].sort());
    expect(live.find(item => item.title === '清理门户：诛杀丁春秋')?.status).toBe('resolved');
  });

  test('loading an old save keeps only the newest copy and drops copies resolved by a later archive', () => {
    const archive = {
      id: 'thread_archive_thread_purge_dingchunqiu', title: '清理门户：诛杀丁春秋', arcTitle: '清理门户：诛杀丁春秋',
      summary: '丁春秋已伏诛', timeSpan: '第112轮—第112轮', keywords: [], entityRefs: [], sourceStartIndex: 112, sourceEndIndex: 112,
      sourceType: 'plot_fact', layer: 'summary', confidence: 0.5, conflictStatus: 'none', validFromRound: null, validUntilRound: null,
    } as NarrativeArchiveCard;
    const threads = [
      thread('thread_kill_dingchunqiu', '清理门户：诛杀丁春秋', 46, { priority: 5 }),
      thread('thread_purge_ding_chunqiu', '清理门户：诛杀丁春秋', 109, { priority: 5 }),
      thread('thread_yangzhou_tea', '扬州早茶尝鲜', 139),
      thread('thread_yangzhou_breakfast', '扬州早茶尝鲜', 154),
      thread('hidden_plan', '扬州早茶尝鲜', 140, { visibility: 'offscreen', playerKnown: false }),
    ];
    const archiveForTea = { ...archive, id: 'thread_archive_thread_yangzhou_zaocha', title: '扬州早茶尝鲜', sourceStartIndex: 149, sourceEndIndex: 149 };

    const repaired = collapseDuplicateThreads(threads, [archive, archiveForTea]);
    const live = current(repaired);
    // 诛杀丁春秋：最新副本在第 109 轮，但第 112 轮已有「已解决」归档。
    expect(live.some(item => item.title === '清理门户：诛杀丁春秋')).toBe(false);
    // 早茶线第 154 轮重新开启，晚于第 149 轮的归档，保留最新一份。
    expect(live.filter(item => item.title === '扬州早茶尝鲜' && item.visibility !== 'offscreen').map(item => item.id)).toEqual(['thread_yangzhou_breakfast']);
    // 不同知识分区即使同名也不能互相覆盖。
    expect(live.some(item => item.id === 'hidden_plan')).toBe(true);
    // 幂等：再修一次结果不变。
    expect(collapseDuplicateThreads(repaired, [archive, archiveForTea])).toEqual(repaired);
    // 不修改入参。
    expect(threads.every(item => item.conflictStatus === 'none')).toBe(true);
  });
});
