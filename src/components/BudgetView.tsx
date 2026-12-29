import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  Cloud,
  Download,
  Landmark,
  MessageSquare,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  BUDGET_BASELINE_ITEMS,
  MONEY_STRATEGY_TIPS,
} from '../data/tripData';
import {
  useTripStore,
  type ExpenseItem,
} from '../lib/store';
import {
  readUserJson,
  subscribeVaultHydrated,
  writeUserJson,
} from '../lib/userStorage';
import { BillSplitterCard } from './budget/BillSplitterCard';
import { GroupSettleUpCard } from './budget/GroupSettleUpCard';
import {
  CurrencyConverterCard,
  formatJpy,
  formatPhp,
} from './budget/CurrencyConverterCard';
import {
  BUDGET_CATEGORIES,
  BUDGET_CATEGORY_LABELS,
  BudgetBreakdownSection,
  getEffectiveItemAmounts,
  type BaselineOverride,
  type BudgetCategory,
} from './budget/BudgetBreakdownSection';
import { TaxFreeBasketCard } from './budget/TaxFreeBasketCard';

const CAMPUS_ROUNDTRIP_JPY = 1060;

type BudgetSummaryMode = 'all' | 'pocket';

function isOnGroundCategory(cat: BudgetCategory): boolean {
  return (
    cat === 'Transit' ||
    cat === 'Food & Meals' ||
    cat === 'Sightseeing & Shopping'
  );
}

function sanitizeOverrides(raw: unknown): Record<string, BaselineOverride> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as Record<string, BaselineOverride>;
}

function sanitizeIcocaBalance(raw: unknown): string {
  if (typeof raw === 'string') return raw.replace(/[^0-9]/g, '');
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return String(Math.round(raw));
  }
  return '';
}

const PAYMENT_METHODS: ExpenseItem['paymentMethod'][] = [
  'Cash',
  'ICOCA',
  'Card',
  'GCash / GoTyme',
];

const QUICK_EXPENSE_TEMPLATES: Array<{
  title: string;
  category: BudgetCategory;
  amountJpy: number;
  paymentMethod: ExpenseItem['paymentMethod'];
}> = [
  {
    title: 'Campus Commute (Keihan + Bus RT)',
    category: 'Transit',
    amountJpy: 1060,
    paymentMethod: 'ICOCA',
  },
  {
    title: 'Hankyu Oasis Evening Bento',
    category: 'Food & Meals',
    amountJpy: 520,
    paymentMethod: 'Cash',
  },
  {
    title: 'Lawson Onigiri & Hot Coffee',
    category: 'Food & Meals',
    amountJpy: 380,
    paymentMethod: 'ICOCA',
  },
];

function csvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadExpensesCsv(expenses: ExpenseItem[]): void {
  const header = [
    'Date',
    'Item',
    'Category',
    'Amount (JPY)',
    'Exchange Rate (PHP/JPY)',
    'Amount (PHP)',
    'Paid With',
    'Notes',
  ];

  const rows = expenses.map((exp) => [
    exp.spentDate,
    exp.title,
    BUDGET_CATEGORY_LABELS[exp.category] ?? exp.category,
    exp.amountJpy.toFixed(2),
    exp.fxRate.toFixed(4),
    (exp.amountJpy * exp.fxRate).toFixed(2),
    exp.paymentMethod,
    exp.notes,
  ]);

  const csvBody = [header, ...rows]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n');

  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Osaka-2027-Expenses.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BudgetView() {
  const {
    user,
    expenses,
    fxRate,
    setFxRate,
    liveFxRate,
    liveFxUpdatedAt,
    liveFxLoading,
    refreshLiveFx,
    includeUsj,
    setIncludeUsj,
    addExpense,
    deleteExpense,
    addPackingItem,
    syncStatus,
    openAssistant,
  } = useTripStore();

  const userId = user?.id ?? null;
  const prefersReduced = useReducedMotion();

  const [overrides, setOverrides] = useState<Record<string, BaselineOverride>>(() =>
    sanitizeOverrides(readUserJson(userId, 'budget_overrides', {}))
  );
  const [summaryMode, setSummaryMode] = useState<BudgetSummaryMode>('all');
  const [icocaBalanceStr, setIcocaBalanceStr] = useState<string>(() =>
    sanitizeIcocaBalance(readUserJson(userId, 'icoca_balance', ''))
  );
  const [strategyOpen, setStrategyOpen] = useState(false);

  // Expense form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BudgetCategory>('Food & Meals');
  const [inputCurrency, setInputCurrency] = useState<'JPY' | 'PHP'>('JPY');
  const [amountStr, setAmountStr] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ExpenseItem['paymentMethod']>('Cash');
  const [spentDate, setSpentDate] = useState('2027-01-17');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [justLogged, setJustLogged] = useState(false);

  const [filterCategory, setFilterCategory] = useState<'All' | BudgetCategory>('All');

  const loggerFormRef = useRef<HTMLFormElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  // Re-hydrate user-scoped personal budget settings on user switch or cloud vault sync
  useEffect(() => {
    if (!userId) {
      setOverrides({});
      setIcocaBalanceStr('');
      return;
    }
    setOverrides(sanitizeOverrides(readUserJson(userId, 'budget_overrides', {})));
    setIcocaBalanceStr(sanitizeIcocaBalance(readUserJson(userId, 'icoca_balance', '')));
  }, [userId]);

  useEffect(() => {
    return subscribeVaultHydrated((hydratedUid) => {
      if (!userId) {
        setOverrides({});
        setIcocaBalanceStr('');
        return;
      }
      if (hydratedUid && hydratedUid !== userId) return;
      setOverrides(sanitizeOverrides(readUserJson(userId, 'budget_overrides', {})));
      setIcocaBalanceStr(sanitizeIcocaBalance(readUserJson(userId, 'icoca_balance', '')));
    });
  }, [userId]);

  const plannedTotals = useMemo(() => {
    const active = BUDGET_BASELINE_ITEMS.filter((item) => !item.isOptionalUsj || includeUsj);
    let php = 0;
    let onGroundJpy = 0;
    for (const item of active) {
      const eff = getEffectiveItemAmounts(item, fxRate, overrides);
      php += eff.php;
      if (isOnGroundCategory(item.category)) {
        onGroundJpy += eff.jpy;
      }
    }
    return {
      php,
      jpy: php / fxRate,
      onGroundJpy,
      onGroundPhp: onGroundJpy * fxRate,
    };
  }, [fxRate, includeUsj, overrides]);

  const actualTotals = useMemo(() => {
    let totalJpy = 0;
    let totalPhp = 0;
    let pocketJpy = 0;
    let pocketPhp = 0;
    let cashJpy = 0;
    let icocaJpy = 0;
    let cardGcashJpy = 0;
    const uniqueDays = new Set<string>();
    const pocketDays = new Set<string>();
    const byCategory = new Map<BudgetCategory, number>();
    const pocketByCategory = new Map<BudgetCategory, number>();

    for (const exp of expenses) {
      totalJpy += exp.amountJpy;
      const expPhp = exp.amountJpy * exp.fxRate;
      totalPhp += expPhp;
      byCategory.set(exp.category, (byCategory.get(exp.category) ?? 0) + expPhp);
      if (exp.spentDate) uniqueDays.add(exp.spentDate);

      if (isOnGroundCategory(exp.category)) {
        pocketJpy += exp.amountJpy;
        pocketPhp += expPhp;
        pocketByCategory.set(
          exp.category,
          (pocketByCategory.get(exp.category) ?? 0) + expPhp
        );
        if (exp.spentDate) pocketDays.add(exp.spentDate);

        if (exp.paymentMethod === 'Cash') {
          cashJpy += exp.amountJpy;
        } else if (exp.paymentMethod === 'ICOCA') {
          icocaJpy += exp.amountJpy;
        } else {
          cardGcashJpy += exp.amountJpy;
        }
      }
    }

    const mapShares = (source: Map<BudgetCategory, number>, denomPhp: number) =>
      Array.from(source.entries())
        .filter(([, php]) => php > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([cat, php]) => ({
          category: cat,
          label: BUDGET_CATEGORY_LABELS[cat],
          php,
          pct: denomPhp > 0 ? Math.round((php / denomPhp) * 100) : 0,
        }));

    const activeDays = uniqueDays.size;
    const activePocketDays = pocketDays.size;
    return {
      totalJpy,
      totalPhp,
      activeDays,
      dailyBurnJpy: activeDays > 0 ? totalJpy / activeDays : 0,
      dailyBurnPhp: activeDays > 0 ? totalPhp / activeDays : 0,
      categoryShares: mapShares(byCategory, totalPhp),
      pocketJpy,
      pocketPhp,
      activePocketDays,
      pocketDailyJpy: activePocketDays > 0 ? pocketJpy / activePocketDays : 0,
      pocketDailyPhp: activePocketDays > 0 ? pocketPhp / activePocketDays : 0,
      pocketCategoryShares: mapShares(pocketByCategory, pocketPhp),
      walletSplit: {
        cashJpy,
        icocaJpy,
        cardGcashJpy,
      },
    };
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    if (filterCategory === 'All') return expenses;
    return expenses.filter((exp) => exp.category === filterCategory);
  }, [expenses, filterCategory]);

  const isPocketMode = summaryMode === 'pocket';
  const activePlannedPhp = isPocketMode ? plannedTotals.onGroundPhp : plannedTotals.php;
  const activePlannedJpy = isPocketMode ? plannedTotals.onGroundJpy : plannedTotals.jpy;
  const activeSpentPhp = isPocketMode ? actualTotals.pocketPhp : actualTotals.totalPhp;
  const activeSpentJpy = isPocketMode ? actualTotals.pocketJpy : actualTotals.totalJpy;
  const activeDaysCount = isPocketMode
    ? actualTotals.activePocketDays
    : actualTotals.activeDays;
  const activeDailyJpy = isPocketMode
    ? actualTotals.pocketDailyJpy
    : actualTotals.dailyBurnJpy;
  const activeDailyPhp = isPocketMode
    ? actualTotals.pocketDailyPhp
    : actualTotals.dailyBurnPhp;
  const activeCategoryShares = isPocketMode
    ? actualTotals.pocketCategoryShares
    : actualTotals.categoryShares;

  const spentPct =
    activePlannedJpy > 0
      ? Math.min(100, (activeSpentJpy / activePlannedJpy) * 100)
      : 0;
  const remainingPhp = activePlannedPhp - activeSpentPhp;
  const remainingJpy = activePlannedJpy - activeSpentJpy;

  const trimmedIcoca = icocaBalanceStr.trim();
  const parsedIcocaBalance =
    trimmedIcoca !== '' ? Number(trimmedIcoca.replace(/,/g, '')) : null;
  const hasIcocaBalance =
    parsedIcocaBalance !== null && Number.isFinite(parsedIcocaBalance) && parsedIcocaBalance >= 0;
  const isIcocaLow = hasIcocaBalance && parsedIcocaBalance < CAMPUS_ROUNDTRIP_JPY;

  const parsedInputAmount = Number(amountStr);
  const previewJpy =
    Number.isFinite(parsedInputAmount) && parsedInputAmount > 0
      ? inputCurrency === 'JPY'
        ? parsedInputAmount
        : Math.round(parsedInputAmount / fxRate)
      : 0;
  const previewPhp =
    Number.isFinite(parsedInputAmount) && parsedInputAmount > 0
      ? inputCurrency === 'PHP'
        ? parsedInputAmount
        : Math.round(parsedInputAmount * fxRate)
      : 0;

  const handleSaveOverride = (id: string, nativeCurrency: 'JPY' | 'PHP', value: number) => {
    const next: Record<string, BaselineOverride> = {
      ...overrides,
      [id]: nativeCurrency === 'JPY' ? { amountJpy: value } : { amountPhp: value },
    };
    setOverrides(next);
    writeUserJson(userId, 'budget_overrides', next);
  };

  const handleResetOverrides = () => {
    setOverrides({});
    writeUserJson(userId, 'budget_overrides', {});
  };

  const handleChangeIcocaBalance = (rawValue: string) => {
    const cleaned = rawValue.replace(/[^0-9]/g, '');
    setIcocaBalanceStr(cleaned);
    writeUserJson(userId, 'icoca_balance', cleaned);
  };

  const handlePrefillExpense = (amountJpy: number) => {
    setInputCurrency('JPY');
    setAmountStr(String(amountJpy));
    setFormError(null);
    loggerFormRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'center',
    });
    window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 180);
  };

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Enter an expense description (e.g., Ramen, ICOCA top-up).');
      return;
    }
    if (!Number.isFinite(parsedInputAmount) || parsedInputAmount <= 0) {
      setFormError('Enter an amount greater than 0.');
      return;
    }

    const finalJpy =
      inputCurrency === 'JPY'
        ? Number(parsedInputAmount.toFixed(2))
        : Number((parsedInputAmount / fxRate).toFixed(2));

    addExpense({
      title: cleanTitle,
      category,
      amountJpy: finalJpy,
      fxRate,
      spentDate,
      paymentMethod,
      notes: notes.trim(),
    });

    setTitle('');
    setAmountStr('');
    setNotes('');
    setFormError(null);
    setJustLogged(true);
    window.setTimeout(() => setJustLogged(false), 1400);
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
            Budget & Spending
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Convert Yen prices, track what you spend, and compare against expected trip costs.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Cloud className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
          <span>{syncStatus === 'syncing' ? 'Syncing…' : 'Synced'}</span>
        </span>
      </div>

      {/* Hero Bento: Converter (7) + Calm Budget Summary (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7">
          <CurrencyConverterCard
            fxRate={fxRate}
            onChangeFxRate={setFxRate}
            onPrefillExpense={handlePrefillExpense}
            liveFxRate={liveFxRate}
            liveFxUpdatedAt={liveFxUpdatedAt}
            liveFxLoading={liveFxLoading}
            onRefreshLiveFx={refreshLiveFx}
          />
        </div>

        <section
          aria-label="Budget Summary"
          className="lg:col-span-5 surface-card p-6 sm:p-7 flex flex-col justify-between gap-6 min-w-0"
        >
          <div className="space-y-5">
            <div className="space-y-3">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
                  Budget Summary
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  {isPocketMode
                    ? includeUsj
                      ? 'On-the-ground Japan costs + optional USJ'
                      : 'On-the-ground Japan costs only (excludes PH fees & flights)'
                    : includeUsj
                      ? 'Includes optional USJ Sunday'
                      : 'Program fees and 13-day trip estimate'}
                </p>
              </div>

              {/* Clean Monochrome Mode Switcher: All Trip Costs | Japan Pocket Money */}
              <div
                className="grid grid-cols-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1"
                role="group"
                aria-label="Budget summary view"
              >
                {(
                  [
                    { key: 'all', label: 'All Trip Costs' },
                    { key: 'pocket', label: 'Japan Pocket Money' },
                  ] as const
                ).map((opt) => {
                  const active = summaryMode === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setSummaryMode(opt.key)}
                      aria-pressed={active}
                      className="min-h-[44px] px-2.5 rounded-[8px] text-xs font-medium transition-colors cursor-pointer text-center"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-primary)',
                            }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {isPocketMode ? 'Japan Pocket Money' : 'Estimated Total'}
                </span>
                <span className="text-xs font-mono-data text-[var(--text-muted)] tabular-nums">
                  {isPocketMode
                    ? `≈ ${formatPhp(plannedTotals.onGroundPhp)}`
                    : formatJpy(plannedTotals.jpy)}
                </span>
              </div>

              <div className="text-3xl font-semibold font-mono-data tabular-nums text-[var(--text-primary)]">
                {isPocketMode
                  ? formatJpy(plannedTotals.onGroundJpy)
                  : formatPhp(plannedTotals.php)}
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    {isPocketMode ? 'Spent in Japan ' : 'Spent so far '}
                    <strong className="font-mono-data text-[var(--text-primary)]">
                      {isPocketMode
                        ? formatJpy(activeSpentJpy)
                        : formatPhp(activeSpentPhp)}
                    </strong>{' '}
                    <span className="font-mono-data text-[var(--text-muted)]">
                      (
                      {isPocketMode
                        ? formatPhp(activeSpentPhp)
                        : formatJpy(activeSpentJpy)}
                      )
                    </span>
                  </span>
                  <span className="font-mono-data font-medium text-[var(--text-secondary)]">
                    {spentPct.toFixed(0)}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${spentPct}%`,
                      backgroundColor:
                        remainingJpy < 0
                          ? 'var(--accent-urgent)'
                          : 'var(--ink-solid-bg)',
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-[var(--border-subtle)] pt-4">
              <div className="min-w-0">
                <span className="text-xs text-[var(--text-muted)] block">
                  Daily average
                </span>
                <p className="text-lg font-semibold font-mono-data tabular-nums text-[var(--text-primary)] mt-0.5">
                  {activeDaysCount > 0 ? formatJpy(activeDailyJpy) : '¥0'}
                </p>
                <p className="text-xs font-mono-data text-[var(--text-muted)] tabular-nums mt-0.5">
                  {activeDaysCount > 0
                    ? `${formatPhp(activeDailyPhp)}/day (${activeDaysCount}d)`
                    : `Target ~${formatJpy(plannedTotals.onGroundJpy / 13)}/day`}
                </p>
              </div>

              <div className="min-w-0">
                <span className="text-xs text-[var(--text-muted)] block">
                  {remainingJpy >= 0 ? 'Left in budget' : 'Over estimate'}
                </span>
                <p
                  className="text-lg font-semibold font-mono-data tabular-nums mt-0.5"
                  style={{
                    color:
                      remainingJpy < 0
                        ? 'var(--accent-urgent)'
                        : 'var(--text-primary)',
                  }}
                >
                  {isPocketMode
                    ? formatJpy(Math.abs(remainingJpy))
                    : formatPhp(Math.abs(remainingPhp))}
                </p>
                <p className="text-xs font-mono-data text-[var(--text-muted)] tabular-nums mt-0.5">
                  {isPocketMode
                    ? `≈ ${formatPhp(Math.abs(remainingPhp))}`
                    : `Pocket money est. ${formatJpy(plannedTotals.onGroundJpy)}`}
                </p>
              </div>
            </div>

            {/* Wallet & ICOCA Strip (Japan Pocket Money Mode) */}
            {isPocketMode && (
              <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--text-secondary)]">
                    Japan spend by wallet
                  </span>
                  <span className="font-mono-data tabular-nums text-[var(--text-muted)]">
                    {formatJpy(actualTotals.pocketJpy)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Cash', amountJpy: actualTotals.walletSplit.cashJpy },
                    { label: 'ICOCA', amountJpy: actualTotals.walletSplit.icocaJpy },
                    {
                      label: 'Card / GCash',
                      amountJpy: actualTotals.walletSplit.cardGcashJpy,
                    },
                  ].map((wallet) => (
                    <div
                      key={wallet.label}
                      className="rounded-[10px] bg-[var(--bg-subtle)] px-2.5 py-2 min-w-0"
                    >
                      <span className="block text-[11px] text-[var(--text-muted)] truncate">
                        {wallet.label}
                      </span>
                      <span className="block text-xs font-mono-data font-semibold tabular-nums text-[var(--text-primary)] mt-0.5 truncate">
                        {formatJpy(wallet.amountJpy)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="icoca-balance-input"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Current ICOCA Balance (¥)
                    </label>
                    <span className="text-[11px] font-mono-data tabular-nums text-[var(--text-muted)]">
                      Campus RT: ¥1,060
                    </span>
                  </div>

                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="font-mono-data text-sm text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 select-none"
                    >
                      ¥
                    </span>
                    <input
                      id="icoca-balance-input"
                      type="text"
                      inputMode="numeric"
                      value={icocaBalanceStr}
                      onChange={(e) => handleChangeIcocaBalance(e.target.value)}
                      placeholder="e.g., 3000"
                      className="input-field !pl-7 font-mono-data tabular-nums"
                    />
                  </div>

                  {isIcocaLow && (
                    <p
                      role="status"
                      className="text-xs font-medium flex items-center gap-1.5 pt-0.5"
                      style={{ color: 'var(--accent-urgent)' }}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                      <span>Low for campus roundtrip (¥1,060)</span>
                    </p>
                  )}

                  {hasIcocaBalance && !isIcocaLow && (
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      Covers{' '}
                      <span className="font-mono-data text-[var(--text-secondary)]">
                        {Math.floor(parsedIcocaBalance / CAMPUS_ROUNDTRIP_JPY)}
                      </span>{' '}
                      campus{' '}
                      {Math.floor(parsedIcocaBalance / CAMPUS_ROUNDTRIP_JPY) === 1
                        ? 'roundtrip'
                        : 'roundtrips'}{' '}
                      (¥1,060 each)
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Monochrome Category Spend Breakdown Bar (shown when expenses > 0) */}
            {activeCategoryShares.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-secondary)]">
                    Spending by category
                  </span>
                  <span className="font-mono-data tabular-nums text-[var(--text-muted)]">
                    {isPocketMode
                      ? formatJpy(activeSpentJpy)
                      : formatPhp(activeSpentPhp)}
                  </span>
                </div>

                <div
                  className="h-2 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden flex gap-0.5"
                  role="img"
                  aria-label="Category spending breakdown"
                >
                  {activeCategoryShares.map((seg, idx) => {
                    const shadeOpacity = Math.max(0.24, 1 - idx * 0.18);
                    return (
                      <div
                        key={seg.category}
                        title={`${seg.label}: ${formatPhp(seg.php)} (${seg.pct}%)`}
                        style={{
                          width: `${Math.max(4, seg.pct)}%`,
                          backgroundColor: 'var(--ink-solid-bg)',
                          opacity: shadeOpacity,
                        }}
                        className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-200"
                      />
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums">
                  {activeCategoryShares.map((seg, idx) => {
                    const shadeOpacity = Math.max(0.24, 1 - idx * 0.18);
                    return (
                      <span
                        key={seg.category}
                        className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: 'var(--ink-solid-bg)',
                            opacity: shadeOpacity,
                          }}
                          aria-hidden="true"
                        />
                        <span>{seg.label}</span>
                        <span className="font-mono-data text-[var(--text-muted)]">
                          {seg.pct}%
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3.5 flex flex-col gap-2">
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Daily train and bus fares to school (~¥10,000 for 9–10 days) are paid separately from the ¥85,000 program fee.
            </p>
            <div>
              <button
                type="button"
                onClick={() =>
                  openAssistant(
                    'Review my current Osaka trip spending and remaining budget in Yen and PHP, and suggest practical ways to save on food and transit.'
                  )
                }
                className="btn-ghost !text-xs -ml-3"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
                <span>Ask AI to review budget</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* In-Store Tax-Free ¥5,500 Basket + Return Suitcase Weight Link */}
      <TaxFreeBasketCard
        fxRate={fxRate}
        onLogExpense={addExpense}
        onAddPackingItem={addPackingItem}
      />

      {/* Group Bill Splitter */}
      <BillSplitterCard fxRate={fxRate} onAddShareExpense={addExpense} />

      {/* 12-Student Shared Group Splitwise & GCash Settle-Up */}
      <GroupSettleUpCard />

      {/* Expense List & Add Form */}
      <section
        aria-label="Your Expenses"
        className="surface-card p-6 sm:p-7 space-y-5 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
              Your Expenses
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Add trip fees or Osaka purchases in Yen or Pesos.
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Private · Only you
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono-data text-[var(--text-muted)] tabular-nums mr-1">
              {expenses.length} {expenses.length === 1 ? 'item' : 'items'} ·{' '}
              {formatJpy(actualTotals.totalJpy)}
            </span>
            <button
              type="button"
              onClick={() =>
                openAssistant(
                  'Read this Japanese receipt, list items with Yen and PHP prices, and give me a 1-tap action to log the total to Expenses.',
                  'receipt'
                )
              }
              className="btn-secondary !text-xs !px-3.5"
            >
              <Camera className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.9} />
              <span>Scan Receipt (AI)</span>
            </button>
            <button
              type="button"
              onClick={() => downloadExpensesCsv(expenses)}
              disabled={expenses.length === 0}
              className="btn-secondary !text-xs !px-3.5 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.9} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Entry Form */}
        <form
          ref={loggerFormRef}
          onSubmit={handleSubmitExpense}
          className="surface-subtle p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label
                htmlFor="expense-title"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                What did you buy?
              </label>
              <input
                ref={titleInputRef}
                id="expense-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g., ICOCA top-up, Ramen, Visa fee"
                className="input-field !bg-[var(--bg-surface)]"
              />
            </div>

            <div className="md:col-span-4">
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="expense-amount"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  Amount ({inputCurrency})
                </label>
                {previewJpy > 0 && (
                  <span className="text-xs font-mono-data text-[var(--text-muted)] tabular-nums">
                    ≈ {inputCurrency === 'JPY' ? formatPhp(previewPhp) : formatJpy(previewJpy)}
                  </span>
                )}
              </div>
              <div className="flex items-stretch gap-1.5 min-w-0">
                <div className="flex rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5 shrink-0">
                  {(['JPY', 'PHP'] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setInputCurrency(curr)}
                      aria-pressed={inputCurrency === curr}
                      className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-[8px] text-xs font-mono-data font-semibold transition-colors cursor-pointer"
                      style={
                        inputCurrency === curr
                          ? {
                              backgroundColor: 'var(--bg-active)',
                              color: 'var(--text-primary)',
                            }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      {curr === 'JPY' ? '¥' : '₱'}
                    </button>
                  ))}
                </div>
                <input
                  id="expense-amount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={amountStr}
                  onChange={(e) => {
                    setAmountStr(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder={inputCurrency === 'JPY' ? '1060' : '500'}
                  className="input-field min-w-0 flex-1 !bg-[var(--bg-surface)] font-mono-data tabular-nums"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="expense-date"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                Date
              </label>
              <input
                id="expense-date"
                type="date"
                value={spentDate}
                onChange={(e) => setSpentDate(e.target.value)}
                className="input-field !bg-[var(--bg-surface)] font-mono-data"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label
                htmlFor="expense-category"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                Category
              </label>
              <select
                id="expense-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as BudgetCategory)}
                className="input-field !bg-[var(--bg-surface)] cursor-pointer"
              >
                {BUDGET_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {BUDGET_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-8">
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Paid with
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PAYMENT_METHODS.map((method) => {
                  const active = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      aria-pressed={active}
                      className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-medium transition-colors cursor-pointer"
                      style={
                        active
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
                      {method}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-9">
              <label
                htmlFor="expense-note"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                Note (optional)
              </label>
              <input
                id="expense-note"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Tax-Free with passport, Lawson near Noe Exit 1"
                className="input-field !bg-[var(--bg-surface)]"
              />
            </div>

            <div className="md:col-span-3">
              <button type="submit" className="btn-primary w-full">
                {justLogged ? (
                  <>
                    <Check className="w-4 h-4" strokeWidth={2.2} />
                    <span>Added</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" strokeWidth={2} />
                    <span>Add Expense</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {formError && (
            <p
              role="alert"
              className="text-xs font-medium"
              style={{ color: 'var(--accent-urgent)' }}
            >
              {formError}
            </p>
          )}
        </form>

        {/* Quiet Neutral Category Filter Tabs */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
          role="tablist"
          aria-label="Filter logged expenses by category"
        >
          {(['All', ...BUDGET_CATEGORIES] as const).map((cat) => {
            const count =
              cat === 'All'
                ? expenses.length
                : expenses.filter((e) => e.category === cat).length;
            const active = filterCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterCategory(cat)}
                className="min-h-[44px] px-3.5 rounded-[10px] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--bg-active)',
                        color: 'var(--text-primary)',
                      }
                    : {
                        backgroundColor: 'transparent',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <span>{cat === 'All' ? 'All' : BUDGET_CATEGORY_LABELS[cat]}</span>
                <span className="font-mono-data tabular-nums text-[var(--text-muted)]">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Expense Items List */}
        {filteredExpenses.length === 0 ? (
          <div className="border-t border-[var(--border-subtle)] pt-6 pb-2 text-center space-y-3">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {expenses.length === 0
                ? 'No expenses added yet'
                : `No expenses under ${
                    filterCategory === 'All' ? 'All' : BUDGET_CATEGORY_LABELS[filterCategory]
                  }`}
            </p>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
              {expenses.length === 0
                ? 'Add a purchase above or tap a common Osaka item below.'
                : 'Select All categories or add an expense above.'}
            </p>
            {expenses.length === 0 && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {QUICK_EXPENSE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() =>
                      addExpense({
                        title: tpl.title,
                        category: tpl.category,
                        amountJpy: tpl.amountJpy,
                        fxRate,
                        spentDate,
                        paymentMethod: tpl.paymentMethod,
                      })
                    }
                    className="btn-secondary !text-xs !px-3.5"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={2} />
                    <span>{tpl.title}</span>
                    <span className="font-mono-data text-[var(--text-muted)]">
                      {formatJpy(tpl.amountJpy)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            <AnimatePresence initial={false}>
              {filteredExpenses.map((exp) => {
                const phpEq = exp.amountJpy * exp.fxRate;
                return (
                  <motion.li
                    key={exp.id}
                    layout={!prefersReduced}
                    initial={prefersReduced ? false : { opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {exp.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {BUDGET_CATEGORY_LABELS[exp.category]} · {exp.paymentMethod} ·{' '}
                        <span className="font-mono-data tabular-nums">{exp.spentDate}</span>
                      </p>
                      {exp.notes && (
                        <p className="text-xs text-[var(--text-secondary)] mt-1">
                          {exp.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-mono-data font-semibold text-[var(--text-primary)]">
                          {formatJpy(exp.amountJpy)}
                        </div>
                        <div className="text-xs font-mono-data text-[var(--text-muted)]">
                          {formatPhp(phpEq)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteExpense(exp.id)}
                        aria-label={`Delete expense ${exp.title}`}
                        className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent-urgent)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                      </button>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </section>

      {/* Collapsible Projected Baseline */}
      <BudgetBreakdownSection
        fxRate={fxRate}
        includeUsj={includeUsj}
        onToggleUsj={setIncludeUsj}
        overrides={overrides}
        onSaveOverride={handleSaveOverride}
        onResetOverrides={handleResetOverrides}
        expenses={expenses}
      />

      {/* Collapsible Cash, 7-Bank ATM & ICOCA Guide */}
      <section
        aria-label="Cash, 7-Bank ATM, and ICOCA Strategy"
        className="surface-card p-6 min-w-0"
      >
        <button
          type="button"
          onClick={() => setStrategyOpen((v) => !v)}
          aria-expanded={strategyOpen}
          className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <Landmark
              className="w-4 h-4 mt-1 text-[var(--text-muted)] shrink-0"
              strokeWidth={1.9}
            />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight">
                Cash, 7-Eleven ATMs & ICOCA Tips
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Bring ¥15k–¥20k cash · Use 7-Bank ATMs (GCash/GoTyme/Maya/Wise) · Load ~¥22,800 on ICOCA
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
              strategyOpen ? 'rotate-180' : ''
            }`}
            strokeWidth={2}
          />
        </button>

        {strategyOpen && (
          <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
            {MONEY_STRATEGY_TIPS.map((tip) => (
              <div key={tip.title} className="py-3 first:pt-0">
                <h3 className="text-sm font-medium text-[var(--text-primary)]">{tip.title}</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  {tip.detail}
                </p>
              </div>
            ))}
            <div className="pt-3">
              <h3 className="text-sm font-medium text-[var(--text-primary)]">
                ICOCA / Welcome Suica Load Plan (~¥22,800 Total)
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                Start with <span className="font-mono-data text-[var(--text-primary)]">¥3,000–¥5,000</span> at KIX. Top up via Apple Wallet (iPhone) or cash at Keihan Noe / Lawson machines (Android) for 9–10 campus days (<span className="font-mono-data">~¥10,000</span>) and Kansai free time (<span className="font-mono-data">~¥10,000</span>).
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
