import { useState } from 'react';
import { Check, ChevronDown, Pencil, RotateCcw, Ticket } from 'lucide-react';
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

export const BUDGET_CATEGORY_LABELS: Record<BudgetCategory, string> = {
  'Program & Docs': 'Program & Visa',
  'Flights & Insurance': 'Flights & Insurance',
  Transit: 'Trains & Buses',
  'Food & Meals': 'Food & Drinks',
  Connectivity: 'SIM / Data',
  'Sightseeing & Shopping': 'Tours & Shopping',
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
  const [expanded, setExpanded] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftVal, setDraftVal] = useState<string>('');

  const hasOverrides = Object.keys(overrides).length > 0;
  const activeItems = BUDGET_BASELINE_ITEMS.filter((item) => !item.isOptionalUsj || includeUsj);

  const categorySummary = BUDGET_CATEGORIES.map((category) => {
    const plannedPhp = activeItems
      .filter((item) => item.category === category)
      .reduce((sum, item) => sum + getEffectiveItemAmounts(item, fxRate, overrides).php, 0);

    const actualPhp = expenses
      .filter((exp) => exp.category === category)
      .reduce((sum, exp) => sum + exp.amountJpy * exp.fxRate, 0);

    return {
      category,
      plannedPhp,
      actualPhp,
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
      aria-label="Expected Trip Costs"
      className="surface-card p-6 space-y-5 min-w-0"
    >
      {/* Calm Header with Progressive Disclosure Toggle + USJ Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight">
            Expected Trip Costs
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
            {activeItems.length} items included · Estimated{' '}
            <span className="font-mono-data text-[var(--text-secondary)]">
              {formatPhp(totalPlannedPhp)}
            </span>{' '}
            ({formatJpy(totalPlannedPhp / fxRate)})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={includeUsj}
            onClick={() => onToggleUsj(!includeUsj)}
            className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer"
            style={
              includeUsj
                ? {
                    backgroundColor: 'var(--bg-active)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }
                : {
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            <Ticket className="w-4 h-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.9} />
            <span>USJ (Sun, Jan 24)</span>
            <span className="font-mono-data text-[var(--text-muted)]">+¥9,800</span>
            <span
              className="w-8 h-5 rounded-full p-0.5 transition-colors flex items-center"
              style={{
                backgroundColor: includeUsj
                  ? 'var(--ink-solid-bg)'
                  : 'var(--border-strong)',
                justifyContent: includeUsj ? 'flex-end' : 'flex-start',
              }}
              aria-hidden="true"
            >
              <span
                className="w-4 h-4 rounded-full block"
                style={{
                  backgroundColor: includeUsj ? 'var(--ink-solid-fg)' : '#ffffff',
                }}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="btn-secondary !text-xs !px-3.5"
          >
            <span>{expanded ? 'Hide estimates' : 'Edit estimates'}</span>
            <ChevronDown
              className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-150 ${
                expanded ? 'rotate-180' : ''
              }`}
              strokeWidth={2}
            />
          </button>
        </div>
      </div>

      {/* Quiet Category Summary Rows */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 border-t border-[var(--border-subtle)] pt-4">
        {categorySummary.map((cat) => {
          const pct = totalPlannedPhp > 0 ? (cat.plannedPhp / totalPlannedPhp) * 100 : 0;
          const spentRatio =
            cat.plannedPhp > 0 ? Math.min(100, (cat.actualPhp / cat.plannedPhp) * 100) : 0;
          const isOver = cat.actualPhp > cat.plannedPhp && cat.plannedPhp > 0;

          return (
            <div key={cat.category} className="space-y-1.5 min-w-0">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-primary)] truncate">
                  {BUDGET_CATEGORY_LABELS[cat.category]}
                </span>
                <span className="font-mono-data text-[var(--text-muted)] tabular-nums shrink-0">
                  {pct.toFixed(0)}%
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${spentRatio > 0 ? Math.max(4, spentRatio) : 0}%`,
                    backgroundColor: isOver
                      ? 'var(--accent-urgent)'
                      : 'var(--ink-solid-bg)',
                  }}
                />
              </div>

              <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                <span className="font-mono-data text-[var(--text-secondary)]">
                  {formatPhp(cat.plannedPhp)}
                </span>
                <span
                  className="font-mono-data text-[11px]"
                  style={{
                    color: isOver ? 'var(--accent-urgent)' : 'var(--text-muted)',
                  }}
                >
                  {cat.actualPhp > 0 ? `Spent ${formatPhp(cat.actualPhp)}` : '₱0 spent'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Expandable Editable Line Items Table */}
      {expanded && (
        <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
              Tap any estimated amount to adjust it for your budget
            </h3>
            {hasOverrides && (
              <button
                type="button"
                onClick={onResetOverrides}
                className="btn-ghost !text-xs !px-2.5"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Reset estimates</span>
              </button>
            )}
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
                  className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    disabledOptional ? 'opacity-50' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-sm font-medium text-[var(--text-primary)]">
                        {item.title}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">
                        · {BUDGET_CATEGORY_LABELS[item.category]}
                        {isEdited ? ' · Edited' : ''}
                        {disabledOptional ? ' · Not included' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {item.notes}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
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
                          className="btn-primary !min-w-[44px] !px-2.5"
                        >
                          <Check className="w-4 h-4" strokeWidth={2.2} />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        disabled={disabledOptional}
                        onClick={() => startEdit(item)}
                        className="min-h-[44px] px-3 rounded-[8px] hover:bg-[var(--bg-subtle)] transition-colors flex items-center gap-2.5 text-right cursor-pointer disabled:cursor-not-allowed"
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
                            strokeWidth={1.9}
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
      )}
    </section>
  );
}
