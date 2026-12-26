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
import { FANREN_DIRECTOR_DEFINITION, getBuiltinDirectorDefinition } from '../../directors';
import { validateDirectorDefinition } from '../../../director/definitionSchema';
import { getDirectorDefinition, listDirectorDefinitions, saveDirectorDefinition } from '../../../director/definitionStore';
import { resolveDirectorInitialIdentity } from '../../../director/initialIdentity';
import { bindDirectorDefinition } from '../../../director/sourceAdapter';
import { createEmptyDirectorState } from '../../../director/types';
import { normalizeTimeSystemConfig } from '../../../time/worldClock';
import { validateEventCatalog } from '../../../events/validate';

describe('built-in world: fanren_xiuxian', () => {
  const world = WORLDS.find(item => item.id === 'fanren_xiuxian');

  test('registers world metadata, encyclopedic worldbook entries, calendar, events, and artwork', () => {
    expect(world).toBeDefined();
    expect(isBuiltinWorldId('fanren_xiuxian')).toBe(true);
    expect(world!.name).toBe('凡人修仙传');

    const entries = world!.worldBookEntries ?? [];
    expect(entries.length).toBeGreaterThanOrEqual(166);
    const uids = entries.map(entry => entry.uid);
    expect(new Set(uids).size).toBe(uids.length);

    // Every constant entry is intentionally lean (setting, rules, highlights, progression rules)
    expect(entries.filter(entry => entry.constant).length).toBe(4);

    // Economy timeSystem normalizes cleanly
    const economy = entries.find(entry => entry.entryType === 'economy' && entry.meta?.timeSystem);
    expect(economy).toBeDefined();
    const clockCfg = normalizeTimeSystemConfig(economy!.meta!.timeSystem);
    expect(clockCfg.mode).toBe('custom');
    expect(clockCfg.calendarName).toBe('天南修仙历');

    // Artwork resolves to the dedicated file on disk
    const artwork = resolveWorldArtwork({ id: 'fanren_xiuxian' });
    expect(artwork.source).toBe('builtin');
    expect(artwork.src).toBe('/art/theme/worlds/fanren_xiuxian-scene.png');
    expect(existsSync(resolve(process.cwd(), 'public', artwork.src.replace(/^\//, '')))).toBe(true);

    // 16 canon event cards pass validation cleanly
    const shippedEvents = (world!.eventPacks ?? []).flatMap(pack => pack.events ?? []);
    expect(shippedEvents).toHaveLength(16);
    expect(validateEventCatalog(world!).filter(issue => issue.level === 'error')).toEqual([]);
  });

  test('ships dual independent mortal+spirit maps aligned with worldbook lore entries and realm switching', () => {
    const mapEntry = BUILTIN_WORLD_MAPS.fanren_xiuxian;
    expect(mapEntry).toBeDefined();
    const map = mapEntry.build();
    const errors = validateGeneratedMap(map).filter(issue => issue.level === 'error');
    expect(errors).toEqual([]);

    // Two independent full realms: 人界 (24) + 灵界 (14) = 38 locations
    expect(map.realms).toHaveLength(2);
    const mortal = map.realms![0]!;
    const spirit = map.realms![1]!;
    expect(mortal.id).toBe('renjie');
    expect(mortal.regions).toHaveLength(7);
    expect(mortal.locations).toHaveLength(24);
    expect(spirit.id).toBe('lingjie');
    expect(spirit.regions).toHaveLength(6);
    expect(spirit.locations).toHaveLength(14);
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

    // Every location across both realms matches an exact lore entry by name
    const allLocs = allRealmLocations(map);
    expect(allLocs).toHaveLength(38);
    const loreNames = new Set((world!.worldBookEntries ?? []).filter(e => e.entryType === 'lore').map(e => e.comment));
    for (const loc of allLocs) {
      expect(loreNames.has(loc.name)).toBe(true);
    }

    // Every linked map event exists in the world's event pack
    const eventIds = new Set((world!.eventPacks ?? []).flatMap(pack => (pack.events ?? []).map(event => `${pack.id}/${event.id}`)));
    for (const loc of allLocs) {
      for (const ev of loc.links?.events ?? []) {
        expect(eventIds.has(`${ev.packId}/${ev.eventId}`)).toBe(true);
      }
    }

    // Atlas mode allows switching freely between mortal and spirit maps
    const atlasMortal = buildMapViewModel(world!, null, { atlas: true, config: map });
    expect(atlasMortal).not.toBeNull();
    expect(atlasMortal!.activeRealmId).toBe('renjie');
    expect(atlasMortal!.locations).toHaveLength(24);
    expect(atlasMortal!.realms?.map(r => r.id)).toEqual(['renjie', 'lingjie']);
    const atlasSpirit = buildMapViewModel(world!, null, { atlas: true, config: map, realmId: 'lingjie' });
    expect(atlasSpirit).not.toBeNull();
    expect(atlasSpirit!.activeRealmId).toBe('lingjie');
    expect(atlasSpirit!.locations).toHaveLength(14);
    expect(atlasSpirit!.title).toBe('风元沧溟灵界图');

    // Before ascension: spirit realm is locked; play mode stays in mortal realm even if spirit requested
    const baseState = createDefaultGameState();
    baseState.玩家.当前段位索引 = 0;
    const host = createGameplayHost(world!, baseState);
    const mortalState = host.prepare(baseState);
    expect(isRealmUnlocked(spirit, 1, mortalState, map)).toBe(false);
    expect(resolveActiveRealmId(map, mortalState, 'lingjie', false)).toBe('renjie');
    const playMortalView = buildMapViewModel(world!, mortalState, { realmId: 'lingjie' });
    expect(playMortalView).not.toBeNull();
    expect(playMortalView!.activeRealmId).toBe('renjie');
    expect(playMortalView!.locations).toHaveLength(24);

    // Unlocking via flag: 已飞升灵界
    const flagState = structuredClone(mortalState);
    flagState.flags = { ...(flagState.flags ?? {}), 已飞升灵界: true };
    expect(isRealmUnlocked(spirit, 1, flagState, map)).toBe(true);
    const flagSpiritView = buildMapViewModel(world!, flagState, { realmId: 'lingjie' });
    expect(flagSpiritView).not.toBeNull();
    expect(flagSpiritView!.activeRealmId).toBe('lingjie');
    expect(flagSpiritView!.locations).toHaveLength(14);

    // Unlocking via cultivation tier >= 6
    const tierState = structuredClone(mortalState);
    tierState.玩家.当前段位索引 = 6;
    expect(isRealmUnlocked(spirit, 1, tierState, map)).toBe(true);

    // Portal exit + cross-realm travel from space_node -> xilingchi sets ascended flag and switches active realm
    const atNode = structuredClone(mortalState);
    atNode.玩家.当前段位索引 = 5;
    atNode.世界.空间定位 = { ...atNode.世界.空间定位, 当前位置: '空间节点·界壁裂缝' };
    if (atNode.map) {
      atNode.map.current = 'space_node';
      atNode.map.discovered = [...new Set([...atNode.map.discovered, 'space_node'])];
      atNode.map.visited = [...new Set([...atNode.map.visited, 'space_node'])];
    }
    const preparedAtNode = host.prepare(atNode);
    const nodeView = buildMapViewModel(world!, preparedAtNode);
    expect(nodeView).not.toBeNull();
    expect(nodeView!.portalExits?.map(p => p.toLocation.id)).toEqual(['xilingchi', 'tianyuan_cheng']);
    const plan = planMapTravel(world!, preparedAtNode, 'xilingchi');
    expect(plan.ok).toBe(true);
    const crossed = host.dispatch(preparedAtNode, 'map.travel', { to: 'xilingchi' });
    expect(crossed.status).toBe('applied');
    expect(crossed.state.flags?.已飞升灵界).toBe(true);
    expect(crossed.state.map?.current).toBe('xilingchi');
    const afterCrossView = buildMapViewModel(world!, crossed.state);
    expect(afterCrossView).not.toBeNull();
    expect(afterCrossView!.activeRealmId).toBe('lingjie');
    expect(afterCrossView!.locations).toHaveLength(14);
  });

  test('CreateJourney starting at spirit-realm director stage unlocks spirit realm and spawns at 天渊城', async () => {
    const journey = new CreateJourney({
      chooseName: async () => '灵界飞升测试',
      getDefinition: async (id, version) => getBuiltinDirectorDefinition(id, version),
      resolveProfession: () => undefined,
      runModules: async () => ({ warnings: [] }),
      persist: async () => {},
      activate: () => {},
    });
    const res = await journey.start({
      worldId: 'fanren_xiuxian',
      world: world!,
      profile: {
        name: '韩立', gender: '男', age: '1200', background: '化神飞升', personality: '谨慎',
        appearance: '', career: '', socialClass: '', organization: '', specialIdentity: '',
        perspective: '第二人称', initialSkills: {}, initialItems: {}, customNpcs: [],
        directorRole: {
          definitionId: 'builtin:fanren_xiuxian',
          version: '1.0.0',
          mode: 'custom',
          startStageId: 'stage_spirit_ascension',
        },
      },
      characterHistory: '自空间节点偷渡灵界。',
      memoryConfig: { enabled: false },
      variableConfig: { apiPresetId: 'test' },
    });
    expect(res.status).toBe('created');
    if (res.status !== 'created') throw new Error('expected journey creation');
    expect(res.save.gameState.flags?.已飞升灵界).toBe(true);
    expect(res.save.gameState.世界.空间定位.当前位置).toBe('天渊城');
    expect(res.save.gameState.map?.current).toBe('tianyuan_cheng');
    expect(buildMapViewModel(world!, res.save.gameState)?.activeRealmId).toBe('lingjie');
  });

  test('ships a valid fanren-cultivation profession pack with 12 paths, 120 pyramid talents, 8 divine/OP skills, and 16 life arts', () => {
    const pack = BUILTIN_PROFESSION_PACKS.find(item => item.manifest.id === 'fanren-cultivation');
    expect(pack).toBeDefined();
    expect(validateProfessionPack(pack!)).toEqual({ ok: true, errors: [] });
    expect(pack!.professions).toHaveLength(12);
    expect(pack!.innateTalents).toHaveLength(120);
    expect(pack!.innateTalents.filter(t => t.exclusiveGroup === 'spirit_root')).toHaveLength(12);
    expect(pack!.innateTalents.filter(t => t.exclusiveGroup === 'special_physique')).toHaveLength(16);
    expect(pack!.innateTalents.filter(t => t.rarity === '普通')).toHaveLength(54);
    expect(pack!.innateTalents.filter(t => t.rarity === '精良')).toHaveLength(30);
    expect(pack!.innateTalents.filter(t => t.rarity === '稀有')).toHaveLength(20);
    expect(pack!.innateTalents.filter(t => t.rarity === '史诗')).toHaveLength(8);
    const divineNames = pack!.innateTalents.filter(t => t.tags?.includes('神技')).map(t => t.name);
    expect(divineNames).toHaveLength(8);
    for (const opName of ['掌天瓶宿缘', '系统觉醒·万物面板', '死亡回归·时空回溯', '超凡邪恶·恶意具现', '盛宴·万物吞噬', '诸天聊天群·群主权限']) {
      expect(divineNames).toContain(opName);
    }
    // Keep talent descriptions objective without meta "同款" references
    for (const t of pack!.innateTalents) {
      expect(t.description.includes('同款')).toBe(false);
    }
    expect(pack!.freeSkills).toHaveLength(16);

    const bound = resolveProfessionBinding({ packIds: ['fanren-cultivation'], professionsEnabled: true });
    expect(bound.professions.map(p => p.id)).toEqual([
      'sword_cultivator',
      'blade_cultivator',
      'body_refiner',
      'pill_alchemist',
      'artifact_forger',
      'talisman_master',
      'array_master',
      'beast_tamer',
      'gu_insect_master',
      'blood_cultivator',
      'soul_cultivator',
      'demon_cultivator',
    ]);
  });

  test('loads built-in director storyline with 8 stages, 24 nodes, and 24 playable characters', async () => {
    const validated = validateDirectorDefinition(FANREN_DIRECTOR_DEFINITION);
    expect(validated.stages).toHaveLength(8);
    expect(validated.nodes).toHaveLength(24);
    expect(validated.characters).toHaveLength(24);

    const fromBuiltin = getBuiltinDirectorDefinition('builtin:fanren_xiuxian', '1.0.0');
    expect(fromBuiltin?.title).toBe('凡人修仙传·人灵双篇主线');

    // Definition store seamlessly resolves built-in definition
    const fromStore = await getDirectorDefinition('builtin:fanren_xiuxian', '1.0.0');
    expect(fromStore?.id).toBe('builtin:fanren_xiuxian');
    const listed = await listDirectorDefinitions('builtin:fanren_xiuxian');
    expect(listed.some(item => item.version === '1.0.0')).toBe(true);

    // Saving identical built-in definition is idempotent; mutating is rejected
    await expect(saveDirectorDefinition(fromStore!)).resolves.toBeUndefined();
    const tampered = structuredClone(fromStore!);
    tampered.title = '被篡改版本';
    await expect(saveDirectorDefinition(tampered)).rejects.toThrow();

    // Custom role starting at Stage 4 (Star Sea)
    const customIdentity = resolveDirectorInitialIdentity(
      fromStore!,
      { definitionId: 'builtin:fanren_xiuxian', version: '1.0.0', mode: 'custom', startStageId: 'stage_star_sea' },
      { npc_hl: { 姓名: '韩立' }, npc_zl: { 姓名: '紫灵' } },
    );
    expect(customIdentity.playerName).toBeUndefined();
    expect(customIdentity.excludedNpcIds).toEqual([]);
    expect(customIdentity.roleBinding.han_li).toBe('npc_hl');
    const customDirector = bindDirectorDefinition(createEmptyDirectorState(), fromStore!, {
      startStageId: 'stage_star_sea',
      roleBinding: customIdentity.roleBinding,
    });
    expect(customDirector.sourceBinding?.stages?.map(s => s.id)).toEqual([
      'stage_star_sea',
      'stage_tiannan_return',
      'stage_dajin',
      'stage_spirit_ascension',
      'stage_mahayana_tribulation',
    ]);

    // Original role: playing Han Li from Stage 1 excludes duplicate Han Li NPC
    const hanLiIdentity = resolveDirectorInitialIdentity(
      fromStore!,
      { definitionId: 'builtin:fanren_xiuxian', version: '1.0.0', mode: 'original', actorId: 'han_li', startStageId: 'stage_qixuan' },
      { npc_hl: { 姓名: '韩立' }, npc_ngw: { 姓名: '南宫婉' } },
    );
    expect(hanLiIdentity.playerName).toBe('韩立');
    expect(hanLiIdentity.excludedNpcIds).toEqual(['npc_hl']);
    expect(hanLiIdentity.roleBinding.han_li).toBe('player');

    // Original role: playing newly added character 蛮胡子 from Stage 4
    const mhzIdentity = resolveDirectorInitialIdentity(
      fromStore!,
      { definitionId: 'builtin:fanren_xiuxian', version: '1.0.0', mode: 'original', actorId: 'man_huzi', startStageId: 'stage_star_sea' },
      { npc_mhz: { 姓名: '蛮胡子' } },
    );
    expect(mhzIdentity.playerName).toBe('蛮胡子');
    expect(mhzIdentity.excludedNpcIds).toEqual(['npc_mhz']);

    // Original role: playing Nangong Wan from Stage 7 (Spirit Realm)
    const ngwIdentity = resolveDirectorInitialIdentity(
      fromStore!,
      { definitionId: 'builtin:fanren_xiuxian', version: '1.0.0', mode: 'original', actorId: 'nangong_wan', startStageId: 'stage_spirit_ascension' },
      { npc_hl: { 姓名: '韩立' }, npc_ngw: { 姓名: '南宫婉' } },
    );
    expect(ngwIdentity.playerName).toBe('南宫婉');
    expect(ngwIdentity.excludedNpcIds).toEqual(['npc_ngw']);
    const spiritDirector = bindDirectorDefinition(createEmptyDirectorState(), fromStore!, {
      startStageId: 'stage_spirit_ascension',
      roleBinding: ngwIdentity.roleBinding,
    });
    expect(spiritDirector.sourceBinding?.stages?.map(s => s.id)).toEqual([
      'stage_spirit_ascension',
      'stage_mahayana_tribulation',
    ]);
  });
});
