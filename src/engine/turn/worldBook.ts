import type { MemorySystemConfig } from '../../memory/types';
import type { WorldBookManager } from '../../worldbook';
import type { WorldBookBudget } from '../../worldbook/budget';
import { libraryScanOptions, loadWorldBookLibrary, type BookContext, type WorldBookLibrary } from '../../worldbook/library';
import { matchWorldBookVectors } from '../../worldbook/vectorTrigger';
import { WI_DEFAULT_SCAN_DEPTH, WI_MAX_SCAN_DEPTH } from '../../worldbook/worldInfoEngine';
import { extractContentForPrompt } from '../responseExtractor';
import type { WorldBookScan } from '../promptAssembler';
import type { ChatMessage } from '../types';

interface TurnInput extends BookContext {
  messages: ChatMessage[];
  userText: string;
  round: number;
  contextSize?: number;
  presetContext?: number;
  importedBudget?: WorldBookBudget;
  memory: MemorySystemConfig;
  signal?: AbortSignal;
  library?: WorldBookLibrary;
}

/** 只在最终快照仍包含该人物时去重。裁剪掉的人物和离场人物仍可由人物书补充。 */
function visibleNpcNames(snapshot: string): string[] {
  const present = snapshot.split('### 【在场人物】')[1]?.split('\n### ')[0] ?? '';
  return [...present.matchAll(/^\[NPC\] (.+?) \| /gm)].map(match => match[1].trim());
}

export async function prepareWorldBookScan(manager: WorldBookManager, input: TurnInput): Promise<WorldBookScan> {
  let library: WorldBookLibrary;
  let warning: string | undefined;
  try {
    library = input.library ?? loadWorldBookLibrary();
  } catch {
    library = { settings: {}, books: [], worldBudgets: {} };
    warning = '附加书库读取失败，已用默认预算扫描当前世界。';
  }
  const options = libraryScanOptions(library, input, input.importedBudget);
  const all = [...manager.getEnabledEntries(), ...(options.additionalEntries ?? [])];
  const depth = all.reduce((max, e) => Math.max(max, e.scanDepth ?? 0),
    Math.max(options.scanDepth ?? WI_DEFAULT_SCAN_DEPTH, options.minActivations ? options.maxScanDepth ?? WI_MAX_SCAN_DEPTH : 0));
  const previous = input.messages.filter(m => m.round < input.round && !m.streaming && m.rawText?.trim()
    && !(m.role === 'assistant' && /^\[(已停止生成|错误)\]/.test(m.rawText)));
  const previousTurn = previous.findLast(m => m.role === 'assistant' && m.worldBook)?.worldBook;
  const history = depth > 0 ? previous.slice(-depth).map(m => ({
    role: m.role, content: m.role === 'assistant' ? extractContentForPrompt(m.rawText) : m.rawText,
  })) : [];
  const sizes = [input.contextSize, input.presetContext].filter((n): n is number => !!n && n > 0);
  const vector = await matchWorldBookVectors(all, input.userText, library.settings, input.memory, input.signal);
  return (resolveContent, visibleSnapshot) => {
    const result = manager.scanAndBuildInjection(history, input.userText, {
      ...options,
      resolveContent,
      surroundingNpcNames: visibleNpcNames(visibleSnapshot),
      contextSize: sizes.length ? Math.min(...sizes) : undefined,
      previousTurn,
      turn: previousTurn ? undefined : 1 + previous.filter(m => m.role === 'assistant' && m.round > 0).length,
      vectorMatches: vector.matches,
    });
    if (warning || vector.warning) result.record.warning = warning ?? vector.warning;
    return result;
  };
}
