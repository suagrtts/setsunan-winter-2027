import { useState } from 'react';
import { Check, Pencil, RotateCcw, Ticket } from 'lucide-react';
import {
  BUDGET_BASELINE_ITEMS,
  type BudgetBaselineItem,
} from '../../data/tripData';
import type { ExpenseItem } from '../../lib/store';
import { formatJpy, formatPhp } from './CurrencyConverterCard';

export type BudgetCategory = BudgetBaselineItem['category'];

export const BUDGET_CATEGORIES: BudgetCategory[] = [
  'Program & Docs',
  'Flights & Insurance',
  'Transit',
  'Food & Meals',
  'Connectivity',
  'Sightseeing & Shopping',
];

export const CATEGORY_COLOR_MAP: Record<BudgetCategory, string> = {
  'Program & Docs': 'oklch(0.52 0.19 27)',
  'Flights & Insurance': 'oklch(0.49 0.14 245)',
  Transit: 'oklch(0.48 0.13 155)',
  'Food & Meals': 'oklch(0.60 0.14 75)',
  Connectivity: 'oklch(0.54 0.10 205)',
  'Sightseeing & Shopping': 'oklch(0.50 0.12 125)',
};

export interface BaselineOverride {
  amountJpy?: number | null;
  amountPhp?: number | null;
}

export function getEffectiveItemAmounts(
  item: BudgetBaselineItem,
  fxRate: number,
  overrides: Record<string, BaselineOverride>
): { jpy: number; php: number; nativeCurrency: 'JPY' | 'PHP'; nativeValue: number } {
  const ov = overrides[item.id];
  const isJpyNative = item.amountJpy !== null;

  if (isJpyNative) {
    const jpy = ov?.amountJpy ?? item.amountJpy ?? 0;
    return {
      jpy,
      php: jpy * fxRate,
      nativeCurrency: 'JPY',
      nativeValue: jpy,
    };
  }

  const php = ov?.amountPhp ?? item.amountPhp ?? 0;
  return {
    jpy: php / fxRate,
    php,
    nativeCurrency: 'PHP',
    nativeValue: php,
  };
}

interface BudgetBreakdownSectionProps {
  fxRate: number;
  includeUsj: boolean;
  onToggleUsj: (include: boolean) => void;
  overrides: Record<string, BaselineOverride>;
  onSaveOverride: (id: string, nativeCurrency: 'JPY' | 'PHP', value: number) => void;
  onResetOverrides: () => void;
  expenses: ExpenseItem[];
}

export function BudgetBreakdownSection({
  fxRate,
  includeUsj,
  onToggleUsj,
  overrides,
  onSaveOverride,
  onResetOverrides,
  expenses,
}: BudgetBreakdownSectionProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftVal, setDraftVal] = useState<string>('');

  const hasOverrides = Object.keys(overrides).length > 0;

  const activeItems = BUDGET_BASELINE_ITEMS.filter((item) => !item.isOptionalUsj || includeUsj);

  // Category totals (planned PHP + actual PHP)
  const categorySummary = BUDGET_CATEGORIES.map((category) => {
    const plannedPhp = activeItems
      .filter((item) => item.category === category)
      .reduce((sum, item) => sum + getEffectiveItemAmounts(item, fxRate, overrides).php, 0);

    const actualPhp = expenses
      .filter((exp) => exp.category === category)
      .reduce((sum, exp) => sum + exp.amountJpy * exp.fxRate, 0);

    const actualJpy = expenses
      .filter((exp) => exp.category === category)
      .reduce((sum, exp) => sum + exp.amountJpy, 0);

    return {
      category,
      color: CATEGORY_COLOR_MAP[category],
      plannedPhp,
      actualPhp,
      actualJpy,
    };
  });

  const totalPlannedPhp = categorySummary.reduce((sum, c) => sum + c.plannedPhp, 0);

  const startEdit = (item: BudgetBaselineItem) => {
    const eff = getEffectiveItemAmounts(item, fxRate, overrides);
    setEditingId(item.id);
    setDraftVal(String(Math.round(eff.nativeValue)));
  };

  const commitEdit = (item: BudgetBaselineItem) => {
    const parsed = Number(draftVal);
    const nativeCurrency = item.amountJpy !== null ? 'JPY' : 'PHP';
    if (Number.isFinite(parsed) && parsed >= 0) {
      onSaveOverride(item.id, nativeCurrency, Math.round(parsed));
    }
    setEditingId(null);
  };

  return (
    <section
      aria-label="Projected versus Actual Trip Budget Breakdown"
      className="surface-card p-5 sm:p-6 space-y-5 min-w-0"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
            Projected vs. Actual Budget
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Pre-loaded with official Setsunan Winter 2027 estimates. Tap any planned amount to personalize.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={includeUsj}
            onClick={() => onToggleUsj(!includeUsj)}
            className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer"
            style={
              includeUsj
                ? {
                    backgroundColor: 'var(--accent-emerald-soft)',
                    borderColor: 'var(--accent-emerald-border)',
                    color: 'var(--accent-emerald)',
                  }
                : {
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            <Ticket className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span>USJ Sun Jan 24 (+¥9,800)</span>
            <span
              className="w-8 h-5 rounded-full p-0.5 transition-colors flex items-center"
              style={{
                backgroundColor: includeUsj
                  ? 'var(--btn-emerald-bg)'
                  : 'var(--border-strong)',
                justifyContent: includeUsj ? 'flex-end' : 'flex-start',
              }}
              aria-hidden="true"
            >
              <span className="w-4 h-4 rounded-full bg-white block" />
            </span>
          </button>

          {hasOverrides && (
            <button
              type="button"
              onClick={onResetOverrides}
              className="btn-secondary !text-xs !px-3"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Reset Plan</span>
            </button>
          )}
        </div>
      </div>

      {/* Stacked Category Visual Bar */}
      <div className="space-y-3">
        <div
          className="h-3.5 w-full rounded-full overflow-hidden flex bg-[var(--bg-subtle)]"
          role="img"
          aria-label={`Projected budget breakdown totaling ${formatPhp(totalPlannedPhp)} across 6 categories`}
        >
          {categorySummary.map((cat) => {
            const pct = totalPlannedPhp > 0 ? (cat.plannedPhp / totalPlannedPhp) * 100 : 0;
            if (pct <= 0) return null;
            return (
              <div
                key={cat.category}
                style={{
                  width: `${pct}%`,
                  backgroundColor: cat.color,
                }}
                title={`${cat.category}: ${formatPhp(cat.plannedPhp)} (${pct.toFixed(1)}%)`}
                className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-200 border-r border-[var(--bg-surface)] last:border-r-0"
              />
            );
          })}
        </div>

        {/* Category Legend Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {categorySummary.map((cat) => {
            const pct = totalPlannedPhp > 0 ? (cat.plannedPhp / totalPlannedPhp) * 100 : 0;
            const spentRatio = cat.plannedPhp > 0 ? Math.min(100, (cat.actualPhp / cat.plannedPhp) * 100) : 0;
            const isOver = cat.actualPhp > cat.plannedPhp && cat.plannedPhp > 0;
            return (
              <div
                key={cat.category}
                className="surface-subtle p-3 flex flex-col gap-1.5 min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {cat.category}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono-data text-[var(--text-muted)] tabular-nums shrink-0">
                    {pct.toFixed(0)}%
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                  <span className="font-mono-data font-semibold text-[var(--text-primary)]">
                    {formatPhp(cat.plannedPhp)}
                  </span>
                  <span
                    className="font-mono-data text-[11px]"
                    style={{
                      color: isOver
                        ? 'var(--accent-vermilion)'
                        : cat.actualPhp > 0
                          ? 'var(--accent-emerald)'
                          : 'var(--text-muted)',
                    }}
                  >
                    {cat.actualPhp > 0 ? `Spent ${formatPhp(cat.actualPhp)}` : '₱0 logged'}
                  </span>
                </div>

                <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${spentRatio}%`,
                      backgroundColor: isOver ? 'var(--accent-vermilion)' : cat.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Editable Baseline Line Items */}
      <div className="border-t border-[var(--border-subtle)] pt-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            Planned Line Items ({activeItems.length} active)
          </h3>
          <span className="text-xs font-mono-data text-[var(--text-muted)] tabular-nums">
            Total: {formatPhp(totalPlannedPhp)} · {formatJpy(totalPlannedPhp / fxRate)}
          </span>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {BUDGET_BASELINE_ITEMS.map((item) => {
            const disabledOptional = Boolean(item.isOptionalUsj && !includeUsj);
            const eff = getEffectiveItemAmounts(item, fxRate, overrides);
            const isEditing = editingId === item.id;
            const isEdited = Boolean(overrides[item.id]);

            return (
              <div
                key={item.id}
                className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  disabledOptional ? 'opacity-55' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: CATEGORY_COLOR_MAP[item.category] }}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </span>
                    {isEdited && (
                      <span
                        className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: 'var(--accent-emerald-soft)',
                          color: 'var(--accent-emerald)',
                        }}
                      >
                        Edited
                      </span>
                    )}
                    {disabledOptional && (
                      <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                        Excluded
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 pl-4">
                    {item.notes}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 pl-4 sm:pl-0 shrink-0">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitEdit(item);
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <span className="text-xs font-mono-data text-[var(--text-muted)]">
                        {eff.nativeCurrency === 'JPY' ? '¥' : '₱'}
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        aria-label={`Planned ${item.title} in ${eff.nativeCurrency}`}
                        value={draftVal}
                        onChange={(e) => setDraftVal(e.target.value)}
                        onBlur={() => commitEdit(item)}
                        autoFocus
                        className="input-field !w-28 !min-h-[44px] !py-1 !px-2.5 text-sm font-mono-data tabular-nums"
                      />
                      <button
                        type="submit"
                        aria-label={`Save planned amount for ${item.title}`}
                        className="btn-emerald !min-w-[44px] !px-2.5"
                      >
                        <Check className="w-4 h-4" strokeWidth={2.2} />
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      disabled={disabledOptional}
                      onClick={() => startEdit(item)}
                      className="min-h-[44px] px-3 rounded-[10px] border border-transparent hover:border-[var(--border-default)] hover:bg-[var(--bg-subtle)] transition-colors flex items-center gap-2.5 text-right cursor-pointer disabled:cursor-not-allowed"
                      aria-label={`Edit planned budget for ${item.title}, currently ${
                        eff.nativeCurrency === 'JPY'
                          ? formatJpy(eff.jpy)
                          : formatPhp(eff.php)
                      }`}
                    >
                      <div className="flex flex-col items-end tabular-nums">
                        <span className="text-sm font-mono-data font-semibold text-[var(--text-primary)]">
                          {eff.nativeCurrency === 'JPY'
                            ? formatJpy(eff.jpy)
                            : formatPhp(eff.php)}
                        </span>
                        <span className="text-[11px] font-mono-data text-[var(--text-muted)]">
                          ≈{' '}
                          {eff.nativeCurrency === 'JPY'
                            ? formatPhp(eff.php)
                            : formatJpy(eff.jpy)}
                        </span>
                      </div>
                      {!disabledOptional && (
                        <Pencil
                          className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
                          strokeWidth={2}
                        />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
