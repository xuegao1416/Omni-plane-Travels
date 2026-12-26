import type { Condition, JsonValue, ModuleView, ViewComponent } from './schema';

export type CustomModuleViewModel =
  | { type: 'section'; title?: string; children: CustomModuleViewModel[] }
  | { type: 'card'; title?: string; body?: string; children: CustomModuleViewModel[]; actions: Array<{ label: string; event: string }> }
  | { type: 'text'; label?: string; value: string }
  | { type: 'number'; label?: string; value: number; format?: 'integer' | 'decimal' }
  | { type: 'progress'; label?: string; value: number; min: number; max: number; color?: string }
  | { type: 'badge'; label?: string; value: string; tone?: string }
  | { type: 'list'; label?: string; value: JsonValue[]; emptyText?: string }
  | { type: 'table'; label?: string; value: JsonValue; columns: Array<{ key: string; label: string }> }
  | { type: 'divider' }
  | { type: 'button'; label: string; event: string };

function readPath(values: Record<string, JsonValue>, path: string): JsonValue | undefined {
  const parts = path.split('.');
  if (parts.some((part) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(part))) return undefined;
  let current: unknown = values;
  for (const part of parts) {
    if (!current || typeof current !== 'object' || !Object.prototype.hasOwnProperty.call(current, part)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current as JsonValue;
}

function equal(a: JsonValue, b: JsonValue): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function conditionMatches(condition: Condition, values: Record<string, JsonValue>): boolean {
  if (condition.type === 'all') return condition.conditions.every((item) => conditionMatches(item, values));
  if (condition.type === 'any') return condition.conditions.some((item) => conditionMatches(item, values));
  if (condition.type === 'not') return !conditionMatches(condition.condition, values);
  const current = readPath(values, condition.path);
  if (current === undefined) return false;
  switch (condition.operator) {
    case 'eq': return equal(current, condition.value);
    case 'neq': return !equal(current, condition.value);
    case 'gt': return typeof current === 'number' && typeof condition.value === 'number' && current > condition.value;
    case 'gte': return typeof current === 'number' && typeof condition.value === 'number' && current >= condition.value;
    case 'lt': return typeof current === 'number' && typeof condition.value === 'number' && current < condition.value;
    case 'lte': return typeof current === 'number' && typeof condition.value === 'number' && current <= condition.value;
    case 'in': return Array.isArray(condition.value) && condition.value.some((item) => equal(item, current));
    case 'contains':
      return typeof current === 'string'
        ? typeof condition.value === 'string' && current.includes(condition.value)
        : Array.isArray(current) && current.some((item) => equal(item, condition.value));
  }
}

export function asText(value: JsonValue | undefined): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function componentToModel(component: ViewComponent, values: Record<string, JsonValue>): CustomModuleViewModel[] {
  switch (component.type) {
    case 'section':
      return [{ type: 'section', title: component.title, children: component.children.flatMap((child) => componentToModel(child, values)) }];
    case 'card':
      return [{
        type: 'card',
        title: component.title,
        body: component.body,
        children: (component.children ?? []).flatMap((child) => componentToModel(child, values)),
        actions: (component.actions ?? []).map((action) => ({ label: action.label, event: action.event })),
      }];
    case 'text':
      return [{ type: 'text', label: component.label, value: component.text ?? asText(readPath(values, component.path!)) }];
    case 'number': {
      const value = readPath(values, component.path);
      return [{ type: 'number', label: component.label, value: typeof value === 'number' ? value : 0, format: component.format }];
    }
    case 'progress': {
      const value = readPath(values, component.path);
      return [{ type: 'progress', label: component.label, value: typeof value === 'number' ? value : 0, min: component.min ?? 0, max: component.max ?? 100, color: component.color }];
    }
    case 'badge':
      return [{ type: 'badge', label: component.label, value: asText(readPath(values, component.path)), tone: component.tone }];
    case 'list': {
      const value = readPath(values, component.path);
      return [{ type: 'list', label: component.label, value: Array.isArray(value) ? value : [], emptyText: component.emptyText }];
    }
    case 'table':
      return [{ type: 'table', label: component.label, value: readPath(values, component.path) ?? [], columns: component.columns }];
    case 'divider': return [{ type: 'divider' }];
    case 'conditional':
      return conditionMatches(component.when, values)
        ? component.children.flatMap((child) => componentToModel(child, values))
        : [];
    case 'button': return [{ type: 'button', label: component.label, event: component.event }];
    default: return [];
  }
}

export function buildCustomModuleViewModel(view: ModuleView | undefined, values: Record<string, JsonValue>): CustomModuleViewModel[] {
  return view?.components.flatMap((component) => componentToModel(component, values)) ?? [];
}
