// 变量提取 API 客户端 - 从 AI 回复中提取变量更新

import type { ApiConfig } from './types';
import { buildEndpoint,prepareFetchRequest,getRequestTimeoutMs } from './client';
import { nativeFetch } from '../utils/nativeFetch';
import { estimateWorldBookTokens, WorldBookBudgetTracker } from '../worldbook/budget';

/**
 * 尝试从 AI 回复内容中提取变量更新 JSON
 *
 * 解析顺序：
 * 1. <UpdateVariable>...</UpdateVariable> 标签内的内容
 * 2. ```json ... ``` 代码块（AI 可能不用标签而用代码块）
 * 3. 裸 JSON 对象 { ... }（最后的兜底）
 *
 * 返回提取到的 JSON 字符串（不含标签），或 null
 */
function extractUpdateContent(content: string): string | null {
  if (!content) return null;

  // 1. 优先匹配 <UpdateVariable> 标签
  const tagMatch = content.match(/<UpdateVariable>([\s\S]*?)<\/UpdateVariable>/i);
  if (tagMatch) {
    return tagMatch[1].trim();
  }

  // 2. 匹配 ```json ... ``` 代码块
  const codeBlockMatch = content.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/i);
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }

  // 3. 匹配裸 JSON 对象（找到第一个 { 到最后一个 }）
  const firstBrace = content.indexOf('{');
  const lastBrace = content.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = content.slice(firstBrace, lastBrace + 1).trim();
    // 快速验证：至少看起来像 JSON 对象
    try {
      JSON.parse(candidate);
      return candidate;
    } catch {
      // 不是合法 JSON，跳过
    }
  }

  return null;
}

// 调用变量提取 API
export async function callAuxiliaryApi(
  config: ApiConfig,
  messages: { role: string; content: string }[],
  variableUpdatePrompt: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const url = buildEndpoint(config);
  const apiKey = config.apiKey;
  const model = config.model;

  // 构建完整消息列表，最后加上变量更新指令
  const fullMessages = [
    ...messages,
    { role: 'user', content: variableUpdatePrompt },
  ];

  const body = {
    model,
    messages: fullMessages,
    temperature: 0.8,
    stream: false,
  };

  const { url: fetchUrl, headers } = prepareFetchRequest(url, apiKey);

  // 变量提取也必须有独立超时，否则挂死的端点会拖到浏览器断连才报 NetworkError
  const timeoutMs = getRequestTimeoutMs(config);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    if (!controller.signal.aborted) {
      console.warn(`[变量提取] 请求超过 ${Math.round(timeoutMs / 1000)}s，强制中止`);
      controller.abort(new DOMException('Variable extraction timeout', 'TimeoutError'));
    }
  }, timeoutMs);

  const onExternalAbort = () => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    controller.signal.throwIfAborted();
    const resp = await nativeFetch(fetchUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    controller.signal.throwIfAborted();
    if (!resp.ok) throw new Error(`辅助 API 请求失败: ${resp.status}`);
    // fetch resolves after headers; both timeout and external cancellation must
    // remain active while the model's (possibly very slow) JSON body is read.
    const data = await resp.json();
    controller.signal.throwIfAborted();
    const content = data.choices?.[0]?.message?.content || '';
    const extracted = extractUpdateContent(content);
    if (!extracted) console.warn('[变量提取] AI 回复中未找到有效的 UpdateVariable 内容，回复前200字:', content.slice(0, 200));
    return extracted;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[变量提取] 请求失败（模型：${model}，端点：${fetchUrl}）：${msg}`);
    throw err;
  } finally {
    clearTimeout(timeoutId);
    if (signal) signal.removeEventListener('abort', onExternalAbort);
  }

}

// 变量提取是另一次模型请求。只取带专用标记的规则，按该请求的独立预算整条取舍。
export function extractVariableRules(
  entries: Array<{ comment: string; content: string; enabled: boolean; order?: number; ignoreBudget?: boolean }>,
  budget = new WorldBookBudgetTracker({}),
): string {
  const rules = entries.filter(e => e.enabled && e.content && e.comment.includes('[mvu_update]'));
  return rules.sort((a, b) => (b.order ?? 0) - (a.order ?? 0))
    .filter(e => budget.admit('world', estimateWorldBookTokens(e.content), e.ignoreBudget === true))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map(e => e.content).join('\n\n');
}
