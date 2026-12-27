import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  Cloud,
  CreditCard,
  Landmark,
  Plus,
  Trash2,
  TrendingDown,
  Wallet,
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
  CurrencyConverterCard,
  formatJpy,
  formatPhp,
} from './budget/CurrencyConverterCard';
import {
  BUDGET_CATEGORIES,
  BudgetBreakdownSection,
  CATEGORY_COLOR_MAP,
  getEffectiveItemAmounts,
  type BaselineOverride,
  type BudgetCategory,
} from './budget/BudgetBreakdownSection';

const OVERRIDES_KEY = 'kansai27_budget_overrides';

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

function readOverrides(): Record<string, BaselineOverride> {
  try {
    const raw = window.localStorage.getItem(OVERRIDES_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, BaselineOverride>;
  } catch {
    return {};
  }
}

export function BudgetView() {
  const {
    expenses,
    fxRate,
    setFxRate,
    includeUsj,
    setIncludeUsj,
    addExpense,
    deleteExpense,
    user,
    syncStatus,
    openAuthModal,
  } = useTripStore();

  const prefersReduced = useReducedMotion();

  const [overrides, setOverrides] = useState<Record<string, BaselineOverride>>(readOverrides);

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

  // Category filter for expense list
  const [filterCategory, setFilterCategory] = useState<'All' | BudgetCategory>('All');

  const loggerFormRef = useRef<HTMLFormElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
    } catch {
      // ignore storage errors
    }
  }, [overrides]);

  // Planned totals
  const plannedTotals = useMemo(() => {
    const active = BUDGET_BASELINE_ITEMS.filter((item) => !item.isOptionalUsj || includeUsj);
    let php = 0;
    let onGroundJpy = 0;
    for (const item of active) {
      const eff = getEffectiveItemAmounts(item, fxRate, overrides);
      php += eff.php;
      if (
        item.category === 'Transit' ||
        item.category === 'Food & Meals' ||
        item.category === 'Sightseeing & Shopping'
      ) {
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

  // Actual totals + burn rate
  const actualTotals = useMemo(() => {
    let totalJpy = 0;
    let totalPhp = 0;
    const uniqueDays = new Set<string>();

    for (const exp of expenses) {
      totalJpy += exp.amountJpy;
      totalPhp += exp.amountJpy * exp.fxRate;
      if (exp.spentDate) uniqueDays.add(exp.spentDate);
    }

    const activeDays = uniqueDays.size;
    const dailyBurnJpy = activeDays > 0 ? totalJpy / activeDays : 0;
    const dailyBurnPhp = activeDays > 0 ? totalPhp / activeDays : 0;

    return {
      totalJpy,
      totalPhp,
      activeDays,
      dailyBurnJpy,
      dailyBurnPhp,
    };
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    if (filterCategory === 'All') return expenses;
    return expenses.filter((exp) => exp.category === filterCategory);
  }, [expenses, filterCategory]);

  const spentPct =
    plannedTotals.php > 0
      ? Math.min(100, (actualTotals.totalPhp / plannedTotals.php) * 100)
      : 0;
  const remainingPhp = plannedTotals.php - actualTotals.totalPhp;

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
    setOverrides((prev) => ({
      ...prev,
      [id]: nativeCurrency === 'JPY' ? { amountJpy: value } : { amountPhp: value },
    }));
  };

  const handlePrefillExpense = (amountJpy: number) => {
    setInputCurrency('JPY');
    setAmountStr(String(amountJpy));
    setFormError(null);
    loggerFormRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
    setTimeout(() => {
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
    <div className="space-y-6 pb-8">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Budget & Expense Tracker
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Convert Yen prices instantly, track your 13-day Kansai spending, and compare against official program costs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!user) openAuthModal();
          }}
          className="min-h-[44px] px-3.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] transition-colors flex items-center gap-2 cursor-pointer"
        >
          <Cloud
            className="w-4 h-4 shrink-0"
            strokeWidth={2}
            style={{
              color:
                syncStatus === 'synced'
                  ? 'var(--accent-emerald)'
                  : syncStatus === 'error'
                    ? 'var(--accent-vermilion)'
                    : 'var(--text-muted)',
            }}
          />
          <span>
            {user
              ? syncStatus === 'syncing'
                ? 'Syncing expenses…'
                : 'Cloud synced'
              : 'Saved locally · Sign in to sync'}
          </span>
        </button>
      </div>

      {/* Hero Bento: Asymmetrical 7 / 5 split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <div className="flex-1">
            <CurrencyConverterCard
              fxRate={fxRate}
              onChangeFxRate={setFxRate}
              onPrefillExpense={handlePrefillExpense}
            />
          </div>
        </div>

        {/* Live Spend & Daily Burn Summary Card */}
        <section
          aria-label="Trip Budget Summary and Daily Burn Rate"
          className="lg:col-span-5 surface-card p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
                  Trip Spend Summary
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  {includeUsj ? 'Includes optional USJ Sunday' : 'Core program + Kansai pocket estimate'}
                </p>
              </div>
              <Wallet className="w-5 h-5 text-[var(--accent-emerald)] shrink-0" strokeWidth={2} />
            </div>

            {/* Primary totals */}
            <div className="surface-subtle p-4 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Projected Total
                </span>
                <span className="text-xs font-mono-data text-[var(--text-muted)] tabular-nums">
                  {formatJpy(plannedTotals.jpy)}
                </span>
              </div>
              <div className="text-3xl font-bold font-mono-data tabular-nums text-[var(--text-primary)]">
                {formatPhp(plannedTotals.php)}
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    Logged:{' '}
                    <strong className="font-mono-data text-[var(--text-primary)]">
                      {formatPhp(actualTotals.totalPhp)}
                    </strong>{' '}
                    <span className="font-mono-data text-[var(--text-muted)]">
                      ({formatJpy(actualTotals.totalJpy)})
                    </span>
                  </span>
                  <span className="font-mono-data font-semibold text-[var(--accent-emerald)]">
                    {spentPct.toFixed(0)}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${spentPct}%`,
                      backgroundColor:
                        remainingPhp < 0
                          ? 'var(--accent-vermilion)'
                          : 'var(--accent-emerald)',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* 2 Compact Metrics: Daily Burn + Remaining */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="surface-subtle p-3.5 min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                  <TrendingDown className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  <span className="truncate">Daily Burn Rate</span>
                </div>
                <p className="text-base sm:text-lg font-bold font-mono-data tabular-nums text-[var(--text-primary)] mt-1">
                  {actualTotals.activeDays > 0
                    ? formatJpy(actualTotals.dailyBurnJpy)
                    : '¥0'}
                </p>
                <p className="text-[11px] font-mono-data text-[var(--text-muted)] tabular-nums mt-0.5">
                  {actualTotals.activeDays > 0
                    ? `${formatPhp(actualTotals.dailyBurnPhp)}/day (${actualTotals.activeDays}d)`
                    : `Target ~${formatJpy(plannedTotals.onGroundJpy / 13)}/day`}
                </p>
              </div>

              <div className="surface-subtle p-3.5 min-w-0">
                <span className="text-xs font-medium text-[var(--text-muted)] block truncate">
                  {remainingPhp >= 0 ? 'Budget Remaining' : 'Over Planned'}
                </span>
                <p
                  className="text-base sm:text-lg font-bold font-mono-data tabular-nums mt-1"
                  style={{
                    color:
                      remainingPhp < 0
                        ? 'var(--accent-vermilion)'
                        : 'var(--accent-emerald)',
                  }}
                >
                  {formatPhp(Math.abs(remainingPhp))}
                </p>
                <p className="text-[11px] font-mono-data text-[var(--text-muted)] tabular-nums mt-0.5">
                  On-ground est: {formatJpy(plannedTotals.onGroundJpy)}
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-3">
            Tip: Mandatory Setsunan campus commute (~¥10,000 for 9–10 days) is separate from the ¥85,000 Flywire fee.
          </p>
        </section>
      </div>

      {/* Live Expense Logger CRUD */}
      <section
        aria-label="Live Expense Logger"
        className="surface-card p-5 sm:p-6 space-y-5 min-w-0"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
              Expense Log
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Record pre-departure fees or Osaka purchases in JPY or PHP.
            </p>
          </div>
          <span className="text-xs font-mono-data font-semibold px-2.5 py-1.5 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] tabular-nums">
            {expenses.length} {expenses.length === 1 ? 'entry' : 'entries'} ·{' '}
            {formatJpy(actualTotals.totalJpy)}
          </span>
        </div>

        {/* Fast Entry Form */}
        <form
          ref={loggerFormRef}
          onSubmit={handleSubmitExpense}
          className="surface-subtle p-4 space-y-3.5"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Item title */}
            <div className="md:col-span-5">
              <label
                htmlFor="expense-title"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
              >
                Item or Merchant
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
                placeholder="e.g., ICOCA top-up, Ichiran Ramen, Visa fee"
                className="input-field !bg-[var(--bg-surface)]"
              />
            </div>

            {/* Amount + Currency Switch */}
            <div className="md:col-span-4">
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="expense-amount"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Amount ({inputCurrency})
                </label>
                {previewJpy > 0 && (
                  <span className="text-[11px] font-mono-data text-[var(--text-muted)] tabular-nums">
                    ≈ {inputCurrency === 'JPY' ? formatPhp(previewPhp) : formatJpy(previewJpy)}
                  </span>
                )}
              </div>
              <div className="flex items-stretch gap-1.5">
                <div className="flex rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5 shrink-0">
                  {(['JPY', 'PHP'] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setInputCurrency(curr)}
                      aria-pressed={inputCurrency === curr}
                      className="min-h-[44px] min-w-[44px] px-3 rounded-[8px] text-xs font-mono-data font-bold transition-colors cursor-pointer"
                      style={
                        inputCurrency === curr
                          ? {
                              backgroundColor: 'var(--accent-emerald-soft)',
                              color: 'var(--accent-emerald)',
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
                  className="input-field !bg-[var(--bg-surface)] font-mono-data tabular-nums"
                />
              </div>
            </div>

            {/* Date */}
            <div className="md:col-span-3">
              <label
                htmlFor="expense-date"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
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
            {/* Category */}
            <div className="md:col-span-4">
              <label
                htmlFor="expense-category"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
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
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment method pills */}
            <div className="md:col-span-8">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Payment Method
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
                      className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-semibold transition-colors cursor-pointer"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--accent-emerald-soft)',
                              borderColor: 'var(--accent-emerald-border)',
                              color: 'var(--accent-emerald)',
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
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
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
              <button
                type="submit"
                className={
                  justLogged
                    ? 'btn-emerald w-full'
                    : 'btn-primary w-full'
                }
              >
                {justLogged ? (
                  <>
                    <Check className="w-4 h-4" strokeWidth={2.4} />
                    <span>Logged</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" strokeWidth={2.2} />
                    <span>Add Expense</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {formError && (
            <p
              role="alert"
              className="text-xs font-semibold"
              style={{ color: 'var(--accent-vermilion)' }}
            >
              {formError}
            </p>
          )}
        </form>

        {/* Category Filter Pills */}
        <div
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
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
                className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-emerald-soft)',
                        borderColor: 'var(--accent-emerald-border)',
                        color: 'var(--accent-emerald)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-default)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <span>{cat}</span>
                <span className="font-mono-data tabular-nums opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Expense Items List */}
        {filteredExpenses.length === 0 ? (
          <div className="surface-subtle p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              {expenses.length === 0
                ? 'No expenses logged yet'
                : `No expenses logged under ${filterCategory}`}
            </p>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
              {expenses.length === 0
                ? 'Add a purchase above or tap a common Osaka item below to start tracking your daily spend.'
                : 'Switch back to All categories or log a new item in this category above.'}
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
                    className="btn-secondary !text-xs !px-3"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>
                      {tpl.title} ({formatJpy(tpl.amountJpy)})
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            <AnimatePresence initial={false}>
              {filteredExpenses.map((exp) => {
                const phpEq = exp.amountJpy * exp.fxRate;
                return (
                  <motion.li
                    key={exp.id}
                    layout={!prefersReduced}
                    initial={prefersReduced ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -12 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: CATEGORY_COLOR_MAP[exp.category] }}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {exp.title}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[var(--text-muted)] mt-1 pl-4">
                        <span>{exp.category}</span>
                        <span>·</span>
                        <span>{exp.paymentMethod}</span>
                        <span>·</span>
                        <span className="font-mono-data tabular-nums">{exp.spentDate}</span>
                      </div>
                      {exp.notes && (
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5 pl-4">
                          {exp.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-mono-data font-bold text-[var(--text-primary)]">
                          {formatJpy(exp.amountJpy)}
                        </div>
                        <div className="text-[11px] font-mono-data text-[var(--text-muted)]">
                          {formatPhp(phpEq)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteExpense(exp.id)}
                        aria-label={`Delete expense ${exp.title}`}
                        className="min-h-[44px] min-w-[44px] rounded-[10px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent-vermilion)] hover:bg-[var(--accent-vermilion-soft)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={2} />
                      </button>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </section>

      {/* Projected vs Actual Breakdown */}
      <BudgetBreakdownSection
        fxRate={fxRate}
        includeUsj={includeUsj}
        onToggleUsj={setIncludeUsj}
        overrides={overrides}
        onSaveOverride={handleSaveOverride}
        onResetOverrides={() => setOverrides({})}
        expenses={expenses}
      />

      {/* Cash, 7-Bank ATM & ICOCA Strategy Card */}
      <section
        aria-label="Cash, 7-Bank ATM, and ICOCA Strategy"
        className="surface-card p-5 sm:p-6 space-y-4 min-w-0"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
              Cash, 7-Bank ATM & ICOCA Strategy
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Practical Osaka payment playbook for PH debit cards, Yen cash, and daily Keihan rail passes.
            </p>
          </div>
          <Landmark className="w-5 h-5 text-[var(--accent-emerald)] shrink-0" strokeWidth={2} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {MONEY_STRATEGY_TIPS.map((tip) => (
            <div key={tip.title} className="surface-subtle p-4 space-y-1">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">{tip.title}</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {tip.detail}
              </p>
            </div>
          ))}
        </div>

        <div
          className="rounded-[10px] border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--accent-emerald-soft)',
            borderColor: 'var(--accent-emerald-border)',
          }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <CreditCard
              className="w-4 h-4 mt-0.5 shrink-0"
              strokeWidth={2}
              style={{ color: 'var(--accent-emerald)' }}
            />
            <div className="min-w-0">
              <h3
                className="text-xs font-bold"
                style={{ color: 'var(--accent-emerald)' }}
              >
                ICOCA / Welcome Suica Load Plan (~¥22,800 Total)
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                Start with <span className="font-mono-data font-semibold text-[var(--text-primary)]">¥3,000–¥5,000</span> at KIX. Top up via Apple Wallet (iPhone) or cash at Keihan Noe / Lawson machines (Android) for 9–10 campus days (<span className="font-mono-data">~¥10,000</span>) + Kansai free time (<span className="font-mono-data">~¥10,000</span>).
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
