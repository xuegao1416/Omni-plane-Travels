import { useState } from 'react';
import type { WorldBookBudget } from '../../../../worldbook/budget';
import { isBookActive, type AttachedBook, type BookContext, type BookScope, type WorldBookLibrary } from '../../../../worldbook/library';
import { WI_DEFAULT_SCAN_DEPTH, WI_MAX_RECURSION_STEPS, WI_MAX_SCAN_DEPTH } from '../../../../worldbook/worldInfoEngine';
import { BudgetFields, NumberField } from './Fields';
import s from './styles.module.css';

interface Props {
  context: BookContext;
  library: WorldBookLibrary;
  onChange: (library: WorldBookLibrary) => void;
}

export function ScanSettings({ context, library, onChange, primaryBudget }: Props & { primaryBudget?: WorldBookBudget }) {
  const { settings, worldBudgets } = library;
  function update(patch: Partial<typeof settings>) {
    onChange({ ...library, settings: { ...settings, ...patch } });
  }

  return (
    <div className={s.entryList}>
      <section className={s.section}>
        <h3>全部世界共用的每轮预算</h3>
        <div className={s.twoColumns}>
          <BudgetFields global value={{ tokenBudget: settings.tokenBudget, contextPercent: settings.contextPercent }} onChange={update} />
        </div>
        <p className={s.hint}>当前世界与附加书共用此额度。两项都填时取较小值，留空默认 4,096 token。固定上限为 0 时只保留豁免条目。估算用量可能与模型账单不同。</p>
        <h3>当前世界的主书上限</h3>
        <div className={s.twoColumns}>
          <BudgetFields value={primaryBudget}
            onChange={budget => onChange({ ...library, worldBudgets: { ...worldBudgets, [context.worldId]: budget } })} />
        </div>
        <p className={s.hint}>留空时只受总预算限制。先保留常驻，再按排序从高到低选整条。豁免条目会额外消耗 token。</p>
      </section>
      <section className={s.section}>
        <h3>全局扫描规则</h3>
        <div className={s.twoColumns}>
          <NumberField label="最近消息数" value={settings.scanDepth} placeholder={String(WI_DEFAULT_SCAN_DEPTH)}
            onChange={scanDepth => update({ scanDepth })} />
          <NumberField label="扫描次数（含首轮）" value={settings.maxRecursion} min={1} placeholder={String(WI_MAX_RECURSION_STEPS)}
            onChange={maxRecursion => update({ maxRecursion })} />
          <NumberField label="最少激活条数" value={settings.minActivations} placeholder="0"
            onChange={minActivations => update({ minActivations })} />
          <NumberField label="最多回查消息数" value={settings.maxScanDepth} placeholder={String(WI_MAX_SCAN_DEPTH)}
            onChange={maxScanDepth => update({ maxScanDepth })} />
        </div>
        <p className={s.hint}>最近消息含本轮输入。扫描次数设为 1 可关闭递归。命中不足时逐条向前回查，仍遵守预算和条目独立深度。</p>
      </section>
      <section className={s.section}>
        <label className={s.check}>
          <input type="checkbox" checked={!!settings.vectorEnabled} onChange={e => update({ vectorEnabled: e.target.checked })} />
          启用本地向量触发
        </label>
        <p className={s.hint}>使用记忆设置中已安装的本地模型，只检索标记为「允许向量命中」的条目。首次计算可能较慢，模型不可用时保留关键词触发。</p>
        {settings.vectorEnabled && <div className={s.twoColumns}>
          <NumberField label="最低相似度" value={settings.vectorThreshold} max={1} decimal placeholder="0.7"
            onChange={vectorThreshold => update({ vectorThreshold })} />
          <NumberField label="最多候选条数" value={settings.vectorLimit} min={1} placeholder="3"
            onChange={vectorLimit => update({ vectorLimit })} />
        </div>}
      </section>
    </div>
  );
}

const scopes: Record<BookScope, string> = {
  off: '已停用', global: '全部世界', world: '当前世界', character: '当前角色', save: '当前存档',
};

export function BookLibrary({ context, library, onChange, onAttach, onSelect }: Props & {
  onAttach: () => void;
  onSelect: (id: string) => void;
}) {
  const [removeId, setRemoveId] = useState<string>();
  function update(id: string, patch: Partial<AttachedBook>) {
    onChange({ ...library, books: library.books.map(b => b.id === id ? { ...b, ...patch } : b) });
  }
  return (
    <div className={s.entryList}>
      <div className={s.section}>
        <h3>附加书库 · {library.books.length} 本</h3>
        <p className={s.hint}>独立挂载 JSON，条目不会合并到主书。书库与范围保存在本机，角色按当前世界和姓名识别。可从「条目」切换编辑和导出。</p>
        <button className="wbe-btn" onClick={onAttach}>添加独立世界书</button>
      </div>
      {library.books.map(book => {
        const elsewhere = book.scope !== 'off' && !isBookActive(book, context);
        return (
          <section className={s.section} key={book.id}>
            <h3>{book.name} · {book.entries.length} 条</h3>
            <div className={s.twoColumns}>
              <label className="wbe-field"><span className="wbe-label">挂载范围</span>
                <select className="wbe-input" value={elsewhere ? 'elsewhere' : book.scope} onChange={e => update(book.id, {
                  scope: e.target.value as BookScope, target: context,
                })}>
                  {elsewhere && <option value="elsewhere" disabled>其他旅程（本局未启用）</option>}
                  {Object.entries(scopes).map(([id, name]) => (
                    <option key={id} value={id} disabled={(id === 'save' && !context.saveId) || (id === 'character' && !context.character)}>{name}</option>
                  ))}
                </select>
              </label>
              <label className="wbe-field"><span className="wbe-label">书名</span>
                <input className="wbe-input" value={book.name} onChange={e => update(book.id, { name: e.target.value })} />
              </label>
              <BudgetFields value={book.budget} onChange={budget => update(book.id, { budget })} />
            </div>
            <div className={s.actions}>
              <button className="wbe-btn" onClick={() => onSelect(book.id)}>编辑条目</button>
              {removeId === book.id ? <>
                <button className="wbe-btn" onClick={() => setRemoveId(undefined)}>取消</button>
                <button className="wbe-btn" onClick={() => onChange({ ...library, books: library.books.filter(b => b.id !== book.id) })}>确认移除</button>
              </> : <button className="wbe-btn" onClick={() => setRemoveId(book.id)}>移除</button>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
