import 'fake-indexeddb/auto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { WORLDS, isBuiltinWorldId } from '../../worldLoader';
import { resolveWorldArtwork } from '../../worldArtwork';
import { BUILTIN_WORLD_MAPS } from '../../worldMaps';
import { validateGeneratedMap } from '../../../domains/map/generation';
import { allRealmLocations, isRealmUnlocked, resolveActiveRealmId } from '../../../domains/map/realms';
import { buildMapViewModel, planMapTravel } from '../../../domains/map/viewModel';
import { createGameplayHost } from '../../../core/registry';
import { createDefaultGameState } from '../../../schema/variables';
import { CreateJourney } from '../../../context/createJourney';
import { BUILTIN_PROFESSION_PACKS, validateProfessionPack, resolveProfessionBinding } from '../../professions';
import { WARHAMMER_40K_DIRECTOR_DEFINITION, getBuiltinDirectorDefinition } from '../../directors';
import { validateDirectorDefinition } from '../../../director/definitionSchema';
import { getDirectorDefinition, saveDirectorDefinition } from '../../../director/definitionStore';
import { bindDirectorDefinition } from '../../../director/sourceAdapter';
import { createEmptyDirectorState } from '../../../director/types';
import { ensureDirectorState } from '../../../director/runtime';
import { normalizeTimeSystemConfig } from '../../../time/worldClock';
import { validateEventCatalog } from '../../../events/validate';
import { formatSnapshotForMainAI } from '../../../utils/npcHelpers';
import { convertWorldBookDefsToEntries, createWorldBookManager } from '../../../worldbook';

describe('built-in world: warhammer_40k', () => {
  const world = WORLDS.find(item => item.id === 'warhammer_40k');

  test('registers world metadata, 361 encyclopedic worldbook entries, calendar, 4 timelines, 12 events, and artwork', () => {
    expect(world).toBeDefined();
    expect(isBuiltinWorldId('warhammer_40k')).toBe(true);
    expect(world!.name).toBe('战锤40K');

    const entries = world!.worldBookEntries ?? [];
    expect(entries.length).toBeGreaterThanOrEqual(360);
    const uids = entries.map(entry => entry.uid);
    expect(new Set(uids).size).toBe(uids.length);
    expect(entries.filter(entry => entry.constant).length).toBe(4);

    // Every non-constant entry has valid keywords, and every entry disables downward recursion by default
    for (const entry of entries) {
      expect(entry.preventRecursion).toBe(true);
      if (!entry.constant) {
        expect(entry.key.length).toBeGreaterThanOrEqual(1);
        expect(entry.key.every(k => k.trim().length > 0)).toBe(true);
      }
      expect(entry.key).not.toContain('人物书专用');
      expect(entry.content.trim().length).toBeGreaterThanOrEqual(80);
    }

    const avgChars = entries.reduce((sum, entry) => sum + entry.content.length, 0) / entries.length;
    expect(avgChars).toBeGreaterThanOrEqual(160);

    // WorldDossier structured meta integrity
    for (const entry of entries.filter(e => e.entryType === 'factions')) {
      expect(entry.meta?.factions?.length).toBeGreaterThanOrEqual(1);
    }
    for (const entry of entries.filter(e => e.entryType === 'npcs')) {
      expect(entry.meta?.npcs?.length).toBeGreaterThanOrEqual(1);
    }
    for (const entry of entries.filter(e => e.entryType === 'events')) {
      expect(entry.meta?.events?.length).toBeGreaterThanOrEqual(1);
    }

    // Worldbook scanner keeps neutral turns lean and activates targeted canon topics cleanly
    const manager = createWorldBookManager(convertWorldBookDefsToEntries(entries));
    const neutral = manager.scanAndBuildInjection([], '我睁开眼睛，打量四周');
    expect(neutral.activatedEntries).toHaveLength(4);

    const targeted = manager.scanAndBuildInjection([], '我在卡迪亚要塞听克里德讲起阿巴顿与黑石方尖碑，远处传来爆弹枪声');
    expect(targeted.activatedEntries.length).toBeGreaterThanOrEqual(8);
    expect(targeted.activatedEntries.length).toBeLessThanOrEqual(20);
    const targetedNames = new Set(targeted.activatedEntries.map(e => e.comment));
    expect(targetedNames.has('卡迪亚要塞')).toBe(true);
    expect(targetedNames.has('总司令克里德')).toBe(true);
    expect(targetedNames.has('掠夺者阿巴顿')).toBe(true);
    expect(targetedNames.has('爆弹枪与特种爆弹弹药')).toBe(true);

    // Spot-check newly expanded lore topics
    const spotChecks: Array<[string, string]> = [
      ['察合台可汗', '察合台可汗'],
      ['沃坦联盟', '沃坦联盟（星际矮人血亲联盟）'],
      ['天堂之战', '天堂之战与古圣陨落'],
      ['阿斯塔特动力甲', '阿斯塔特动力甲演变谱系（Mk II–Mk X）'],
      ['涅克洛蒙达', '涅克洛蒙达巢都世界'],
      ['背叛者卡恩', '背叛者卡恩'],
      ['指挥官远见', '指挥官远见（欧肖瓦）'],
    ];
    for (const [query, expectedTitle] of spotChecks) {
      const scan = manager.scanAndBuildInjection([], query);
      expect(scan.activatedEntries.some(e => e.comment === expectedTitle)).toBe(true);
    }

    // 4 canonical timelines
    const timelines = world!.timelines ?? [];
    expect(timelines.map(t => t.id)).toEqual([
      'm30_great_crusade',
      'm31_horus_heresy',
      'm41_twilight',
      'm42_dark_imperium',
    ]);
    expect(timelines.filter(t => t.recommended).map(t => t.id)).toEqual(['m41_twilight']);

    // Economy timeSystem normalizes cleanly
    const economy = entries.find(entry => entry.entryType === 'economy' && entry.meta?.timeSystem);
    expect(economy).toBeDefined();
    const clockCfg = normalizeTimeSystemConfig(economy!.meta!.timeSystem);
    expect(clockCfg.mode).toBe('custom');
    expect(clockCfg.calendarName).toBe('帝国历法');
    expect(clockCfg.eraName).toBe('M41');

    // Artwork resolves to dedicated file on disk
    const artwork = resolveWorldArtwork({ id: 'warhammer_40k' });
    expect(artwork.source).toBe('builtin');
    expect(artwork.src).toBe('/art/theme/worlds/warhammer_40k-scene.png');
    expect(existsSync(resolve(process.cwd(), 'public', artwork.src.replace(/^\//, '')))).toBe(true);

    // 12 event cards pass validation cleanly
    const shippedEvents = (world!.eventPacks ?? []).flatMap(pack => pack.events ?? []);
    expect(shippedEvents).toHaveLength(12);
    expect(validateEventCatalog(world!).filter(issue => issue.level === 'error')).toEqual([]);
  });

  test('ships global zero-default stat baseline', () => {
    const statModule = world!.modules?.find(m => m.moduleId === 'stat');
    expect(statModule?.initialState).toEqual({
      attrA: 100,
      attrB: 0,
      dim1: 0,
      dim2: 0,
      dim3: 0,
      dim4: 0,
      dim5: 0,
      dim6: 0,
      special: {
        warp_corruption: 0,
        imperial_renown: 0,
      },
    });
  });

  test('ships dual sci-fi galactic maps aligned with worldbook lore entries and great rift switching', () => {
    const mapEntry = BUILTIN_WORLD_MAPS.warhammer_40k;
    expect(mapEntry).toBeDefined();
    const map = mapEntry.build();
    expect(validateGeneratedMap(map).filter(issue => issue.level === 'error')).toEqual([]);

    expect(map.realms).toHaveLength(2);
    const unified = map.realms![0]!;
    const rift = map.realms![1]!;
    expect(unified.id).toBe('galaxy_unified');
    expect(unified.theme).toBe('scifi');
    expect(unified.landform).toBe('space');
    expect(unified.regions).toHaveLength(6);
    expect(unified.locations).toHaveLength(18);
    expect(rift.id).toBe('galaxy_rift');
    expect(rift.regions).toHaveLength(5);
    expect(rift.locations).toHaveLength(12);
    expect(map.realmPortals).toHaveLength(2);

    // Each realm is internally connected
    for (const realm of map.realms!) {
      const adj = new Map<string, string[]>();
      for (const loc of realm.locations) adj.set(loc.id, []);
      for (const route of realm.routes) {
        adj.get(route.from)?.push(route.to);
        adj.get(route.to)?.push(route.from);
      }
      const visited = new Set<string>();
      const queue = [realm.startLocationId!];
      while (queue.length) {
        const cur = queue.shift()!;
        if (visited.has(cur)) continue;
        visited.add(cur);
        for (const nxt of adj.get(cur) ?? []) if (!visited.has(nxt)) queue.push(nxt);
      }
      expect(visited.size).toBe(realm.locations.length);
    }

    // Exact lore name match for all 30 locations
    const allLocs = allRealmLocations(map);
    expect(allLocs).toHaveLength(30);
    const loreNames = new Set((world!.worldBookEntries ?? []).filter(e => e.entryType === 'lore').map(e => e.comment));
    for (const loc of allLocs) {
      expect(loreNames.has(loc.name)).toBe(true);
    }

    // Every linked event exists in the pack
    const eventIds = new Set((world!.eventPacks ?? []).flatMap(pack => (pack.events ?? []).map(event => `${pack.id}/${event.id}`)));
    for (const loc of allLocs) {
      for (const ev of loc.links?.events ?? []) {
        expect(eventIds.has(`${ev.packId}/${ev.eventId}`)).toBe(true);
      }
    }

    // Atlas allows free realm switching
    const atlasUnified = buildMapViewModel(world!, null, { atlas: true, config: map });
    expect(atlasUnified!.activeRealmId).toBe('galaxy_unified');
    expect(atlasUnified!.locations).toHaveLength(18);
    const atlasRift = buildMapViewModel(world!, null, { atlas: true, config: map, realmId: 'galaxy_rift' });
    expect(atlasRift!.activeRealmId).toBe('galaxy_rift');
    expect(atlasRift!.locations).toHaveLength(12);

    // Locked before Great Rift flag; unlocked after
    const baseState = createDefaultGameState();
    const host = createGameplayHost(world!, baseState);
    const preRift = host.prepare(baseState);
    expect(isRealmUnlocked(rift, 1, preRift, map)).toBe(false);
    expect(resolveActiveRealmId(map, preRift, 'galaxy_rift', false)).toBe('galaxy_unified');

    const postRift = structuredClone(preRift);
    postRift.flags = { ...(postRift.flags ?? {}), 大裂隙已开启: true };
    expect(isRealmUnlocked(rift, 1, postRift, map)).toBe(true);
    expect(resolveActiveRealmId(map, postRift, 'galaxy_rift', false)).toBe('galaxy_rift');

    // Cross-realm portal planning works once unlocked
    postRift.世界.空间定位.当前位置 = '卡迪亚要塞';
    if (postRift.map) {
      postRift.map.current = 'cadia_gate';
      postRift.map.discovered = [...new Set([...postRift.map.discovered, 'cadia_gate'])];
      postRift.map.visited = [...new Set([...postRift.map.visited, 'cadia_gate'])];
    }
    const preparedAtCadia = host.prepare(postRift);
    const crossPlan = planMapTravel(world!, preparedAtCadia, 'cadia_ruins');
    expect(crossPlan.ok).toBe(true);
    const crossed = host.dispatch(preparedAtCadia, 'map.travel', { to: 'cadia_ruins' });
    expect(crossed.status).toBe('applied');
    expect(crossed.state.map?.current).toBe('cadia_ruins');
  });

  test('ships 12-path profession pack with 100 pyramid talents (46/24/16/8/6) and 16 skills', () => {
    const pack = BUILTIN_PROFESSION_PACKS.find(item => item.manifest.id === 'warhammer40k-paths');
    expect(pack).toBeDefined();
    expect(validateProfessionPack(pack!)).toEqual({ ok: true, errors: [] });

    const resolved = resolveProfessionBinding({ packIds: ['warhammer40k-paths'], professionsEnabled: true });
    expect(resolved.professions).toHaveLength(12);
    expect(resolved.innateTalents).toHaveLength(100);
    expect(resolved.freeSkills).toHaveLength(16);

    const byRarity = new Map<string, number>();
    for (const talent of resolved.innateTalents) {
      byRarity.set(talent.rarity ?? '普通', (byRarity.get(talent.rarity ?? '普通') ?? 0) + 1);
    }
    expect(byRarity.get('普通')).toBe(46);
    expect(byRarity.get('精良')).toBe(24);
    expect(byRarity.get('稀有')).toBe(16);
    expect(byRarity.get('史诗')).toBe(8);
    expect(byRarity.get('传说')).toBe(6);

    // Every path has 9 nodes with no broken prereqs
    for (const prof of resolved.professions) {
      expect(prof.abilities).toHaveLength(9);
      const ids = new Set(prof.abilities.map(a => a.id));
      for (const ability of prof.abilities) {
        for (const pre of ability.prerequisites ?? []) {
          expect(ids.has(pre)).toBe(true);
        }
      }
    }
  });

  test('ships valid 6-stage / 18-node / 20-character acyclic director storyline', () => {
    const def = getBuiltinDirectorDefinition('builtin:warhammer_40k', '1.0.0');
    expect(def).toBeDefined();
    const validated = validateDirectorDefinition(WARHAMMER_40K_DIRECTOR_DEFINITION);
    expect(validated.stages).toHaveLength(6);
    expect(validated.nodes).toHaveLength(18);
    expect(validated.characters).toHaveLength(20);

    // Ensure acyclic DAG
    const nodeMap = new Map(validated.nodes.map(n => [n.id, n]));
    const color = new Map<string, number>();
    const visit = (id: string) => {
      color.set(id, 1);
      for (const dep of nodeMap.get(id)?.dependsOn ?? []) {
        expect(nodeMap.has(dep)).toBe(true);
        expect(color.get(dep)).not.toBe(1);
        if (!color.get(dep)) visit(dep);
      }
      color.set(id, 2);
    };
    for (const node of validated.nodes) if (!color.get(node.id)) visit(node.id);

    // Every stage referenced by a timeline exists in director definition
    const stageIds = new Set(validated.stages.map(s => s.id));
    for (const tl of world!.timelines ?? []) {
      if (tl.directorStageId) expect(stageIds.has(tl.directorStageId)).toBe(true);
    }

    // Binding from M42 start stage succeeds cleanly
    const bound = bindDirectorDefinition(createEmptyDirectorState(), validated, {
      startStageId: 'stage_indomitus',
    });
    expect(bound.sourceBinding?.stages?.map(s => s.id)).toEqual([
      'stage_indomitus',
      'stage_nihilus_crusade',
    ]);
  });

  test('CreateJourney links M30 vs M42 timeline into clock, map, flags, state axes, director, and prompt snapshot', async () => {
    await saveDirectorDefinition(WARHAMMER_40K_DIRECTOR_DEFINITION);
    expect(await getDirectorDefinition('builtin:warhammer_40k', '1.0.0')).not.toBeNull();

    const makeJourney = async (timelineId: string) => {
      const journey = new CreateJourney({
        chooseName: async () => `战锤测试-${timelineId}`,
        getDefinition: async (id, version) => getBuiltinDirectorDefinition(id, version),
        resolveProfession: () => undefined,
        runModules: async () => ({ warnings: [] }),
        persist: async () => {},
        activate: () => {},
      });
      const res = await journey.start({
        worldId: 'warhammer_40k',
        world: world!,
        profile: {
          name: '卡尔',
          gender: '男',
          age: '28',
          background: '星界军出身',
          personality: '沉稳',
          appearance: '',
          career: '',
          socialClass: '',
          organization: '',
          specialIdentity: '',
          perspective: '第二人称',
          initialSkills: {},
          initialItems: {},
          customNpcs: [],
          timelineId,
        },
        characterHistory: '自巢都征募入伍。',
        memoryConfig: { enabled: false },
        variableConfig: { apiPresetId: 'test' },
      });
      expect(res.status).toBe('created');
      if (res.status !== 'created') throw new Error('expected journey creation');
      expect(res.save.simulationState).toBeDefined();
      return {
        state: res.save.gameState,
        director: ensureDirectorState(res.save.simulationState!),
      };
    };

    const m30 = await makeJourney('m30_great_crusade');
    const m30State = m30.state;
    expect(m30State.世界.当前时间线?.id).toBe('m30_great_crusade');
    expect(m30State.世界.时间系统.当前时间).toContain('M30');
    expect(m30State.世界.时间系统.当前时间).toContain('998');
    expect(m30State.世界.空间定位.当前位置).toBe('神圣泰拉');
    expect(m30State.map?.current).toBe('terra_holy');
    expect(buildMapViewModel(world!, m30State)?.activeRealmId).toBe('galaxy_unified');
    expect(m30State.flags?.大裂隙已开启).toBeUndefined();
    expect(m30State.世界.状态轴?.['帝国局势']?.['当前阶段']).toBe('黄金远征');
    expect(m30.director.sourceBinding?.stages?.[0]?.id).toBe('stage_great_crusade');

    const m30Snap = formatSnapshotForMainAI(m30State);
    expect(m30Snap).toContain('### 【当前时间线】');
    expect(m30Snap).toContain('大远征末期');
    expect(m30Snap).toContain('M30 · 998年');

    const m31 = await makeJourney('m31_horus_heresy');
    expect(m31.state.map?.current).toBe('isstvan_system');
    expect(buildMapViewModel(world!, m31.state)?.activeRealmId).toBe('galaxy_unified');

    const m41 = await makeJourney('m41_twilight');
    expect(m41.state.map?.current).toBe('cadia_gate');
    expect(buildMapViewModel(world!, m41.state)?.activeRealmId).toBe('galaxy_unified');

    const m42 = await makeJourney('m42_dark_imperium');
    const m42State = m42.state;
    expect(m42State.世界.当前时间线?.id).toBe('m42_dark_imperium');
    expect(m42State.世界.时间系统.当前时间).toContain('M42');
    expect(m42State.世界.时间系统.当前时间).toContain('12');
    expect(m42State.世界.空间定位.当前位置).toBe('马库拉格·不屈舰队港');
    expect(m42State.map?.current).toBe('macragge_indomitus');
    expect(buildMapViewModel(world!, m42State)?.activeRealmId).toBe('galaxy_rift');
    expect(m42State.flags?.大裂隙已开启).toBe(true);
    expect(m42State.世界.状态轴?.['帝国局势']?.['当前阶段']).toBe('不屈远征');
    expect(m42State.世界.状态轴?.['亚空间局势']?.['当前阶段']).toBe('大裂隙撕裂');
    expect(m42.director.sourceBinding?.stages?.[0]?.id).toBe('stage_indomitus');

    // Traveling inside M42 keeps the clock in M42 (never reverts to M41) and populates cross-realm locationNames
    const m42Host = createGameplayHost(world!, m42State);
    const m42Travel = m42Host.dispatch(m42State, 'map.travel', { to: 'terra_sanctus' });
    expect(m42Travel.status).toBe('applied');
    expect(m42Travel.state.世界.时间系统.当前时间).toContain('M42');
    expect(m42Travel.state.世界.时间系统.当前时间).toContain('12');
    const m42ViewAfter = buildMapViewModel(world!, m42Travel.state);
    expect(m42ViewAfter?.activeRealmId).toBe('galaxy_rift');
    expect(m42ViewAfter?.locationNames?.terra_holy).toBe('神圣泰拉');
    expect(m42ViewAfter?.locationNames?.macragge_indomitus).toBe('马库拉格·不屈舰队港');

    const m42Snap = formatSnapshotForMainAI(m42State);
    expect(m42Snap).toContain('### 【当前时间线】');
    expect(m42Snap).toContain('暗黑帝国·大裂隙');
    expect(m42Snap).toContain('M42 · 012年');
  });
});
