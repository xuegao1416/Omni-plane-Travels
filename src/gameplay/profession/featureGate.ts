import type { WorldDef } from '../../data/worlds-schema';
import type { ProfessionModuleSchema } from '../../modules/schema';
import type { V3FeatureFlags } from '../protocols';

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

/** 独立天赋包没有职业树，也需要创角选择、存档初始化和上下文。 */
export function hasProfessionContent(config?: ProfessionModuleSchema): config is ProfessionModuleSchema {
  return Boolean(config?.professions?.length || config?.innateTalents?.length);
}

/** Profession UI/context is available only when the world module and v3 flag both allow it. */
export function isProfessionModuleEnabled(worldDef?: Pick<WorldDef, 'modules'>, flags?: Partial<V3FeatureFlags>): boolean {
  const module = worldDef?.modules?.find(item => item.moduleId === 'profession');
  if (!module?.enabled) return false;
  if (typeof flags?.professionsEnabled === 'boolean') return flags.professionsEnabled;
  const config = record(module.moduleConfig);
  const nestedFlags = record(config?.featureFlags);
  if (config?.professionsEnabled === true || nestedFlags?.professionsEnabled === true) return true;
  // v3 worlds keep profession content in the library and store references only.
  // A non-empty binding is therefore the canonical enable signal for new worlds.
  if (Array.isArray(config?.packIds) && config.packIds.some(id => typeof id === 'string' && id.trim())) return true;
  // Legacy worlds embedded profession definitions directly; their enabled module
  // is the historical feature flag and must remain playable after migration.
  return Array.isArray(config?.professions) || Array.isArray(config?.innateTalents);
}
