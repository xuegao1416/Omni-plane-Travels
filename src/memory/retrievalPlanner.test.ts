import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { createDefaultMemorySystemConfig } from './memoryConfig';
import { executeMemoryPrepareForMain } from './memoryPipeline';
import { useMemoryStore } from './memoryStore';
import type { MemoryPipelineContext } from './useMemorySystem';

const originalFetch = globalThis.fetch;
const requests: string[] = [];

function respond(status: number, body: unknown) {
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const payload = JSON.parse(String(init?.body ?? '{}')) as { messages?: Array<{ content: string }> };
    requests.push((payload.messages ?? []).map(message => message.content).join('\n'));
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

function plannerReply(titles: string[], keywords: string[] = []) {
  return { choices: [{ message: { content: JSON.stringify({ items: titles.map(title => ({ title, reason: '需要' })), retrievalKeywords: keywords }) } }] };
}

function seedRounds() {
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
        otherCharacterMemories: [round === 143
          ? { title: '听荷轩那顿早饭', summary: '阿九在听荷轩吃完两大碗米饭和半桌鱼肉，肚皮撑得溜圆。', keywords: ['听荷轩', '早饭'] }
          : { title: `第${round}轮的街景`, summary: `第${round}轮路过的街景`, keywords: ['街景'] }],
      },
    });
  }
}

let endpoint = 0;
function context(): MemoryPipelineContext {
  return {
    floor: 157,
    batchText: '',
    inputText: '你这才几个小时又吃这么多？',
    recentContext: '阿九把整锅狮子头吃得干干净净。',
    playerName: '赖方杭',
    // 每个用例用独立端点，避免共用限流桶互相等待。
    apiConfig: { baseUrl: `https://planner-${++endpoint}.test`, apiKey: 'test', model: 'test' },
    rawHistoryRounds: Array.from({ length: 10 }, (_, index) => 147 + index),
  };
}

beforeEach(() => {
  requests.length = 0;
  useMemoryStore.setState({ config: createDefaultMemorySystemConfig() });
  useMemoryStore.getState().resetMemoryRuntime();
  useMemoryStore.getState().initMemoryRuntime('planner-test');
  useMemoryStore.getState().updateSceneAnchor({ locationLabel: '得月楼二楼雅座', timeLabel: '午后', presentEntities: ['赖方杭', '阿九'] });
  seedRounds();
});
afterEach(() => { globalThis.fetch = originalFetch; });

describe('pre-send retrieval planner', () => {
  test('plans from memories outside the raw window and injects the choice into this turn', async () => {
    respond(200, plannerReply(['听荷轩那顿早饭'], ['阿九', '早饭']));
    const ctx = context();
    await executeMemoryPrepareForMain(useMemoryStore.getState(), ctx);

    expect(requests).toHaveLength(1);
    const prompt = requests[0];
    expect(prompt).toContain('听荷轩那顿早饭');
    expect(prompt).toContain('第143轮');
    // 原文窗口里的轮次已随正文发送，不再交给规划器。
    expect(prompt).not.toContain('第150轮的街景');
    // 规划器能看到本轮热编译的结果，而不是「无」。
    expect(prompt).toContain('[叙事运行时上下文]');
    expect(prompt).toContain('第 147–156 轮的原文已随正文发送');

    expect(ctx._compiledContext).toContain('肚皮撑得溜圆');
    expect(ctx._degradedStages ?? []).toHaveLength(0);
    const plan = useMemoryStore.getState().memoryRuntime?.lastRetrievePlan;
    expect(plan?.selectedModes[0]).toBe('AI规划');
    expect(plan?.strategy).toContain('AI规划 1 条');
    expect(useMemoryStore.getState().lastCompiledContext?.fullText).toBe(ctx._compiledContext);
  });

  test('a failed planner falls back to keyword recall and reports degradation instead of failing the turn', async () => {
    respond(400, { error: { message: 'bad request' } });
    const ctx = context();
    ctx.inputText = '阿九在听荷轩吃的那顿早饭';
    await executeMemoryPrepareForMain(useMemoryStore.getState(), ctx);

    expect(requests).toHaveLength(1);
    expect(ctx._degradedStages).toContain('memory_retrieve_plan');
    expect(ctx._compiledContext).toContain('肚皮撑得溜圆');
    expect(useMemoryStore.getState().memoryRuntime?.lastRetrievePlan?.strategy).toContain('检索规划失败');
  });

  test('a disabled planner makes no call and records why', async () => {
    respond(200, plannerReply([]));
    const config = createDefaultMemorySystemConfig();
    config.retrieval.plannerEnabled = false;
    useMemoryStore.setState({ config });
    const ctx = context();
    await executeMemoryPrepareForMain(useMemoryStore.getState(), ctx);

    expect(requests).toHaveLength(0);
    expect(ctx._compiledContext).toContain('[叙事运行时上下文]');
    expect(useMemoryStore.getState().memoryRuntime?.lastRetrievePlan?.strategy).toContain('已关闭');
  });

  test('query rewrite only runs when semantic vector recall is configured', async () => {
    respond(200, plannerReply([]));
    await executeMemoryPrepareForMain(useMemoryStore.getState(), context());
    // 只有一次规划调用，没有查询改写。
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain('发送前上下文记忆协同整理器');
  });
});
