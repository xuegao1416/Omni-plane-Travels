import { useMemo, useRef, useState } from 'react';
import { v4 as uuid } from 'uuid';
import { STORAGE_KEYS } from '../../../config/storageKeys';
import { findWorldDef } from '../../../data/worldLoader';
import type { WorldBookEntryDef } from '../../../data/worlds-schema';
import { useSaveStore } from '../../../stores/saveStore';
import { downloadJSON } from '../../../utils/download';
import { mergeWorldBookEntries, parseWorldBookImport } from '../../../utils/worldBookImport';
import { convertWorldBookDefsToEntries } from '../../../worldbook';
import { loadWorldBookLibrary, saveWorldBookLibrary, type AttachedBook, type WorldBookLibrary } from '../../../worldbook/library';
import { EntryList } from './inGameWorldBook/EntryList';
import { ScanReport } from './inGameWorldBook/ScanReport';
import { BookLibrary, ScanSettings } from './inGameWorldBook/Settings';
import { Toolbar, type EditorTab } from './inGameWorldBook/Toolbar';
import type { InGameWorldBookEditorProps } from './inGameWorldBook/types';
import { persistWorldToStorage, loadDefs } from './inGameWorldBook/utils';
import s from './inGameWorldBook/styles.module.css';

export default function InGameWorldBookEditor({ engine, worldId, onClose }: InGameWorldBookEditorProps) {
  const [primary, setPrimary] = useState(() => loadDefs(worldId, engine.variableManager.getBoundWorld()));
  const [importedBudget] = useState(() => findWorldDef(worldId, engine.variableManager.getBoundWorld())?.worldBookBudget);
  const [library, setLibrary] = useState<WorldBookLibrary | null>(() => {
    try { return loadWorldBookLibrary(); } catch { return null; }
  });
  const initial = useRef({ primary, library });
  const [tab, setTab] = useState<EditorTab>('entries');
  const [selected, setSelected] = useState('world');
  const [notice, setNotice] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const [focusUid, setFocusUid] = useState<number>();
  const [revision, setRevision] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importMode = useRef<'merge' | 'attach'>('merge');
  const saveId = useSaveStore(state => state.currentSaveId);
  const context = { worldId, saveId, character: engine.variableManager.getState().玩家?.姓名 };
  const books = library?.books ?? [];
  const book = books.find(item => item.id === selected);
  const primaryBudget = library?.worldBudgets[worldId] ?? importedBudget;
  const entries = book?.entries ?? primary;
  const dirty = primary !== initial.current.primary || library !== initial.current.library;
  const record = engine.messages.findLast(m => m.role === 'assistant' && m.worldBook)?.worldBook;
  const hits = useMemo(() => {
    const prefix = book ? book.id + ':' : '';
    return new Set(record?.hits.map(hit => hit.uid).filter(uid => uid.startsWith(prefix)).map(uid => uid.slice(prefix.length)));
  }, [record, book?.id]);

  function changeTab(next: EditorTab) {
    setTab(next);
    setNotice('');
    setFocusUid(undefined);
    setConfirmClose(false);
  }
  function selectBook(id: string) {
    setSelected(id);
    changeTab('entries');
  }
  function updateLibrary(next: WorldBookLibrary) {
    setLibrary(next);
    if (!next.books.some(b => b.id === selected)) setSelected('world');
  }
  function setEntries(next: WorldBookEntryDef[]) {
    if (book && library) {
      setLibrary({ ...library, books: books.map(b => b.id === book.id ? { ...b, entries: next } : b) });
    } else setPrimary(next);
  }
  function addEntry() {
    let uid = Date.now();
    const ids = new Set(entries.map(e => e.uid));
    while (ids.has(uid)) uid++;
    setEntries([{ uid, key: [], comment: '新条目', content: '', constant: false, order: entries.length + 1, position: 'after_char' }, ...entries]);
    setFocusUid(uid);
    setRevision(n => n + 1);
  }
  function importEntries(mode: 'merge' | 'attach') {
    importMode.current = mode;
    fileInputRef.current?.click();
  }
  async function readImport(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    const mode = importMode.current;
    try {
      const parsed = parseWorldBookImport(JSON.parse(await file.text()));
      if (!parsed.entries.length) { setNotice('没有可导入的条目，请检查 JSON 中的 entries 或 worldBookEntries。'); return; }
      if (mode === 'attach' && library) {
        const extra: AttachedBook = {
          id: uuid(), name: file.name.replace(/\.json$/i, ''), scope: saveId ? 'save' : 'world', target: context,
          entries: mergeWorldBookEntries([], { ...parsed, native: false }).merged, budget: parsed.budget,
        };
        updateLibrary({ ...library, books: [extra, ...books] });
        setNotice('已添加独立世界书。请检查挂载范围，保存后生效。');
      } else {
        const result = mergeWorldBookEntries(entries, parsed);
        setEntries(result.merged);
        setRevision(n => n + 1);
        setNotice(`已新增 ${result.added} 条，替换 ${result.replaced} 条。保存后生效。`);
      }
    } catch { setNotice('读取失败，请选择有效的世界书 JSON 文件。'); }
  }
  function handleSave() {
    const manager = engine.worldBook;
    if (!manager) { setNotice('世界书引擎尚未初始化。'); return; }
    const primaryChanged = primary !== initial.current.primary;
    try {
      const world = primaryChanged ? findWorldDef(worldId, engine.variableManager.getBoundWorld()) : undefined;
      if (primaryChanged && !world) throw new Error('未找到当前世界定义。');
      const key = STORAGE_KEYS.WORLD_BOOK_LIBRARY;
      const libraryChanged = library && library !== initial.current.library;
      const previous = libraryChanged ? localStorage.getItem(key) : null;
      if (libraryChanged) saveWorldBookLibrary(library);
      try {
        if (world) persistWorldToStorage({ ...world, worldBookEntries: primary });
      } catch (error) {
        // 两个本地存储键必须同时保存成功。
        if (libraryChanged) {
          if (previous === null) localStorage.removeItem(key);
          else localStorage.setItem(key, previous);
        }
        throw error;
      }
      if (world) {
        engine.variableManager.bindWorld({ ...world, worldBookEntries: primary });
        manager.clearWorldEntries();
        manager.addEntries(convertWorldBookDefsToEntries(primary));
        useSaveStore.getState().scheduleAutoSave();
      }
      onClose();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '保存失败，请检查本地存储空间。');
    }
  }
  function close() {
    if (dirty) setConfirmClose(true);
    else onClose();
  }

  return (
    <div className={`${s.overlay} game-journey__nested-overlay`}>
      <div className={`${s.panel} game-journey__nested-panel`} role="dialog" aria-modal="true" aria-labelledby="wbe-title"
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
        <Toolbar tab={tab} onTab={changeTab} books={books} selected={book?.id ?? 'world'} onSelect={selectBook} dirty={dirty}
          onClose={close} onImport={() => importEntries('merge')} onAdd={addEntry} onSave={handleSave}
          onExport={() => downloadJSON(JSON.stringify({
            worldBookEntries: entries, worldBookBudget: book ? book.budget : primaryBudget,
          }, null, 2), `${book?.name || worldId}_entries.json`)} />
        <input ref={fileInputRef} type="file" accept=".json" hidden onChange={readImport} />
        {confirmClose && <div className={s.actions} role="alert">
          还有未保存的修改
          <button className="wbe-btn" onClick={() => setConfirmClose(false)}>继续编辑</button>
          <button className="wbe-btn" onClick={onClose}>放弃修改</button>
        </div>}
        {notice && <div role="status" className={s.notice}>{notice}</div>}
        {tab === 'entries' && <EntryList key={`${selected}-${revision}`} entries={entries} hits={hits}
          focusUid={focusUid} onAdd={addEntry}
          onUpdate={(uid, patch) => setEntries(entries.map(e => e.uid === uid ? { ...e, ...patch } : e))}
          onDelete={uid => setEntries(entries.filter(e => e.uid !== uid || e.constant))} />}
        {!library && (tab === 'settings' || tab === 'library') && <div className={s.emptyState}>附加书库读取失败，已保留原数据。</div>}
        {library && tab === 'settings' && <ScanSettings context={context} library={library} onChange={updateLibrary} primaryBudget={primaryBudget} />}
        {library && tab === 'library' && <BookLibrary context={context} library={library}
          onChange={updateLibrary} onAttach={() => importEntries('attach')} onSelect={selectBook} />}
        {tab === 'report' && <ScanReport record={record} entries={primary} books={books} />}
      </div>
    </div>
  );
}
