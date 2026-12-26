import { describe,expect,test } from 'bun:test';
import { canAdvanceHallPage,getBuiltinHallPageCount,getHallPageCount } from './worldHallPagination';

describe('world hall pagination', () => {
  test('keeps an empty custom-world page after every full group of six', () => {
    expect(getHallPageCount(0)).toBe(2);
    expect(getHallPageCount(5)).toBe(2);
    expect(getHallPageCount(6)).toBe(3);
    expect(getHallPageCount(12)).toBe(4);
  });

  test('allows a full custom-world page to advance to its empty successor', () => {
    expect(canAdvanceHallPage(1, 6)).toBe(true);
    expect(canAdvanceHallPage(1, 5)).toBe(false);
  });

  test('paginates eight built-in worlds across two built-in sectors before custom sectors', () => {
    expect(getBuiltinHallPageCount(8)).toBe(2);
    expect(getHallPageCount(0, 8)).toBe(3);
    expect(getHallPageCount(6, 8)).toBe(4);
    expect(canAdvanceHallPage(0, 6, 8)).toBe(true);
    expect(canAdvanceHallPage(1, 2, 8)).toBe(true);
    expect(canAdvanceHallPage(2, 5, 8)).toBe(false);
    expect(canAdvanceHallPage(2, 6, 8)).toBe(true);
  });
});
