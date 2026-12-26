import { beforeEach, describe, expect, test } from 'bun:test';
import { formatRuntimeToCompiledText } from './compileFormatter';
import { createDefaultMemorySystemConfig } from './memoryConfig';
import { executeMemoryPrepareForMain } from './memoryPipeline';
import { useMemoryStore } from './memoryStore';
import type { NarrativeEntityCard, NarrativeRelationNetworkItem } from './types';
import type { MemoryPipelineContext } from './useMemorySystem';

beforeEach(() => {
  useMemoryStore.setState({ config: createDefaultMemorySystemConfig() });
  useMemoryStore.getState().resetMemoryRuntime();
  useMemoryStore.getState().initMemoryRuntime('recall-test');
});

function entity(id: string, status: string[], patch: Partial<NarrativeEntityCard> = {}): NarrativeEntityCard {
  return {
    id, name: '阿九', entityType: 'character', aliases: [], currentStatus: status, stableFacts: ['扬州市井少年'],
    currentStance: '', affiliations: [], relatedThreads: [], relatedEvents: [],
    sourceType: 'plot_fact', layer: 'fact', confidence: 0.5, conflictStatus: 'none', validFromRound: 156, validUntilRound: null,
    updatedAt: 156,
    ...patch,
  } as NarrativeEntityCard;
}

function relation(id: string, target: string, type: string, confidence: number, round: number): NarrativeRelationNetworkItem {
  return {
    id, sourceEntityId: '赖方杭', targetEntityId: target, relationType: type, summary: `${target}关系`, strength: 0.5,
    status: 'active', confidence, sourceType: 'plot_fact', layer: 'fact', validFromRound: round, validUntilRound: null, conflictStatus: 'none',
  } as NarrativeRelationNetworkItem;
}

describe('compiled memory context', () => {
  test('outdated versions of a card never reach the query expansion layer', () => {
    const runtime = useMemoryStore.getState().getMemoryRuntime();
    runtime.entityCards.push(
      entity('ajiu@145', ['仍存戒心，要求天黑回自己住处'], { conflictStatus: 'superseded', validUntilRound: 145, updatedAt: 145 }),
      entity('ajiu@151', ['收下糖画泥人'], { conflictStatus: 'superseded', validUntilRound: 151, updatedAt: 151 }),
      entity('ajiu', ['在得月楼用饭']),
      { ...entity('deyuelou', ['营业中']), name: '得月楼', entityType: 'location' },
      { ...entity('juxiang', ['殷勤']), name: '聚香斋胖大师傅' },
      { ...entity('lai', ['携阿九游扬州']), name: '赖方杭' },
      { ...entity('chen', ['豆腐坊店主']), name: '陈瞎子' },
    );
    const compiled = formatRuntimeToCompiledText(runtime, ['阿九']).text;
    expect(compiled).toContain('在得月楼用饭');
    expect(compiled).not.toContain('要求天黑回自己住处');
    expect(compiled).not.toContain('收下糖画泥人');
  });

  test('the hot relation network prefers relations between characters present in the scene', () => {
    const runtime = useMemoryStore.getState().getMemoryRuntime();
    runtime.sceneAnchor = {
      timeLabel: '午后', locationLabel: '得月楼', presentEntities: ['赖方杭', '阿九'], immediateGoal: '', immediateRisk: '',
      conversationFocus: '', recentChange: '', confidence: 0.9, sourceType: 'plot_fact', validFromRound: 158, validUntilRound: null,
    } as NonNullable<typeof runtime.sceneAnchor>;
    runtime.relationNetwork.push(
      relation('tonglao', '天山童姥', '生死至交', 0.98, 97),
      relation('ding-1', '丁春秋', '同门清算/死敌', 0.95, 110),
      relation('ding-2', '丁春秋', '敌对/诛杀', 0.95, 111),
      relation('ajiu-1', '阿九', '雇佣向导', 0.9, 156),
      relation('ajiu-2', '阿九', '雇佣向导/拌嘴同伴', 0.8, 158),
    );
    const section = formatRuntimeToCompiledText(runtime, []).sections.relationNetwork;
    expect(section.split('\n').filter(line => line.includes('阿九'))).toHaveLength(2);
    expect(section).not.toContain('丁春秋');
  });

  test('pre-send recall skips rounds already sent verbatim and surfaces older story instead', async () => {
    const store = useMemoryStore.getState();
    for (let round = 140; round <= 156; round++) {
      store.appendSummarySaveRecord({
        savedAt: round,
        status: 'success',
        sourceStartIndex: round,
        sourceEndIndex: round,
        applyResult: { otherCharacterCount: 1, playerCount: 0, itemCount: 0 },
        summaryData: {
          playerMemories: [],
          itemMemories: [],
          otherCharacterMemories: [{
            title: round === 143 ? '阿九在听荷轩吃饱' : `阿九第${round}轮`,
            summary: round === 143 ? '阿九在听荷轩吃完两大碗米饭和半桌鱼肉，肚皮撑得溜圆。' : `第${round}轮的阿九`,
            keywords: ['阿九'],
          }],
        },
      });
    }
    const ctx: MemoryPipelineContext = {
      floor: 157,
      batchText: '',
      inputText: '你吃吧，都给阿九吃吧',
      recentContext: '',
      playerName: '赖方杭',
      apiConfig: { baseUrl: 'http://localhost', apiKey: '', model: 'test' },
      rawHistoryRounds: Array.from({ length: 10 }, (_, index) => 147 + index),
    };
    await executeMemoryPrepareForMain(useMemoryStore.getState(), ctx);

    const recalledRounds = (ctx._selectedEntries ?? []).map(entry => entry.sourceFloor);
    expect(recalledRounds.every(round => round < 147)).toBe(true);
    expect(ctx._compiledContext).toContain('肚皮撑得溜圆');
    expect(ctx._compiledContext).not.toContain('第150轮的阿九');
  });
});
