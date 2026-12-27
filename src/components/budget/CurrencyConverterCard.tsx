import { useState } from 'react';
import { ArrowLeftRight, Check, Plus, Receipt, RotateCcw } from 'lucide-react';
import { PROGRAM_INFO } from '../../data/tripData';

interface QuickChip {
  jpy: number;
  label: string;
  sub: string;
  taxFree?: boolean;
}

const QUICK_CHIPS: QuickChip[] = [
  { jpy: 100, label: '¥100', sub: '100-yen shop' },
  { jpy: 500, label: '¥500', sub: 'One-way rail' },
  { jpy: 1000, label: '¥1,000', sub: 'Ramen / lunch' },
  { jpy: 2500, label: '¥2,500', sub: 'Daily meals' },
  { jpy: 5500, label: '¥5,500', sub: 'Tax-Free!', taxFree: true },
  { jpy: 10000, label: '¥10,000', sub: 'Campus transit' },
  { jpy: 85000, label: '¥85,000', sub: 'Program fee' },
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
}

export function CurrencyConverterCard({
  fxRate,
  onChangeFxRate,
  onPrefillExpense,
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

  return (
    <section
      aria-label="Instant JPY to PHP Converter"
      className="surface-card p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0"
    >
      {/* Top row: Title + Editable Exchange Rate */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-tight">
            JPY ⇄ PHP Converter
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Instant two-way Osaka price check with Japan 10% Tax-Free math.
          </p>
        </div>

        {/* Editable FX rate pill */}
        <div className="flex items-center gap-1.5 shrink-0">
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
                className="btn-emerald !min-w-[44px] !px-2.5"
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
              className="min-h-[44px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] transition-colors flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
              aria-label={`Edit exchange rate, currently 1 JPY equals ${fxRate.toFixed(2)} PHP`}
            >
              <span>Rate</span>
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
              className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {/* Bidirectional Input Pair */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2.5">
        <div className="surface-subtle p-3.5 focus-within:border-[var(--accent-emerald)] transition-colors min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="converter-jpy"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              Japanese Yen (JPY)
            </label>
            <span className="font-jp text-xs text-[var(--text-muted)]">日本円</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              className="font-mono-data text-xl sm:text-2xl font-semibold text-[var(--text-muted)] select-none"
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
              className="w-full min-w-0 min-h-[44px] bg-transparent border-0 p-0 text-2xl sm:text-3xl font-bold font-mono-data tabular-nums text-[var(--text-primary)] focus:outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>

        <div className="flex justify-center">
          <div
            className="w-9 h-9 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-muted)]"
            aria-hidden="true"
          >
            <ArrowLeftRight className="w-4 h-4 sm:rotate-0 rotate-90" strokeWidth={2} />
          </div>
        </div>

        <div className="surface-subtle p-3.5 focus-within:border-[var(--accent-emerald)] transition-colors min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="converter-php"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              Philippine Peso (PHP)
            </label>
            <span className="text-xs text-[var(--text-muted)]">Est.</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              className="font-mono-data text-xl sm:text-2xl font-semibold text-[var(--text-muted)] select-none"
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
              className="w-full min-w-0 min-h-[44px] bg-transparent border-0 p-0 text-2xl sm:text-3xl font-bold font-mono-data tabular-nums text-[var(--text-primary)] focus:outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>
      </div>

      {/* Quick Tap Chips */}
      <div>
        <p className="text-xs font-medium text-[var(--text-muted)] mb-2">Quick amounts</p>
        <div className="flex flex-wrap gap-2">
          {QUICK_CHIPS.map((chip) => {
            const isSelected = Math.round(numericJpy) === chip.jpy;
            return (
              <button
                key={chip.jpy}
                type="button"
                onClick={() => handleChipClick(chip.jpy)}
                aria-pressed={isSelected}
                className="min-h-[44px] px-3 py-1.5 rounded-[10px] border text-left transition-colors cursor-pointer flex flex-col justify-center"
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--accent-emerald-soft)',
                        borderColor: 'var(--accent-emerald-border)',
                        color: 'var(--accent-emerald)',
                      }
                    : chip.taxFree
                      ? {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--accent-emerald-border)',
                          color: 'var(--text-primary)',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-primary)',
                        }
                }
              >
                <span className="text-xs font-mono-data font-bold tabular-nums leading-tight">
                  {chip.label}
                </span>
                <span
                  className="text-[11px] leading-tight mt-0.5"
                  style={{
                    color: isSelected
                      ? 'var(--accent-emerald)'
                      : chip.taxFree
                        ? 'var(--accent-emerald)'
                        : 'var(--text-muted)',
                  }}
                >
                  {chip.sub}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tax-Free 10% Savings Preview + Quick Log CTA */}
      <div
        className="rounded-[10px] border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={
          isTaxFreeEligible
            ? {
                backgroundColor: 'var(--accent-emerald-soft)',
                borderColor: 'var(--accent-emerald-border)',
              }
            : {
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }
        }
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <Receipt
            className="w-4 h-4 mt-0.5 shrink-0"
            strokeWidth={2}
            style={{
              color: isTaxFreeEligible ? 'var(--accent-emerald)' : 'var(--text-muted)',
            }}
          />
          <div className="min-w-0">
            {isTaxFreeEligible ? (
              <>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span
                    className="text-xs font-bold"
                    style={{ color: 'var(--accent-emerald)' }}
                  >
                    10% Tax-Free Eligible
                  </span>
                  <span className="text-xs font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                    Pay {formatJpy(taxFreeNetJpy)} ({formatPhp(taxFreeNetJpy * fxRate)})
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                  Saves{' '}
                  <strong className="font-mono-data text-[var(--text-primary)]">
                    {formatJpy(taxFreeSavingsJpy)} ({formatPhp(taxFreeSavingsPhp)})
                  </strong>{' '}
                  in Japan consumption tax — show physical passport at checkout.
                </p>
              </>
            ) : (
              <>
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Tax-Free starts at ¥5,500 ({formatPhp(TAX_FREE_THRESHOLD_JPY * fxRate)})
                </span>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                  Add{' '}
                  <span className="font-mono-data font-semibold text-[var(--text-primary)]">
                    {formatJpy(remainingForTaxFree)}
                  </span>{' '}
                  more in one store to unlock 10% Tax-Free at Don Quijote, Uniqlo, or Yodobashi.
                </p>
              </>
            )}
          </div>
        </div>

        {numericJpy > 0 && (
          <button
            type="button"
            onClick={() => onPrefillExpense(Math.round(numericJpy))}
            className="btn-secondary shrink-0 !text-xs !px-3"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
            <span>Log {formatJpy(numericJpy)}</span>
          </button>
        )}
      </div>
    </section>
  );
}
