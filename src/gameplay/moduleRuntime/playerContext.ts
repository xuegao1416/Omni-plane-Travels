import type { WorldDef } from '../../data/worlds-schema';
import type { GameState } from '../../schema/variables';
import { asText, buildCustomModuleViewModel, type CustomModuleViewModel } from '../../custom-modules/viewModel';
import { isProfessionModuleEnabled } from '../profession/featureGate';

function brief(value: unknown, limit: number): string {
  if (typeof value !== 'string') return '';
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length > limit ? text.slice(0, limit - 1) + '…' : text;
}

/** 用完整条目填充，长列表优先保留本轮提及的内容。 */
function fit(items: string[], limit: number): string {
  const kept: string[] = [];
  for (const item of items) {
    if (!item || item.length + (kept.length ? 1 : 0) > limit) continue;
    limit -= item.length + (kept.length ? 1 : 0);
    kept.push(item);
  }
  return kept.join('、');
}

interface OwnedAbility {
  name: string;
  kind: string;
  description?: string;
  cooldown?: number;
}

const abilityKinds = { active: '主动', passive: '被动', specialization: '专精', ultimate: '终极' };

/** 自由技能属于玩家，不依赖职业模块。统一能力库只读已持有实例，不把候选提案或整棵职业树当作已学。 */
function ownedAbilities(state: GameState, world: WorldDef | undefined, input: string): string {
  const owned = new Map<string, OwnedAbility>();
  const player = state.玩家;
  const abilities = player.能力系统;
  const professions = isProfessionModuleEnabled(world);
  const tick = state.simulationRuntime?.tick ?? 0;
  const remaining = (until?: number) => until == null ? undefined : Math.max(0, until - tick);
  function add(item: OwnedAbility) {
    const name = brief(item.name, 48);
    if (!name) return;
    const prev = owned.get(name);
    owned.set(name, {
      name, kind: brief(item.kind, 16) || prev?.kind || '技能',
      description: brief(item.description, 72) || prev?.description,
      cooldown: item.cooldown ?? prev?.cooldown,
    });
  }

  for (const [key, skill] of Object.entries(player.技能系统 ?? {})) {
    if (!skill) continue;
    add({ name: skill.名称 || key, kind: skill.类型, description: skill.描述,
      cooldown: remaining(abilities?.已掌握技能?.[key]?.冷却至轮次) });
  }
  for (const [id, instance] of Object.entries(state.v3?.abilityInstances ?? {})) {
    const def = state.v3?.abilityDefinitions?.[instance?.definitionId ?? id];
    if (!def || !(instance?.runtime?.rank > 0) || def.category === 'combat_item') continue;
    if ((def.category === 'profession' || def.category === 'innate_talent') && !professions) continue;
    const type = def.abilityType ? abilityKinds[def.abilityType] : undefined;
    add({ name: def.name, kind: type || (def.category === 'innate_talent' ? '先天' : ''),
      description: def.description, cooldown: remaining(abilities?.已掌握技能?.[id]?.冷却至轮次) ?? instance.runtime.cooldownRemaining });
  }
  if (professions) {
    for (const [id, ability] of Object.entries(abilities?.职业状态?.已解锁能力 ?? {})) {
      if (!(ability?.等级 > 0)) continue;
      add({ name: ability.名称 || state.v3?.abilityDefinitions?.[id]?.name || id,
        kind: ability.类型 ? abilityKinds[ability.类型] : '职业能力', cooldown: remaining(ability.冷却至轮次) });
    }
    for (const item of Object.values(abilities?.先天天赋 ?? {})) if (item) add({ name: item.名称, kind: '先天' });
  }
  for (const item of Object.values(abilities?.后天天赋 ?? {})) {
    if (item) add({ name: item.名称, kind: '后天', description: item.描述 });
  }
  for (const item of Object.values(abilities?.已觉醒 ?? {})) {
    if (item?.名称) add({ name: item.名称, kind: '觉醒' });
  }
  const search = input.toLowerCase();
  // 输入点名的技能优先。其余按可用的主动能力、其他技能、被动效果排序，同类保留较新的记录。
  const priority = (item: OwnedAbility) => {
    if (search.includes(item.name.toLowerCase())) return 4;
    if (/被动|先天|后天|专精/.test(item.kind)) return 0;
    if (item.cooldown) return 1;
    return /异能|主动|觉醒|武学|终极/.test(item.kind) ? 3 : 2;
  };
  const sorted = [...owned.values()].reverse().sort((a, b) => priority(b) - priority(a));
  const rows = sorted.map(item => {
    const status = item.cooldown && item.cooldown > 0 ? `，冷却剩${item.cooldown}轮` : '';
    return `${item.name}（${item.kind}${status}）${item.description ? ' ' + item.description : ''}`;
  });
  return fit(rows, 960);
}

/** 与玩家面板共用条件可见性。表格只读取列出的字段，按钮和内部状态不代表已发生的事实。 */
function visibleFields(items: CustomModuleViewModel[]): string[] {
  return items.flatMap((item): string[] => {
    if (item.type === 'section' || item.type === 'card') return visibleFields(item.children);
    if (item.type === 'button' || item.type === 'divider') return [];
    let value: string;
    if (item.type === 'table') {
      const rows = Array.isArray(item.value) ? item.value : [item.value];
      value = rows.slice(0, 4).map(row => {
        if (!row || typeof row !== 'object' || Array.isArray(row)) return '';
        return item.columns.map(col => `${col.label} ${asText(row[col.key])}`).join('，');
      }).join(' / ');
    } else if (item.type === 'list') value = item.value.slice(0, 6).map(asText).join('、');
    else if (item.type === 'progress') value = `${item.value}/${item.max}`;
    else value = String(item.value);
    if (!value) return [];
    return [brief([item.label, value].filter(Boolean).join(' '), 96)];
  });
}

function customPanels(state: GameState): string {
  const panels: string[] = [];
  for (const item of Object.values(state.customModules ?? {})) {
    if (!item?.enabled || !item.definition?.view) continue;
    try {
      const fields = visibleFields(buildCustomModuleViewModel(item.definition.view, item.values));
      if (fields.length) panels.push(`${brief(item.definition.view.title || item.definition.name, 32)}（${fit(fields, 200)}）`);
    } catch (error) {
      console.warn('[模块上下文] 无法读取面板', item.definition.id, error);
    }
  }
  return fit(panels, 600);
}

/** 不依赖预设快照占位符，也不要求输入先说出技能名。只把可见的已知事实交给模型。 */
export function formatPlayerContext(state: GameState, world: WorldDef | undefined, input: string): string {
  const lines: string[] = [];
  const flags = Object.entries(world?.narrativeFlags ?? {})
    .filter(([id]) => state.flags?.[id] === true)
    .map(([, label]) => brief(label, 120));
  if (flags.length) lines.push('已发生的事件结果 · ' + fit(flags, 360));
  const skills = ownedAbilities(state, world, input);
  if (skills) lines.push('已掌握的能力 · ' + skills);
  const panels = customPanels(state);
  if (panels) lines.push('当前模块面板 · ' + panels);
  const tasks = Object.values(state.玩家.任务系统?.活跃任务 ?? {})
    .filter(task => task?.任务名 && task.状态 === '进行中')
    .sort((a, b) => Number(input.includes(b.任务名)) - Number(input.includes(a.任务名)) || b.$time - a.$time)
    .map(task => {
      const stage = Array.isArray(task.阶段) ? task.阶段.find(s => s?.状态 === '进行中') : undefined;
      return brief([task.任务名, stage?.名称 || task.目标, task.进度 != null ? `进度${task.进度}%` : ''].filter(Boolean).join(' · '), 100);
    });
  if (tasks.length) lines.push('进行中的任务 · ' + fit(tasks, 300));
  return lines.join('\n');
}
