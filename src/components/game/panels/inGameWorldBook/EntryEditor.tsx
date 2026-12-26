import { ChevronDown, ChevronUp, Lock, Trash2 } from 'lucide-react';
import { parseKeywordInput } from '../../../../utils/formatNormalize';
import { estimateWorldBookTokens } from '../../../../worldbook/budget';
import { POSITION_LABELS } from '../../../../worldbook/positions';
import type { EditEntry } from './types';
import { NumberField } from './Fields';
import s from './styles.module.css';

interface EntryEditorProps {
  entry: EditEntry;
  index: number;
  isExpanded: boolean;
  onToggleExpand: (uid: number) => void;
  onUpdate: (uid: number, patch: Partial<EditEntry>) => void;
  onDelete: (uid: number) => void;
}

const categories = {
  setting: '设定', rules: '规则', npcs: '人物', factions: '势力', lore: '地点', items: '物品',
  culture: '文化', economy: '经济', events: '事件', relationships: '关系', highlights: '特色', module_rule: '模块规则',
};

export function EntryEditor({ entry, index, isExpanded, onToggleExpand, onUpdate, onDelete }: EntryEditorProps) {
  const update = (patch: Partial<EditEntry>) => onUpdate(entry.uid, patch);
  const atDepth = entry.position === 'at_depth';
  const probabilityEnabled = entry.useProbability ?? entry.probability != null;
  const numeric = (key: 'sticky' | 'delay' | 'cooldown' | 'scanDepth' | 'groupWeight' | 'depth', label: string, placeholder = '0') =>
    <NumberField label={label} value={entry[key]} placeholder={placeholder} onChange={value => update({ [key]: value })} />;
  const check = (key: 'caseSensitive' | 'matchWholeWords' | 'useGroupScoring' | 'ignoreBudget' | 'vectorized' | 'selective' | 'useProbability',
    label: string, checked = !!entry[key]) => (
    <label className={s.check}>
      <input type="checkbox" checked={checked} onChange={e => update({ [key]: e.target.checked })} />{label}
    </label>
  );
  const keywords = (key: 'key' | 'keysecondary' | 'exclude_key', label: string) => (
    <label className="wbe-field">
      <span className="wbe-label">{label}</span>
      {/* 保留正在输入的逗号和空格，避免每敲一个字就把分隔符清掉。 */}
      <input className="wbe-input" defaultValue={entry[key]?.join(', ')} placeholder="用逗号分隔"
        onChange={e => update({ [key]: parseKeywordInput(e.target.value) })} />
    </label>
  );

  return (
    <div className={`wbe-entry${entry.constant ? ' wbe-entry-global' : ''}${isExpanded ? ' wbe-entry-expanded' : ''}`}>
      <div className="wbe-entry-header">
        <button type="button" className={s.entryToggle} onClick={() => onToggleExpand(entry.uid)} aria-expanded={isExpanded}>
          <span className="wbe-entry-order">{index + 1}</span>
          {entry.constant ? <Lock size={13} className="wbe-entry-lock" /> : <span className="wbe-entry-type-dot" />}
          <span className="wbe-entry-title">{entry.comment || '（无标题）'}</span>
          {entry.disable && <span className="wbe-tag-locked">已禁用</span>}
          <span className={s.cost} title="按原文估算，最终以展开宏后的命中记录为准">
            {entry.ignoreBudget ? '豁免 ' : ''}≈{estimateWorldBookTokens(entry.content, atDepth)} token
          </span>
          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {!entry.constant && <button type="button" className="wbe-entry-delete" title="删除条目"
          aria-label={`删除条目 ${entry.comment}`} onClick={() => onDelete(entry.uid)}><Trash2 size={15} /></button>}
      </div>
      {isExpanded && (
        <div className="wbe-entry-body">
          <label className="wbe-field"><span className="wbe-label">标题</span>
            <input className="wbe-input" value={entry.comment} disabled={entry.constant} onChange={e => update({ comment: e.target.value })} />
          </label>
          <label className="wbe-field"><span className="wbe-label">内容</span>
            <textarea className="wbe-textarea" rows={5} value={entry.content} disabled={entry.constant} onChange={e => update({ content: e.target.value })} />
          </label>
          {entry.constant && <div className="wbe-global-hint">常驻条目优先分配预算。要编辑正文或删除，请先改为触发式。</div>}
          <div className="wbe-options-row">
            <label className="wbe-field"><span className="wbe-label">类型</span>
              <select className="wbe-input" value={entry.constant ? 'constant' : 'trigger'} onChange={e => update({ constant: e.target.value === 'constant' })}>
                <option value="trigger">触发式</option><option value="constant">常驻</option>
              </select>
            </label>
            <label className="wbe-field"><span className="wbe-label">状态</span>
              <select className="wbe-input" value={entry.disable ? 'off' : 'on'} onChange={e => update({ disable: e.target.value === 'off' })}>
                <option value="on">启用</option><option value="off">禁用</option>
              </select>
            </label>
            <label className="wbe-field"><span className="wbe-label">分类</span>
              <select className="wbe-input" value={entry.entryType ?? ''} disabled={entry.constant}
                onChange={e => update({ entryType: (e.target.value || undefined) as EditEntry['entryType'] })}>
                <option value="">通用</option>
                {Object.entries(categories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                {entry.entryType && !(entry.entryType in categories) && <option value={entry.entryType}>{entry.entryType}</option>}
              </select>
            </label>
            <NumberField label="排序（大者优先）" value={entry.order} min={-999999} onChange={order => update({ order: order ?? 0 })} />
            <label className="wbe-field"><span className="wbe-label">注入位置</span>
              <select className="wbe-input" value={entry.position ?? 'after_char'} onChange={e => update({ position: e.target.value as EditEntry['position'] })}>
                {Object.entries(POSITION_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            {atDepth && <>
              {numeric('depth', '插入深度', '4')}
              <label className="wbe-field"><span className="wbe-label">消息身份</span>
                <select className="wbe-input" value={entry.role ?? 'user'} onChange={e => update({ role: e.target.value as EditEntry['role'] })}>
                  <option value="system">系统</option><option value="user">用户</option><option value="assistant">助手</option>
                </select>
              </label>
            </>}
            {check('ignoreBudget', '豁免预算')}
          </div>
          {!entry.constant && keywords('key', '触发关键词')}
          <div className="wbe-options-row">
            {check('useProbability', '启用概率', probabilityEnabled)}
            <NumberField label="概率（%）" value={entry.probability} placeholder="100" max={100} decimal
              onChange={probability => update({ probability, useProbability: probability != null })} />
            {numeric('scanDepth', '扫描消息数', '跟随全局')}
            {!entry.constant && check('vectorized', '允许向量命中')}
          </div>
          <details className={s.advanced}>
            <summary>匹配条件与分组</summary>
            {!entry.constant && <>
              {keywords('keysecondary', '次级关键词')}
              <div className={s.twoColumns}>
                {check('selective', '启用次级条件', entry.selective !== false)}
                <label className="wbe-field"><span className="wbe-label">次级条件</span>
                  <select className="wbe-input" value={entry.selectiveLogic ?? 0} onChange={e => update({ selectiveLogic: Number(e.target.value) })}>
                    <option value={0}>命中任一个</option><option value={3}>全部命中</option>
                    <option value={2}>均未命中</option><option value={1}>至少一个未命中</option>
                  </select>
                </label>
              </div>
            </>}
            {keywords('exclude_key', '排除词（命中任一即跳过）')}
            <div className={s.twoColumns}>{check('caseSensitive', '区分大小写')}{check('matchWholeWords', '全词匹配')}</div>
            <div className={s.twoColumns}>
              <label className="wbe-field"><span className="wbe-label">互斥组名</span>
                <input className="wbe-input" value={entry.group ?? ''} placeholder="同组只取一条" onChange={e => update({ group: e.target.value })} />
              </label>
              {numeric('groupWeight', '抽取权重', '100')}
            </div>
            {check('useGroupScoring', '同组按权重抽取')}
          </details>
          <details className={s.advanced}>
            <summary>递归与生效轮次</summary>
            <div className={s.twoColumns}>
              <label className="wbe-field"><span className="wbe-label">递归触发</span>
                <select className="wbe-input" value={entry.excludeRecursion ? 'exclude' : entry.delayUntilRecursion ? 'only' : 'normal'}
                  onChange={e => update({ excludeRecursion: e.target.value === 'exclude', delayUntilRecursion: e.target.value === 'only' })}>
                  <option value="normal">允许递归触发</option><option value="exclude">不被递归触发</option><option value="only">仅递归触发</option>
                </select>
              </label>
              <label className={s.check}><input type="checkbox" checked={!!entry.preventRecursion}
                onChange={e => update({ preventRecursion: e.target.checked })} />不触发其他条目</label>
              {!!entry.delayUntilRecursion && !entry.excludeRecursion &&
                <NumberField label="递归层级" min={1} value={Number(entry.delayUntilRecursion)}
                  onChange={value => update({ delayUntilRecursion: value ?? true })} />}
            </div>
            <div className="wbe-options-row">
              {numeric('delay', '开局延迟（轮）')}{numeric('sticky', '粘滞（含本轮）')}{numeric('cooldown', '冷却（轮）')}
            </div>
            <p className={s.hint}>粘滞期间不用再次命中，持续结束后开始冷却。只有成功生成正文才计时。</p>
          </details>
        </div>
      )}
    </div>
  );
}
