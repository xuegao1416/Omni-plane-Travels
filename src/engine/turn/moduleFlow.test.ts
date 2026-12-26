import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CombatWireframe from '../../components/game/CombatWireframe';
import { findWorldDef, WORLDS, withBuiltinUpdates, worldSnapshotForSave, type WorldDef } from '../../data/worldLoader';
import { type GameState } from '../../schema/variables';
import { createNewSessionManager } from '../sessionInitialization';
import { restoreGameplayManager } from '../sessionRestore';
import { buildMainGameplayContext, composeMainPrompt, GRAPHICAL_COMBAT_BOUNDARY } from './prompt';
import { buildModuleContextProjection } from '../../gameplay/moduleRuntime/contextRouter';
import { isGraphicalCombatEnabled } from '../../gameplay/worldFeatures';
import { resolveProfessionBinding } from '../../data/professions';
import { initializeProfessionSelection } from '../../gameplay/profession';
import { inferImmediateCombatEncounterRequest } from '../variableExtraction';
import { applyV3CombatCommand, requestFromNarrativeAction, startV3Combat } from '../../gameplay/combatRuntime';
import { chooseAutomaticCommand, previewCombatAbilityV2 } from '../../gameplay/combatV2';
import { buildCombatViewModel } from '../../gameplay/combatViewModel';
import type { CustomModuleRuntimeState } from '../../custom-modules/stateStore';

const ordinary = '我护住队友。';
function messagesFor(world: WorldDef, state: GameState, userText = ordinary, content = '{{VAR_SNAPSHOT}}') {
  const context = buildMainGameplayContext(state, world, userText);
  return composeMainPrompt({
    ...context, userText, round: 1, internalContinuation: false, imageConfig: {},
    graphicalCombatEnabled: isGraphicalCombatEnabled(world, state),
    preset: { id: 'test', name: 'test', regexScripts: [], prompts: [
      { identifier: 'state', name: '状态', role: 'system', enabled: true, order: 1, content },
    ] },
    compiledMemoryContext: '', directorBrief: '', playerDecisionContext: '', chatHistory: [],
  }).apiMessages;
}

describe('从世界运行态到最终模型请求', () => {
  for (const world of WORLDS) test(world.id + ' 未主动提及的异能与随身武器同时可见', () => {
    const manager = createNewSessionManager(world);
    const state = manager.getState();
    state.玩家.技能系统.念力屏障 = { 品质: '稀有', 描述: '能挡住飞石，无法抵御高温', 类型: '异能' };
    state.玩家.物品栏.手枪 = { 品质: '普通', 数量: 1, 类型: '武器', 备注: '' };
    manager.setState(state);
    const messages = messagesFor(world, manager.createSafeSnapshotForPrompt());
    expect(messages[0].content).toContain('手枪');
    expect(messages[0].content).toContain('念力屏障（异能） 能挡住飞石，无法抵御高温');
    expect(messages[0].content).not.toContain('属性:濒危');
    expect(messages[0].content.includes(GRAPHICAL_COMBAT_BOUNDARY)).toBe(['wuxia_world', 'warhammer_40k'].includes(world.id));
    expect(messages.at(-1)).toEqual({ role: 'user', content: ordinary });
  });

  test('玩家自制世界读档后保留自由技能，只有启用战斗规则才进入图形战斗', () => {
    for (const enabled of [undefined, false, true]) {
      const world: WorldDef = {
        id: 'creator-harbor', name: '浮空港', description: '玩家创建的港口城市',
        modules: enabled === undefined ? [] : [{ moduleId: 'combat', name: '巷战', enabled }],
      };
      const original = createNewSessionManager(world).getState();
      original.玩家.姓名 = '旅人';
      original.玩家.技能系统.风墙 = { 类型: '异能', 描述: '用风阻挡投射物', 品质: '稀有' };
      const saved = JSON.parse(JSON.stringify({ world: worldSnapshotForSave(world.id, world), state: original }));
      const bound = withBuiltinUpdates(saved.world as WorldDef);
      const state = restoreGameplayManager({ id: world.id, gameState: saved.state }, bound).getState();
      expect(isGraphicalCombatEnabled(bound, state)).toBe(enabled === true);
      const message = messagesFor(bound, state)[0].content;
      expect(message).toContain('风墙（异能） 用风阻挡投射物');
      expect(message.includes(GRAPHICAL_COMBAT_BOUNDARY)).toBe(enabled === true);
      const extraction = buildModuleContextProjection({ state, worldDef: bound, userText: ordinary, target: 'extraction' });
      expect(extraction.playerContext).toContain('风墙');
      if (enabled) {
        const request = inferImmediateCombatEncounterRequest('我拔剑迎战', '海盗挥刀向你劈来。', state, 1)!;
        expect(request).toBeDefined();
        const prep = requestFromNarrativeAction(state, { type: 'combat.encounter.requested', request }, {}, { seed: 73 });
        expect(prep.session?.lifecycle).toBe('preparing');
        expect(startV3Combat(prep.state, ['player']).session?.lifecycle).toBe('active');
      }
    }
  });

  test('废土事件的结果常驻，觉醒度和未确认提案都不能充当已学异能', () => {
    const world = findWorldDef('wasteland_apocalypse')!;
    const manager = createNewSessionManager(world);
    const host = manager.gameplayHost();
    const state = manager.getState();
    state.玩家.生存状态.psychic_power = 2;
    state.flags = { 内部计数器: true, 异能觉醒: false };
    state.v3!.pendingAbilityProposals = { pending: {
      schemaVersion: 2, id: 'pending', name: '未确认的雷暴术', description: '候选能力', category: 'dynamic', target: 'enemy', rarity: '稀有', tags: [],
    } };
    expect(messagesFor(world, state)[0].content).not.toContain('异能已觉醒');
    const shown = host.dispatch(state, 'events.trigger', { eventId: 'awakening' });
    const resolved = host.dispatch(shown.state, 'events.resolveChoice', {
      key: 'world:wasteland_apocalypse:events/awakening', option: 2, saveId: 'test',
    });
    expect(resolved.status).toBe('applied');
    expect(resolved.state.flags?.异能觉醒).toBe(true);
    const messages = messagesFor(world, resolved.state, ordinary, '请继续故事。');
    expect(messages[0].content).toContain('异能已觉醒');
    expect(messages[0].content).not.toContain('未确认的雷暴术');
    expect(messages[0].content).not.toContain('内部计数器');
    const projection = buildModuleContextProjection({ state: resolved.state, worldDef: world, userText: ordinary, target: 'extraction' });
    expect(projection.playerContext).toContain('异能已觉醒');
    expect(projection.summary).toContain('生命 80/100｜成长:凡人');
    expect(projection.state.v3?.pendingAbilityProposals).toBeUndefined();
    expect(JSON.stringify(projection.state)).not.toContain('内部计数器');
  });

  test('大背包、长技能表和无快照预设仍保留点名的技能及其冷却', () => {
    const world = findWorldDef('wuxia_world')!;
    const state = createNewSessionManager(world).getState();
    state.玩家.技能系统.shield = { 名称: '风墙', 描述: '挡下暗器', 类型: '异能', 品质: '精良' };
    state.玩家.能力系统!.已掌握技能.shield = { 等级: 1, 使用次数: 1, 冷却至轮次: 7 };
    state.simulationRuntime!.tick = 5;
    for (let i = 0; i < 150; i++) {
      state.玩家.物品栏['武器' + i] = { 类型: '武器', 品质: '普通', 数量: 1, 备注: '很长的说明'.repeat(25) };
      state.玩家.技能系统['技巧' + i] = { 描述: '技能描述'.repeat(50), 类型: '生活', 品质: '普通' };
    }
    for (const template of ['{{VAR_SNAPSHOT}}', '请继续故事。']) {
      const messages = messagesFor(world, state, '我能用风墙吗？', template);
      expect(messages[0].content).toContain('风墙（异能，冷却剩2轮） 挡下暗器');
    }
    const projected = buildModuleContextProjection({ state, worldDef: world, userText: '我能用风墙吗？', target: 'extraction' });
    expect(Object.keys(projected.state.玩家.技能系统)).toEqual(['shield']);
    expect(projected.playerContext.length).toBeLessThan(1000);
  });

  test('自定义模块只传当前面板能看到的数据，隐藏列、未开启的模块和运行日志都不传', () => {
    const world = findWorldDef('japanese_school')!;
    const state = createNewSessionManager(world).getState();
    const panel: CustomModuleRuntimeState = {
      moduleVersion: '1', enabled: true,
      values: { power: '感知谎言', private: '未揭示的幕后设定', rows: [{ name: '铜钥匙', secret: '地下室暗门' }] },
      runtime: { log: [{ at: 0, lifecycle: 'onTick', message: '内部运行记录' }] },
      definition: {
        kind: 'custom-gameplay-module', schemaVersion: 3, id: 'test', scope: 'world', name: '侦查', author: '', version: '1',
        inputs: {}, state: {}, permissions: { read: [], write: 'own-state-only' }, capabilities: [], items: {},
        logic: { onGameStart: [], onButton: [], onTick: [], onChoice: [], onTurnEnd: [] },
        view: { slot: 'right-panel', components: [
          { type: 'text', label: '异能', path: 'power' },
          { type: 'conditional', when: { type: 'compare', path: 'power', operator: 'eq', value: '已破解' },
            children: [{ type: 'text', path: 'private' }] },
          { type: 'table', path: 'rows', columns: [{ key: 'name', label: '持有' }] },
          { type: 'button', event: 'unlock', label: '解锁所有能力' },
        ] },
      },
    };
    state.customModules = { scout: panel, off: { ...panel, enabled: false, values: { power: '停用的异能' } } };
    for (const target of ['main', 'extraction'] as const) {
      const projection = buildModuleContextProjection({ state, worldDef: world, target });
      expect(projection.playerContext).toContain('感知谎言');
      expect(projection.playerContext).toContain('铜钥匙');
      expect(JSON.stringify(projection)).not.toMatch(/未揭示的幕后设定|地下室暗门|内部运行记录|停用的异能|解锁所有能力/);
    }
  });
});

describe('武侠图形战斗', () => {
  const world = findWorldDef('wuxia_world')!;
  const config = resolveProfessionBinding(world.modules!.find(m => m.moduleId === 'profession')!.moduleConfig);

  function learn(profession: string, ids: string[], levels = 1) {
    const manager = createNewSessionManager(world);
    let state = initializeProfessionSelection(manager.getState(), config, profession, []);
    state.玩家.姓名 = '试剑';
    expect(isGraphicalCombatEnabled(world, state)).toBe(true);
    const host = manager.gameplayHost();
    for (let i = 0; i < levels; i++) state = host.dispatch(state, 'progression.gain', { rate: 1 }).state;
    for (const id of ids) {
      const outcome = host.dispatch(state, 'abilities.unlockProfession', { id });
      expect(outcome.status).toBe('applied');
      state = outcome.state;
    }
    return state;
  }

  function prepare(state: GameState) {
    const request = inferImmediateCombatEncounterRequest('我拔剑迎战', '山贼提刀向你劈来。', state, 1)!;
    const prep = requestFromNarrativeAction(state, { type: 'combat.encounter.requested', request }, {}, { seed: 73 });
    expect(prep.errors).toEqual([]);
    expect(prep.session?.lifecycle).toBe('preparing');
    return prep;
  }

  test('新旅程的剑客通过本地升级、解锁、主动迎战，战场拿到流云快剑', () => {
    const state = learn('swordsman', ['sword_foundation', 'sword_swift']);
    expect(messagesFor(world, state)[0].content).toContain('流云快剑');
    expect(messagesFor(world, state)[0].content).not.toContain('剑意专精');
    const prep = prepare(state);
    const controls = { onStart() {}, onCommand() {}, onSetAutoStrategy() {}, onRetry() {}, onContinueNarration() {}, onLeave() {} };
    const formation = renderToStaticMarkup(createElement(CombatWireframe, { ...controls, session: prep.session!, world }));
    expect(formation).toContain('选择出战阵容');
    expect(formation).toContain('开战');
    const battle = startV3Combat(prep.state, ['player']);
    expect(battle.errors).toEqual([]);
    const view = buildCombatViewModel(battle.session!, {});
    expect(view.lifecycle).toBe('active');
    expect(view.enemyUnits).toHaveLength(1);
    expect(view.allyUnits[0]?.name).toBe('试剑');
    const battlefield = renderToStaticMarkup(createElement(CombatWireframe, { ...controls, session: battle.session!, world }));
    expect(battlefield).toContain('图形化战斗场');
    expect(battlefield).not.toContain('选择出战阵容');
    expect(battle.session?.participants.find(unit => unit.id === 'player')?.abilityDefinitions?.sword_swift?.name).toBe('流云快剑');
  });

  for (const job of config.professions) test(job.name + '的首个主动技在战场产生对应效果', () => {
    const skill = job.abilities.find(a => a.type === 'active')!;
    const state = learn(job.id, [...(skill.prerequisites ?? []), skill.id]);
    const battle = startV3Combat(prepare(state).state, ['player']).state;
    const session = battle.v3!.combatSession!;
    const actor = session.participants.find(unit => unit.id === 'player')!;
    const enemy = session.participants.find(unit => unit.side === 'enemy')!;
    actor.hp -= 20;
    const target = job.id === 'healer' ? actor.id : enemy.id;
    if (job.id === 'healer') {
      expect(chooseAutomaticCommand(session, actor.id, 'support')).toMatchObject({ abilityId: skill.id, targetIds: [actor.id] });
    }
    const played = applyV3CombatCommand(battle, {
      commandId: 'first-skill', unitId: actor.id, kind: 'skill', abilityId: skill.id, targetIds: [target],
    });
    expect(played.errors).toEqual([]);
    const action = played.session!.actionSequence[0];
    expect(action.targetIds).toEqual([target]);
    expect(played.session!.abilityInstances[skill.id].runtime.uses).toBe(1);
    if (job.id === 'healer') {
      expect(action.damage).toBe(0);
      expect(action.healing).toBeGreaterThan(0);
      expect(played.session!.participants.find(unit => unit.id === enemy.id)?.hp).toBe(enemy.hp);
    } else if (job.id === 'qimen') {
      expect(action.damage).toBe(0);
      expect(action.statusChanges[0]).toMatchObject({ targetId: enemy.id, statusId: 'misdirected' });
    } else expect(action.damage).toBeGreaterThan(0);
  });

  test('解毒方只清除一种持续伤害，保留增益。无毒时不扣消耗', () => {
    const state = learn('healer', ['healer_foundation', 'healer_needle', 'healer_poison', 'healer_antidote'], 3);
    const battle = startV3Combat(prepare(state).state, ['player']).state;
    const session = battle.v3!.combatSession!;
    const self = session.participants.find(unit => unit.id === 'player')!;
    const input = { commandId: 'antidote', unitId: 'player', kind: 'skill' as const, abilityId: 'healer_antidote', targetIds: ['player'] };
    expect(previewCombatAbilityV2(session, self.id, input.abilityId, self.id).reason).toContain('没有持续伤害');
    const invalid = applyV3CombatCommand(battle, input);
    expect(invalid.ok).toBe(false);
    expect(invalid.session!.participants.find(unit => unit.id === self.id)?.resource).toBe(self.resource);
    self.typedStatuses = [
      { id: 'shield', name: '护盾', stacks: 1, remainingRounds: 3, modifiers: { armor: 1 } },
      { id: 'poison', name: '中毒', stacks: 1, remainingRounds: 3, damagePerRound: 3 },
      { id: 'bleed', name: '流血', stacks: 1, remainingRounds: 3, damagePerRound: 1 },
    ];
    const played = applyV3CombatCommand(battle, input);
    expect(played.errors).toEqual([]);
    expect(played.session!.participants.find(unit => unit.id === self.id)?.typedStatuses?.map(s => s.id)).toEqual(['shield', 'bleed']);
    expect(played.session!.actionSequence[0].statusChanges).toEqual([
      { targetId: 'player', statusId: 'poison', operation: 'removed', stacks: 1 },
    ]);
  });

  test('旧存档和旧快照补上战斗模块，保留难度与明确停用的设置', () => {
    const old = createNewSessionManager(world).getState();
    old.v3!.featureFlags.combatEnabled = false;
    old.v3!.featureFlags.combatRiskMode = 'hard';
    const missing = withBuiltinUpdates({ ...world, modules: world.modules!.filter(m => m.moduleId !== 'combat') });
    const disabled = withBuiltinUpdates({ ...world, modules: world.modules!.map(m => m.moduleId === 'combat' ? { ...m, enabled: false } : m) });
    for (const binding of [missing, disabled]) {
      const restored = restoreGameplayManager({ id: 'old', gameState: old }, binding);
      const enabled = binding === missing;
      expect(restored.getState().v3?.featureFlags.combatEnabled).toBe(enabled);
      restored.restoreSnapshot({ ...old, v3: undefined });
      expect(restored.getState().v3?.featureFlags).toMatchObject({ combatEnabled: enabled, combatRiskMode: 'hard' });
      expect(messagesFor(binding, restored.getState())[0].content.includes(GRAPHICAL_COMBAT_BOUNDARY)).toBe(enabled);
    }
  });
});
