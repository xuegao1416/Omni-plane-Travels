import { describe,expect,test } from 'bun:test';
import { getCreationStepLayout } from './creationStepLayout';

describe('creation step layout', () => {
  test('keeps ordinary worlds at four steps and profession worlds at five', () => {
    expect(getCreationStepLayout(false)).toMatchObject({ professionStep: -1, loadoutStep: 2, historyStep: 3, confirmStep: 4 });
    expect(getCreationStepLayout(false).labels).toEqual(['降临身份', '行囊与同行者', '前尘编年', '启程契约']);
    expect(getCreationStepLayout(true)).toMatchObject({ professionStep: 2, loadoutStep: 3, historyStep: 4, confirmStep: 5 });
    expect(getCreationStepLayout(true).labels).toHaveLength(5);
  });

  test('places timeline selection immediately before personal history when enabled', () => {
    const ordinaryWithTimeline = getCreationStepLayout(false, true);
    expect(ordinaryWithTimeline).toMatchObject({ professionStep: -1, loadoutStep: 2, timelineStep: 3, historyStep: 4, confirmStep: 5 });
    expect(ordinaryWithTimeline.labels).toEqual(['降临身份', '行囊与同行者', '时间线抉择', '前尘编年', '启程契约']);

    const profWithTimeline = getCreationStepLayout(true, true);
    expect(profWithTimeline).toMatchObject({ professionStep: 2, loadoutStep: 3, timelineStep: 4, historyStep: 5, confirmStep: 6 });
    expect(profWithTimeline.labels).toHaveLength(6);
    expect(profWithTimeline.timelineStep).toBe(profWithTimeline.historyStep - 1);
  });
});
