import { beforeEach, describe, expect, test } from 'bun:test';
import { createDefaultMemorySystemConfig } from './memoryConfig';
import { inputRelevanceScorer } from './inputRelevance';
import { executeMemoryPrepareForMain } from './memoryPipeline';
import { useMemoryStore } from './memoryStore';
import type { MemoryEntry, NarrativeArchiveCard } from './types';
import type { MemoryPipelineContext } from './useMemorySystem';

function entry(id: string, title: string, summary: string, keywords: string[] = []): MemoryEntry {
  return { id, title, summary, keywords, type: 'archive', sourceFloor: 1, savedAt: 1 } as MemoryEntry;
}

function archive(id: string, round: number, title: string, keywords: string[]): NarrativeArchiveCard {
  return {
    id, title, arcTitle: title, summary: title, timeSpan: `第${round}轮—第${round}轮`, keywords, entityRefs: ['赖方杭', '天山童姥'],
    sourceStartIndex: round, sourceEndIndex: round, sourceEventIds: [], sourceType: 'plot_fact', layer: 'summary', confidence: 0.95,
    conflictStatus: 'none', validFromRound: round, validUntilRound: null, createdAt: round, archivedAt: round,
  } as unknown as NarrativeArchiveCard;
}

describe('input relevance', () => {
  test('rare fragments of the question outweigh names that appear everywhere, and the player name is ignored', () => {
    const common = Array.from({ length: 30 }, (_, index) => entry(`c${index}`, `童姥与赖方杭第${index}次闲谈`, '童姥又说了几句。'));
    const target = entry('t', '李秋水入冰窖施展白虹掌力袭杀', '童姥一掌将其重创', ['西夏 · 兴庆府皇宫地下冰窖']);
    const score = inputRelevanceScorer([...common, target], '童姥当年在冰窖里替我挡下李秋水，赖方杭还记得吗？', '赖方杭');
    expect(score(target)).toBeGreaterThan(0);
    expect(common.every(item => score(item) === 0)).toBe(true);
    expect(inputRelevanceScorer([target], '嗯', '赖方杭')(target)).toBe(0);
  });
});

describe('pre-send keyword recall', () => {
  beforeEach(() => {
    useMemoryStore.setState({ config: createDefaultMemorySystemConfig() });
    useMemoryStore.getState().resetMemoryRuntime();
    useMemoryStore.getState().initMemoryRuntime('relevance-test');
  });

  test('recalls an old archived event the player asks about even though its keywords are long titles and place names', async () => {
    const config = useMemoryStore.getState().config;
    useMemoryStore.setState({ config: { ...config, retrieval: { ...config.retrieval, plannerEnabled: false } } });
    const runtime = useMemoryStore.getState().getMemoryRuntime();
    runtime.archiveCards.push(
      archive('event_archive_63', 63, '李秋水入冰窖施展白虹掌力袭杀，赖方杭以大成凌波与', ['李秋水入冰窖施展白虹掌力袭杀，赖方杭以大成凌波与', '西夏 · 兴庆府皇宫地下冰窖']),
      ...Array.from({ length: 20 }, (_, index) => archive(`event_archive_${100 + index}`, 100 + index, `童姥传授第${index}式`, [`童姥传授第${index}式`, '天山 · 缥缈峰'])),
    );
    const ctx: MemoryPipelineContext = {
      floor: 159, batchText: '', inputText: '童姥当年在冰窖里替我挡下李秋水，这事你还记得吗？', recentContext: '', playerName: '赖方杭',
      apiConfig: { baseUrl: 'http://localhost', apiKey: '', model: 'test' }, rawHistoryRounds: [],
    };
    await executeMemoryPrepareForMain(useMemoryStore.getState(), ctx);
    expect((ctx._selectedEntries ?? []).map(item => item.id)[0]).toBe('event_archive_63');
    expect(ctx._compiledContext).toContain('白虹掌力');
  });
});
