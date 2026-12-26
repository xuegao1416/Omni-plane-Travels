export const SLOTS_PER_HALL_PAGE = 6;

export function getBuiltinHallPageCount(builtinWorldCount = SLOTS_PER_HALL_PAGE): number {
  return Math.max(1, Math.ceil(Math.max(1, builtinWorldCount) / SLOTS_PER_HALL_PAGE));
}

export function getHallPageCount(customWorldCount: number, builtinWorldCount = SLOTS_PER_HALL_PAGE): number {
  return getBuiltinHallPageCount(builtinWorldCount) + 1 + Math.floor(customWorldCount / SLOTS_PER_HALL_PAGE);
}

export function canAdvanceHallPage(hallPage: number, visibleWorldCount: number, builtinWorldCount = SLOTS_PER_HALL_PAGE): boolean {
  return hallPage < getBuiltinHallPageCount(builtinWorldCount) || visibleWorldCount >= SLOTS_PER_HALL_PAGE;
}
