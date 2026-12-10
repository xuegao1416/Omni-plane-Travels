import { beforeEach, describe, expect, test } from 'bun:test';
import { createDefaultMemorySystemConfig } from './memoryConfig';
import { useMemoryStore } from './memoryStore';
import { MAX_ARCHIVE_CARDS, retainEventCards } from './eventRetention';
import type { NarrativeEventCard } from './types';

function event(id: string, round: number, patch: Partial<NarrativeEventCard> = {}): NarrativeEventCard {
  return {
    id, title: `事件${id}`, summary: `第${round}轮发生的事`, excerpt: '', importance: 3, status: 'hot',
    entityRefs: ['阿九'], locationRefs: ['扬州'], threadRefs: [], timeLabels: [],
    sourceStartIndex: round, sourceEndIndex: round, validFromRound: round, validUntilRound: null,
    sourceType: 'plot_fact', layer: 'fact', confidence: 0.5, conflictStatus: 'none', sourceEventIds: [`turn_${round}`],
    createdAt: round, updatedAt: round,
    ...patch,
  };
}

beforeEach(() => {
  useMemoryStore.setState({ config: createDefaultMemorySystemConfig() });
  useMemoryStore.getState().resetMemoryRuntime();
  useMemoryStore.getState().initMemoryRuntime('retention-test');
});

describe('event card retention', () => {
  test('moves the oldest overflow into archive cards regardless of array order', () => {
    // 读档后数组按重要度重排：最重要的事件排在最前面。
    const cards = [event('important-recent', 150, { importance: 5 }), event('old', 100, { importance: 2 }), event('mid', 120), event('new', 158)];
    const { eventCards, archived } = retainEventCards(cards, 3);
    expect(eventCards.map(card => card.id)).toEqual(['important-recent', 'mid', 'new']);
    expect(archived).toHaveLength(1);
    expect(archived[0]).toMatchObject({
      id: 'event_archive_old', title: '事件old', summary: '第100轮发生的事', timeSpan: '第100轮—第100轮',
      sourceStartIndex: 100, sourceEndIndex: 100, validFromRound: 100, conflictStatus: 'none', layer: 'summary',
    });
    expect(archived[0].keywords).toEqual(expect.arrayContaining(['事件old', '阿九', '扬州']));
  });

  test('drops superseded versions before evicting current facts and keeps inference and visibility boundaries', () => {
    const cards = [
      event('a@120', 110, { conflictStatus: 'superseded', validUntilRound: 120 }),
      event('guess', 100, { layer: 'inference', sourceType: 'player_inference' }),
      event('secret', 101, { visibility: 'offscreen', playerKnown: false }),
      event('a', 120),
    ];
    const { eventCards, archived } = retainEventCards(cards, 1);
    expect(eventCards.map(card => card.id)).toEqual(['a']);
    expect(archived.map(card => card.id)).toEqual(['event_archive_guess', 'event_archive_secret']);
    expect(archived[0].layer).toBe('inference');
    expect(archived[1]).toMatchObject({ visibility: 'offscreen', playerKnown: false });
  });

  test('createCheckpoint archives overflowing events instead of deleting them', () => {
    const store = useMemoryStore.getState();
    const runtime = store.getMemoryRuntime();
    const limit = store.config.retention.maxHotEventCards;
    useMemoryStore.setState({ memoryRuntime: { ...runtime, lastIngestCursor: 200, eventCards: Array.from({ length: limit + 5 }, (_, index) => event(`e${index}`, index + 1)) } });

    useMemoryStore.getState().createCheckpoint();
    const after = useMemoryStore.getState().getMemoryRuntime();
    expect(after.eventCards).toHaveLength(limit);
    expect(after.eventCards.some(card => card.id === 'e0')).toBe(false);
    expect(after.archiveCards.map(card => card.id)).toEqual(['e0', 'e1', 'e2', 'e3', 'e4'].map(id => `event_archive_${id}`));
  });

  test('loading a save no longer truncates event cards before they can be archived', () => {
    const cards = Array.from({ length: 60 }, (_, index) => event(`e${index}`, index + 1));
    useMemoryStore.getState().fromJSON({ memoryRuntime: { ...useMemoryStore.getState().getMemoryRuntime(), eventCards: cards } });
    expect(useMemoryStore.getState().getMemoryRuntime().eventCards).toHaveLength(60);
  });

  test('archive cards keep a much longer history than the former 30-card cap', () => {
    expect(MAX_ARCHIVE_CARDS).toBeGreaterThan(30);
    const archives = Array.from({ length: MAX_ARCHIVE_CARDS + 10 }, (_, index) => ({
      id: `arc${index}`, title: `归档${index}`, arcTitle: `归档${index}`, summary: '', timeSpan: '', keywords: [], entityRefs: [],
      sourceStartIndex: index, sourceEndIndex: index,
    }));
    useMemoryStore.getState().fromJSON({ memoryRuntime: { ...useMemoryStore.getState().getMemoryRuntime(), archiveCards: archives } });
    const loaded = useMemoryStore.getState().getMemoryRuntime().archiveCards;
    expect(loaded).toHaveLength(MAX_ARCHIVE_CARDS);
    expect(loaded[0].id).toBe('arc10');
  });
});
