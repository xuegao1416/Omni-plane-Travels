import type { ReactNode } from 'react';
import type { JsonValue, ModuleView } from './schema';
import { asText, buildCustomModuleViewModel, type CustomModuleViewModel } from './viewModel';
export { buildCustomModuleViewModel, type CustomModuleViewModel } from './viewModel';

function labelFor(label: string | undefined, children: ReactNode): ReactNode {
  return label ? <div className="custom-module-field"><span className="custom-module-label">{label}</span>{children}</div> : children;
}

function renderModel(item: CustomModuleViewModel, index: number, onEvent?: (event: string) => void): ReactNode {
  switch (item.type) {
    case 'section':
      return <div key={index} className="custom-module-section">{item.title && <h5>{item.title}</h5>}{item.children.map((child, childIndex) => renderModel(child, childIndex, onEvent))}</div>;
    case 'card':
      return <article key={index} className="custom-module-card">
        {item.title && <h5>{item.title}</h5>}
        {item.body && <p className="custom-module-card-body">{item.body}</p>}
        {item.children.map((child, childIndex) => renderModel(child, childIndex, onEvent))}
        {item.actions.length > 0 && <div className="custom-module-card-actions">{item.actions.map((action) => <button key={action.event} type="button" className="custom-module-button" onClick={() => onEvent?.(action.event)}>{action.label}</button>)}</div>}
      </article>;
    case 'text': return <div key={index}>{labelFor(item.label, <span className="custom-module-text">{item.value}</span>)}</div>;
    case 'number': return <div key={index}>{labelFor(item.label, <span className="custom-module-number">{item.format === 'integer' ? Math.round(item.value) : item.value}</span>)}</div>;
    case 'progress': {
      const range = item.max - item.min || 1;
      const percent = Math.max(0, Math.min(100, ((item.value - item.min) / range) * 100));
      return <div key={index}>{labelFor(item.label, <div className="custom-module-progress"><div className="custom-module-progress-track"><div className={`custom-module-progress-fill tone-${item.color ?? 'accent'}`} style={{ width: `${percent}%` }} /></div><span>{item.value}</span></div>)}</div>;
    }
    case 'badge': return <div key={index}>{labelFor(item.label, <span className={`custom-module-badge tone-${item.tone ?? 'neutral'}`}>{item.value || '—'}</span>)}</div>;
    case 'list': return <div key={index}>{labelFor(item.label, item.value.length ? <ul className="custom-module-list">{item.value.map((value, valueIndex) => <li key={valueIndex}>{asText(value)}</li>)}</ul> : <span className="custom-module-empty">{item.emptyText ?? '暂无'}</span>)}</div>;
    case 'table': {
      const rows = Array.isArray(item.value) ? item.value : [item.value];
      return <div key={index}>{labelFor(item.label, <div className="custom-module-table-wrap"><table><thead><tr>{item.columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>{rows.filter((row): row is Record<string, JsonValue> => Boolean(row && typeof row === 'object' && !Array.isArray(row))).map((row, rowIndex) => <tr key={rowIndex}>{item.columns.map((column) => <td key={column.key}>{asText(row[column.key])}</td>)}</tr>)}</tbody></table></div>)}</div>;
    }
    case 'divider': return <hr key={index} className="custom-module-divider" />;
    case 'button': return <button key={index} type="button" className="custom-module-button" onClick={() => onEvent?.(item.event)}>{item.label}</button>;
  }
}

export interface CustomModuleViewProps {
  view?: ModuleView;
  values: Record<string, JsonValue>;
  onEvent?: (event: string) => void;
}

export function CustomModuleView({ view, values, onEvent }: CustomModuleViewProps) {
  if (!view) return null;
  const model = buildCustomModuleViewModel(view, values);
  return <section className="custom-module-view">{view.title && <h4>{view.title}</h4>}{model.map((item, index) => renderModel(item, index, onEvent))}</section>;
}
