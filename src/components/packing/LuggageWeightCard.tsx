import { motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, Backpack, CheckCircle2, Luggage, Shirt } from 'lucide-react';
import type { PackingItem } from '../../lib/store';

const CHECK_IN_LIMIT_G = 20000;
const CARRY_ON_LIMIT_G = 7000;

function formatKg(grams: number): string {
  return `${(grams / 1000).toFixed(2)} kg`;
}

function getLimitStatus(grams: number, limitG: number): {
  pct: number;
  tone: 'emerald' | 'amber' | 'vermilion';
  message: string;
} {
  const pct = limitG > 0 ? (grams / limitG) * 100 : 0;
  if (grams > limitG) {
    return {
      pct: 100,
      tone: 'vermilion',
      message: `Over limit by ${formatKg(grams - limitG)} — move items or wear bulky layers`,
    };
  }
  if (pct >= 80) {
    return {
      pct,
      tone: 'amber',
      message: `${formatKg(limitG - grams)} left — approaching airline ceiling (leave room for pasalubong)`,
    };
  }
  return {
    pct,
    tone: 'emerald',
    message: `${formatKg(limitG - grams)} headroom remaining`,
  };
}

interface LuggageWeightCardProps {
  items: PackingItem[];
  weightMode: 'packed' | 'all';
  onChangeWeightMode: (mode: 'packed' | 'all') => void;
}

export function LuggageWeightCard({
  items,
  weightMode,
  onChangeWeightMode,
}: LuggageWeightCardProps) {
  const prefersReduced = useReducedMotion();

  const totalCount = items.length;
  const packedCount = items.filter((i) => i.isPacked).length;
  const essentialItems = items.filter((i) => i.isEssential);
  const essentialPacked = essentialItems.filter((i) => i.isPacked).length;
  const packedPct = totalCount > 0 ? Math.round((packedCount / totalCount) * 100) : 0;

  const activeItems = weightMode === 'packed' ? items.filter((i) => i.isPacked) : items;

  const checkInG = activeItems
    .filter((i) => i.bag === 'check-in')
    .reduce((sum, i) => sum + i.weightG, 0);
  const carryOnG = activeItems
    .filter((i) => i.bag === 'carry-on')
    .reduce((sum, i) => sum + i.weightG, 0);
  const wornG = activeItems
    .filter((i) => i.bag === 'worn')
    .reduce((sum, i) => sum + i.weightG, 0);

  const plannedCheckInG = items
    .filter((i) => i.bag === 'check-in')
    .reduce((sum, i) => sum + i.weightG, 0);
  const plannedCarryOnG = items
    .filter((i) => i.bag === 'carry-on')
    .reduce((sum, i) => sum + i.weightG, 0);

  const checkInStatus = getLimitStatus(checkInG, CHECK_IN_LIMIT_G);
  const carryOnStatus = getLimitStatus(carryOnG, CARRY_ON_LIMIT_G);

  // SVG ring geometry
  const radius = 50;
  const strokeWidth = 9;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - packedPct / 100);

  const toneColor = (tone: 'emerald' | 'amber' | 'vermilion') => {
    if (tone === 'vermilion') return 'var(--accent-vermilion)';
    if (tone === 'amber') return 'var(--accent-amber)';
    return 'var(--accent-emerald)';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Left Card: Animated SVG Progress Ring */}
      <section
        aria-label="Packing Completion Progress"
        className="lg:col-span-5 surface-card p-5 sm:p-6 flex flex-col justify-between gap-4 min-w-0"
      >
        <div className="flex items-center gap-5">
          <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
            <svg
              viewBox="0 0 120 120"
              className="w-full h-full -rotate-90"
              role="img"
              aria-label={`Packing completion: ${packedPct} percent, ${packedCount} of ${totalCount} items packed`}
            >
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="var(--bg-subtle)"
                strokeWidth={strokeWidth}
              />
              <motion.circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={packedPct === 100 ? 'var(--accent-emerald)' : 'var(--btn-emerald-bg)'}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={false}
                animate={{ strokeDashoffset: dashOffset }}
                transition={
                  prefersReduced
                    ? { duration: 0.01 }
                    : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }
                }
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="text-2xl font-bold font-mono-data tabular-nums text-[var(--text-primary)] leading-none">
                {packedPct}%
              </span>
              <span className="text-[11px] font-medium text-[var(--text-muted)] mt-1">
                Packed
              </span>
            </div>
          </div>

          <div className="min-w-0 space-y-2">
            <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
              Winter Packing Progress
            </h2>
            <p className="text-sm font-mono-data tabular-nums text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">{packedCount}</strong> / {totalCount}{' '}
              items checked
            </p>
            <div className="flex items-center gap-1.5 text-xs tabular-nums">
              <CheckCircle2
                className="w-4 h-4 shrink-0"
                strokeWidth={2}
                style={{
                  color:
                    essentialPacked === essentialItems.length && essentialItems.length > 0
                      ? 'var(--accent-emerald)'
                      : 'var(--accent-amber)',
                }}
              />
              <span className="text-[var(--text-secondary)]">
                Essentials:{' '}
                <strong className="font-mono-data text-[var(--text-primary)]">
                  {essentialPacked}/{essentialItems.length}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="surface-subtle p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shirt className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" strokeWidth={2} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Worn on Flight (Coat + Shoes)
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Kept off your baggage allowance
              </p>
            </div>
          </div>
          <span className="text-sm font-mono-data font-bold tabular-nums text-[var(--accent-emerald)] shrink-0">
            {formatKg(wornG)}
          </span>
        </div>
      </section>

      {/* Right Card: Live Luggage Weight Estimator */}
      <section
        aria-label="Live Luggage Weight Estimator"
        aria-live="polite"
        className="lg:col-span-7 surface-card p-5 sm:p-6 flex flex-col justify-between gap-4 min-w-0"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
              Live Luggage Weight Estimator
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Tracks airline limits as you check off items (20.0 kg Check-In · 7.0 kg Carry-On).
            </p>
          </div>

          <div
            className="flex rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1 shrink-0"
            role="group"
            aria-label="Weight calculation basis"
          >
            {(
              [
                { key: 'packed', label: 'Packed' },
                { key: 'all', label: 'Full List' },
              ] as const
            ).map((opt) => {
              const active = weightMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onChangeWeightMode(opt.key)}
                  aria-pressed={active}
                  className="min-h-[44px] px-3.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer"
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

        <div className="space-y-4">
          {/* Check-In 20.0 kg Bar */}
          <div className="surface-subtle p-4 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <Luggage className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={2} />
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  Check-In Suitcase
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 font-mono-data tabular-nums">
                <span
                  className="text-lg font-bold"
                  style={{ color: toneColor(checkInStatus.tone) }}
                >
                  {formatKg(checkInG)}
                </span>
                <span className="text-xs text-[var(--text-muted)]">/ 20.00 kg</span>
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden">
              <motion.div
                className="h-full rounded-full"
                initial={false}
                animate={{ width: `${Math.min(100, checkInStatus.pct)}%` }}
                transition={
                  prefersReduced
                    ? { duration: 0.01 }
                    : { duration: 0.25, ease: [0.22, 1, 0.36, 1] }
                }
                style={{ backgroundColor: toneColor(checkInStatus.tone) }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className="flex items-center gap-1.5 font-medium"
                style={{
                  color:
                    checkInStatus.tone === 'emerald'
                      ? 'var(--text-secondary)'
                      : toneColor(checkInStatus.tone),
                }}
              >
                {checkInStatus.tone !== 'emerald' && (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                )}
                <span>{checkInStatus.message}</span>
              </span>
              {weightMode === 'packed' && (
                <span className="text-[11px] font-mono-data text-[var(--text-muted)] tabular-nums">
                  Full list: {formatKg(plannedCheckInG)}
                </span>
              )}
            </div>
          </div>

          {/* Carry-On 7.0 kg Bar */}
          <div className="surface-subtle p-4 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <Backpack className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={2} />
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  Carry-On Backpack
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 font-mono-data tabular-nums">
                <span
                  className="text-lg font-bold"
                  style={{ color: toneColor(carryOnStatus.tone) }}
                >
                  {formatKg(carryOnG)}
                </span>
                <span className="text-xs text-[var(--text-muted)]">/ 7.00 kg</span>
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden">
              <motion.div
                className="h-full rounded-full"
                initial={false}
                animate={{ width: `${Math.min(100, carryOnStatus.pct)}%` }}
                transition={
                  prefersReduced
                    ? { duration: 0.01 }
                    : { duration: 0.25, ease: [0.22, 1, 0.36, 1] }
                }
                style={{ backgroundColor: toneColor(carryOnStatus.tone) }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className="flex items-center gap-1.5 font-medium"
                style={{
                  color:
                    carryOnStatus.tone === 'emerald'
                      ? 'var(--text-secondary)'
                      : toneColor(carryOnStatus.tone),
                }}
              >
                {carryOnStatus.tone !== 'emerald' && (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                )}
                <span>{carryOnStatus.message}</span>
              </span>
              {weightMode === 'packed' && (
                <span className="text-[11px] font-mono-data text-[var(--text-muted)] tabular-nums">
                  Full list: {formatKg(plannedCarryOnG)}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
