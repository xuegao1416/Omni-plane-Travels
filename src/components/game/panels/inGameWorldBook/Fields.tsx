import type { WorldBookBudget } from '../../../../worldbook/budget';
import { DEFAULT_WORLD_BOOK_BUDGET } from '../../../../worldbook/budget';

interface NumberFieldProps {
  label: string;
  value?: number;
  placeholder?: string;
  min?: number;
  max?: number;
  decimal?: boolean;
  onChange: (value?: number) => void;
}

export function NumberField({ label, value, placeholder, min = 0, max = Number.MAX_SAFE_INTEGER, decimal, onChange }: NumberFieldProps) {
  return (
    <label className="wbe-field">
      <span className="wbe-label">{label}</span>
      <input className="wbe-input" type="number" min={min} max={max} step={decimal ? 'any' : 1}
        placeholder={placeholder} value={value ?? ''} onChange={event => {
          const n = event.target.valueAsNumber;
          onChange(Number.isFinite(n) ? Math.min(max, Math.max(min, decimal ? n : Math.trunc(n))) : undefined);
        }} />
    </label>
  );
}

export function BudgetFields({ value = {}, onChange, global }: {
  value?: WorldBookBudget;
  onChange: (budget: WorldBookBudget) => void;
  global?: boolean;
}) {
  return (
    <>
      <NumberField label="固定上限（token）" value={value.tokenBudget}
        placeholder={global && !value.contextPercent ? String(DEFAULT_WORLD_BOOK_BUDGET) : '未设置'}
        onChange={tokenBudget => onChange({ ...value, tokenBudget })} />
      <NumberField label="上下文占比（%）" value={value.contextPercent} max={100} decimal placeholder="未设置"
        onChange={contextPercent => onChange({ ...value, contextPercent: contextPercent || undefined })} />
    </>
  );
}
