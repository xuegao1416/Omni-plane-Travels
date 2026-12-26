import {
  createEmbeddingClient, DEFAULT_LOCAL_EMBEDDING_MODEL, isLocalEmbeddingModelInstalled, type EmbeddingClient,
} from '../memory/embeddingRuntime';
import type { MemorySystemConfig } from '../memory/types';
import { cosineSimilarity } from '../memory/vectorUtils';
import type { WorldBookEntry } from './index';
import type { WorldBookLibrary } from './library';

// 只缓存本地计算的条目向量，不缓存玩家输入。模型或条目文本变化时自然失效。
const cachedVectors = new Map<string, number[]>();
const MAX_CACHE = 1024;

export async function matchWorldBookVectors(
  entries: WorldBookEntry[],
  query: string,
  settings: WorldBookLibrary['settings'],
  memory: MemorySystemConfig,
  signal?: AbortSignal,
  client?: EmbeddingClient,
): Promise<{ matches?: Set<string>; warning?: string }> {
  if (!settings.vectorEnabled || !query.trim()) return {};
  const candidates = entries.filter(e => e.enabled && !e.constant && e.vectorized);
  if (!candidates.length) return {};
  const model = memory.localEmbeddingModelId?.trim() || DEFAULT_LOCAL_EMBEDDING_MODEL;
  if (!client && !isLocalEmbeddingModelInstalled(model)) {
    return { warning: '本地向量模型尚未安装，本轮仅用关键词。请在记忆设置中安装模型。' };
  }

  try {
    // 即使记忆系统使用远程接口，世界书内容也只交给本地模型。
    const embedder = client ?? createEmbeddingClient({ ...memory, vectorRuntime: 'local' });
    const texts = candidates.map(e => [e.comment, e.content].join('\n').slice(0, 1024));
    const key = (text: string) => model + '\0' + text;
    const vectors = new Map<string, number[]>();
    for (const text of texts) {
      const cached = cachedVectors.get(key(text));
      if (cached) vectors.set(text, cached);
    }
    const missing = [...new Set(texts.filter(text => !vectors.has(text)))];
    const [input, ...fresh] = await embedder.embed([query.slice(-1024), ...missing], { signal });
    signal?.throwIfAborted();
    missing.forEach((text, i) => {
      vectors.set(text, fresh[i]);
      cachedVectors.set(key(text), fresh[i]);
      if (cachedVectors.size > MAX_CACHE) cachedVectors.delete(cachedVectors.keys().next().value!);
    });
    const scores = candidates.map((e, i) => ({
      uid: e.uid ?? String(e.id), score: cosineSimilarity(input, vectors.get(texts[i])!),
    }));
    const hits = scores.filter(e => e.score >= (settings.vectorThreshold ?? 0.7))
      .sort((a, b) => b.score - a.score).slice(0, settings.vectorLimit ?? 3);
    return { matches: new Set(hits.map(hit => hit.uid)) };
  } catch (error) {
    signal?.throwIfAborted();
    console.warn('[世界书] 本地向量检索失败', error);
    return { warning: '本地向量检索失败，本轮仅用关键词。' };
  }
}
