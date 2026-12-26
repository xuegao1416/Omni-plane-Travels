/**
 * 局部小地图的样例数据：故意用「笨笨 AI」常见的歪格式写 map.discover
 * （分钟写成「约一刻钟」、方位写成 270 / {dx,dy} / "NE"、kind 写成「集市」「DOCK」、scope 写成「局部」「城内」、
 * 多级嵌套的 parent），既给 `?plshot=map&local=1` 截图用，也给单测验证宽容解析。
 */
import type { WorldDef } from '../data/worlds-schema';
import type { GameState } from '../schema/variables';
import { createGameplayHost } from '../core/registry';
import type { MapTheme } from '../domains/map/types';

export interface LocalFixture {
  parentId: string;
  discover: Array<Record<string, unknown>>;
  /** 依次走到这些地点（最后一个是当前位置，倒数第二个决定朝向）。 */
  walk: string[];
}

export const LOCAL_FIXTURES: Record<MapTheme, LocalFixture> = {
  ancient: {
    parentId: 'luochuan',
    discover: [
      { name: '东市', scope: '局部', direction: '东', minutes: '约一刻钟', kind: '集市' },
      { name: '悦来客栈', scope: 'LOCAL', direction: 'NE', minutes: 10 },
      { name: '城隍庙', parent: '洛川城', direction: '北偏西20度', minutes: '两刻钟', kind: 'Temple' },
      { name: '柳家渡', scope: 'local', direction: '南边', distance: '城外三里', kind: 'DOCK' },
      { name: '威远镖局', scope: '城内', dir: 270, time: '5分钟' },
      { name: '后山竹林', scope: 'local', near: '城隍庙', direction: { dx: 0, dy: -1 }, minutes: '半个时辰' },
      { name: '乌篷船', parent: '柳家渡', direction: '东南', minutes: '一盏茶', type: 'boat' },
      { name: '回春堂', scope: 'inner', direction: '左下', minutes: '一炷香' },
    ],
    walk: ['luochuan', '东市', '悦来客栈'],
  },
  modern: {
    parentId: 'nightmarket',
    discover: [
      { name: '老王烧烤', scope: 'local', direction: 'east', minutes: '3分钟' },
      { name: '电玩城', scope: '局部', direction: '↑', minutes: '2 min', kind: 'Shop' },
      { name: '7号码头', scope: 'local', direction: 'S', minutes: '10分钟', kind: 'pier' },
      { name: '海鲜大排档', scope: 'local', direction: '西边', time: '5m' },
      { name: '天台酒吧', scope: 'local', direction: 'upper right', minutes: '约8分钟', kind: 'Bar' },
      { name: '24h便利店', parent: '港湾夜市', direction: '3点钟方向', minutes: '1分钟' },
    ],
    walk: ['nightmarket', '老王烧烤'],
  },
  scifi: {
    parentId: 'helios',
    discover: [
      { name: '对接环A', scope: 'local', direction: '北', minutes: 6, kind: 'port' },
      { name: '黑市集', scope: 'local', direction: '西南', minutes: '一刻钟', kind: 'market' },
      { name: '医疗舱', scope: 'local', direction: 45, minutes: '4分钟', kind: 'Hospital' },
      { name: '货运甲板', scope: 'local', direction: '东南偏东', minutes: '12分钟' },
      { name: '指挥舰桥', scope: 'local', direction: { dx: -1, dy: 0 }, minutes: '8分钟', kind: 'fortress' },
    ],
    walk: ['helios', '黑市集'],
  },
};

/** 走到父地点 → 按歪格式补局部地点 → 走几步。返回新状态（不改入参）。 */
export function applyLocalFixture(world: WorldDef | undefined, input: GameState, fixture: LocalFixture): GameState {
  let state = input;
  const run = (command: string, args: Record<string, unknown>) => {
    const outcome = createGameplayHost(world, state).dispatch(state, command, args, { source: 'ai' });
    if (outcome.status === 'applied') state = outcome.state;
  };
  run('map.travel', { to: fixture.parentId });
  for (const args of fixture.discover) run('map.discover', args);
  for (const to of fixture.walk.slice(1)) run('map.travel', { to });
  return state;
}
