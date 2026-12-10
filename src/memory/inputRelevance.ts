import type { MemoryEntry } from './types';

/**
 * 玩家本轮输入与候选记忆的字面相关度。
 *
 * 关键词召回原来只看「候选的关键词是否整段出现在输入里」，而关键词多是整句标题或「西夏 · 兴庆府皇宫地下冰窖」
 * 这样的长地名，玩家问「童姥在冰窖里替我挡下李秋水」时一条都对不上；中文输入又没有空格，按标点切出来的是半句话。
 * 这里把输入切成相邻两字（英文按单词），去掉主角名字，按每个片段在候选里出现得多稀少加权：
 * 「李秋」「冰窖」只在几条记忆里出现，权重高；「童姥」「阿九」到处都是，权重低。
 */

/** 至少对上这么多个不同片段才算相关，单个两字片段太容易撞上。 */
const MIN_MATCHED_GRAMS = 2;
/** 相关度低于这个分数不算相关（约等于两个只在一成以内候选里出现的片段）。 */
export const MIN_INPUT_RELEVANCE = 5;

function grams(text: string): Set<string> {
  const result = new Set<string>();
  const normalized = text.toLowerCase();
  for (const run of normalized.match(/[\u3400-\u9fff]+/g) ?? []) {
    for (let index = 0; index + 1 < run.length; index++) result.add(run.slice(index, index + 2));
  }
  for (const word of normalized.match(/[a-z0-9]{2,}/g) ?? []) result.add(word);
  return result;
}

function entryText(entry: MemoryEntry): string {
  return `${entry.title}\n${entry.summary}\n${entry.keywords.join(' ')}`.toLowerCase();
}

/** 为这一批候选建一个打分函数；输入里没有可用片段时一律返回 0。 */
export function inputRelevanceScorer(entries: readonly MemoryEntry[], inputText: string, playerName = ''): (entry: MemoryEntry) => number {
  const excluded = grams(playerName);
  const query = [...grams(inputText)].filter(gram => !excluded.has(gram));
  if (query.length < MIN_MATCHED_GRAMS || entries.length === 0) return () => 0;
  const texts = new Map(entries.map(entry => [entry, entryText(entry)]));
  const weights = new Map(query.map(gram => {
    let documents = 0;
    for (const text of texts.values()) if (text.includes(gram)) documents++;
    return [gram, Math.log((entries.length + 1) / (documents + 1))];
  }));
  return entry => {
    const text = texts.get(entry) ?? entryText(entry);
    let matched = 0;
    let score = 0;
    for (const [gram, weight] of weights) {
      if (!text.includes(gram)) continue;
      matched++;
      score += weight;
    }
    return matched >= MIN_MATCHED_GRAMS && score >= MIN_INPUT_RELEVANCE ? score : 0;
  };
}
