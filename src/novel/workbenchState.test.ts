import { describe, expect, test } from 'bun:test';
import type { NovelDataset } from './types';
import { canCreateNovelWorld, mergeNovelChapterWithPrevious, rebuildNovelDatasetSegments, renameNovelChapter, splitNovelChapter } from './workbenchState';
import { buildNovelTaskPlan } from './taskPlan';

const base: NovelDataset = {
  id: 'dataset', title: '小说', sourceType: 'txt', rawTextLength: 10,
  chapters: [], staticMaterial: { summary: '完整世界概览' },
  segments: [
    { id: 's0', index: 0, title: '开局一', chapterIds: [], summary: '一', hardConstraints: [], events: [], status: 'completed' },
    { id: 's1', index: 1, title: '开局二', chapterIds: [], summary: '', hardConstraints: [], events: [], status: 'failed' },
  ],
  analysisStatus: 'partial', createdAt: 1, updatedAt: 1,
};

describe('novel workbench readiness', () => {
  test('allows a partial static world even when its selected plot segment failed', () => {
    expect(canCreateNovelWorld(base, 0)).toBe(true);
    expect(canCreateNovelWorld(base, 1)).toBe(true);
    expect(canCreateNovelWorld({ ...base, staticMaterial: {} }, 0)).toBe(false);
  });

  test('supports correcting chapter titles and boundaries before analysis', () => {
    const chapters = [
      { id: 'c0', datasetId: 'dataset', index: 0, title: '误识别一', content: '甲乙丙', startOffset: 0, endOffset: 3 },
      { id: 'c1', datasetId: 'dataset', index: 1, title: '误识别二', content: '丁戊己庚', startOffset: 3, endOffset: 7 },
    ];
    const renamed = renameNovelChapter(chapters, 0, '序章');
    const split = splitNovelChapter(renamed, 1, 2);
    const merged = mergeNovelChapterWithPrevious(split, 2);

    expect(renamed[0].title).toBe('序章');
    expect(split.map(chapter => chapter.content)).toEqual(['甲乙丙', '丁戊', '己庚']);
    expect(merged.map(chapter => chapter.content)).toEqual(['甲乙丙', '丁戊\n\n己庚']);
    expect(merged.map(chapter => chapter.index)).toEqual([0, 1]);
  });

  test('rebuilds a 10-chapter custom range on a 1,500-chapter novel quickly without mutating rawText', () => {
    const chapterBody = '青云山上风雷涌动，弟子演练御剑之术。'.repeat(110); // ~2,000 chars
    let cursor = 0;
    const chapters = Array.from({ length: 1500 }, (_, index) => {
      const title = `第${index + 1}章 试炼`;
      const startOffset = cursor + title.length + 1;
      const endOffset = startOffset + chapterBody.length;
      cursor = endOffset + 2;
      return {
        id: `big-c-${index}`,
        datasetId: 'big-novel',
        index,
        title,
        content: chapterBody,
        included: true,
        startOffset,
        endOffset,
        wordCount: chapterBody.length,
        contentHash: `h-${index}`,
      };
    });
    const rawText = 'RAW_SENTINEL';
    const bigDataset: NovelDataset = {
      id: 'big-novel',
      title: '超长测试',
      sourceType: 'txt',
      rawText,
      rawTextLength: rawText.length,
      chapters,
      staticMaterial: {},
      segments: [{
        id: 'big-s-0',
        datasetId: 'big-novel',
        index: 0,
        title: chapters[0].title,
        chapterIds: [chapters[0].id],
        sourceText: chapters[0].content,
        sourceRanges: [{ chapterId: chapters[0].id, startOffset: 0, endOffset: chapters[0].content.length }],
        status: 'completed',
        summary: '已有摘要',
        hardConstraints: [],
        events: [],
        evidenceRefs: [],
      }],
      analysisStatus: 'draft',
      createdAt: 1,
      updatedAt: 1,
    };

    const start = performance.now();
    const rebuilt = rebuildNovelDatasetSegments(bigDataset, chapters, {
      mode: 'custom',
      maxTokens: 6000,
      startChapterIndex: 0,
      endChapterIndex: 9,
    });
    const plan = buildNovelTaskPlan(rebuilt, { goal: 'background', inputBudget: 6000 });
    const elapsedMs = performance.now() - start;

    expect(rebuilt.rawText).toBe(rawText);
    expect(rebuilt.chapters).toBe(chapters);
    expect(rebuilt.segments).toHaveLength(10);
    expect(rebuilt.segments[0].id).toBe('big-s-0');
    expect(rebuilt.segments[0].status).toBe('completed');
    expect(plan.batches.length).toBeGreaterThan(0);
    expect(elapsedMs).toBeLessThan(500);
  });
});
