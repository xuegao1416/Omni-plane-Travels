import type { WorldBookPosition, WorldBookRole } from '../data/worlds-schema';

export const world_info_position = {
  before: 0, after: 1, ANTop: 2, ANBottom: 3, atDepth: 4, EMTop: 5, EMBottom: 6,
} as const;

export const POSITION_IDS: Record<WorldBookPosition, number> = {
  before_char: 0, after_char: 1, an_top: 2, an_bottom: 3, at_depth: 4, em_top: 5, em_bottom: 6,
};

export const POSITION_LABELS: Record<WorldBookPosition, string> = {
  before_char: '角色定义前', after_char: '角色定义后',
  em_top: '示例对话前', em_bottom: '示例对话后',
  an_top: '作者注释前', an_bottom: '作者注释后', at_depth: '聊天指定深度',
};

export function worldBookAnchor(identifier: string): 'examples' | 'note' | undefined {
  switch (identifier.replace(/[_-]/g, '').toLowerCase()) {
    case 'dialogueexamples': case 'examplemessages': return 'examples';
    case 'authorsnote': case 'authornote': return 'note';
    default: return undefined;
  }
}

const aliases = new Map<string, WorldBookPosition>([['before', 'before_char'], ['after', 'after_char']]);
for (const [name, id] of Object.entries(POSITION_IDS)) {
  aliases.set(String(id), name as WorldBookPosition);
  aliases.set(name.replace('_', ''), name as WorldBookPosition);
}

export function normalizeEntryPosition(value: unknown): WorldBookPosition {
  return aliases.get(String(value ?? '').toLowerCase().replace(/[\s_-]/g, '')) ?? 'after_char';
}

export function normalizeEntryRole(value: unknown): WorldBookRole | undefined {
  switch (String(value ?? '').trim().toLowerCase()) {
    case '0': case 'system': return 'system';
    case '1': case 'user': return 'user';
    case '2': case 'assistant': return 'assistant';
    default: return undefined;
  }
}
