import type { WorldBookEntryDef } from '../../../../data/worlds-schema';
import type { AttachedBook } from '../../../../worldbook/library';
import type { ActivationReason, SkipReason, WorldBookTurnRecord } from '../../../../worldbook/worldInfoEngine';
import s from './styles.module.css';

const reasons: Record<ActivationReason | SkipReason, string> = {
  constant: '常驻', keyword: '关键词', recursive: '递归', sticky: '粘滞', vector: '向量',
  budget: '超出预算', group: '同组落选', probability: '概率未中', npc: '在场去重', cooldown: '冷却中', delay: '延迟中',
};

export function ScanReport({ record, entries, books }: {
  record?: WorldBookTurnRecord;
  entries: WorldBookEntryDef[];
  books: AttachedBook[];
}) {
  if (!record) return <div className={s.emptyState}>下一次正文生成成功后，这里会显示实际命中记录。</div>;
  const names = new Map(entries.map(e => [String(e.uid), e.comment]));
  for (const book of books) {
    for (const entry of book.entries) names.set(`${book.id}:${entry.uid}`, `${book.name} · ${entry.comment}`);
  }
  const over = record.skipped.filter(item => item.reason === 'budget').length;
  return (
    <div className={s.entryList}>
      <section className={s.section}>
        <h3>第 {record.turn} 轮 · 已注入 {record.hits.length} 条</h3>
        <p>估算 {record.used.toLocaleString()} / {record.limit.toLocaleString()} token · 超预算 {over} 条</p>
        <progress className={s.meter} aria-label="世界书预算用量" max={Math.max(record.limit, 1)} value={record.used} />
        {record.exempt > 0 && <p className={s.warning}>另有豁免条目约 {record.exempt} token，已计入实际请求。</p>}
        {record.warning && <p className={s.warning}>{record.warning}</p>}
        <p className={s.hint}>用量按上次成功发送时展开的正文估算。修改配置后，下一轮才会产生新记录。</p>
      </section>
      {record.hits.map(hit => (
        <div className={s.result} key={hit.uid}>
          <span>{reasons[hit.reason]}</span><b>{names.get(hit.uid) ?? hit.uid}</b><span>≈{hit.tokens}</span>
        </div>
      ))}
      {!!record.skipped.length && <details className={s.advanced} open={over > 0}>
        <summary>未注入 · {record.skipped.length} 条</summary>
        {record.skipped.map(item => (
          <div className={s.result} key={item.uid}><span>{reasons[item.reason]}</span><b>{names.get(item.uid) ?? item.uid}</b></div>
        ))}
      </details>}
    </div>
  );
}
