// 提示词组装器 —— 从结构化 prompts[] 构建完整的系统提示
// 替代 useGameEngine.ts 中的内联字符串拼接

import type { PresetPack, PresetPromptEntry } from '../data/builtinPresets';
import { getEnabledPrompts, filterTriggeredPrompts } from '../data/builtinPresets';
import type { MacroEngine } from './macroEngine';
import type { ScanInjectionResult, WorldBookInjection } from '../worldbook';
import type { WorldBookTurnRecord } from '../worldbook/worldInfoEngine';
import { worldBookAnchor } from '../worldbook/positions';
import { estimateWorldBookTokens, WorldBookBudgetTracker } from '../worldbook/budget';
import type { Message } from '../api/types';

export type WorldBookScan = (resolve: (text: string) => string, visibleSnapshot: string) => ScanInjectionResult;

interface DepthEntry {
  depth: number;
  content: string;
  role?: Message['role'];
  label?: string;
}

/** 兼容直接传入已分区字符串的旧调用。这里没有条目元数据，只能以区块为单位控制预算。 */
function resolveLegacyBook(
  book: WorldBookInjection | undefined,
  before: string | undefined,
  resolve: (text: string) => string,
): WorldBookInjection | undefined {
  if (!book && !before) return undefined;
  const budget = new WorldBookBudgetTracker({});
  function take(text?: string, depth = false) {
    if (!text) return '';
    const content = resolve(text);
    return budget.admit('world', estimateWorldBookTokens(content, depth)) ? content : '';
  }
  return {
    beforeChar: take(book?.beforeChar ?? before), afterChar: take(book?.afterChar),
    emTop: take(book?.emTop), emBottom: take(book?.emBottom), anTop: take(book?.anTop), anBottom: take(book?.anBottom),
    atDepthEntries: (book?.atDepthEntries ?? []).map(e => ({ ...e, content: take(e.content, true) })).filter(e => e.content),
  };
}

/**
 * 估算文本的 token 数量（中英文混合，~2.5 字符 ≈ 1 token）
 */
function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 2.5);
}

/**
 * 将文本裁剪到指定 token 预算内，按行截断
 */
function trimToTokenBudget(text: string, tokenBudget: number): string {
  if (!text || tokenBudget <= 0) return '';
  if (estimateTokens(text) <= tokenBudget) return text;

  const lines = text.split('\n');
  const kept: string[] = [];
  let usedTokens = 0;

  for (const line of lines) {
    const lineTokens = estimateTokens(line) + 1;
    if (kept.length === 0 || usedTokens + lineTokens <= tokenBudget) {
      kept.push(line);
      usedTokens += lineTokens;
    } else {
      break;
    }
  }

  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** 组装器上下文 —— 包装所有需要注入到 prompt 的数据 */
export interface AssemblerContext {
  /** 变量快照（序列化的 GameState） */
  varSnapshot: string;
  /** 旧调用的角色前文本。 */
  wbInjection?: string;
  worldBook?: WorldBookInjection | WorldBookScan;
  /** 玩家档案区块 */
  playerProfileBlock: string;
  /** 角色认知防火墙标题 */
  firewallTitle: string;
  /** 角色认知防火墙内容 */
  firewallContent: string;
  /** 当前用户输入文本（用于 green 触发过滤 + {{lastUserMessage}} 宏） */
  userText: string;
  /** 当前轮次 */
  round: number;
  /** 宏引擎实例 */
  macroEngine: MacroEngine;
  /** 编译后的记忆上下文（来自记忆系统） */
  compiledMemoryContext?: string;
  /** 剧情导演指导；只描述未来意图和限制，不代表事实。 */
  directorBrief?: string;
  /** 玩法宿主已结算的事实、线索与模块状态（与导演无关，导演失败时照样注入）。 */
  settledFacts?: string;
  /** 玩家决策记录（选择卡路径 C 的 aiNote，喂给下一轮 AI 叙事） */
  playerDecisionContext?: string;
  /** 玩家角色名（供 {{user}} 宏解析；双人成行等第三方预设使用） */
  userPersonaName?: string;
}

/** 组装结果 */
export interface AssembleResult {
  /** 系统提示正文（已解析宏，前置区块 + 预设主体） */
  systemPrompt: string;
  /** 尾部 assistant 预填充（SillyTavern 兼容：最后一个 role=assistant 的 enabled 条目解析后内容）。
   *  供调用方作为 trailing assistant message 追加，以原样保留原始 assistant 起笔语义。
   *  现有 4 个内置预设无 assistant 条目，此字段为 undefined，行为不变。 */
  assistantPrefill?: string;
  /** 先世界书、后预设，全部相对同一份聊天记录定位。 */
  depthEntries: DepthEntry[];
  worldBookRecord?: WorldBookTurnRecord;
  /** Optional Tavern-script replacement assembled from a preset's tool-channel entries. */
  toolChannel?: {
    toolNamePrefix: string;
    paramName: string;
    description: string;
    fieldDescription: string;
    controlPrompt: boolean;
    relocateContext: boolean;
    pipelineMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  };
}

/**
 * 从结构化预设包组装完整的系统提示
 *
 * 组装顺序：
 * 1. 角色前世界书、玩家档案、角色后世界书
 * 2. 示例对话前后条目（预设有对应区块时跟随预设）
 * 3. 角色认知防火墙 (firewall)
 * 4. 编译后的记忆上下文 (compiledMemoryContext)
 * 5. 剧情导演指导 (directorBrief) — 未来意图，不是已发生事实
 * 5b. 已结算事实 (settledFacts) — 玩法宿主算好的结果，正文必须承认
 * 6. 预设提示词条目（按 order 排序，过滤 enabled + 触发模式）
 *
 * 每个条目的 content 在拼接前通过 macroEngine.resolve() 解析宏
 *
 * 特殊处理（SillyTavern 兼容，仅对含相关条目的预设生效，不影响现有 4 预设）：
 * - role=assistant 条目：最后一个（按 order）解析为 assistantPrefill，不进系统提示正文；
 *   其余 assistant 条目文本仍按序并入正文（role 降级为 system，文本逐字保留）。
 * - injectionPosition=1 条目：从正文剥离，转为 depthEntries 供调用方注入聊天历史。
 */
export function assembleSystemPrompt(
  preset: PresetPack,
  ctx: AssemblerContext,
): AssembleResult {
  // 注入 {{user}} / {{lastUserMessage}} 宏上下文
  ctx.macroEngine.setVar('user', ctx.userPersonaName ?? '');
  ctx.macroEngine.setVar('lastUserMessage', ctx.userText ?? '');

  const VAR_SNAPSHOT_TOKEN_BUDGET = 1800;
  const trimmedVarSnapshot = trimToTokenBudget(ctx.varSnapshot, VAR_SNAPSHOT_TOKEN_BUDGET);

  // Tool-channel entries replace a Tavern request hook and must not leak into the
  // ordinary system prompt or at-depth history.
  const configuredChannel = preset.toolChannel;
  const channelIds = configuredChannel
    ? [...new Set([
      configuredChannel.descriptionEntryId,
      configuredChannel.fieldDescriptionEntryId,
      ...configuredChannel.guideEntryIds,
    ])]
    : [];
  const channelEntries = channelIds.map(id => preset.prompts.find(prompt => prompt.identifier === id));
  const channelActive = configuredChannel?.enabled === true
    && channelEntries.length >= 3
    && channelEntries.every(entry => entry !== undefined && entry.enabled && entry.content.trim().length > 0);
  const activeChannelIds = channelActive ? new Set(channelIds) : new Set<string>();
  const enabled = getEnabledPrompts(preset).filter(prompt => !activeChannelIds.has(prompt.identifier));

  const resolveChannelEntry = (identifier: string): string => {
    const entry = preset.prompts.find(prompt => prompt.identifier === identifier);
    if (!entry) return '';
    return ctx.macroEngine.resolve(entry.content.replace(/\{\{VAR_SNAPSHOT\}\}/gi, trimmedVarSnapshot));
  };
  const descriptionEntry = channelActive
    ? preset.prompts.find(prompt => prompt.identifier === configuredChannel!.descriptionEntryId)
    : undefined;
  const fieldEntry = channelActive
    ? preset.prompts.find(prompt => prompt.identifier === configuredChannel!.fieldDescriptionEntryId)
    : undefined;
  const guideEntries = channelActive
    ? configuredChannel!.guideEntryIds
      .map(id => preset.prompts.find(prompt => prompt.identifier === id))
      .filter((entry): entry is PresetPromptEntry => entry !== undefined)
    : [];
  const toolChannel = channelActive && descriptionEntry && fieldEntry && guideEntries.length > 0
    ? {
      toolNamePrefix: configuredChannel!.toolNamePrefix,
      paramName: configuredChannel!.paramName,
      description: resolveChannelEntry(descriptionEntry.identifier),
      fieldDescription: resolveChannelEntry(fieldEntry.identifier),
      controlPrompt: configuredChannel!.controlPrompt === true,
      relocateContext: configuredChannel!.relocateContext === true,
      pipelineMessages: guideEntries.map(entry => ({
        role: entry.role,
        content: resolveChannelEntry(entry.identifier),
      })),
    }
    : undefined;

  // 2. 过滤 green 触发的条目
  const triggered = filterTriggeredPrompts(enabled, ctx.userText);

  // 找到最后一个 role=assistant 条目的下标（用于剥离为 assistantPrefill）
  let lastAssistantIdx = -1;
  triggered.forEach((p, i) => { if (p.role === 'assistant') lastAssistantIdx = i; });

  // 3. 解析每个条目的宏并拼接
  // 对 varSnapshot 做 token budget 裁剪，防止系统提示过大撑爆上下文
  const bodyParts: string[] = [];
  const depthEntries: DepthEntry[] = [];
  let examplesIndex = -1;
  let noteIndex = -1;
  let assistantPrefill: string | undefined;

  triggered.forEach((entry, i) => {
    let content = entry.content;

    // 替换 {{VAR_SNAPSHOT}} 占位符（延迟绑定）
    content = content.replace(/\{\{VAR_SNAPSHOT\}\}/gi, trimmedVarSnapshot);

    // 通过宏引擎解析其他宏
    content = ctx.macroEngine.resolve(content);

    // 深度注入条目：剥离正文，转为 depthEntries
    if (entry.injectionPosition === 1) {
      if (content.trim()) {
        depthEntries.push({ depth: entry.injectionDepth ?? 4, content, ...(entry.injectionLabel ? { label: entry.injectionLabel } : {}) });
      }
      return;
    }

    // 尾部 assistant 条目：剥离正文，作为 assistantPrefill
    if (i === lastAssistantIdx) {
      if (content.trim()) {
        assistantPrefill = content;
      }
      return;
    }

    const marker = worldBookAnchor(entry.identifier);
    if (marker === 'examples') examplesIndex = bodyParts.length;
    if (marker === 'note') noteIndex = bodyParts.length;
    bodyParts.push(content);
  });

  // 先绑定预设宏，按实际展开的正文计费。已计算的宏（包括随机宏）不再执行第二遍。
  const resolve = (text: string) => ctx.macroEngine.resolveIsolated(text);
  const snapshotVisible = [...triggered, ...(channelActive ? channelEntries : [])]
    .some(entry => entry && /\{\{VAR_SNAPSHOT\}\}/i.test(entry.content));
  const scan = typeof ctx.worldBook === 'function' ? ctx.worldBook(resolve, snapshotVisible ? trimmedVarSnapshot : '') : undefined;
  const book = typeof ctx.worldBook === 'function' ? scan : resolveLegacyBook(ctx.worldBook, ctx.wbInjection, resolve);
  const surround = (content: string, before?: string, after?: string) =>
    [before, content, after].filter(Boolean).join('\n\n');
  if (book) {
    if (examplesIndex >= 0) bodyParts[examplesIndex] = surround(bodyParts[examplesIndex], book.emTop, book.emBottom);
    if (noteIndex >= 0) bodyParts[noteIndex] = surround(bodyParts[noteIndex], book.anTop, book.anBottom);
    depthEntries.unshift(...book.atDepthEntries);
  }
  const presetBody = bodyParts.join('\n\n');

  // 4. 组装最终系统提示（前置部分 + 预设主体）
  const parts: string[] = [];

  if (book?.beforeChar) parts.push(book.beforeChar);
  if (ctx.playerProfileBlock) parts.push(ctx.playerProfileBlock);
  if (book?.afterChar) parts.push(book.afterChar);
  if (book && examplesIndex < 0) {
    const examples = surround('', book.emTop, book.emBottom);
    if (examples) parts.push(examples);
  }

  if (ctx.firewallTitle && ctx.firewallContent) {
    parts.push(`${ctx.firewallTitle}\n${ctx.firewallContent}`);
  }

  // 注入记忆上下文（如果有）
  if (ctx.compiledMemoryContext) {
    parts.push(ctx.compiledMemoryContext);
  }

  // 注入剧情导演指导。指导不是事实，放在记忆之后、玩家决策之前。
  const note = book && noteIndex < 0
    ? surround(ctx.directorBrief ?? '', book.anTop, book.anBottom) : ctx.directorBrief;
  if (note) parts.push(note);

  // 已结算事实紧跟导演指导（原先拼在导演指导末尾，位置与文本不变）。
  if (ctx.settledFacts) {
    parts.push(ctx.settledFacts);
  }

  // 注入玩家决策记录（选择卡路径 C 的 aiNote，不影响既有人格/世界书逻辑）
  if (ctx.playerDecisionContext) {
    parts.push(ctx.playerDecisionContext);
  }

  parts.push(presetBody);

  return {
    systemPrompt: parts.join('\n\n'),
    assistantPrefill,
    depthEntries,
    ...(scan ? { worldBookRecord: scan.record } : {}),
    ...(toolChannel ? { toolChannel } : {}),
  };
}

/**
 * 将 atDepth 世界书条目注入到聊天历史中。
 *
 * depth 含义：depth=2 表示"在倒数第 2 条消息之前插入"，
 * 即 AI 只能看到最近 1 条用户消息时就能看到该条目。
 *
 * @param chatHistory 原始聊天历史（不含 system message）
 * @param atDepthEntries 需要注入的 atDepth 条目
 * @returns 注入后的聊天历史
 */
export function injectAtDepthEntries<T extends { role: string; content: string }>(
  chatHistory: T[],
  atDepthEntries: DepthEntry[],
): Array<T | Message> {
  if (!atDepthEntries?.length) return chatHistory;
  // 只按原始消息定位。同一深度保留发送顺序，超过历史的多个深度都落在开头。
  const result: Array<T | Message> = [];
  const sorted = [...atDepthEntries].sort((a, b) => b.depth - a.depth);
  let cursor = 0;
  for (const entry of sorted) {
    const depth = Number.isFinite(entry.depth) ? Math.max(0, Math.trunc(entry.depth)) : 4;
    const position = Math.max(0, chatHistory.length - depth);
    while (cursor < position) result.push(chatHistory[cursor++]);
    result.push({
      role: entry.role ?? 'user',
      content: entry.label ? `[${entry.label} - depth:${depth}]\n${entry.content}` : entry.content,
    });
  }
  return result.concat(chatHistory.slice(cursor));
}
