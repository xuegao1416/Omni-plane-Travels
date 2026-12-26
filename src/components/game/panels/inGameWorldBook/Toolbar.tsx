import { Download, Plus, Save, Upload, X } from 'lucide-react';
import type { AttachedBook } from '../../../../worldbook/library';
import s from './styles.module.css';

const tabs = { entries: '条目', settings: '扫描设置', library: '附加书', report: '命中记录' };
export type EditorTab = keyof typeof tabs;

interface ToolbarProps {
  tab: EditorTab;
  onTab: (tab: EditorTab) => void;
  books: AttachedBook[];
  selected: string;
  onSelect: (id: string) => void;
  dirty: boolean;
  onClose: () => void;
  onImport: () => void;
  onExport: () => void;
  onAdd: () => void;
  onSave: () => void;
}

export function Toolbar({ tab, onTab, books, selected, onSelect, dirty, onClose, onImport, onExport, onAdd, onSave }: ToolbarProps) {
  return (
    <>
      <div className={s.header}>
        <h2 className={s.title} id="wbe-title">编辑世界书{dirty && ' *'}</h2>
        <button className="wbe-btn wbe-btn-primary" onClick={onSave} title="保存条目和扫描设置"><Save size={15} />保存</button>
        <button onClick={onClose} className={s.close} aria-label="关闭世界书编辑器"><X size={20} /></button>
      </div>
      <nav className={s.tabs} aria-label="世界书编辑">
        {(Object.keys(tabs) as EditorTab[]).map(key => (
          <button key={key} aria-pressed={tab === key} onClick={() => onTab(key)}>{tabs[key]}</button>
        ))}
      </nav>
      {tab === 'entries' && (
        <div className={s.toolbar}>
          {!!books.length && (
            <select className="wbe-input" value={selected} aria-label="当前编辑的世界书" onChange={e => onSelect(e.target.value)}>
              <option value="world">当前世界</option>
              {books.map(book => <option key={book.id} value={book.id}>{book.name}</option>)}
            </select>
          )}
          <button className="wbe-btn" onClick={onImport} title="将 JSON 条目合并到所选书"><Upload size={14} />导入</button>
          <button className="wbe-btn" onClick={onExport} title="导出所选书的条目"><Download size={14} />导出</button>
          <button className="wbe-btn" onClick={onAdd}><Plus size={14} />新增</button>
        </div>
      )}
    </>
  );
}
