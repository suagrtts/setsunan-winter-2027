import { useState } from 'react';
import { Check, ChevronDown, Copy, Minus, Plus, Users } from 'lucide-react';
import { useTripStore, type NewExpenseInput } from '../../lib/store';
import { formatJpy, formatPhp } from './CurrencyConverterCard';

const BILL_PRESETS_JPY = [3000, 6000, 10000, 15000];

interface BillSplitterCardProps {
  fxRate: number;
  onAddShareExpense: (input: NewExpenseInput) => void;
}

export function BillSplitterCard({
  fxRate,
  onAddShareExpense,
}: BillSplitterCardProps) {
  const { profile, addGroupSplit } = useTripStore();

  const [expanded, setExpanded] = useState(true);
  const [label, setLabel] = useState('Dotonbori Ramen');
  const [totalStr, setTotalStr] = useState('8000');
  const [people, setPeople] = useState(4);
  const [copied, setCopied] = useState(false);
  const [addedShare, setAddedShare] = useState(false);
  const [savedToSplitwise, setSavedToSplitwise] = useState(false);

  const totalJpy = Math.max(0, Number(totalStr.replace(/,/g, '')) || 0);
  const perPersonJpy = people > 0 ? Math.round(totalJpy / people) : 0;
  const perPersonPhp = Math.round(perPersonJpy * fxRate);

  const shareName = label.trim() || 'Group Meal';
  const summaryText = `${shareName} · ${formatJpy(totalJpy)} ÷ ${people} = ${formatJpy(perPersonJpy)} (${formatPhp(perPersonPhp)}) per person`;

  const handleCopySummary = async () => {
    if (totalJpy <= 0) return;
    try {
      await navigator.clipboard.writeText(summaryText);
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = summaryText;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        // ignore clipboard denial
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleAddMyShare = () => {
    if (perPersonJpy <= 0) return;
    onAddShareExpense({
      title: `${shareName} (1/${people} split)`,
      category: 'Food & Meals',
      amountJpy: perPersonJpy,
      fxRate,
      spentDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'Cash',
      notes: `Split ${formatJpy(totalJpy)} among ${people} people`,
    });
    setAddedShare(true);
    window.setTimeout(() => setAddedShare(false), 1600);
  };

  const handleSaveToGroupSplitwise = () => {
    if (totalJpy <= 0) return;
    const myName = profile.displayName.trim() || 'Me';
    const participants = [
      myName,
      ...Array.from({ length: Math.max(0, people - 1) }, (_, idx) => `Friend ${idx + 2}`),
    ];
    addGroupSplit({
      title: shareName,
      paidByName: myName,
      amountJpy: Math.round(totalJpy),
      participants,
      spentDate: new Date().toISOString().slice(0, 10),
      notes: `Quick split among ${people} people`,
    });
    setSavedToSplitwise(true);
    window.setTimeout(() => setSavedToSplitwise(false), 1800);
  };

  return (
    <section
      id="group-bill-splitter"
      aria-label="Split a Group Bill"
      className="surface-card p-6 sm:p-7 min-w-0"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-start gap-3 min-w-0">
          <Users
            className="w-4 h-4 mt-1 text-[var(--text-muted)] shrink-0"
            strokeWidth={1.9}
          />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight">
              Split a Group Bill
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Divide Osaka meals for 2–12 classmates · No tipping in Japan
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
            expanded ? 'rotate-180' : ''
          }`}
          strokeWidth={2}
        />
      </button>

      {expanded && (
        <div className="mt-5 pt-5 border-t border-[var(--border-subtle)] space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            {/* Meal Label */}
            <div className="md:col-span-5">
              <label
                htmlFor="split-bill-label"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                Place or Meal
              </label>
              <input
                id="split-bill-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Dotonbori Ramen, Izakaya Dinner"
                className="input-field"
              />
            </div>

            {/* Total in JPY */}
            <div className="md:col-span-4">
              <label
                htmlFor="split-bill-total"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                Total Bill (JPY)
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="font-mono-data text-sm text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 select-none"
                >
                  ¥
                </span>
                <input
                  id="split-bill-total"
                  type="text"
                  inputMode="decimal"
                  value={totalStr}
                  onChange={(e) => setTotalStr(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="8000"
                  className="input-field !pl-7 font-mono-data tabular-nums"
                />
              </div>
            </div>

            {/* People Stepper */}
            <div className="md:col-span-3">
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                People (2–12)
              </span>
              <div className="flex items-center justify-between rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5">
                <button
                  type="button"
                  onClick={() => setPeople((p) => Math.max(2, p - 1))}
                  disabled={people <= 2}
                  aria-label="Decrease number of people"
                  className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <Minus className="w-4 h-4" strokeWidth={2} />
                </button>
                <span className="text-sm font-mono-data font-semibold tabular-nums text-[var(--text-primary)] px-2">
                  {people}
                </span>
                <button
                  type="button"
                  onClick={() => setPeople((p) => Math.min(12, p + 1))}
                  disabled={people >= 12}
                  aria-label="Increase number of people"
                  className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <Plus className="w-4 h-4" strokeWidth={2} />
                </button>
              </div>
            </div>
          </div>

          {/* Quick Meal Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[var(--text-muted)] mr-1">Quick total:</span>
            {BILL_PRESETS_JPY.map((amt) => {
              const selected = Math.round(totalJpy) === amt;
              return (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTotalStr(String(amt))}
                  aria-pressed={selected}
                  className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-mono-data font-medium tabular-nums transition-colors cursor-pointer"
                  style={
                    selected
                      ? {
                          backgroundColor: 'var(--bg-active)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'transparent',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  {formatJpy(amt)}
                </button>
              );
            })}
            <span className="text-xs text-[var(--text-muted)] ml-auto">
              No tipping in Japan · Tax is already included
            </span>
          </div>

          {/* Result & 1-Tap Actions */}
          <div className="surface-subtle p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="text-xs text-[var(--text-muted)] block">
                Each person pays ({people} people)
              </span>
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 mt-1 tabular-nums">
                <span className="text-2xl sm:text-3xl font-semibold font-mono-data text-[var(--text-primary)]">
                  {formatJpy(perPersonJpy)}
                </span>
                <span className="text-sm font-mono-data text-[var(--text-secondary)]">
                  ({formatPhp(perPersonPhp)})
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1 truncate">
                {summaryText}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full sm:shrink-0">
              <button
                type="button"
                onClick={handleCopySummary}
                disabled={totalJpy <= 0}
                className="btn-secondary !text-xs !px-3.5 disabled:opacity-50"
              >
                {copied ? (
                  <>
                    <Check
                      className="w-3.5 h-3.5"
                      strokeWidth={2.3}
                      style={{ color: 'var(--accent-done)' }}
                    />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.9} />
                    <span>Copy for LINE / Chat</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSaveToGroupSplitwise}
                disabled={totalJpy <= 0}
                className="btn-secondary !text-xs !px-3.5 disabled:opacity-50"
              >
                {savedToSplitwise ? (
                  <>
                    <Check
                      className="w-3.5 h-3.5"
                      strokeWidth={2.3}
                      style={{ color: 'var(--accent-done)' }}
                    />
                    <span>Saved to Splitwise</span>
                  </>
                ) : (
                  <>
                    <Users
                      className="w-3.5 h-3.5 text-[var(--text-muted)]"
                      strokeWidth={1.9}
                    />
                    <span>Save to Group Splitwise</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleAddMyShare}
                disabled={perPersonJpy <= 0}
                className="btn-primary !text-xs !px-4 disabled:opacity-50"
              >
                {addedShare ? (
                  <>
                    <Check className="w-4 h-4" strokeWidth={2.2} />
                    <span>Added {formatJpy(perPersonJpy)}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" strokeWidth={2} />
                    <span>Add my share to Expenses</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
