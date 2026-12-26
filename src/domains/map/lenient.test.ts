import { describe, expect, test } from 'bun:test';
import {
  coerceDirectionText, coerceLocationKind, coerceMinutes, coerceRouteKind, coerceScope, directionLabel, parseDirectionAngle,
  sanitizeLocations, sanitizeRoutes,
} from './lenient';
import type { MapLocation, MapRoute } from './types';

const label = (value: unknown) => {
  const angle = parseDirectionAngle(value);
  return angle === undefined ? undefined : directionLabel(angle);
};

describe('lenient map parsing (sloppy AI output)', () => {
  test('directions in many formats', () => {
    expect(label('东')).toBe('东');
    expect(label('西南角')).toBe('西南');
    expect(label('左上')).toBe('西北');
    expect(label('右下方')).toBe('东南');
    expect(label('村头')).toBe('西');
    expect(label('村尾')).toBe('东');
    expect(label('NE')).toBe('东北');
    expect(label('north-east')).toBe('东北');
    expect(label('upper left')).toBe('西北');
    expect(label('↗')).toBe('东北');
    expect(label('3点钟方向')).toBe('东');
    expect(label('45°')).toBe('东北');
    expect(label(180)).toBe('南');
    expect(label({ dx: 1, dy: 1 })).toBe('东南');
    expect(label([0, -1])).toBe('北');
    expect(label('城南门外')).toBe('南');
    // 北偏东 30° = 方位角 30°
    expect(parseDirectionAngle('北偏东30度')).toBeCloseTo(((30 - 90) * Math.PI) / 180, 5);
    // 不是方位的词不乱认
    expect(label('上游')).toBeUndefined();
    expect(label('东西两侧')).toBeUndefined();
    expect(label('')).toBeUndefined();
    expect(label(null)).toBeUndefined();
  });

  test('minutes in many formats', () => {
    expect(coerceMinutes(15)).toBe(15);
    expect(coerceMinutes('15')).toBe(15);
    expect(coerceMinutes('约15分钟')).toBe(15);
    expect(coerceMinutes('一刻钟')).toBe(15);
    expect(coerceMinutes('两刻')).toBe(30);
    expect(coerceMinutes('半个时辰')).toBe(60);
    expect(coerceMinutes('1h30m')).toBe(90);
    expect(coerceMinutes('1小时30分')).toBe(90);
    expect(coerceMinutes('一个半小时')).toBe(90);
    expect(coerceMinutes('一炷香')).toBe(30);
    expect(coerceMinutes('三里路')).toBe(21);
    expect(coerceMinutes({ minutes: '20' })).toBe(20);
    expect(coerceMinutes('附近')).toBe(8);
    expect(coerceMinutes('附近', { vague: false })).toBeUndefined();
    expect(coerceMinutes('abc')).toBeUndefined();
    expect(coerceMinutes(-5)).toBeUndefined();
    expect(coerceMinutes(99999)).toBe(1440);
  });

  test('kinds, scopes and route kinds', () => {
    expect(coerceLocationKind('客栈')).toBe('market');
    expect(coerceLocationKind('Inn')).toBe('market');
    expect(coerceLocationKind('DOCK')).toBe('port');
    expect(coerceLocationKind('都城')).toBe('capital');
    expect(coerceLocationKind('城门')).toBe('fortress');
    expect(coerceLocationKind(undefined, '悦来客栈', '', { local: true })).toBe('market');
    expect(coerceScope('局部')).toBe('local');
    expect(coerceScope('LOCAL')).toBe('local');
    expect(coerceScope('城内')).toBe('local');
    expect(coerceScope('大地图')).toBe('world');
    expect(coerceScope('???')).toBeUndefined();
    expect(coerceRouteKind('官道')).toBe('road');
    expect(coerceRouteKind('小路')).toBe('trail');
    expect(coerceRouteKind('Ferry')).toBe('river');
    expect(coerceRouteKind('ROAD')).toBe('road');
    expect(coerceDirectionText(90)).toBe('东');
    expect(coerceDirectionText('  西北 ')).toBe('西北');
    expect(coerceDirectionText('NE')).toBe('东北');
    expect(coerceDirectionText('upper right')).toBe('东北');
    expect(coerceDirectionText('↑')).toBe('北');
    expect(coerceDirectionText('左下')).toBe('西南');
    expect(coerceDirectionText('3点钟方向')).toBe('东');
    expect(coerceDirectionText('北偏西20度')).toBe('北偏西20度');
    expect(coerceLocationKind('boat')).toBe('port');
    expect(coerceLocationKind('Hospital')).toBe('market');
  });

  test('sanitizeLocations fixes parent names, nesting, cycles and bad fields', () => {
    const raw = [
      { id: 'c', name: '蔡州城', kind: 'city', x: 100, y: 100 },
      { id: 's1', name: '柳家渡', kind: 'Dock', x: 100, y: 100, parentId: '蔡州城', relativeMinutes: '约10分钟', relativeDirection: 'NE' },
      { id: 's2', name: '乌篷船', kind: 'landmark', x: Number.NaN, y: 100, parentId: 's1', relativeDirection: 45 },
      { id: 'a', name: 'A', kind: 'town', x: 0, y: 0, parentId: 'b' },
      { id: 'b', name: 'B', kind: 'town', x: 0, y: 0, parentId: 'a' },
      { id: 'z', name: '孤儿', kind: 'x', x: 0, y: 0, parentId: '不存在' },
      { id: 'c', name: '重复 id', kind: 'town', x: 0, y: 0 },
      { id: 'n', name: '', kind: 'town', x: 0, y: 0 },
    ] as unknown as MapLocation[];
    const out = sanitizeLocations(raw);
    const byId = new Map(out.map(item => [item.id, item]));
    expect(out.length).toBe(6);
    expect(byId.get('c')).toBe(raw[0]!); // 没改动的保持引用
    expect(byId.get('s1')).toMatchObject({ parentId: 'c', kind: 'port', relativeMinutes: 10, relativeDirection: '东北' });
    expect(byId.get('s2')).toMatchObject({ parentId: 'c', relativeDirection: '东北', x: 100 }); // 45 = 罗盘方位角
    expect(Number.isFinite(byId.get('s2')!.x)).toBe(true);
    // 成环：一个回到大地图，另一个挂在它下面
    expect(Boolean(byId.get('a')!.parentId) !== Boolean(byId.get('b')!.parentId)).toBe(true);
    expect(byId.get('z')!.parentId).toBeUndefined();
    expect(byId.get('z')!.kind).toBe('town');
  });

  test('sanitizeRoutes resolves endpoint names and bad kinds/minutes', () => {
    const locations = [{ id: 'c', name: '蔡州城', kind: 'city', x: 0, y: 0 }, { id: 's1', name: '柳家渡', kind: 'port', x: 0, y: 0 }] as MapLocation[];
    const out = sanitizeRoutes([
      { id: 'r1', from: '蔡州城', to: 's1', kind: '水路', minutes: '一刻钟' },
      { id: 'r2', from: 'c', to: 's1', kind: 'road' },
    ] as unknown as MapRoute[], locations);
    expect(out[0]).toMatchObject({ from: 'c', to: 's1', kind: 'river', minutes: 15 });
    expect(out[1]!.kind).toBe('road');
  });
});
