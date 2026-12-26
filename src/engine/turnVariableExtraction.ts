import { runVariableExtraction } from './variableExtraction';
import { VariableManager } from './variableManager';
import { getTimeSystemFromWorld } from '../time/worldClock';
import { findWorldDef } from '../data/worldLoader';
import { eventBus, EVENTS } from './eventBus';
import type { CombatEncounterRequest } from '../gameplay/protocols';

export async function runTurnVariableExtraction(params: Parameters<typeof runVariableExtraction>[0]): Promise<void> {
  const state = params.varMgr.getState();
  const version = JSON.stringify(state);
  const world = params.varMgr.getBoundWorld() ?? findWorldDef(params.worldId);
  const draft = new VariableManager(state, undefined, getTimeSystemFromWorld(world, state.世界?.当前时间线?.id));
  draft.bindWorld(world);
  const encounters: CombatEncounterRequest[] = [];
  const publish = params.onEncounter ?? (request => eventBus.emit(EVENTS.COMBAT_ENCOUNTER_REQUESTED, request));
  const isCurrent = () => params.isCurrent?.() !== false && JSON.stringify(params.varMgr.getState()) === version;
  try {
    await runVariableExtraction({ ...params, varMgr: draft, isCurrent, onUpdate: () => {}, onEncounter: request => { encounters.push(request); } });
  } catch (error) {
    // A conservative local encounter can remain valid even when extraction fails.
    if (isCurrent() && !params.signal?.aborted) encounters.forEach(publish);
    throw error;
  }
  params.signal?.throwIfAborted();
  if (!isCurrent()) throw new DOMException('变量请求等待期间游戏状态已变化', 'AbortError');
  params.varMgr.setState(draft.getState());
  encounters.forEach(publish);
  eventBus.emit(EVENTS.VARIABLE_UPDATE_ENDED);
}
