import { useMemo, useRef, useState } from 'react';
import type { EditEntry } from './types';
import { EntryEditor } from './EntryEditor';
import s from './styles.module.css';

const PAGE_SIZE = 40;

interface EntryListProps {
  entries: EditEntry[];
  focusUid?: number;
  hits: Set<string>;
  onUpdate: (uid: number, patch: Partial<EditEntry>) => void;
  onDelete: (uid: number) => void;
  onAdd: () => void;
}

export function EntryList({ entries, focusUid, hits, onUpdate, onDelete, onAdd }: EntryListProps) {
  const [expanded, setExpanded] = useState(() => new Set<number>(focusUid == null ? [] : [focusUid]));
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const list = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(() => Math.max(0, Math.floor(entries.findIndex(e => e.uid === focusUid) / PAGE_SIZE)));
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.map((entry, index) => ({ entry, index })).filter(({ entry }) => {
      if (filter === 'hit' && !hits.has(String(entry.uid))) return false;
      if (filter === 'constant' && !entry.constant) return false;
      if (filter === 'trigger' && entry.constant) return false;
      if (filter === 'disabled' && !entry.disable) return false;
      return !q || [entry.comment, entry.content, entry.group, ...(entry.key ?? []), ...(entry.keysecondary ?? []), ...(entry.exclude_key ?? [])]
        .some(value => value?.toLowerCase().includes(q));
    });
  }, [entries, filter, hits, search]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const offset = current * PAGE_SIZE;
  function goToPage(next: number) {
    setPage(next);
    list.current?.scrollTo(0, 0);
  }

  function toggle(uid: number) {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid); else next.add(uid);
      return next;
    });
  }

  return (
    <div className={s.entryList} ref={list}>
      <div className={s.filters}>
        <input type="search" className="wbe-input" aria-label="搜索条目" placeholder="搜索标题、关键词、正文或分组"
          value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} />
        <select className="wbe-input" aria-label="筛选条目" value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}>
          <option value="all">全部条目</option><option value="hit">上轮命中</option>
          <option value="constant">常驻</option><option value="trigger">触发式</option><option value="disabled">已禁用</option>
        </select>
      </div>
      <div className={s.pager}>
        <span>{filtered.length} 条 · {current + 1} / {pages} 页</span>
        {pages > 1 && <>
          <button className="wbe-btn" disabled={!current} onClick={() => goToPage(current - 1)}>上一页</button>
          <button className="wbe-btn" disabled={current + 1 === pages} onClick={() => goToPage(current + 1)}>下一页</button>
        </>}
      </div>
      {!filtered.length && (
        <div className={s.emptyState}>
          {entries.length ? '没有匹配的条目' : <button className="wbe-btn" onClick={onAdd}>新增第一条</button>}
        </div>
      )}
      {filtered.slice(offset, offset + PAGE_SIZE).map(({ entry, index }) => (
        <EntryEditor key={entry.uid} entry={entry} index={index} isExpanded={expanded.has(entry.uid)}
          onToggleExpand={toggle} onUpdate={onUpdate} onDelete={onDelete} />
      ))}
    </div>
  );
}
