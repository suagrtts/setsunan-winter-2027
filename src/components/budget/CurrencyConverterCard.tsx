import { useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { PROGRAM_INFO } from '../../data/tripData';

interface QuickChip {
  jpy: number;
  label: string;
  hint: string;
}

const QUICK_CHIPS: QuickChip[] = [
  { jpy: 500, label: '¥500', hint: 'Train' },
  { jpy: 1000, label: '¥1,000', hint: 'Meal' },
  { jpy: 2500, label: '¥2,500', hint: 'Daily food' },
  { jpy: 5500, label: '¥5,500', hint: 'Tax-Free' },
  { jpy: 85000, label: '¥85,000', hint: 'Program fee' },
];

const TAX_FREE_THRESHOLD_JPY = 5500;

export function formatJpy(amount: number): string {
  return `¥${Math.round(amount).toLocaleString('en-US')}`;
}

export function formatPhp(amount: number): string {
  return `₱${Math.round(amount).toLocaleString('en-US')}`;
}

interface CurrencyConverterCardProps {
  fxRate: number;
  onChangeFxRate: (rate: number) => void;
  onPrefillExpense: (amountJpy: number) => void;
  liveFxRate?: number | null;
  liveFxUpdatedAt?: string | null;
  liveFxLoading?: boolean;
  onRefreshLiveFx?: (applyImmediately?: boolean) => Promise<void>;
}

function formatFxUpdatedTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function CurrencyConverterCard({
  fxRate,
  onChangeFxRate,
  onPrefillExpense,
  liveFxRate = null,
  liveFxUpdatedAt = null,
  liveFxLoading = false,
  onRefreshLiveFx,
}: CurrencyConverterCardProps) {
  const [jpyStr, setJpyStr] = useState<string>('5500');
  const [phpStr, setPhpStr] = useState<string>(() => String(Math.round(5500 * fxRate)));
  const [activeField, setActiveField] = useState<'jpy' | 'php'>('jpy');
  const [rateDraft, setRateDraft] = useState<string>(fxRate.toFixed(2));
  const [rateEditing, setRateEditing] = useState(false);

  const numericJpy =
    activeField === 'jpy'
      ? Math.max(0, Number(jpyStr.replace(/,/g, '')) || 0)
      : Math.max(0, (Number(phpStr.replace(/,/g, '')) || 0) / fxRate);

  const numericPhp =
    activeField === 'php'
      ? Math.max(0, Number(phpStr.replace(/,/g, '')) || 0)
      : numericJpy * fxRate;

  const displayJpy =
    activeField === 'jpy'
      ? jpyStr
      : numericJpy > 0
        ? String(Math.round(numericJpy))
        : '';

  const displayPhp =
    activeField === 'php'
      ? phpStr
      : numericPhp > 0
        ? String(Math.round(numericPhp))
        : '';

  const handleJpyChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    setActiveField('jpy');
    setJpyStr(cleaned);
    const val = Number(cleaned);
    if (cleaned === '' || !Number.isFinite(val)) {
      setPhpStr('');
    } else {
      setPhpStr(String(Math.round(val * fxRate)));
    }
  };

  const handlePhpChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    setActiveField('php');
    setPhpStr(cleaned);
    const val = Number(cleaned);
    if (cleaned === '' || !Number.isFinite(val)) {
      setJpyStr('');
    } else {
      setJpyStr(String(Math.round(val / fxRate)));
    }
  };

  const handleChipClick = (jpyAmount: number) => {
    setActiveField('jpy');
    setJpyStr(String(jpyAmount));
    setPhpStr(String(Math.round(jpyAmount * fxRate)));
  };

  const commitRate = (nextRaw: string) => {
    const parsed = Number(nextRaw);
    if (Number.isFinite(parsed) && parsed >= 0.1 && parsed <= 2) {
      onChangeFxRate(parsed);
      setRateDraft(parsed.toFixed(2));
    } else {
      setRateDraft(fxRate.toFixed(2));
    }
    setRateEditing(false);
  };

  const isTaxFreeEligible = numericJpy >= TAX_FREE_THRESHOLD_JPY;
  const taxFreeNetJpy = Math.round(numericJpy / 1.1);
  const taxFreeSavingsJpy = Math.max(0, Math.round(numericJpy - taxFreeNetJpy));
  const taxFreeSavingsPhp = taxFreeSavingsJpy * fxRate;
  const remainingForTaxFree = Math.max(0, Math.ceil(TAX_FREE_THRESHOLD_JPY - numericJpy));
  const updatedTimeLabel = formatFxUpdatedTime(liveFxUpdatedAt);
  const liveDiffersFromCurrent =
    liveFxRate !== null && Math.abs(liveFxRate - fxRate) >= 0.002;

  return (
    <section
      aria-label="Instant JPY to PHP Converter"
      className="surface-card p-6 sm:p-7 flex flex-col justify-between gap-6 min-w-0 h-full"
    >
      {/* Header + Editable Exchange Rate */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
            Yen to Peso Converter
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Quickly convert Osaka prices and check 10% Tax-Free savings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 max-w-full">
          {rateEditing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitRate(rateDraft);
              }}
              className="flex items-center gap-1.5"
            >
              <label htmlFor="fx-rate-input" className="sr-only">
                PHP per 1 JPY exchange rate
              </label>
              <span className="text-xs font-mono-data text-[var(--text-muted)]">¥1 = ₱</span>
              <input
                id="fx-rate-input"
                type="number"
                step="0.01"
                min="0.1"
                max="2"
                value={rateDraft}
                onChange={(e) => setRateDraft(e.target.value)}
                onBlur={() => commitRate(rateDraft)}
                autoFocus
                className="input-field !w-20 !min-h-[44px] !py-1 !px-2.5 text-sm font-mono-data tabular-nums"
              />
              <button
                type="submit"
                aria-label="Save exchange rate"
                className="btn-primary !min-w-[44px] !px-2.5"
              >
                <Check className="w-4 h-4" strokeWidth={2.2} />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setRateDraft(fxRate.toFixed(2));
                setRateEditing(true);
              }}
              className="btn-ghost !text-xs !px-3"
              aria-label={`Edit exchange rate, currently 1 JPY equals ${fxRate.toFixed(2)} PHP`}
            >
              <span className="text-[var(--text-muted)]">Exchange rate</span>
              <span className="font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                ¥1 = ₱{fxRate.toFixed(2)}
              </span>
            </button>
          )}

          {Math.abs(fxRate - PROGRAM_INFO.defaultFxRate) > 0.001 && !rateEditing && (
            <button
              type="button"
              onClick={() => onChangeFxRate(PROGRAM_INFO.defaultFxRate)}
              aria-label="Reset exchange rate to default 0.39"
              title="Reset to default ₱0.39"
              className="min-h-[44px] min-w-[44px] rounded-[8px] hover:bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={2} />
            </button>
          )}

          {onRefreshLiveFx && !rateEditing && (
            <button
              type="button"
              onClick={() => {
                void onRefreshLiveFx(true);
              }}
              disabled={liveFxLoading}
              className="btn-secondary !text-xs !px-3 disabled:opacity-60"
              aria-label="Refresh live JPY to PHP exchange rate"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[var(--text-muted)] ${
                  liveFxLoading ? 'animate-spin' : ''
                }`}
                strokeWidth={2}
              />
              <span>{liveFxLoading ? 'Updating…' : 'Refresh live rate'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Live rate info strip (quiet plain text) */}
      {(liveFxRate !== null || updatedTimeLabel) && (
        <div className="flex flex-wrap items-center justify-between gap-2 -mt-3 text-xs text-[var(--text-muted)]">
          <span className="tabular-nums">
            {liveFxRate !== null ? (
              <>
                Live market rate:{' '}
                <span className="font-mono-data text-[var(--text-secondary)]">
                  ¥1 = ₱{liveFxRate.toFixed(4)}
                </span>
                {updatedTimeLabel ? ` · Updated ${updatedTimeLabel}` : ''}
              </>
            ) : (
              'Using saved exchange rate'
            )}
          </span>

          {liveDiffersFromCurrent && liveFxRate !== null && (
            <button
              type="button"
              onClick={() => onChangeFxRate(liveFxRate)}
              className="min-h-[44px] px-2 -my-2 text-xs font-medium text-[var(--text-primary)] underline underline-offset-2 cursor-pointer"
            >
              Use live rate
            </button>
          )}
        </div>
      )}

      {/* Bidirectional Input Pair */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="surface-subtle px-4 py-3 focus-within:border-[var(--border-strong)] transition-colors min-w-0">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <label
              htmlFor="converter-jpy"
              className="text-xs font-medium text-[var(--text-secondary)]"
            >
              Japanese Yen
            </label>
            <span className="font-jp text-xs text-[var(--text-muted)]">日本円</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className="font-mono-data text-xl sm:text-2xl font-medium text-[var(--text-muted)] select-none"
              aria-hidden="true"
            >
              ¥
            </span>
            <input
              id="converter-jpy"
              type="text"
              inputMode="decimal"
              value={displayJpy}
              onChange={(e) => handleJpyChange(e.target.value)}
              placeholder="0"
              className="w-full min-w-0 min-h-[44px] bg-transparent border-0 p-0 text-2xl sm:text-3xl font-semibold font-mono-data tabular-nums text-[var(--text-primary)] focus:outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>

        <div className="flex justify-center">
          <ArrowLeftRight
            className="w-4 h-4 text-[var(--text-muted)] sm:rotate-0 rotate-90"
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </div>

        <div className="surface-subtle px-4 py-3 focus-within:border-[var(--border-strong)] transition-colors min-w-0">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <label
              htmlFor="converter-php"
              className="text-xs font-medium text-[var(--text-secondary)]"
            >
              Philippine Peso
            </label>
            <span className="text-xs text-[var(--text-muted)]">PHP</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className="font-mono-data text-xl sm:text-2xl font-medium text-[var(--text-muted)] select-none"
              aria-hidden="true"
            >
              ₱
            </span>
            <input
              id="converter-php"
              type="text"
              inputMode="decimal"
              value={displayPhp}
              onChange={(e) => handlePhpChange(e.target.value)}
              placeholder="0"
              className="w-full min-w-0 min-h-[44px] bg-transparent border-0 p-0 text-2xl sm:text-3xl font-semibold font-mono-data tabular-nums text-[var(--text-primary)] focus:outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>
      </div>

      {/* 5 Calm Monochrome Quick Chips */}
      <div className="flex flex-wrap gap-2">
        {QUICK_CHIPS.map((chip) => {
          const isSelected = Math.round(numericJpy) === chip.jpy;
          return (
            <button
              key={chip.jpy}
              type="button"
              onClick={() => handleChipClick(chip.jpy)}
              aria-pressed={isSelected}
              className="min-h-[44px] px-3.5 py-1.5 rounded-[10px] border text-left transition-colors cursor-pointer flex items-baseline gap-2"
              style={
                isSelected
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
              <span className="text-xs font-mono-data font-semibold tabular-nums text-[var(--text-primary)]">
                {chip.label}
              </span>
              <span className="text-xs text-[var(--text-muted)]">{chip.hint}</span>
            </button>
          );
        })}
      </div>

      {/* Calm Neutral Tax-Free Strip + Quick Log Action */}
      <div className="surface-subtle px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          {isTaxFreeEligible ? (
            <Check
              className="w-4 h-4 mt-0.5 shrink-0"
              strokeWidth={2.2}
              style={{ color: 'var(--accent-done)' }}
            />
          ) : (
            <Receipt
              className="w-4 h-4 mt-0.5 shrink-0 text-[var(--text-muted)]"
              strokeWidth={1.9}
            />
          )}
          <div className="min-w-0 text-xs leading-relaxed">
            {isTaxFreeEligible ? (
              <>
                <span className="font-semibold text-[var(--text-primary)]">
                  Tax-Free eligible
                </span>
                <span className="text-[var(--text-muted)]"> · </span>
                <span className="font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                  Save {formatJpy(taxFreeSavingsJpy)} ({formatPhp(taxFreeSavingsPhp)})
                </span>
                <p className="text-[var(--text-secondary)] mt-0.5 tabular-nums">
                  Final price{' '}
                  <span className="font-mono-data text-[var(--text-primary)]">
                    {formatJpy(taxFreeNetJpy)} ({formatPhp(taxFreeNetJpy * fxRate)})
                  </span>{' '}
                  — show your physical passport at checkout.
                </p>
              </>
            ) : (
              <>
                <span className="font-medium text-[var(--text-primary)]">
                  Tax-Free starts at{' '}
                  <span className="font-mono-data tabular-nums">¥5,500</span>
                </span>
                <p className="text-[var(--text-secondary)] mt-0.5 tabular-nums">
                  Spend{' '}
                  <span className="font-mono-data text-[var(--text-primary)]">
                    {formatJpy(remainingForTaxFree)}
                  </span>{' '}
                  more in one store to get 10% off at Don Quijote, Uniqlo, or Yodobashi.
                </p>
              </>
            )}
          </div>
        </div>

        {numericJpy > 0 && (
          <button
            type="button"
            onClick={() => onPrefillExpense(Math.round(numericJpy))}
            className="btn-secondary shrink-0 !text-xs !px-3.5"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Add {formatJpy(numericJpy)}</span>
          </button>
        )}
      </div>
    </section>
  );
}
