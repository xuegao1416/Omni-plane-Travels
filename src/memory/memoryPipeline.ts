import { isMemoryVisibleInRuntime, projectMemoryRuntime, sameMemoryVisibility, memoryVisibilityMetadata, annotateNarrativeDiscoveries } from './memoryVisibility';
// 记忆系统管线执行器 - 从 useGameEngine.ts 提取
import { fetchRerank, getRequestTimeoutMs, requestCompletion } from '../api/client';
import type { ApiConfig } from '../api/types';
import type { MemoryApiPort } from '../api/presets';
import { waitForRateLimit } from '../api/rateLimiter';
import { abortableDelay } from '../utils/abortableDelay';
import type { MemoryPipelineContext } from './useMemorySystem';
import type {
  MemoryEntry,
  NarrativeMemoryRuntime, VectorMemoryItem,
  NarrativeArchiveCard,
  NarrativeConflictJudgeResult,
} from './types';
import { cosineSimilarity, normalizeVectorFact } from './vectorUtils';
import { createEmbeddingClient, resolveEmbeddingEndpoint } from './embeddingRuntime';
import { normalizeProvenance } from './normalize';
import { collectMemoryEntries } from './memoryCandidates';
import { inputRelevanceScorer } from './inputRelevance';
import { resolveThreadUpsertTarget } from './threadDedupe';
import {
  parseNarrativePayload,
  parseNarrativeArrayPayload,
  parseNarrativeIngestResult,
  parseNarrativeSummaryResult,
  parseNarrativeRetrievePlannerResult,
  parseNarrativeConflictJudgeResult,
  parseVectorQueryRewriteResult,
} from './narrativeParsers';

type MemoryStore = ReturnType<typeof import('./memoryStore').useMemoryStore.getState>;
type ConflictAction = NarrativeConflictJudgeResult['action'];
type ConflictDecisionMap = WeakMap<object, ConflictAction>;

export function buildMemoryBatchText(userText: string, assistantText: string): string {
  const parts: string[] = [];
  const user = String(userText ?? '').trim();
  const assistant = String(assistantText ?? '').trim();
  if (user) parts.push(`【玩家输入】\n${user}`);
  if (assistant) parts.push(`【AI正文】\n${assistant}`);
  return parts.join('\n\n');
}

function extractQueryTerms(inputText: string, recentContext = ''): string[] {
  const source = `${inputText}\n${recentContext.slice(-800)}`.toLowerCase();
  const terms = source
    .split(/[\s,，。！？、；："“”'‘’（）()【】\[\]\n]+/)
    .map(term => term.trim())
    .filter(term => term.length >= 2 && term.length <= 32);
  return [...new Set(terms)].slice(0, 24);
}

/** 按轮记录的剧情条目；它们描述的那一轮如果已经以原文发送，再召回就是重复。 */
const PER_ROUND_ENTRY_TYPES = new Set<MemoryEntry['type']>(['player', 'otherCharacter', 'item', 'event']);

function selectSummaryEntriesForCurrentTurn(
  entries: MemoryPipelineContext['_selectedEntries'],
  inputText: string,
  recentContext: string,
  limit: number,
  rawHistoryRounds: readonly number[] = [],
  playerName = '',
) {
  const query = `${inputText}\n${recentContext.slice(-800)}`.toLowerCase();
  const rawRounds = new Set(rawHistoryRounds);
  // 原文窗口里的轮次已经完整发送，名额留给窗口之外、模型看不到原文的旧剧情。
  const eligible = [...(entries ?? [])].filter(entry => !(PER_ROUND_ENTRY_TYPES.has(entry.type) && rawRounds.has(entry.sourceFloor)));
  // 玩家这轮直接问到的人和事（「李秋水」「冰窖」）按字面相关度加分，否则长标题、长地名式的关键词永远对不上。
  const relevance = inputRelevanceScorer(eligible, inputText, playerName);
  return eligible
    .map(entry => {
      const keywordHits = entry.keywords.filter(keyword => {
        const normalized = String(keyword ?? '').trim().toLowerCase();
        return normalized.length >= 2 && query.includes(normalized);
      }).length;
      const title = entry.title.trim().toLowerCase();
      const titleHit = title.length >= 2 && query.includes(title) ? 2 : 0;
      return { entry, score: keywordHits * 3 + titleHit + relevance(entry) };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || b.entry.savedAt - a.entry.savedAt)
    .slice(0, limit)
    .map(item => item.entry);
}

function vectorSearchText(item: VectorMemoryItem): string {
  return item.searchText?.trim()
    || [
      item.fact,
      item.summary,
      ...(Array.isArray(item.keywords) ? item.keywords : []),
      ...(Array.isArray(item.entities) ? item.entities : []),
    ].filter(Boolean).join(' ');
}

function getSourceEventId(round: number): string {
  return `turn_${Math.max(0, Math.floor(round))}`;
}

function extractAssistantText(batchText: string): string {
  const match = String(batchText ?? '').match(/【AI正文】\s*([\s\S]*)$/);
  return match?.[1]?.trim() || '';
}

function appendSourceEvent(memStore: MemoryStore, ctx: MemoryPipelineContext): string {
  const runtime = memStore.getMemoryRuntime();
  const id = getSourceEventId(ctx.floor);
  if (runtime.sourceEvents.some(event => event.id === id)) return id;
  const event = {
    id,
    round: Math.max(0, Math.floor(ctx.floor)),
    userText: String(ctx.inputText ?? ''),
    assistantText: String(ctx.assistantText ?? extractAssistantText(ctx.batchText)),
    createdAt: Date.now(),
  };
  memStore.appendSourceEvent(event);
  return id;
}

async function recallVectorFacts(memStore: MemoryStore, ctx: MemoryPipelineContext): Promise<void> {
  const config = memStore.config;
  if (!config.vectorEnabled || !config.semanticRetrieveEnabled || memStore.vectorMemory.length === 0) return;
  const embeddingEndpoint = resolveEmbeddingEndpoint(config);
  if (config.vectorRuntime !== 'local' && (!embeddingEndpoint || !config.vectorApiModel.trim())) return;
  const embeddingClient = createEmbeddingClient({
    ...config,
    vectorApiKey: config.vectorApiKey.trim() || ctx.apiConfig.apiKey,
  });

  const vectors = memStore.vectorMemory;
  const runtime = memStore.getMemoryRuntime();
  const eligible = vectors.filter(item =>
    isMemoryVisibleInRuntime(item, runtime) && item.state !== 'expired'
      && item.conflictStatus !== 'superseded'
      && item.conflictStatus !== 'rejected'
      && item.importance >= config.vectorRetrieveMinImportance
  );
  if (eligible.length === 0) return;

  // 兼容旧存档：首次启用语义检索时，补齐已有事实的 embedding。
  const missing = eligible.filter(item => !Array.isArray(item.embedding) || item.embedding.length === 0);
  if (missing.length > 0) {
    const batchSize = 64;
    for (let start = 0; start < missing.length; start += batchSize) {
      const chunk = missing.slice(start, start + batchSize);
      const embeddings = await embeddingClient.embed(chunk.map(vectorSearchText), { signal: ctx.signal });
      ctx.signal?.throwIfAborted();
      chunk.forEach((item, index) => {
        item.embedding = embeddings[index];
        item.embeddingTimestamp = Date.now();
      });
    }
    memStore.setVectorMemory(vectors);
  }

  // 有查询改写结果时用改写后的语义查询，否则用原始输入。
  const baseQuery = ctx._semanticQuery?.trim() || ctx.inputText;
  const queryText = config.vectorRetrieveUseContextQuery
    ? `${baseQuery}\n${ctx.recentContext.slice(-1000)}`
    : baseQuery;
  const [queryEmbedding] = await embeddingClient.embed([queryText], { signal: ctx.signal });
  ctx.signal?.throwIfAborted();
  if (!queryEmbedding) return;
  const scored = eligible
    .filter(item => Array.isArray(item.embedding) && item.embedding.length > 0)
    .map(item => ({ ...item, similarity: cosineSimilarity(queryEmbedding, item.embedding!) }))
    .filter(item => item.similarity >= config.vectorScoreThreshold)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, config.vectorRetrieveCandidateCount);

  let ranked = scored;
  if (
    scored.length > 1
    && (config.vectorRetrieveMode === 'cross_encoder' || config.vectorRetrieveMode === 'hybrid')
    && config.vectorRerankApiUrl.trim()
    && config.vectorRerankModel.trim()
  ) {
    const reranked = await fetchRerank({
      baseUrl: config.vectorRerankApiUrl.trim(),
      apiKey: config.vectorRerankApiKey.trim() || config.vectorApiKey.trim() || ctx.apiConfig.apiKey,
      model: config.vectorRerankModel.trim(),
    }, queryText, scored.map(vectorSearchText), { signal: ctx.signal });
    ctx.signal?.throwIfAborted();
    const scoreByIndex = new Map(reranked.map(item => [item.index, item.relevance_score]));
    ranked = scored
      .map((item, index) => ({ ...item, similarity: scoreByIndex.get(index) ?? item.similarity }))
      .sort((a, b) => b.similarity - a.similarity);
  }

  const perType = new Map<string, number>();
  ctx._selectedVectorFacts = ranked.filter(item => {
    const isHistoryIndex = item.id.startsWith('history_round_');
    const typeKey = isHistoryIndex ? '__history_index__' : item.primaryType;
    const typeLimit = isHistoryIndex
      ? Math.min(3, config.vectorRetrieveTopK)
      : config.vectorRetrieveMaxPerType;
    const count = perType.get(typeKey) ?? 0;
    if (count >= typeLimit) return false;
    perType.set(typeKey, count + 1);
    return true;
  }).slice(0, config.vectorRetrieveTopK);
}

/** 调用记忆系统 AI */
export async function callMemoryAI(
  apiConfig: MemoryApiPort,
  systemPrompt: string,
  userContent: string,
  temperature = 0.3,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<string> {
  signal?.throwIfAborted();
  // 记忆阶段沿用该阶段预设的真实 provider：provider 既决定端点拼接
  // （DeepSeek 留空地址时必须落到 /beta/chat/completions），也决定 body 适配。
  // 无脑改写成 'openai' 会让 DeepSeek 官方留空配置打到 /v1/chat/completions 并返回 405。
  const resolvedProvider = apiConfig.provider ?? 'openai';
  const budgetMs = timeoutMs ?? getRequestTimeoutMs({ ...apiConfig, provider: resolvedProvider });
  const requestConfig: ApiConfig = { ...apiConfig, provider: resolvedProvider, requestTimeoutMs: budgetMs };
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', abort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await waitForRateLimit(requestConfig, controller.signal);
    // Rate-limit cooldown is cancellable, but does not consume response time.
    timer = setTimeout(() => controller.abort(new DOMException(`记忆AI调用超时(${Math.round(budgetMs / 1000)}s)`, 'TimeoutError')), budgetMs);
    const result = await requestCompletion(
      requestConfig,
      [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }],
      { temperature, signal: controller.signal },
    );
    controller.signal.throwIfAborted();
    return result.text;
  } catch (err) {
    console.error('[记忆AI] 调用失败:', err);
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

/** 只有配置并启用了向量库时才走语义检索（查询改写 + 向量召回），与参考实现一致。 */
function semanticRecallEnabled(memStore: MemoryStore): boolean {
  const config = memStore.config;
  if (!config.vectorEnabled || !config.semanticRetrieveEnabled || memStore.vectorMemory.length === 0) return false;
  return config.vectorRuntime === 'local' || Boolean(resolveEmbeddingEndpoint(config) && config.vectorApiModel.trim());
}

/**
 * 正文生成前的本轮记忆准备（发送前检索）。
 * 1. 本地关键词召回，跳过已随正文发送原文的轮次；
 * 2. 配置了向量库时，再做查询改写与语义召回；
 * 3. 先编译一次：检索规划关闭或失败时，正文仍拿到完整的热态记忆与关键词召回；
 * 4. 启用检索规划时，由 AI 从原文窗口之外的候选里挑出本轮必须知道的记忆，再重新编译。
 * 这些结果只服务于本轮正文；正文之后不再重复检索。
 */
export async function executeMemoryPrepareForMain(memStore: MemoryStore, ctx: MemoryPipelineContext): Promise<void> {
  if (!memStore.config.enabled) return;

  const allMemories = collectAllMemoriesFromRuntime(memStore.getMemoryRuntime());
  ctx._retrievalKeywords = extractQueryTerms(ctx.inputText, ctx.recentContext);
  ctx._selectedEntries = selectSummaryEntriesForCurrentTurn(
    allMemories,
    ctx.inputText,
    ctx.recentContext,
    memStore.config.compiler.rerankSelectedTotalLimit,
    ctx.rawHistoryRounds,
    ctx.playerName,
  );
  ctx._plannerResult = undefined;
  ctx._plannerSelectedIds = [];
  ctx._finalSelectedTitles = [];
  ctx._selectedVectorFacts = undefined;
  ctx._semanticQuery = undefined;

  if (semanticRecallEnabled(memStore)) {
    await executeMemoryQueryRewrite(memStore, ctx);
    try {
      await recallVectorFacts(memStore, ctx);
    } catch (error) {
      ctx.signal?.throwIfAborted();
      if (error instanceof Error && error.name === 'AbortError') throw error;
      const message = error instanceof Error ? error.message : String(error);
      if (!memStore.config.retrieval.vectorFallbackEnabled) {
        ctx._degradedStages = [...(ctx._degradedStages || []), 'memory_vector_strict_failure'];
        throw error;
      }
      memStore.appendRetrieveDebugLog({ kind: 'vector_recall', message, mode: 'error' });
      console.warn('[向量召回] 失败，已降级为本地关键词记忆:', message);
      ctx._degradedStages = [...(ctx._degradedStages || []), 'memory_vector'];
    }
  }

  await executeMemoryCompile(memStore, ctx);

  if (!memStore.config.retrieval.plannerEnabled) {
    recordRetrievePlan(memStore, ctx, [], `发送前检索规划已关闭：关键词召回 ${ctx._selectedEntries.length} 条`);
    return;
  }
  if (allMemories.length === 0 || !ctx.inputText.trim()) return;
  if (await executeMemoryRetrievePlan(memStore, ctx, allMemories)) {
    await executeMemoryMultiRound(memStore, ctx);
    await executeMemoryCompile(memStore, ctx);
  }
}

function uniqueVersionId(list: readonly object[], sourceId: string, currentRound: number): string {
  const baseId = `${sourceId}@${currentRound}`;
  let candidate = baseId;
  let suffix = 2;
  while (list.some(item => (item as Record<string, unknown>).id === candidate)) {
    candidate = `${baseId}@${suffix++}`;
  }
  return candidate;
}

/** Apply one semantic judge decision without assuming a specific memory-card status enum. */
export function applyMemoryConflictDecision<T extends object>(
  runtimeList: T[],
  existingIndex: number,
  decision: Pick<NarrativeConflictJudgeResult, 'action' | 'confidence'>,
  currentRound: number,
  supersededStatus?: string,
): void {
  const existing = runtimeList[existingIndex];
  if (!existing) return;
  const record = existing as Record<string, unknown>;
  if (decision.action === 'mark_expired' || decision.action === 'supersede_current') {
    const archivedId = typeof record.id === 'string' && record.id
      ? uniqueVersionId(runtimeList, record.id, currentRound)
      : undefined;
    runtimeList[existingIndex] = {
      ...record,
      ...(archivedId ? { id: archivedId } : {}),
      ...(supersededStatus ? { status: supersededStatus } : {}),
      conflictStatus: 'superseded',
      validUntilRound: currentRound,
    } as T;
    return;
  }
  if (decision.action === 'update_current') {
    runtimeList[existingIndex] = {
      ...record,
      conflictStatus: 'disputed',
      confidence: Math.max(Number(record.confidence) || 0.5, decision.confidence),
    } as T;
  }
}

// ─── 阶段1: 记忆写入（带重试）───

export async function executeMemoryWrite(memStore: MemoryStore, ctx: MemoryPipelineContext): Promise<void> {
  const sourceEventId = appendSourceEvent(memStore, ctx);
  const baseline = structuredClone(memStore.getMemoryRuntime());
  const runtime = structuredClone(baseline);
  const expectedVersion = memStore.getRuntimeVersion();
  const templates = memStore.config.narrativePromptTemplates;
  const retryCount = memStore.config.writePipeline.retryCount ?? 2;
  const retryDelayMs = memStore.config.writePipeline.retryDelayMs ?? 1200;
  const maxAttempts = retryCount + 1;

  const finishLoading = memStore.beginLoading('正在写入叙事记忆...');
  runtime.lastIngestAttemptAt = Date.now();

  let lastError: Error | null = null;

  try {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const referenceBlock = buildIngestReferenceBlock(runtime, ctx.playerName);
        const prompt = templates.ingest
          .replace(/\{\{玩家名字\}\}/g, ctx.playerName)
          .replace(/\{\{叙事写入参考\}\}/g, referenceBlock)
          .replace(/\{\{剧情原文\}\}/g, ctx.batchText);

        const rawResult = await callMemoryAI(ctx.writeApiConfig ?? ctx.apiConfig, prompt, '请分析上述剧情并输出结构化叙事记忆 JSON。', 0.3, ctx.signal);
        const parsed = annotateNarrativeDiscoveries(runtime, parseNarrativeIngestResult(rawResult) as unknown as Record<string, unknown>, sourceEventId, ctx.floor);
        const conflictDecisions: ConflictDecisionMap = new WeakMap();

        // 冲突裁决覆盖全部结构化对象；裁决失败时仍由 versionedUpsert 保留历史。
        if (memStore.config.writePipeline.conflictJudgeEnabled) {
          const conflictTasks: Array<() => Promise<void>> = [];
          type MemoryRecord = Record<string, unknown>;
          const sameIdOr = (left: MemoryRecord, right: MemoryRecord, fields: string[]) =>
            Boolean(left.id && right.id && left.id === right.id)
              || fields.every(field => left[field] != null && left[field] === right[field]);
          const specs: Array<{
            key: string;
            runtimeList: MemoryRecord[];
            matchFields: string[];
            supersededStatus?: string;
          }> = [
            { key: 'threadUpserts', runtimeList: runtime.activeThreads as unknown as MemoryRecord[], matchFields: ['title'], supersededStatus: 'superseded' },
            { key: 'stateSlotUpserts', runtimeList: runtime.stateSlots as unknown as MemoryRecord[], matchFields: ['scopeType', 'scopeId', 'slotType'], supersededStatus: 'expired' },
            { key: 'relationUpserts', runtimeList: runtime.relationEdges as unknown as MemoryRecord[], matchFields: ['sourceEntityId', 'targetEntityId', 'relationType'], supersededStatus: 'changed' },
            { key: 'relationNetworkUpserts', runtimeList: runtime.relationNetwork as unknown as MemoryRecord[], matchFields: ['sourceEntityId', 'targetEntityId', 'relationType'], supersededStatus: 'superseded' },
            { key: 'eventCandidates', runtimeList: runtime.eventCards as unknown as MemoryRecord[], matchFields: ['title'], supersededStatus: 'cold' },
            { key: 'entityPatches', runtimeList: runtime.entityCards as unknown as MemoryRecord[], matchFields: ['name'] },
            { key: 'archiveHints', runtimeList: runtime.archiveCards as unknown as MemoryRecord[], matchFields: ['title'] },
          ];

          const checkConflict = (spec: typeof specs[number]) => {
            const incomingList = parsed[spec.key] as Array<MemoryRecord | null> | undefined;
            if (!Array.isArray(incomingList)) return;
            for (let i = 0; i < incomingList.length; i++) {
              const incoming = incomingList[i];
              if (!incoming) continue;
              const existingIndex = spec.runtimeList.findIndex(existing =>
                existing.conflictStatus !== 'superseded'
                && existing.conflictStatus !== 'rejected'
                && existing.validUntilRound == null
                && sameMemoryVisibility(existing, incoming)
                && sameIdOr(existing, incoming, spec.matchFields)
              );
              if (existingIndex >= 0) {
                conflictTasks.push(async () => {
                  try {
                    const existing = spec.runtimeList[existingIndex];
                    const judgePrompt = templates.conflictJudge
                      .replace(/\{\{玩家名字\}\}/g, ctx.playerName)
                      .replace(/\{\{currentObject\}\}/g, JSON.stringify(existing))
                      .replace(/\{\{incomingObject\}\}/g, JSON.stringify(incoming));
                    const judgeRaw = await callMemoryAI(ctx.conflictJudgeApiConfig ?? ctx.apiConfig, judgePrompt, '请裁决冲突，输出 JSON。', 0.3, ctx.signal);
                    const judgeResult = parseNarrativeConflictJudgeResult(judgeRaw);
                    if (judgeResult.action === 'reject_incoming') {
                      incomingList[i] = null;
                    } else {
                      conflictDecisions.set(incoming, judgeResult.action);
                      if (judgeResult.action === 'mark_expired' || judgeResult.action === 'supersede_current') {
                        if (incoming.previousVersionId == null && typeof existing.id === 'string') {
                          incoming.previousVersionId = existing.id;
                        }
                        applyMemoryConflictDecision(spec.runtimeList, existingIndex, judgeResult, ctx.floor, spec.supersededStatus);
                      }
                    }
                  } catch (error) {
                    ctx.signal?.throwIfAborted();
                    if (error instanceof Error && error.name === 'AbortError') throw error;
                    // 裁决不可用时保留双方，避免一次 AI 失败静默覆盖旧事实。
                    conflictDecisions.set(incoming, 'keep_both');
                  }
                });
              }
            }
          };

          specs.forEach(checkConflict);

          if (conflictTasks.length > 0) {
            await Promise.all(conflictTasks.map(t => t()));
            for (const spec of specs) {
              const incomingList = parsed[spec.key];
              if (Array.isArray(incomingList)) parsed[spec.key] = incomingList.filter(Boolean);
            }
          }
        }

        applyIngestToRuntime(runtime, parsed, [sourceEventId], ctx.floor, conflictDecisions);
        runtime.lastIngestCursor = Math.max(runtime.lastIngestCursor, ctx.floor);
        if (runtime.lastIngestFailure?.status === 'active') {
          runtime.lastIngestFailure = {
            ...runtime.lastIngestFailure,
            status: 'resolved',
            resolvedAt: Date.now(),
          };
        }
        memStore.commitMemoryRuntime(runtime, expectedVersion, baseline);
        memStore.appendWriteDebugLog({ kind: 'ingest', message: '写入完成', sourceStartIndex: ctx.floor, sourceEndIndex: ctx.floor });
        return; // 成功，退出
      } catch (err: unknown) {
        ctx.signal?.throwIfAborted();
        if (err instanceof Error && err.name === 'AbortError') throw err;
        lastError = err instanceof Error ? err : new Error(String(err));
        console.warn(`[记忆写入] 第 ${attempt}/${maxAttempts} 次尝试失败:`, lastError.message);

        if (attempt < maxAttempts) {
          // 等待后重试
          await abortableDelay(retryDelayMs, ctx.signal);
        }
      }
    }

    // 所有重试都失败
    const errorMessage = lastError?.message || '写入失败';
    runtime.lastIngestFailure = {
      occurredAt: Date.now(),
      message: errorMessage,
      sourceStartIndex: ctx.floor,
      sourceEndIndex: ctx.floor,
      cursor: runtime.lastIngestCursor,
      pendingCount: 1,
      attempt: maxAttempts,
      maxAttempts,
      source: 'post_assistant_turn',
      status: 'active',
      resolvedAt: 0,
    };
    memStore.commitMemoryRuntime(runtime, expectedVersion, baseline);
    memStore.appendWriteDebugLog({ kind: 'ingest', message: `写入失败: ${errorMessage}`, mode: 'error', sourceStartIndex: ctx.floor, sourceEndIndex: ctx.floor });
    console.error('[记忆写入] 所有重试都失败:', errorMessage);
    throw new Error(`记忆写入失败: ${errorMessage}`);
  } finally {
    finishLoading();
  }
}

// ─── 阶段2: 摘要保存（带重试）───

export async function executeMemorySummary(memStore: MemoryStore, ctx: MemoryPipelineContext): Promise<void> {
  if (!memStore.config.writePipeline.saveSummaryAfterIngest) return;
  const templates = memStore.config.narrativePromptTemplates;
  const retryCount = memStore.config.writePipeline.retryCount ?? 2;
  const retryDelayMs = memStore.config.writePipeline.retryDelayMs ?? 1200;
  const maxAttempts = retryCount + 1;

  const finishLoading = memStore.beginLoading('正在保存剧情摘要...');

  try {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const prompt = templates.summary
          .replace(/\{\{玩家名字\}\}/g, ctx.playerName)
          .replace(/\{\{batchText\}\}/g, ctx.batchText);

        const rawResult = await callMemoryAI(ctx.summaryApiConfig ?? ctx.apiConfig, prompt, '请为当前剧情批次产出结构化摘要 JSON。', 0.3, ctx.signal);
        const parsed = parseNarrativeSummaryResult(rawResult);
        const savedAt = Date.now();
        const sourceEventId = appendSourceEvent(memStore, ctx);
        const attachSource = (items: typeof parsed.playerMemories) => items.map(item => ({
          ...item,
          sourceType: item.sourceType ?? 'summary' as const,
          layer: item.layer ?? 'summary' as const,
          confidence: Number.isFinite(item.confidence) ? item.confidence : 0.5,
          sourceStartIndex: item.sourceStartIndex ?? ctx.floor,
          sourceEndIndex: item.sourceEndIndex ?? ctx.floor,
          validFromRound: item.validFromRound ?? ctx.floor,
          validUntilRound: item.validUntilRound ?? null,
          sourceEventIds: [...new Set([...(item.sourceEventIds || []), sourceEventId])],
        }));

        memStore.appendSummarySaveRecord({
          savedAt, status: 'success', sourceStartIndex: ctx.floor, sourceEndIndex: ctx.floor,
          sourceEventIds: [sourceEventId],
          applyResult: { otherCharacterCount: parsed.otherCharacterMemories.length, playerCount: parsed.playerMemories.length, itemCount: parsed.itemMemories.length },
          summaryData: { otherCharacterMemories: attachSource(parsed.otherCharacterMemories), playerMemories: attachSource(parsed.playerMemories), itemMemories: attachSource(parsed.itemMemories) },
        });
        memStore.bumpRuntimeVersion();
        return; // 成功，退出
      } catch (err: unknown) {
        ctx.signal?.throwIfAborted();
        if (err instanceof Error && err.name === 'AbortError') throw err;
        lastError = err instanceof Error ? err : new Error(String(err));
        console.warn(`[摘要保存] 第 ${attempt}/${maxAttempts} 次尝试失败:`, lastError.message);

        if (attempt < maxAttempts) {
          await abortableDelay(retryDelayMs, ctx.signal);
        }
      }
    }

    // 所有重试都失败
    const errorMessage = lastError?.message || '摘要保存失败';
    memStore.appendWriteDebugLog({ kind: 'summary', message: `摘要保存失败: ${errorMessage}`, mode: 'error' });
    console.error('[摘要保存] 所有重试都失败:', errorMessage);
    throw new Error(`摘要保存失败: ${errorMessage}`);
  } finally {
    finishLoading();
  }
}

// ─── 阶段3: 向量提取 ───

export async function executeMemoryVector(memStore: MemoryStore, ctx: MemoryPipelineContext): Promise<void> {
  if (!memStore.config.vectorEnabled) return;
  const templates = memStore.config.narrativePromptTemplates;
  const finishLoading = memStore.beginLoading('正在提取向量事实...');

  try {
    const prompt = templates.vectorExtract
      .replace(/\{\{玩家名字\}\}/g, ctx.playerName)
      .replace(/\{\{剧情原文\}\}/g, ctx.batchText);

    const rawResult = await callMemoryAI(ctx.vectorApiConfig ?? ctx.apiConfig, prompt, '请提取长期事实，输出 JSON 数组。', 0.3, ctx.signal);
    const factsArray = parseNarrativeArrayPayload(rawResult);
    const sourceEventId = appendSourceEvent(memStore, ctx);

    let vectorItems: VectorMemoryItem[] = factsArray
      .map((item: unknown, index: number) => {
        const fact = normalizeVectorFact(item);
        if (!fact) return null;
        return {
          ...fact,
          id: `vec_${ctx.floor}_${index}`,
          sourceStartIndex: ctx.floor,
          sourceEndIndex: ctx.floor,
          createdAt: Date.now(),
          sourceEventIds: [...new Set([...(fact.sourceEventIds || []), sourceEventId])],
          searchText: [fact.fact, ...fact.keywords, ...fact.entities].join(' '),
        } as VectorMemoryItem;
      })
      .filter((item): item is VectorMemoryItem => item != null);

    // 本地模型或真实 Embedding 服务可用时写入向量；失败仍保留文本事实供关键词兜底。
    const config = memStore.config;
    const embeddingEndpoint = resolveEmbeddingEndpoint(config);
    const canEmbed = config.vectorRuntime === 'local'
      || Boolean(embeddingEndpoint && config.vectorApiModel.trim());
    if (vectorItems.length > 0 && config.semanticRetrieveEnabled && canEmbed) {
      try {
        const embeddings = await createEmbeddingClient({
          ...config,
          vectorApiKey: config.vectorApiKey.trim() || ctx.apiConfig.apiKey,
        }).embed(vectorItems.map(vectorSearchText), { signal: ctx.signal });
        const embeddedAt = Date.now();
        vectorItems = vectorItems.map((item, index) => ({
          ...item,
          embedding: embeddings[index],
          embeddingTimestamp: embeddedAt,
        }));
      } catch (error) {
        ctx.signal?.throwIfAborted();
        if (error instanceof Error && error.name === 'AbortError') throw error;
        const message = error instanceof Error ? error.message : String(error);
        memStore.appendWriteDebugLog({ kind: 'vector_embedding', message, mode: 'error' });
        console.warn('[向量写入] Embedding 失败，已保留文本事实:', message);
      }
    }

    memStore.appendVectorMemories(vectorItems);
    memStore.bumpRuntimeVersion();
  } finally {
    finishLoading();
  }
}

// ─── 阶段4: 查询改写 ───

export async function executeMemoryQueryRewrite(memStore: MemoryStore, ctx: MemoryPipelineContext): Promise<void> {
  const rConfig = memStore.config.retrieval;
  if (!rConfig.useQueryRewrite) return;

  const templates = memStore.config.narrativePromptTemplates;
  const finishLoading = memStore.beginLoading('正在查询改写...');

  try {
    const qrPrompt = fillPlannerTemplate(templates.queryRewrite, {
      玩家名字: ctx.playerName,
      inputText: ctx.inputText,
      recentContext: ctx.recentContext.slice(-800),
      entityTerms: '',
      timeTerms: '',
    });
    const qrRaw = await callMemoryAI(ctx.retrievalApiConfig ?? ctx.apiConfig, qrPrompt, '请分析当前输入并输出查询改写 JSON。', 0.3, ctx.signal, PLANNER_TIMEOUT_MS);
    const qrResult = parseVectorQueryRewriteResult(qrRaw);
    // 改写得到的词语级关键词排在前面；本地切出的词保留在后面兜底。
    ctx._retrievalKeywords = [...new Set([...qrResult.retrievalKeywords, ...(ctx._retrievalKeywords ?? [])])].slice(0, 32);
    ctx._semanticQuery = qrResult.semanticQuery || ctx.inputText;
  } catch (err: unknown) {
    ctx.signal?.throwIfAborted();
    if (err instanceof Error && err.name === 'AbortError') throw err;
    const message = err instanceof Error ? err.message : '查询改写失败';
    console.warn('[查询改写] 失败:', message);
    ctx._semanticQuery = ctx.inputText;
    ctx._degradedStages = ctx._degradedStages || [];
    ctx._degradedStages.push('memory_query_rewrite');
  } finally {
    finishLoading();
  }
}

// ─── 阶段5: 发送前检索规划 ───

/** 完整候选里每条摘要最多保留的字数。 */
const PLANNER_SUMMARY_MAX_CHARS = 160;
/** 候选列表的总长度安全上限：「标题候选上限」设为 -1 时，单次请求也不会随存档无限增长。 */
const PLANNER_CANDIDATE_CHAR_BUDGET = 40_000;
/** 与本轮输入字面相关、排到候选最前面的条数上限。 */
const PLANNER_RELEVANT_FIRST_LIMIT = 40;
/** 正文要等规划返回才发出，所以单独限制它的等待时间；超时就退回关键词召回。 */
const PLANNER_TIMEOUT_MS = 90_000;
/** 给规划器看的最近原文长度。完整原文已随正文发送，这里只需让它知道眼下的情境。 */
const PLANNER_RECENT_CONTEXT_CHARS = 2_500;
/** 给规划器看的热编译文本长度。 */
const PLANNER_COMPILED_CONTEXT_CHARS = 4_000;

const ENTRY_TYPE_LABELS: Record<MemoryEntry['type'], string> = {
  player: '主角记忆', otherCharacter: '角色记忆', item: '物品记忆', thread: '剧情线', state: '状态',
  relation: '关系', event: '事件', entity: '实体', archive: '归档',
};

function clipText(text: unknown, max: number): string {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function normalizeTitle(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, '').trim();
}

function isCoveredByRawHistory(entry: MemoryEntry, rawRounds: ReadonlySet<number>): boolean {
  return PER_ROUND_ENTRY_TYPES.has(entry.type) && rawRounds.has(entry.sourceFloor);
}

/** 已经进入热态层的条目不再交给规划器，避免它把名额花在已注入的内容上。 */
function hotEntryIds(hotIds: MemoryPipelineContext['_compiledHotIds']): Set<string> {
  const ids = new Set<string>();
  for (const key of ['threads', 'events', 'entities', 'relations'] as const) {
    for (const id of hotIds?.[key] ?? []) ids.add(id);
  }
  for (const id of hotIds?.relationNetwork ?? []) ids.add(`network:${id}`);
  return ids;
}

/** 规划器候选：原文窗口之外、尚未进入热态层的当前记忆，新的在前；前 N 条带摘要，其余只带标题与关键词。 */
function buildPlannerCandidates(memStore: MemoryStore, ctx: MemoryPipelineContext, allMemories: MemoryEntry[]) {
  const rConfig = memStore.config.retrieval;
  const rawRounds = new Set(ctx.rawHistoryRounds ?? []);
  const hot = hotEntryIds(ctx._compiledHotIds);
  const recentFirst = allMemories.filter(entry => !isCoveredByRawHistory(entry, rawRounds) && !hot.has(entry.id));
  // 候选按新旧排列，长存档里最早的记忆会被字数上限挤掉；玩家这轮直接问到的那些先列出来，规划器才看得见。
  const relevance = inputRelevanceScorer(recentFirst, ctx.inputText, ctx.playerName);
  const relevant = recentFirst.map(entry => ({ entry, score: relevance(entry) })).filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score).slice(0, PLANNER_RELEVANT_FIRST_LIMIT).map(item => item.entry);
  const relevantSet = new Set(relevant);
  const pool = [...relevant, ...recentFirst.filter(entry => !relevantSet.has(entry))];
  const fullLimit = Math.max(1, Math.floor(Number(rConfig.plannerCandidateLimit) || 200));
  const rawTitleOnly = Number(rConfig.plannerTitleOnlyLimit);
  const titleOnlyLimit = Number.isFinite(rawTitleOnly) && rawTitleOnly >= 0 ? Math.floor(rawTitleOnly) : Infinity;
  const lines: string[] = [];
  const listed: MemoryEntry[] = [];
  let chars = 0;
  for (const [index, entry] of pool.entries()) {
    const full = index < fullLimit;
    if (!full && index - fullLimit >= titleOnlyLimit) break;
    const parts = [`[${listed.length}] ${entry.title}`];
    if (entry.sourceFloor > 0) parts.push(`第${entry.sourceFloor}轮`);
    parts.push(ENTRY_TYPE_LABELS[entry.type] ?? entry.type);
    if (full && entry.summary && entry.summary !== entry.title) parts.push(`摘要：${clipText(entry.summary, PLANNER_SUMMARY_MAX_CHARS)}`);
    const keywords = entry.keywords.slice(0, full ? 6 : 4).join('、');
    if (keywords) parts.push(`关键词：${keywords}`);
    const line = parts.join('｜');
    if (chars + line.length + 1 > PLANNER_CANDIDATE_CHAR_BUDGET) break;
    lines.push(line);
    listed.push(entry);
    chars += line.length + 1;
  }
  return { pool, listed, text: lines.join('\n') };
}

function describeSummaryHistory(runtime: NarrativeMemoryRuntime, rawHistoryRounds: readonly number[] = []): string {
  const records = runtime.summarySaveHistory.filter(record => record.status !== 'error');
  if (records.length === 0) return '暂无摘要记录';
  const rounds = records.map(record => Number(record.sourceStartIndex)).filter(Number.isFinite);
  const parts = [`共 ${records.length} 层摘要${rounds.length > 0 ? `（第 ${Math.min(...rounds)}–${Math.max(...rounds)} 轮）` : ''}，每层的主角、角色、物品记忆已拆成候选条目`];
  if (rawHistoryRounds.length > 0) {
    parts.push(`第 ${Math.min(...rawHistoryRounds)}–${Math.max(...rawHistoryRounds)} 轮的原文已随正文发送，候选里不再列出这些轮次的逐轮记录`);
  }
  return parts.join('；');
}

function describeCompiledSections(runtime: NarrativeMemoryRuntime, hotIds: MemoryPipelineContext['_compiledHotIds']): string {
  const pick = <T extends { id: string }>(items: T[], ids: string[] | undefined, label: (item: T) => string) =>
    (ids ?? []).map(id => items.find(item => item.id === id)).filter((item): item is T => Boolean(item)).map(label);
  const scene = runtime.sceneAnchor;
  return JSON.stringify({
    场景: scene ? [scene.locationLabel, scene.timeLabel].filter(Boolean).join('｜') : '',
    热态线程: pick(runtime.activeThreads, hotIds?.threads, item => item.title),
    热态事件: pick(runtime.eventCards, hotIds?.events, item => item.title),
    热态实体: pick(runtime.entityCards, hotIds?.entities, item => item.name),
  });
}

/** 一次性替换模板变量；用函数替换，避免正文里的 `$` 被当成替换占位符。 */
function fillPlannerTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{([^{}]+)\}\}/g, (match, key: string) => Object.hasOwn(vars, key) ? vars[key] : match);
}

function plannerTemplateVars(memStore: MemoryStore, ctx: MemoryPipelineContext): Record<string, string> {
  const runtime = memStore.getMemoryRuntime();
  return {
    玩家名字: ctx.playerName,
    inputText: ctx.inputText,
    recentContext: ctx.recentContext.slice(-PLANNER_RECENT_CONTEXT_CHARS) || '无',
    compiledNarrativeContext: clipText(ctx._compiledContext, PLANNER_COMPILED_CONTEXT_CHARS) || '无',
    compiledNarrativeSections: describeCompiledSections(runtime, ctx._compiledHotIds),
    semanticAnalysis: ctx._semanticQuery?.trim() || '无',
    summaryHistory: describeSummaryHistory(runtime, ctx.rawHistoryRounds),
    memoryCandidates: ctx._candidateList || '无候选',
  };
}

/** 规划器按标题点名；先找逐字相同的标题，再接受较长标题之间的包含关系。 */
function resolvePlannerTitles(titles: readonly string[], listed: readonly MemoryEntry[]): MemoryEntry[] {
  const resolved: MemoryEntry[] = [];
  for (const raw of titles) {
    const title = normalizeTitle(String(raw ?? '').replace(/^\s*\[\d+\]\s*/, '').split('｜')[0]);
    if (!title) continue;
    const entry = listed.find(item => normalizeTitle(item.title) === title)
      ?? (title.length >= 4 ? listed.find(item => {
        const candidate = normalizeTitle(item.title);
        return candidate.length >= 4 && (candidate.includes(title) || title.includes(candidate));
      }) : undefined);
    if (entry && !resolved.some(item => item.id === entry.id)) resolved.push(entry);
  }
  return resolved;
}

/** 规划之后的关键词补召回：候选关键词被规划关键词覆盖的比例达到阈值时追加（阈值 0 表示关闭）。 */
function keywordSupplement(pool: readonly MemoryEntry[], exclude: ReadonlySet<string>, plannerKeywords: readonly string[], thresholdPercent: number): MemoryEntry[] {
  const threshold = Number(thresholdPercent) / 100;
  const query = plannerKeywords.map(keyword => keyword.trim().toLowerCase()).filter(keyword => keyword.length >= 2);
  if (!(threshold > 0) || query.length === 0) return [];
  return pool
    .filter(entry => !exclude.has(entry.id))
    .map(entry => {
      const keywords = entry.keywords.map(keyword => keyword.trim().toLowerCase()).filter(Boolean);
      const matched = keywords.filter(keyword => query.some(item => item.includes(keyword) || keyword.includes(item))).length;
      return { entry, ratio: keywords.length > 0 ? matched / keywords.length : 0 };
    })
    .filter(item => item.ratio >= threshold)
    .sort((a, b) => b.ratio - a.ratio)
    .map(item => item.entry);
}

function uniqueEntries(entries: readonly MemoryEntry[]): MemoryEntry[] {
  const ids = new Set<string>();
  const titles = new Set<string>();
  return entries.filter(entry => {
    const title = normalizeTitle(entry.title);
    if (ids.has(entry.id) || (title && titles.has(title))) return false;
    ids.add(entry.id);
    if (title) titles.add(title);
    return true;
  });
}

function selectionMode(entry: MemoryEntry, ctx: MemoryPipelineContext, supplementIds: ReadonlySet<string>): string {
  if (ctx._plannerSelectedIds?.includes(entry.id)) return 'AI规划';
  return supplementIds.has(entry.id) ? '关键词补充' : '关键词召回';
}

function recordRetrievePlan(memStore: MemoryStore, ctx: MemoryPipelineContext, listed: readonly MemoryEntry[], strategy: string, supplementIds: ReadonlySet<string> = new Set()): void {
  const selected = ctx._selectedEntries ?? [];
  memStore.setRetrievePlan({
    plannedAt: Date.now(),
    candidates: listed.map(entry => ({ title: entry.title, source: entry.type })),
    selectedTitles: selected.map(entry => entry.title),
    selectedModes: selected.map(entry => selectionMode(entry, ctx, supplementIds)),
    strategy,
  });
}

/**
 * 发送前检索规划：让 AI 从原文窗口之外的候选里挑出本轮必须知道的记忆。
 * 选中的条目排在关键词召回之前；失败时保留关键词召回结果并记为降级，返回 false。
 */
export async function executeMemoryRetrievePlan(memStore: MemoryStore, ctx: MemoryPipelineContext, allMemories?: MemoryEntry[]): Promise<boolean> {
  const memories = allMemories ?? collectAllMemoriesFromRuntime(memStore.getMemoryRuntime());
  if (memories.length === 0) return false;
  const rConfig = memStore.config.retrieval;
  const finishLoading = memStore.beginLoading('正在整理发送前记忆...');
  const candidates = buildPlannerCandidates(memStore, ctx, memories);
  ctx._candidateList = candidates.text;
  ctx._allMemories = candidates.listed;
  const localEntries = [...(ctx._selectedEntries ?? [])];

  try {
    if (candidates.listed.length === 0) {
      recordRetrievePlan(memStore, ctx, [], `原文窗口之外暂无候选：关键词召回 ${localEntries.length} 条`);
      return false;
    }
    const prompt = fillPlannerTemplate(memStore.config.narrativePromptTemplates.retrievePlanner, plannerTemplateVars(memStore, ctx));
    const api = ctx.retrievalApiConfig ?? ctx.apiConfig;
    const timeoutMs = Math.min(getRequestTimeoutMs({ ...api, provider: api.provider ?? 'openai' } as ApiConfig), PLANNER_TIMEOUT_MS);
    const raw = await callMemoryAI(api, prompt, '请规划需要注入的记忆，输出 JSON。', 0.3, ctx.signal, timeoutMs);
    const plannerResult = parseNarrativeRetrievePlannerResult(raw);
    const plannerEntries = resolvePlannerTitles(plannerResult.items.map(item => item.title), candidates.listed);
    const supplement = keywordSupplement(
      candidates.pool,
      new Set([...plannerEntries, ...localEntries].map(entry => entry.id)),
      plannerResult.retrievalKeywords,
      rConfig.keywordRecallThreshold,
    );
    ctx._plannerResult = plannerResult;
    ctx._finalSelectedTitles = plannerEntries.map(entry => entry.title);
    ctx._plannerSelectedIds = plannerEntries.map(entry => entry.id);
    ctx._selectedEntries = uniqueEntries([...plannerEntries, ...localEntries, ...supplement]);
    // 规划器给出的是词语级关键词，比本地按标点切出的整句更适合中文的查询扩展层。
    ctx._retrievalKeywords = [...new Set([...plannerResult.retrievalKeywords, ...(ctx._retrievalKeywords ?? [])])].slice(0, 32);
    recordRetrievePlan(
      memStore,
      ctx,
      candidates.listed,
      `AI规划 ${plannerEntries.length} 条 + 关键词召回 ${localEntries.length} 条 + 关键词补充 ${supplement.length} 条（候选 ${candidates.listed.length}/${candidates.pool.length}）`,
      new Set(supplement.map(entry => entry.id)),
    );
    return true;
  } catch (err: unknown) {
    ctx.signal?.throwIfAborted();
    if (err instanceof Error && err.name === 'AbortError') throw err;
    const message = err instanceof Error ? err.message : '检索规划失败';
    console.warn('[检索规划] 失败，已退回关键词召回:', message);
    memStore.appendRetrieveDebugLog({ kind: 'retrieve_plan', message, mode: 'error' });
    ctx._selectedEntries = localEntries;
    recordRetrievePlan(memStore, ctx, candidates.listed, `检索规划失败，已退回关键词召回 ${localEntries.length} 条：${message}`);
    ctx._degradedStages = [...(ctx._degradedStages || []), 'memory_retrieve_plan'];
    return false;
  } finally {
    finishLoading();
  }
}

// ─── 阶段6: 多轮补充（可选） ───

export async function executeMemoryMultiRound(memStore: MemoryStore, ctx: MemoryPipelineContext): Promise<void> {
  const rConfig = memStore.config.retrieval;
  if (!rConfig.multiRoundEnabled || !ctx._plannerResult) return;

  const templates = memStore.config.narrativePromptTemplates;
  const listed = ctx._allMemories ?? [];
  const finishLoading = memStore.beginLoading('正在多轮补充...');

  try {
    const maxRounds = Math.max(2, Math.floor(Number(rConfig.multiRoundMaxRounds) || 3));
    let previousResults = ctx._plannerResult.items.map(item => `${item.title}: ${item.reason || ''}`).join('\n');
    const added: MemoryEntry[] = [];

    for (let round = 2; round <= maxRounds; round++) {
      try {
        const template = round === maxRounds ? templates.multiRoundRetrievePlannerFinal : templates.multiRoundRetrievePlanner;
        const prompt = fillPlannerTemplate(template, {
          ...plannerTemplateVars(memStore, ctx),
          currentRound: String(round),
          maxRounds: String(maxRounds),
          previousResults,
        });
        const multiRaw = await callMemoryAI(ctx.retrievalApiConfig ?? ctx.apiConfig, prompt, '请补充遗漏的记忆，输出 JSON。', 0.3, ctx.signal, PLANNER_TIMEOUT_MS);
        const multiResult = parseNarrativeRetrievePlannerResult(multiRaw);
        const entries = resolvePlannerTitles(multiResult.items.map(item => item.title), listed)
          .filter(entry => !(ctx._selectedEntries ?? []).some(selected => selected.id === entry.id) && !added.some(item => item.id === entry.id));
        if (entries.length === 0) break;
        added.push(...entries);
        previousResults += '\n' + multiResult.items.map(item => `${item.title}: ${item.reason || ''}`).join('\n');
      } catch (roundErr) {
        ctx.signal?.throwIfAborted();
        if (roundErr instanceof Error && roundErr.name === 'AbortError') throw roundErr;
        console.warn('[多轮补充] 单轮失败，提前终止:', roundErr instanceof Error ? roundErr.message : roundErr);
        break;
      }
    }

    if (added.length > 0) {
      const plannerCount = ctx._plannerSelectedIds?.length ?? 0;
      const selected = ctx._selectedEntries ?? [];
      ctx._plannerSelectedIds = [...(ctx._plannerSelectedIds ?? []), ...added.map(entry => entry.id)];
      ctx._finalSelectedTitles = [...(ctx._finalSelectedTitles ?? []), ...added.map(entry => entry.title)];
      ctx._selectedEntries = uniqueEntries([...selected.slice(0, plannerCount), ...added, ...selected.slice(plannerCount)]);
    }
  } finally {
    finishLoading();
  }
}

// ─── 阶段7: 上下文编译 ───

/** 「本轮检索到的长期记忆」的总长度上限，避免长存档把系统提示撑爆。 */
const RECALL_BUDGET_CHARS = 3_600;
/** 单条召回记忆的摘要长度上限。 */
const RECALL_LINE_MAX_CHARS = 300;

export async function executeMemoryCompile(memStore: MemoryStore, ctx: MemoryPipelineContext): Promise<void> {
  const { formatRuntimeToCompiledText, DEFAULT_COMPILE_BUDGET } = await import('./compileFormatter');
  const runtime = memStore.getMemoryRuntime();

  // 提取查询关键词：优先使用检索阶段产出的关键词，否则从用户输入分词
  const queryKeywords = ctx._retrievalKeywords?.length
    ? ctx._retrievalKeywords
    : ctx.inputText.split(/[\s,，。！？、；：""''（）【】\n]+/).filter(w => w.length >= 2);

  const result = formatRuntimeToCompiledText(runtime, queryKeywords, DEFAULT_COMPILE_BUDGET, ctx.resourceState);
  ctx._compiledHotIds = result.hotIds;

  // 选中顺序即优先级：AI 规划在前，关键词召回其次；超出预算的条目跳过，输出时再按轮次排列。
  const candidates = [
    ...(ctx._selectedEntries ?? [])
      .filter(entry => isMemoryVisibleInRuntime(entry, runtime))
      .slice(0, memStore.config.compiler.rerankSelectedTotalLimit)
      .map((entry, order) => ({
        floor: entry.sourceFloor,
        order,
        text: `- ${entry.sourceFloor > 0 ? `[第${entry.sourceFloor}轮] ` : ''}${entry.title}：${clipText(entry.summary, RECALL_LINE_MAX_CHARS)}`,
      })),
    ...(ctx._selectedVectorFacts ?? [])
      .filter(entry => isMemoryVisibleInRuntime(entry, runtime))
      .slice(0, memStore.config.vectorRetrieveTopK)
      .map((entry, order) => {
        const fact = String(entry.fact ?? '').trim();
        return { floor: Number.MAX_SAFE_INTEGER, order, text: `- [长期事实] ${fact.length > 900 ? `${fact.slice(0, 900)}…` : fact}` };
      }),
  ];
  const kept: typeof candidates = [];
  let recallChars = 0;
  for (const line of candidates) {
    if (kept.length > 0 && recallChars + line.text.length > RECALL_BUDGET_CHARS) continue;
    kept.push(line);
    recallChars += line.text.length;
  }
  kept.sort((a, b) => a.floor - b.floor || a.order - b.order);
  const recallText = kept.length > 0
    ? `【本轮检索到的长期记忆】\n${kept.map(line => line.text).join('\n')}`
    : '';
  const fullText = [result.text, recallText].filter(Boolean).join('\n\n');
  if (recallText) result.sections.retrieved = recallText;

  ctx._compiledContext = fullText;
  memStore.setCompiledContext({
    compiledAt: Date.now(),
    fullText,
    sections: result.sections,
    sceneAnchor: projectMemoryRuntime(runtime).sceneAnchor,
  });

  memStore.appendCompileDebugLog({
    kind: 'compile',
    message: `双层编译完成: ${result.tokenEstimate + Math.ceil(recallText.length / 2.5)} tokens, hot=[${Object.values(result.hotIds).flat().length} items], recalled=${kept.length}`,
    sourceStartIndex: ctx.floor,
    sourceEndIndex: ctx.floor,
  });
}

// ─── 内部工具函数 ───

function buildIngestReferenceBlock(runtime: NarrativeMemoryRuntime, _playerName: string): string {
  runtime = projectMemoryRuntime(runtime);
  const parts: string[] = [];
  if (runtime.sceneAnchor) {
    const sa = runtime.sceneAnchor;
    parts.push(`场景：${sa.locationLabel || '未知'} | ${sa.timeLabel || '未知'} | 目标：${sa.immediateGoal || '无'} | 风险：${sa.immediateRisk || '无'}`);
  }
  const current = (value: { conflictStatus?: string; validUntilRound?: number | null }) => value.conflictStatus !== 'superseded' && value.conflictStatus !== 'rejected' && value.validUntilRound == null;
  const threads = runtime.activeThreads.filter(t => current(t) && (t.status === 'open' || t.status === 'blocked'));
  if (threads.length > 0) parts.push(`活跃线程：${threads.map(t => `${t.title}(${t.status})`).join('、')}`);
  const slots = runtime.stateSlots.filter(s => current(s) && s.status === 'active');
  if (slots.length > 0) parts.push(`状态槽：${slots.map(s => `${s.slotType}(${s.scopeId})`).join('、')}`);
  // 关系网带地点标注，帮助 AI 理解空间上下文
  if (runtime.relationNetwork.length > 0) {
    const rels = runtime.relationNetwork
      .filter(r => current(r) && (r.status === 'active' || r.status === 'changed'))
      .slice(0, 8)
      .map(r => {
        const loc = r.locationScope ? `[${r.locationScope}]` : '';
        return `${r.sourceEntityId}→${r.targetEntityId}(${r.relationType}${loc})`;
      });
    if (rels.length > 0) parts.push(`关系网：${rels.join('、')}`);
  }
  return parts.length > 0 ? parts.join('\n') : '暂无已知参考锚点';
}

function meaningfulSnapshot(value: Record<string, unknown>): string {
  const ignored = new Set(['createdAt', 'updatedAt', 'sourceEventIds', 'previousVersionId', 'validFromRound', 'validUntilRound', 'conflictStatus']);
  return JSON.stringify(Object.fromEntries(Object.entries(value).filter(([key]) => !ignored.has(key))));
}

function versionedUpsert<T extends { id: string }>(
  list: T[],
  incoming: T,
  matcher: (item: T) => boolean,
  currentRound: number,
  options: { conflictAction?: ConflictAction } = {},
): void {
  const asRecord = (value: T): Record<string, unknown> => value as unknown as Record<string, unknown>;
  const idx = list.findIndex(item => {
    const record = asRecord(item);
    return matcher(item)
      && sameMemoryVisibility(item, incoming)
      && record.conflictStatus !== 'superseded'
      && record.conflictStatus !== 'rejected'
      && record.validUntilRound == null;
  });
  if (idx < 0) {
    const record = asRecord(incoming);
    list.push({
      ...incoming,
      id: list.some(item => item.id === incoming.id) ? uniqueVersionId(list, incoming.id, currentRound) : incoming.id,
      ...(record.createdAt == null ? { createdAt: Date.now() } : {}),
      updatedAt: Date.now(),
    } as T);
    return;
  }
  const existing = list[idx];
  const existingRecord = asRecord(existing);
  const incomingRecord = asRecord(incoming);
  if (meaningfulSnapshot(existingRecord) === meaningfulSnapshot(incomingRecord)) {
    const existingSourceIds = Array.isArray(existingRecord.sourceEventIds)
      ? existingRecord.sourceEventIds.filter((id): id is string => typeof id === 'string')
      : [];
    const incomingSourceIds = Array.isArray(incomingRecord.sourceEventIds)
      ? incomingRecord.sourceEventIds.filter((id): id is string => typeof id === 'string')
      : [];
    list[idx] = {
      ...existing,
      ...incoming,
      sourceEventIds: [...new Set([...existingSourceIds, ...incomingSourceIds])],
      updatedAt: Date.now(),
    } as T;
    return;
  }
  if (options.conflictAction === 'update_current') {
    list[idx] = {
      ...existing,
      ...incoming,
      id: existing.id,
      createdAt: existingRecord.createdAt ?? incomingRecord.createdAt ?? Date.now(),
      sourceEventIds: [...new Set([
        ...(Array.isArray(existingRecord.sourceEventIds) ? existingRecord.sourceEventIds.filter((id): id is string => typeof id === 'string') : []),
        ...(Array.isArray(incomingRecord.sourceEventIds) ? incomingRecord.sourceEventIds.filter((id): id is string => typeof id === 'string') : []),
      ])],
      conflictStatus: 'none',
      validUntilRound: incomingRecord.validUntilRound ?? null,
      updatedAt: Date.now(),
    } as T;
    return;
  }
  if (options.conflictAction === 'keep_both') {
    const baseId = String(incoming.id || `${existing.id}@${currentRound}`);
    let branchId = `${baseId}@branch`;
    let branchIndex = 2;
    while (list.some(item => item.id === branchId)) {
      branchId = `${baseId}@branch${branchIndex++}`;
    }
    list.push({
      ...incoming,
      id: branchId,
      previousVersionId: incomingRecord.previousVersionId ?? existing.id,
      ...(incomingRecord.createdAt == null ? { createdAt: Date.now() } : {}),
      updatedAt: Date.now(),
    } as T);
    return;
  }
  const oldId = existing.id;
  const archivedId = uniqueVersionId(list, oldId, currentRound);
  list[idx] = {
    ...existing,
    id: archivedId,
    conflictStatus: 'superseded',
    validUntilRound: currentRound,
    updatedAt: Date.now(),
  } as T;
  list.push({
    ...incoming,
    id: incoming.id || oldId,
    previousVersionId: archivedId,
    ...(incomingRecord.createdAt == null ? { createdAt: Date.now() } : {}),
    updatedAt: Date.now(),
  } as T);
}
function normalizeIncomingObject(raw: Record<string, unknown>, sourceEventIds: string[], currentRound: number): Record<string, unknown> {
  const normalized = normalizeProvenance({ ...raw });
  const existingIds = Array.isArray(normalized.sourceEventIds)
    ? normalized.sourceEventIds.filter((id): id is string => typeof id === 'string')
    : [];
  normalized.sourceEventIds = [...new Set([...existingIds, ...sourceEventIds])];
  if (normalized.validFromRound == null) normalized.validFromRound = currentRound;
  if ('sourceStartIndex' in normalized && normalized.sourceStartIndex == null) normalized.sourceStartIndex = currentRound;
  if ('sourceEndIndex' in normalized && normalized.sourceEndIndex == null) normalized.sourceEndIndex = currentRound;
  return normalized;
}

export function applyIngestToRuntime(
  runtime: NarrativeMemoryRuntime,
  parsed: Record<string, unknown>,
  sourceEventIds: string[] = [],
  currentRound = 0,
  conflictDecisions?: ConflictDecisionMap,
): void {
  const scenePatch = parsed.scenePatch as Record<string, string> | undefined;
  if (scenePatch && typeof scenePatch === 'object') {
    const existing = runtime.sceneAnchor;
    const oldLocation = existing?.locationLabel || '';

    // 替换式更新：AI 返回空字符串也视为"有意清空"，不用 ?? 回退到旧值
    const pick = (field: string, fallback: string = '') =>
      scenePatch[field] !== undefined && scenePatch[field] !== null
        ? String(scenePatch[field])
        : (existing?.[field as keyof typeof existing] as string ?? fallback);

    const newLocation = pick('locationLabel');
    const newPresentEntities = Array.isArray(scenePatch.presentEntities)
      ? scenePatch.presentEntities as string[]
      : (Array.isArray(existing?.presentEntities) ? existing.presentEntities : []);

    const sceneProvenance = normalizeIncomingObject(scenePatch, sourceEventIds, currentRound);
    runtime.sceneAnchor = {
      ...memoryVisibilityMetadata(existing ?? {}),
      ...Object.fromEntries(Object.entries(memoryVisibilityMetadata(sceneProvenance)).filter(([, value]) => value !== undefined)),
      timeLabel: pick('timeLabel'),
      locationLabel: newLocation,
      presentEntities: newPresentEntities,
      immediateGoal: pick('immediateGoal'),
      immediateRisk: pick('immediateRisk'),
      conversationFocus: pick('conversationFocus'),
      recentChange: pick('recentChange'),
      confidence: Number(scenePatch.confidence) || existing?.confidence || 0.5,
      sourceType: sceneProvenance.sourceType as any,
      validFromRound: sceneProvenance.validFromRound as number | null,
      validUntilRound: sceneProvenance.validUntilRound as number | null,
      sourceEventIds: sceneProvenance.sourceEventIds as string[],
      updatedAt: Date.now(),
    };

    // 地点变化时：将旧地点的空间关系降级为 changed
    if (newLocation && oldLocation && newLocation !== oldLocation) {
      for (const edge of runtime.relationNetwork) {
        if (edge.locationScope && edge.locationScope === oldLocation && edge.status === 'active') {
          edge.status = 'changed';
          edge.updatedAt = Date.now();
        }
      }
      for (const edge of runtime.relationEdges) {
        if (edge.locationScope && edge.locationScope === oldLocation && edge.status === 'active') {
          edge.status = 'changed';
          edge.updatedAt = Date.now();
        }
      }
    }
  }

  const threadUpserts = parsed.threadUpserts as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(threadUpserts)) {
    for (const thread of threadUpserts) {
      const incoming = normalizeIncomingObject(thread, sourceEventIds, currentRound) as unknown as typeof runtime.activeThreads[number];
      // 模型经常给同一条线起新 id：按 id 或标题定位要更新的线程，并收拢其余同标题副本。
      const targetId = resolveThreadUpsertTarget(runtime.activeThreads, incoming, currentRound);
      versionedUpsert(runtime.activeThreads, incoming, item => targetId !== undefined && item.id === targetId, currentRound, { conflictAction: conflictDecisions?.get(thread) });
    }
  }

  const eventCandidates = parsed.eventCandidates as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(eventCandidates)) {
    for (const card of eventCandidates) {
      const incoming = normalizeIncomingObject(card, sourceEventIds, currentRound) as unknown as typeof runtime.eventCards[number];
      versionedUpsert(runtime.eventCards, incoming, item => item.id === incoming.id || item.title === incoming.title, currentRound, { conflictAction: conflictDecisions?.get(card) });
    }
  }

  const entityPatches = parsed.entityPatches as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(entityPatches)) {
    const ensureArr = (v: unknown): string[] => Array.isArray(v) ? v as string[] : (v ? [String(v)] : []);
    for (const patch of entityPatches) {
      Object.assign(patch, normalizeIncomingObject(patch, sourceEventIds, currentRound));
      // 防御：currentStatus/aliases/stableFacts/affiliations 应为数组，AI 可能返回字符串
      for (const arrField of ['currentStatus', 'aliases', 'stableFacts', 'affiliations', 'relatedThreads', 'relatedEvents']) {
        if (patch[arrField] && !Array.isArray(patch[arrField])) {
          patch[arrField] = [patch[arrField]];
        }
      }
      const idx = runtime.entityCards.findIndex(c => sameMemoryVisibility(c, patch) && (c.id === patch.id || c.name === patch.name) && c.conflictStatus !== 'superseded' && c.validUntilRound == null);
      const existing = idx >= 0 ? runtime.entityCards[idx] : undefined;
      const priorFacts = ensureArr(existing?.stableFacts);
      const incomingFacts = ensureArr(patch.stableFacts);
      const inferenceOnly = patch.layer === 'inference' || patch.sourceType === 'player_inference';
      const acceptedFacts = inferenceOnly ? [] : incomingFacts;
      const inferredFacts = inferenceOnly ? incomingFacts : [];
      const oldLocFacts = Array.isArray(existing?.locationFacts) ? existing.locationFacts : [];
      const newLocFacts = Array.isArray(patch.locationFacts) ? patch.locationFacts as Array<{ location: string; fact: string }> : [];
      const mergedLocFacts = [...oldLocFacts, ...newLocFacts].filter((v, i, arr) => arr.findIndex(x => x.location === v.location && x.fact === v.fact) === i).slice(-15);
      const factHistory = Array.isArray(existing?.factHistory) ? [...existing.factHistory] : [];
      if (inferredFacts.length > 0) factHistory.push(...inferredFacts.map(fact => ({ fact, recordedAt: Date.now(), sourceType: 'player_inference' as const, layer: 'inference' as const, confidence: Number(patch.confidence) || 0.5, sourceEventIds: patch.sourceEventIds as string[] })));
      if (existing && acceptedFacts.some(fact => !priorFacts.includes(fact))) factHistory.push(...priorFacts.map(fact => ({ fact, recordedAt: Date.now(), sourceType: existing.sourceType, layer: existing.layer, confidence: existing.confidence, sourceEventIds: existing.sourceEventIds })));
      const candidate = {
        ...(existing || {}), ...patch,
        stableFacts: [...new Set([...priorFacts, ...acceptedFacts])].slice(-10),
        factHistory: factHistory.slice(-20),
        locationFacts: mergedLocFacts,
      } as typeof runtime.entityCards[number];
      const conflictAction = conflictDecisions?.get(patch);
      if (idx >= 0) {
        const oldId = runtime.entityCards[idx].id;
        if (meaningfulSnapshot(runtime.entityCards[idx] as unknown as Record<string, unknown>) === meaningfulSnapshot(candidate as unknown as Record<string, unknown>)) runtime.entityCards[idx] = { ...runtime.entityCards[idx], sourceEventIds: candidate.sourceEventIds, updatedAt: Date.now() };
        else if (conflictAction === 'update_current') {
          runtime.entityCards[idx] = {
            ...runtime.entityCards[idx],
            ...candidate,
            id: oldId,
            createdAt: runtime.entityCards[idx].createdAt ?? candidate.createdAt,
            sourceEventIds: [...new Set([...(runtime.entityCards[idx].sourceEventIds || []), ...(candidate.sourceEventIds || [])])],
            conflictStatus: 'none',
            validUntilRound: candidate.validUntilRound ?? null,
            updatedAt: Date.now(),
          };
        } else if (conflictAction === 'keep_both') {
          const baseId = String(candidate.id || oldId);
          let branchId = `${baseId}@branch`;
          let branchIndex = 2;
          while (runtime.entityCards.some(item => item.id === branchId)) branchId = `${baseId}@branch${branchIndex++}`;
          runtime.entityCards.push({ ...candidate, id: branchId, previousVersionId: candidate.previousVersionId ?? oldId, createdAt: Date.now(), updatedAt: Date.now() });
        } else {
          const archivedId = uniqueVersionId(runtime.entityCards, oldId, currentRound);
          runtime.entityCards[idx] = { ...runtime.entityCards[idx], id: archivedId, conflictStatus: 'superseded', validUntilRound: currentRound, updatedAt: Date.now() };
          runtime.entityCards.push({ ...candidate, id: String(patch.id || oldId), previousVersionId: archivedId, createdAt: Date.now(), updatedAt: Date.now() });
        }
      } else runtime.entityCards.push({ ...candidate, id: runtime.entityCards.some(item => item.id === candidate.id) ? uniqueVersionId(runtime.entityCards, candidate.id, currentRound) : candidate.id, createdAt: Date.now(), updatedAt: Date.now() });
    }
  }

  // stateSlotUpserts — 作用域状态变量
  const stateSlotUpserts = parsed.stateSlotUpserts as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(stateSlotUpserts)) {
    for (const slot of stateSlotUpserts) {
      const incoming = normalizeIncomingObject(slot, sourceEventIds, currentRound) as unknown as typeof runtime.stateSlots[number];
      const existing = runtime.stateSlots.find(item => sameMemoryVisibility(item, incoming) && item.id === incoming.id && item.conflictStatus !== 'superseded' && item.validUntilRound == null);
      const history = existing && (existing.value !== incoming.value || existing.summary !== incoming.summary)
        ? [...(existing.history || []), { value: existing.value, summary: existing.summary, recordedAt: Date.now(), sourceType: existing.sourceType, layer: existing.layer, confidence: existing.confidence, sourceEventIds: existing.sourceEventIds }].slice(-12)
        : existing?.history;
      versionedUpsert(runtime.stateSlots, { ...incoming, ...(history ? { history } : {}) }, item => item.id === incoming.id, currentRound, { conflictAction: conflictDecisions?.get(slot) });
    }
  }

  // relationUpserts — 实体关系边
  const relationUpserts = parsed.relationUpserts as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(relationUpserts)) {
    for (const edge of relationUpserts) {
      const incoming = normalizeIncomingObject(edge, sourceEventIds, currentRound) as unknown as typeof runtime.relationEdges[number];
      versionedUpsert(runtime.relationEdges, incoming, item => item.id === incoming.id || (item.sourceEntityId === incoming.sourceEntityId && item.targetEntityId === incoming.targetEntityId && item.relationType === incoming.relationType), currentRound, { conflictAction: conflictDecisions?.get(edge) });
    }
  }

  // relationNetworkUpserts — 高置信度关系网络
  const relationNetworkUpserts = parsed.relationNetworkUpserts as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(relationNetworkUpserts)) {
    for (const item of relationNetworkUpserts) {
      const incoming = normalizeIncomingObject(item, sourceEventIds, currentRound) as unknown as typeof runtime.relationNetwork[number];
      versionedUpsert(runtime.relationNetwork, incoming, existing => existing.id === incoming.id || (existing.sourceEntityId === incoming.sourceEntityId && existing.targetEntityId === incoming.targetEntityId && existing.relationType === incoming.relationType), currentRound, { conflictAction: conflictDecisions?.get(item) });
    }
  }

  // archiveHints — 归档故事弧
  const archiveHints = parsed.archiveHints as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(archiveHints)) {
    for (const hint of archiveHints) {
      const id = (hint.id as string) || `arc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const normalizedHint = normalizeIncomingObject(hint, sourceEventIds, currentRound);
      const card: NarrativeArchiveCard = {
        ...normalizedHint,
        id,
        title: String(hint.title ?? ''),
        arcTitle: String(hint.arcTitle ?? hint.title ?? ''),
        summary: String(hint.summary ?? ''),
        timeSpan: String(hint.timeSpan ?? ''),
        keywords: Array.isArray(hint.keywords) ? hint.keywords.filter((value): value is string => typeof value === 'string') : [],
        entityRefs: Array.isArray(hint.entityRefs) ? hint.entityRefs.filter((value): value is string => typeof value === 'string') : [],
        sourceStartIndex: Number.isFinite(Number(hint.sourceStartIndex)) ? Number(hint.sourceStartIndex) : currentRound,
        sourceEndIndex: Number.isFinite(Number(hint.sourceEndIndex)) ? Number(hint.sourceEndIndex) : currentRound,
        sourceEventIds: [...new Set([...(Array.isArray(hint.sourceEventIds) ? hint.sourceEventIds : []), ...sourceEventIds])],
        createdAt: Number(hint.createdAt) || Date.now(),
        archivedAt: Date.now(),
      } as NarrativeArchiveCard;
      versionedUpsert(
        runtime.archiveCards,
        card as NarrativeArchiveCard & Record<string, unknown>,
        item => item.id === id || item.title === card.title,
        currentRound,
        { conflictAction: conflictDecisions?.get(hint) },
      );
    }
  }

  runtime.lastIngestSuccessAt = Date.now();
}

export function collectAllMemoriesFromRuntime(runtime: NarrativeMemoryRuntime) {
  return collectMemoryEntries(runtime);
}
