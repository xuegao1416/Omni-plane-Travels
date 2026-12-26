// 上下文管理器 - 负责清理发送给AI的消息上下文
// 使用正则脚本系统替代硬编码的标签清理逻辑

import type { ChatMessage } from './types';
import type { Message } from '../api/types';
import { processRegexScripts } from '../utils/regexScripts';
import { getBuiltinPromptScripts } from '../data/builtinPresets';
import { usePresetStore } from '../stores/presetStore';
import { extractContentForPrompt } from './responseExtractor';

/** 获取消息的原始文本 */
export function getMessageContent(msg: ChatMessage): string {
  return msg.rawText || '';
}

interface ContextEntry extends Message {
  round: number;
}

function buildContextEntries(messages: ChatMessage[], currentRound: number): ContextEntry[] {
  const MAX_HISTORY = 20;
  const SUMMARY_DEPTH_THRESHOLD = 10;
  // 内置 API 正则始终执行 + 预设正则叠加
  const activePreset = usePresetStore.getState().getActivePreset();
  const presetPromptScripts = (activePreset.regexScripts || []).filter(s => s.promptOnly && !s.disabled);
  const promptScripts = [...getBuiltinPromptScripts(), ...presetPromptScripts];

  // 取最近N条消息
  const recentMessages = messages
    .filter(m => m.round < currentRound)
    .slice(-MAX_HISTORY);

  return recentMessages.map(m => {
    // 从 rawText 提取纯正文（剥掉所有标签）
    let content = m.role === 'assistant'
      ? extractContentForPrompt(getMessageContent(m))
      : getMessageContent(m);

    if (m.role === 'assistant') {
      const depth = currentRound - m.round;

      // 用正则脚本清理所有元数据标签
      content = processRegexScripts(content, promptScripts, 'Output', depth);

      // 深度>10：只保留 summary
      if (depth > SUMMARY_DEPTH_THRESHOLD) {
        content = m.summary || content;
      }
    }

    // 清理多余空行
    content = content.replace(/\n{3,}/g, '\n\n').trim();

    return { role: m.role, content, round: m.round };
  }).filter(m => m.content.length > 0);
}

/** 核心函数：清理消息上下文用于发送给AI */
export function sanitizeForContext(messages: ChatMessage[], currentRound: number): Message[] {
  return buildContextEntries(messages, currentRound).map(({ role, content }) => ({ role, content }));
}

/**
 * 本轮正文请求里以原文形式出现的轮次（以非空的 AI 正文为准，与 sanitizeForContext 的选取规则一致）。
 * 记忆召回用它跳过与原文重复的逐轮摘要，把名额留给原文窗口之外的旧剧情。
 */
export function getContextWindowRounds(messages: ChatMessage[], currentRound: number): number[] {
  return [...new Set(buildContextEntries(messages, currentRound)
    .filter(entry => entry.role === 'assistant' && Number.isFinite(entry.round))
    .map(entry => entry.round))].sort((a, b) => a - b);
}
