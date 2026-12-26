import { beforeEach, describe, expect, test } from 'bun:test';
import { useMemoryStore } from './memoryStore';

beforeEach(() => {
  useMemoryStore.getState().resetMemoryRuntime();
  useMemoryStore.getState().initMemoryRuntime('checkpoint-test');
});

function summary(round: number) {
  return {
    id: `summary-${round}`, savedAt: round, status: 'success' as const, sourceStartIndex: round, sourceEndIndex: round,
    applyResult: { otherCharacterCount: 0, playerCount: 1, itemCount: 0 },
    summaryData: { otherCharacterMemories: [], playerMemories: [{ title: `第${round}轮`, summary: '摘要', keywords: [] }], itemMemories: [] },
  };
}

describe('memory checkpoint vector snapshot', () => {
  test('long history keeps checkpoints small and restores the exact ledgers of a turn after reload', () => {
    const store = useMemoryStore.getState();
    const ids: string[] = [];
    for (let round = 0; round < 30; round++) {
      store.updateSceneAnchor({ locationLabel: `第${round}轮` });
      store.appendSourceEvent({ id: `source-${round}`, round, userText: '继续', assistantText: '正文'.repeat(500), createdAt: round });
      store.appendSummarySaveRecord(summary(round));
      const checkpoint = store.createCheckpoint(ids)!;
      ids.push(checkpoint.id);
    }
    const history = store.getMemoryRuntime().checkpoints;
    expect(new Set(ids).size).toBe(30);
    expect(history).toHaveLength(30);
    // 检查点只记账本位置，不再各存一份原文。
    expect(history[29]!.snapshot!.sourceEvents).toHaveLength(0);
    expect(history[29]!.ledger).toMatchObject({ sourceEventCount: 30, lastSourceEventId: 'source-29', summaryCount: 30 });
    // 每个检查点各存一份原文时约 50 万字符（30 轮 × 平均 15 条 × 1000 字）。
    const saved = JSON.stringify(store.toJSON());
    expect(saved.length).toBeLessThan(150_000);

    store.fromJSON(JSON.parse(saved));
    expect(store.restoreCheckpoint(ids[7]!)).toBe(true);
    const restored = store.getMemoryRuntime();
    expect(restored.sceneAnchor?.locationLabel).toBe('第7轮');
    expect(restored.sourceEvents.map(event => event.id)).toEqual(Array.from({ length: 8 }, (_, round) => `source-${round}`));
    expect(restored.summarySaveHistory).toHaveLength(8);
    expect(restored.lastSummarySave?.id).toBe('summary-7');
    expect(store.restoreCheckpoint(ids[3]!)).toBe(true);
    expect(store.getMemoryRuntime().sourceEvents).toHaveLength(4);
  });

  test('after a rollback the next branch reuses round ids without restoring the discarded branch', () => {
    const store = useMemoryStore.getState();
    const ids: string[] = [];
    for (let round = 1; round <= 3; round++) {
      store.appendSourceEvent({ id: `turn_${round}`, round, userText: '旧分支', assistantText: `旧${round}`, createdAt: round });
      ids.push(store.createCheckpoint(ids)!.id);
    }
    expect(store.restoreCheckpoint(ids[0]!)).toBe(true);
    store.appendSourceEvent({ id: 'turn_2', round: 2, userText: '新分支', assistantText: '新2', createdAt: 20 });
    const branch = store.createCheckpoint([ids[0]!])!;
    store.appendSourceEvent({ id: 'turn_3', round: 3, userText: '新分支', assistantText: '新3', createdAt: 30 });
    expect(store.restoreCheckpoint(branch.id)).toBe(true);
    expect(store.getMemoryRuntime().sourceEvents.map(event => event.assistantText)).toEqual(['旧1', '新2']);
  });

  test('loading converts legacy checkpoints whose ledgers are a prefix and leaves others untouched', () => {
    const store = useMemoryStore.getState();
    for (let round = 0; round < 3; round++) {
      store.appendSourceEvent({ id: `turn_${round}`, round, userText: '继续', assistantText: `正文${round}`, createdAt: round });
      store.appendSummarySaveRecord(summary(round));
    }
    const runtime = structuredClone(store.getMemoryRuntime());
    const legacySnapshot = (count: number, sceneLabel: string) => ({
      ...structuredClone(runtime),
      sceneAnchor: { ...(runtime.sceneAnchor ?? {}), locationLabel: sceneLabel } as typeof runtime.sceneAnchor,
      sourceEvents: runtime.sourceEvents.slice(0, count),
      summarySaveHistory: runtime.summarySaveHistory.slice(0, count),
      checkpoints: [],
    });
    const foreign = legacySnapshot(2, '别的分支');
    foreign.sourceEvents = [{ ...foreign.sourceEvents[0]!, id: 'other-branch' }, foreign.sourceEvents[1]!];
    const checkpoints = [
      { id: 'legacy-prefix', createdAt: 1, lastIngestCursor: 1, activeThreadCount: 0, eventCount: 0, entityCount: 0, snapshot: legacySnapshot(2, '旧档第1轮') },
      { id: 'legacy-foreign', createdAt: 2, lastIngestCursor: 1, activeThreadCount: 0, eventCount: 0, entityCount: 0, snapshot: foreign },
    ];
    store.fromJSON({ memoryRuntime: { ...runtime, checkpoints } });
    const [converted, untouched] = store.getMemoryRuntime().checkpoints;
    expect(converted!.ledger).toMatchObject({ sourceEventCount: 2, lastSourceEventId: 'turn_1', summaryCount: 2 });
    expect(converted!.snapshot!.sourceEvents).toHaveLength(0);
    expect(untouched!.ledger).toBeUndefined();
    expect(untouched!.snapshot!.sourceEvents).toHaveLength(2);

    expect(store.restoreCheckpoint('legacy-prefix')).toBe(true);
    expect(store.getMemoryRuntime().sceneAnchor?.locationLabel).toBe('旧档第1轮');
    expect(store.getMemoryRuntime().sourceEvents.map(event => event.id)).toEqual(['turn_0', 'turn_1']);
    expect(store.getMemoryRuntime().summarySaveHistory).toHaveLength(2);
  });

  test('structured draft commits detach facts while preserving store-owned ledgers', () => {
    const store = useMemoryStore.getState();
    store.updateSceneAnchor({ locationLabel: '旅店' });
    const checkpoint = store.createCheckpoint()!;
    const current = store.getMemoryRuntime();
    const baseline = structuredClone({ ...current, checkpoints: [] });
    const draft = structuredClone(baseline);
    draft.sceneAnchor!.locationLabel = '城门';
    store.appendSourceEvent({ id: 'parallel-source', round: 1, userText: '前进', assistantText: '到达城门', createdAt: 1 });
    const ledgers = store.getMemoryRuntime();
    store.commitMemoryRuntime(draft, store.getRuntimeVersion(), baseline);
    const committed = store.getMemoryRuntime();
    expect(committed.checkpoints).toBe(ledgers.checkpoints);
    expect(committed.sourceEvents).toBe(ledgers.sourceEvents);
    expect(committed.sourceEvents[0]?.id).toBe('parallel-source');
    draft.sceneAnchor!.locationLabel = '过期修改';
    expect(committed.sceneAnchor?.locationLabel).toBe('城门');
    expect(store.restoreCheckpoint(checkpoint.id)).toBe(true);
    expect(store.getMemoryRuntime().sceneAnchor?.locationLabel).toBe('旅店');
  });

  test('loading keeps historical checkpoint bindings and new checkpoints retain those referenced by messages', () => {
    const snapshot = structuredClone(useMemoryStore.getState().getMemoryRuntime());
    const checkpoints = Array.from({ length: 20 }, (_, i) => ({
      id: `history-${i}`, createdAt: i, lastIngestCursor: i,
      activeThreadCount: 0, eventCount: 0, entityCount: 0, snapshot,
    }));
    useMemoryStore.getState().fromJSON({ memoryRuntime: { ...snapshot, checkpoints } });
    expect(useMemoryStore.getState().getMemoryRuntime().checkpoints).toHaveLength(20);
    useMemoryStore.getState().createCheckpoint(checkpoints.map(cp => cp.id));
    expect(useMemoryStore.getState().restoreCheckpoint('history-0')).toBe(true);
    expect(useMemoryStore.getState().getMemoryRuntime().lastIngestCursor).toBe(0);
  });
  test('restores vector memory saved with the checkpoint', () => {
    const vector = {
      id: 'vector-1',
      fact: '测试事实',
      keywords: [], entities: [], primaryType: 'event', secondaryTypes: [],
      characters: [], locations: [], factions: [], items: [], abilities: [], events: [], rules: [], timeMarkers: [],
      importance: 1, timeScope: 'long', state: 'active', embedding: [1, 0],
    } as any;
    useMemoryStore.getState().setVectorMemory([vector]);
    const checkpoint = useMemoryStore.getState().createCheckpoint();
    expect(checkpoint?.vectorMemory).toEqual([vector]);

    useMemoryStore.getState().setVectorMemory([]);
    expect(useMemoryStore.getState().restoreCheckpoint(checkpoint!.id)).toBe(true);
    expect(useMemoryStore.getState().vectorMemory[0]).toMatchObject(vector);
  });
});
