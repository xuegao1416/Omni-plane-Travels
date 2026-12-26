import { expect, test } from 'bun:test';
import type { ApiConfig } from '../api/types';
import { VariableManager } from './variableManager';
import { PipelineExecutor } from './pipelineExecutor';
import { setRateLimitInterval, waitForRateLimit } from '../api/rateLimiter';

const config = { executionOrder: [['main'], ['memory_write', 'memory_summary']] as import('./pipelineTypes').PipelineTaskId[][],
  variableEnabled: false, variableDelayMs: 0, variableMaxRetries: 0, memoryEnabled: true };
const narrative = { text: 'Complete narrative.', parsed: { content: 'Complete narrative.', thinking: '' } };
const params = () => ({ config, varMgr: new VariableManager(), worldBook: null, userText: 'Wait.', mainApiConfig: apiConfig });

test('late narrative result is refused after cancellation', async () => {
  const controller = new AbortController();
  const executor = new PipelineExecutor(1, { onUpdate: () => {} });
  await expect(executor.execute({ ...params(), signal: controller.signal, mainTask: async () => { controller.abort(); return narrative; } })).rejects.toThrow();
  expect(executor.getStatus().stages.main.status).not.toBe('success');
});

for (const alongsideMain of [false, true]) {
  test(`cancel interrupts scheduler cooldown ${alongsideMain ? 'alongside' : 'after'} main before memory starts`, async () => {
    setRateLimitInterval(1000);
    await waitForRateLimit();
    setRateLimitInterval(60000);
    const controller = new AbortController();
    let writes = 0;
    const executor = new PipelineExecutor(1, { onUpdate: () => {} });
    const started = Date.now();
    const timer = setTimeout(() => controller.abort(), 20);
    try {
      await expect(executor.execute({ ...params(), config: { ...config, executionOrder: alongsideMain ? [['main', 'memory_write']] : [['main'], ['memory_write']] },
        signal: controller.signal, mainTask: async () => narrative, memoryTasks: { write: async () => { writes++; } } })).rejects.toThrow();
      expect(Date.now() - started).toBeLessThan(300);
      expect(writes).toBe(0);
    } finally { clearTimeout(timer); setRateLimitInterval(1000); }
  });
}

test('resume reuses completed narrative and successful writes, but runs unfinished work', async () => {
  const controller = new AbortController();
  let mainCalls = 0, writes = 0, summaries = 0;
  const executor = new PipelineExecutor(1, { onUpdate: () => {} });
  const tasks = { write: async () => { writes++; }, summary: async () => { summaries++; if (summaries === 1) { controller.abort(); throw new DOMException('cancelled', 'AbortError'); } } };
  await expect(executor.execute({ ...params(), signal: controller.signal, mainTask: async () => { mainCalls++; return narrative; }, memoryTasks: tasks })).rejects.toThrow();
  await executor.execute({ ...params(), resume: true, signal: new AbortController().signal, mainTask: async () => { mainCalls++; return narrative; }, memoryTasks: tasks });
  expect(mainCalls).toBe(1);
  expect(writes).toBe(1);
  expect(summaries).toBe(2);
  expect(executor.getStatus().stages.memory_summary.status).toBe('success');
});

const apiConfig: ApiConfig = {
  apiKey: 'test-key',
  baseUrl: 'https://example.test',
  model: 'test-model',
  provider: 'custom',
  stream: false,
};

test('variable extraction does not report success for an unusable update', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({
    choices: [{ message: { content: '<UpdateVariable>not valid JSON</UpdateVariable>' } }],
  }), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;

  try {
    const executor = new PipelineExecutor(1, { onUpdate: () => {} });
    const result = await executor.execute({
      config: {
        executionOrder: [['main'], ['variable']],
        variableEnabled: true,
        variableDelayMs: 0,
        variableMaxRetries: 0,
        memoryEnabled: false,
      },
      mainTask: async () => ({
        text: 'A complete narrative.',
        parsed: { content: 'A complete narrative.', thinking: '' },
      }),
      varMgr: new VariableManager(),
      worldBook: null,
      userText: 'Advance one round.',
      mainApiConfig: apiConfig,
      signal: new AbortController().signal,
    });

    expect(result.mainResult?.text).toBe('A complete narrative.');
    expect(result.status.stages.main.status).toBe('success');
    expect(result.status.stages.variable.status).toBe('error');
    expect(result.status.stages.variable.error).toContain('JSON解析失败');
    expect(result.status.endTime).toBeGreaterThan(0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('default order retrieves memory before the narrative and never repeats retrieval afterwards', async () => {
  const { DEFAULT_EXECUTION_ORDER, RETIRED_STAGES, createPipelineStatus } = await import('./pipelineTypes');
  expect(DEFAULT_EXECUTION_ORDER[0]).toEqual(['memory_retrieve_plan']);
  expect(DEFAULT_EXECUTION_ORDER.findIndex(step => step.includes('main'))).toBe(1);
  expect(DEFAULT_EXECUTION_ORDER.flat().some(id => RETIRED_STAGES.includes(id))).toBe(false);
  for (const id of RETIRED_STAGES) expect(createPipelineStatus(1).stages[id].status).toBe('skipped');

  const calls: string[] = [];
  const executor = new PipelineExecutor(1, { onUpdate: () => {} });
  const memoryTasks = {
    retrievePlan: async () => { calls.push('retrieve'); },
    write: async () => { calls.push('write'); },
    summary: async () => { calls.push('summary'); },
  };
  const order = { ...config, executionOrder: [['memory_retrieve_plan'], ['main'], ['memory_write', 'memory_summary']] as import('./pipelineTypes').PipelineTaskId[][] };
  await executor.execute({ ...params(), config: order, signal: new AbortController().signal, memoryTasks,
    mainTask: async () => { calls.push('main'); return narrative; } });
  expect(calls.slice(0, 2)).toEqual(['retrieve', 'main']);
  expect(calls.filter(call => call === 'retrieve')).toHaveLength(1);
});

test('a degraded pre-send retrieval neither blocks the narrative nor asks for turn recovery or a rerun', async () => {
  const { needsTurnRecovery } = await import('./turnRecovery');
  let retrievals = 0, mainCalls = 0, summaries = 0;
  const executor = new PipelineExecutor(1, { onUpdate: () => {} });
  const memoryTasks = {
    retrievePlan: async () => { retrievals++; throw new Error('[降级] 检索规划失败，使用回退策略'); },
    write: async () => {},
    summary: async () => { summaries++; if (summaries === 1) throw new Error('summary failed'); },
  };
  const order = { ...config, executionOrder: [['memory_retrieve_plan'], ['main'], ['memory_write', 'memory_summary']] as import('./pipelineTypes').PipelineTaskId[][] };
  const first = await executor.execute({ ...params(), config: order, signal: new AbortController().signal, memoryTasks,
    mainTask: async () => { mainCalls++; return narrative; } });
  expect(first.status.stages.memory_retrieve_plan.status).toBe('warning');
  expect(first.status.stages.main.status).toBe('success');
  const settled = { done: true } as import('./turnSettlement').TurnSettlementInput;
  const onlyRetrievalDegraded = structuredClone(first);
  onlyRetrievalDegraded.status.stages.memory_summary.status = 'success';
  onlyRetrievalDegraded.status.stages.settlement.status = 'success';
  expect(needsTurnRecovery(onlyRetrievalDegraded, order, settled)).toBe(false);

  await executor.execute({ ...params(), config: order, resume: true, signal: new AbortController().signal, memoryTasks,
    mainTask: async () => { mainCalls++; return narrative; } });
  expect(retrievals).toBe(1);
  expect(mainCalls).toBe(1);
  expect(summaries).toBe(2);
});

test('an old recovery record that still ordered retrieval after the narrative does not rerun it on resume', async () => {
  const { createPipelineStatus, RETIRED_STAGES } = await import('./pipelineTypes');
  const { needsTurnRecovery } = await import('./turnRecovery');
  // 旧版本在正文成功后、记忆阶段开始前中断时留下的恢复记录：检索相关阶段都还是 pending。
  const status = createPipelineStatus(1);
  status.stages.main.status = 'success';
  for (const id of RETIRED_STAGES) status.stages[id] = { status: 'pending', label: status.stages[id].label };
  const legacy = { ...config, executionOrder: [['main'], ['memory_write'], ['memory_query_rewrite'], ['memory_retrieve_plan'], ['memory_rerank'], ['memory_compile']] as import('./pipelineTypes').PipelineTaskId[][] };
  let retrievals = 0, writes = 0, mainCalls = 0;
  const executor = new PipelineExecutor(1, { onUpdate: () => {} }, { status, mainResult: narrative });
  const resumed = await executor.execute({ ...params(), config: legacy, resume: true, signal: new AbortController().signal,
    memoryTasks: { retrievePlan: async () => { retrievals++; }, write: async () => { writes++; } },
    mainTask: async () => { mainCalls++; return narrative; } });

  expect(mainCalls).toBe(0);
  expect(writes).toBe(1);
  expect(retrievals).toBe(0);
  for (const id of ['memory_query_rewrite', 'memory_retrieve_plan', 'memory_rerank', 'memory_compile'] as const) expect(resumed.status.stages[id].status).toBe('skipped');
  resumed.status.stages.settlement.status = 'success';
  expect(needsTurnRecovery(resumed, legacy, { done: true } as import('./turnSettlement').TurnSettlementInput)).toBe(false);
});
