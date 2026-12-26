import { describe, expect, test } from 'bun:test';
import type { WorldDef } from '../../../data/worlds-schema';
import { MAP_TEMPLATES } from '../../../domains/map/templates';
import { buildMapViewModel } from '../../../domains/map/viewModel';
import type { MapTheme } from '../../../domains/map/types';
import { createDefaultGameState } from '../../../schema/variables';
import { createGameplayHost } from '../../../core/registry';
import { LOCAL_FIXTURES, applyLocalFixture } from '../../../dev/localMapFixtures';
import { SCENE_H, SCENE_W, buildLocalScene, headingOf } from './scene';

function worldFor(theme: MapTheme): WorldDef {
  const config = MAP_TEMPLATES[theme].build();
  return { id: `local_test_${theme}`, name: 'test', description: '', modules: [{ moduleId: 'map', name: '世界地图', enabled: true, moduleConfig: config as unknown as Record<string, unknown> }] };
}

function playView(theme: MapTheme) {
  const world = worldFor(theme);
  let state = createDefaultGameState();
  state = createGameplayHost(world, state).prepare(state);
  state = applyLocalFixture(world, state, LOCAL_FIXTURES[theme]);
  return buildMapViewModel(world, state)!;
}

describe('local map scene', () => {
  for (const theme of ['ancient', 'modern', 'scifi'] as const) {
    test(`${theme}: sloppy AI discover calls all land in the local map`, () => {
      const view = playView(theme);
      const fixture = LOCAL_FIXTURES[theme];
      const children = view.locations.filter(item => item.location.parentId === fixture.parentId);
      // 每条歪格式的 discover 都落进局部小图（嵌套的也被压平到同一个父地点）。
      expect(children.length).toBe(fixture.discover.length);
      expect(view.current?.location.name).toBe(fixture.walk[fixture.walk.length - 1]);
      expect(view.current?.location.parentId).toBe(fixture.parentId);
    });

    test(`${theme}: scene is deterministic, in bounds, and labels never overlap`, () => {
      const view = playView(theme);
      const parentId = LOCAL_FIXTURES[theme].parentId;
      const a = buildLocalScene(view, parentId, { theme })!;
      const b = buildLocalScene(view, parentId, { theme })!;
      expect(a).not.toBeNull();
      expect(JSON.stringify(a.nodes.map(node => [node.id, node.x, node.y]))).toBe(JSON.stringify(b.nodes.map(node => [node.id, node.x, node.y])));
      expect(a.buildings.length).toBe(b.buildings.length);
      for (const node of a.nodes) {
        expect(node.x).toBeGreaterThan(0); expect(node.x).toBeLessThan(SCENE_W);
        expect(node.y).toBeGreaterThan(0); expect(node.y).toBeLessThan(SCENE_H);
      }
      // 地点之间留得出写名字的空间
      for (let i = 0; i < a.nodes.length; i++) for (let j = i + 1; j < a.nodes.length; j++) {
        expect(Math.hypot(a.nodes[i]!.x - a.nodes[j]!.x, a.nodes[i]!.y - a.nodes[j]!.y)).toBeGreaterThan(60);
      }
      const boxes = [...a.labels.values()];
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const p = boxes[i]!; const q = boxes[j]!;
        const overlap = p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y;
        expect(overlap).toBe(false);
      }
      // 每个地点都画得出路（孤立的补小径）
      const reached = new Set(a.roads.flatMap(road => [road.from, road.to]));
      for (const node of a.nodes) if (a.nodes.length > 1) expect(reached.has(node.id)).toBe(true);
      expect(a.buildings.length).toBeGreaterThan(10);
      expect(headingOf(a, view.trail, view.current?.location.id)).toBeDefined();
      // 每个出口都有标签，且所有标签不与顶部工具栏、右侧缩放栏、底部信息栏、罗盘重叠
      expect(a.exitLabels.size).toBe(a.exits.length);
      const hudBoxes = [
        { x: 0, y: 0, w: SCENE_W, h: 58 },
        { x: SCENE_W - 76, y: 0, w: 76, h: 200 },
        { x: 0, y: SCENE_H - 66, w: SCENE_W, h: 66 },
        { x: SCENE_W - 114, y: SCENE_H - 168, w: 98, h: 102 },
      ];
      for (const box of [...a.labels.values(), ...a.exitLabels.values()]) {
        for (const hud of hudBoxes) {
          const hit = box.x < hud.x + hud.w && box.x + box.w > hud.x && box.y < hud.y + hud.h && box.y + box.h > hud.y;
          expect(hit).toBe(false);
        }
      }
      // 出口标签也不压任何地点图标（避免「往 新曙光」盖住「黑市集」）
      for (const box of a.exitLabels.values()) {
        for (const node of a.nodes) {
          const disc = { x: node.x - (node.isParent ? 26 : 18), y: node.y - (node.isParent ? 34 : 26), w: node.isParent ? 52 : 36, h: node.isParent ? 44 : 34 };
          const hit = box.x < disc.x + disc.w && box.x + box.w > disc.x && box.y < disc.y + disc.h && box.y + box.h > disc.y;
          expect(hit).toBe(false);
        }
      }
      if (theme === 'scifi') expect(a.fields.length).toBe(0);
    });
  }

  test('ancient river city gets a wall, a river with bridges, and exits to the world map', () => {
    const view = playView('ancient');
    const scene = buildLocalScene(view, 'luochuan', { theme: 'ancient' })!;
    expect(scene.kind).toBe('city');
    expect(scene.wall?.style).toBe('wall');
    expect(scene.wall!.y + scene.wall!.h).toBeLessThanOrEqual(SCENE_H - 70);
    expect(scene.water).toBeDefined();
    expect(scene.exits.length).toBeGreaterThan(0);
    expect(scene.nodes.find(node => node.view.location.name === '柳家渡')?.outside).toBe(true);
    expect(scene.nodes.find(node => node.view.location.name === '乌篷船')?.outside).toBe(true);
    // 主角「此」标记区域不被自身标签遮挡
    const currentNode = scene.nodes.find(node => node.view.location.name === '悦来客栈')!;
    const currentLabel = scene.labels.get(currentNode.id)!;
    const pinBox = { x: currentNode.x - 12, y: currentNode.y - 54, w: 24, h: 30 };
    const coversPin = currentLabel.x < pinBox.x + pinBox.w && currentLabel.x + currentLabel.w > pinBox.x
      && currentLabel.y < pinBox.y + pinBox.h && currentLabel.y + currentLabel.h > pinBox.y;
    expect(coversPin).toBe(false);
    // 指定了方位的地点在对的一侧：东市在城中心以东
    const center = scene.nodes.find(node => node.isParent)!;
    const east = scene.nodes.find(node => node.view.location.name === '东市')!;
    expect(east.x).toBeGreaterThan(center.x);
  });

  test('compact mode only labels the key places and never crashes on a parent with no children', () => {
    const view = playView('modern');
    const parentId = LOCAL_FIXTURES.modern.parentId;
    const scene = buildLocalScene(view, parentId, { theme: 'modern', compact: true, labelOnly: new Set([parentId]) })!;
    expect([...scene.labels.keys()].every(id => id === parentId)).toBe(true);
    const lonely = view.locations.find(item => !item.location.parentId && item.childCount === 0)!;
    expect(buildLocalScene(view, lonely.location.id, { theme: 'modern' })?.nodes.length).toBe(1);
    expect(buildLocalScene(view, 'no_such_place', { theme: 'modern' })).toBeNull();
  });
});
