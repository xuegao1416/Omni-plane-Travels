import { memoryVisibilityMetadata } from './memoryVisibility';
import { isCurrentMemory } from './threadDedupe';
import type { NarrativeArchiveCard, NarrativeEventCard } from './types';

/** 归档卡上限。事件超出热态上限后改为归档而非删除，所以这里要比旧的 30 宽松得多。 */
export const MAX_ARCHIVE_CARDS = 200;

function eventRound(card: NarrativeEventCard): number {
  const value = card.sourceEndIndex ?? card.sourceStartIndex ?? card.validFromRound ?? 0;
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

function uniqueStrings(values: unknown[]): string[] {
  return [...new Set(values.map(value => String(value ?? '').trim()).filter(Boolean))];
}

export function archiveEventCard(card: NarrativeEventCard, archivedAt = Date.now()): NarrativeArchiveCard {
  const start = card.sourceStartIndex ?? card.validFromRound ?? null;
  const end = card.sourceEndIndex ?? start;
  const asArray = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
  return {
    ...memoryVisibilityMetadata(card),
    id: `event_archive_${card.id}`,
    title: card.title,
    arcTitle: card.title,
    summary: card.summary || card.excerpt || card.title,
    timeSpan: start != null ? `第${start}轮—第${end ?? start}轮` : '',
    keywords: uniqueStrings([card.title, ...asArray(card.entityRefs), ...asArray(card.locationRefs), ...asArray(card.timeLabels)]),
    entityRefs: uniqueStrings(asArray(card.entityRefs)),
    sourceStartIndex: start,
    sourceEndIndex: end,
    sourceEventIds: [...(card.sourceEventIds ?? [])],
    sourceType: card.sourceType,
    // 推测不能因为归档被升级成事实。
    layer: card.layer === 'inference' ? 'inference' : 'summary',
    confidence: card.confidence,
    evidence: card.evidence ? [...card.evidence] : undefined,
    conflictStatus: 'none',
    validFromRound: card.validFromRound ?? start,
    validUntilRound: null,
    createdAt: card.createdAt ?? archivedAt,
    archivedAt,
  };
}

/**
 * 热态事件超出上限时挑出要移走的卡片：先移走已被新版本取代的旧版本，再按轮次从旧到新。
 * 与数组顺序无关（读档时 eventCards 会按重要度重排，按位置裁剪会先删掉最重要的事件）。
 * 当前有效的事件转成归档卡保留；被取代的旧版本已有新版本，直接丢弃。
 */
export function retainEventCards(cards: readonly NarrativeEventCard[], maxHotEventCards: number): {
  eventCards: NarrativeEventCard[];
  archived: NarrativeArchiveCard[];
} {
  const limit = Number.isFinite(maxHotEventCards) && maxHotEventCards > 0 ? Math.floor(maxHotEventCards) : 50;
  if (cards.length <= limit) return { eventCards: [...cards], archived: [] };
  const victims = new Set(cards
    .map((card, index) => ({ card, index }))
    .sort((a, b) =>
      Number(isCurrentMemory(a.card)) - Number(isCurrentMemory(b.card))
      || eventRound(a.card) - eventRound(b.card)
      || (a.card.createdAt ?? a.card.updatedAt ?? 0) - (b.card.createdAt ?? b.card.updatedAt ?? 0)
      || a.index - b.index)
    .slice(0, cards.length - limit)
    .map(({ index }) => index));
  const archivedAt = Date.now();
  return {
    eventCards: cards.filter((_, index) => !victims.has(index)),
    archived: cards.filter((card, index) => victims.has(index) && isCurrentMemory(card)).map(card => archiveEventCard(card, archivedAt)),
  };
}
