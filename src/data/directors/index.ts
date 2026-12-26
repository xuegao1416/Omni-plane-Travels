import type { DirectorDefinition } from '../../director/definitionTypes';
import { validateDirectorDefinition } from '../../director/definitionSchema';
import { FANREN_DIRECTOR_DEFINITION } from './fanren';
import { WARHAMMER_40K_DIRECTOR_DEFINITION } from './warhammer40k';

export { FANREN_DIRECTOR_DEFINITION } from './fanren';
export { WARHAMMER_40K_DIRECTOR_DEFINITION } from './warhammer40k';

export const BUILTIN_DIRECTOR_DEFINITIONS: readonly DirectorDefinition[] = [
  validateDirectorDefinition(FANREN_DIRECTOR_DEFINITION),
  validateDirectorDefinition(WARHAMMER_40K_DIRECTOR_DEFINITION),
];

const BUILTIN_DIRECTOR_BY_KEY = new Map(
  BUILTIN_DIRECTOR_DEFINITIONS.map(definition => [JSON.stringify([definition.id, definition.version]), definition] as const),
);

export function getBuiltinDirectorDefinition(id: string, version: string): DirectorDefinition | undefined {
  const found = BUILTIN_DIRECTOR_BY_KEY.get(JSON.stringify([id, version]));
  return found ? structuredClone(found) : undefined;
}

export function listBuiltinDirectorDefinitions(id?: string): DirectorDefinition[] {
  return BUILTIN_DIRECTOR_DEFINITIONS
    .filter(definition => !id || definition.id === id)
    .map(definition => structuredClone(definition));
}
