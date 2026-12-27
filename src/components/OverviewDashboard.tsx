import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Luggage,
  PlaneLanding,
  PlaneTakeoff,
  Snowflake,
  TrainFront,
  Wallet,
  X,
} from 'lucide-react';
import {
  KEY_LOCATIONS,
  PROGRAM_INFO,
  type AppTab,
  type ToolkitSubTab,
} from '../data/tripData';
import { useTripStore } from '../lib/store';

interface OverviewDashboardProps {
  onNavigateTab: (tab: AppTab, subTab?: ToolkitSubTab) => void;
}

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  phase: 'upcoming' | 'active' | 'completed';
  activeDay: number;
}

function getCountdownParts(nowMs: number): CountdownParts {
  const start = new Date(PROGRAM_INFO.departureIsoJst).getTime();
  const end = new Date(PROGRAM_INFO.endIsoJst).getTime();

  if (nowMs < start) {
    const diffSec = Math.max(0, Math.floor((start - nowMs) / 1000));
    const days = Math.floor(diffSec / 86400);
    const hours = Math.floor((diffSec % 86400) / 3600);
    const minutes = Math.floor((diffSec % 3600) / 60);
    const seconds = diffSec % 60;
    return { days, hours, minutes, seconds, phase: 'upcoming', activeDay: 0 };
  }
  if (nowMs <= end) {
    const activeDay = Math.min(13, Math.floor((nowMs - start) / 86_400_000) + 1);
    return { days: 0, hours: 0, minutes: 0, seconds: 0, phase: 'active', activeDay };
  }
  return { days: 0, hours: 0, minutes: 0, seconds: 0, phase: 'completed', activeDay: 13 };
}

function shiftHHMM(timeStr: string, deltaMinutes: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return '--:--';
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours > 23 || mins > 59) return '--:--';
  const total = ((hours * 60 + mins + deltaMinutes) % 1440 + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function OverviewDashboard({ onNavigateTab }: OverviewDashboardProps) {
  const {
    checklist,
    toggleChecklistItem,
    packingItems,
    expenses,
    fxRate,
    pollVotes,
    profile,
    updateProfile,
  } = useTripStore();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [checklistFilter, setChecklistFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [flywireOpen, setFlywireOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [flywireStepsDone, setFlywireStepsDone] = useState<number[]>([]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!flywireOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFlywireOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flywireOpen]);

  const countdown = useMemo(() => getCountdownParts(nowMs), [nowMs]);

  const checklistStats = useMemo(() => {
    const done = checklist.filter((i) => i.isDone).length;
    const total = checklist.length;
    const nextUrgent = checklist.find((i) => !i.isDone) ?? null;
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0, nextUrgent };
  }, [checklist]);

  const filteredChecklist = useMemo(() => {
    if (checklistFilter === 'todo') return checklist.filter((i) => !i.isDone);
    if (checklistFilter === 'done') return checklist.filter((i) => i.isDone);
    return checklist;
  }, [checklist, checklistFilter]);

  const packingStats = useMemo(() => {
    const packed = packingItems.filter((i) => i.isPacked).length;
    const total = packingItems.length;
    const checkInKg =
      packingItems
        .filter((i) => i.bag === 'check-in')
        .reduce((sum, i) => sum + i.weightG, 0) / 1000;
    return { packed, total, checkInKg };
  }, [packingItems]);

  const expenseStats = useMemo(() => {
    const totalJpy = expenses.reduce((sum, e) => sum + e.amountJpy, 0);
    const totalPhp = Math.round(totalJpy * fxRate);
    return { totalJpy, totalPhp, count: expenses.length };
  }, [expenses, fxRate]);

  // Auto-computed arrival & departure logistics from user flight inputs
  const flightEta = useMemo(() => {
    const arr = profile.arrivalTime || '15:30';
    const dep = profile.departureTime || '16:45';
    const icPickup = shiftHHMM(arr, 45);
    const dormArrival = shiftHHMM(arr, 120);
    const leaveDormBy = shiftHHMM(dep, -240);
    const kixArrivalTarget = shiftHHMM(dep, -150);
    const arrHour = Number(arr.split(':')[0] ?? 15);
    const lateArrival = Number.isFinite(arrHour) && arrHour >= 21;
    return { icPickup, dormArrival, leaveDormBy, kixArrivalTarget, lateArrival };
  }, [profile.arrivalTime, profile.departureTime]);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard API fallback ignored cleanly
    }
  };

  const toggleFlywireStep = (idx: number) => {
    setFlywireStepsDone((prev) =>
      prev.includes(idx) ? prev.filter((n) => n !== idx) : [...prev, idx]
    );
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Asymmetrical 12-Col Hero Bento (7 cols Flagship + 5 cols Dynamic Next Deadline) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Flagship Departure Command Card (2x visual weight) */}
        <div className="lg:col-span-7 surface-card p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-data text-xs font-medium text-[var(--accent-emerald)]">
                {PROGRAM_INFO.datesLabel} · {PROGRAM_INFO.durationLabel}
              </span>
              <span className="font-mono-data text-xs text-[var(--text-muted)]">
                CEB ⇄ KIX · {PROGRAM_INFO.cituCount} CIT-U / {PROGRAM_INFO.cohortTotal} Total
              </span>
            </div>

            <h1 className="text-2xl sm:text-[32px] font-extrabold tracking-tight leading-[1.15] text-[var(--text-primary)]">
              Setsunan University Winter Program 2027
            </h1>

            <p className="text-sm text-[var(--text-secondary)] max-w-[62ch] leading-relaxed">
              Your complete Osaka operations hub — track updated deadlines, Keihan railway
              commutes from Noe Dormitory, daily campus timetables, JPY⇄PHP spending, and winter
              packing weights in one place.
            </p>
          </div>

          {/* Live Precision Countdown Track (concentric outer 14px, pad 6px -> inner 8px) */}
          <div className="rounded-[14px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-1.5">
            {countdown.phase === 'upcoming' ? (
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Days', value: String(countdown.days).padStart(2, '0') },
                  { label: 'Hours', value: String(countdown.hours).padStart(2, '0') },
                  { label: 'Minutes', value: String(countdown.minutes).padStart(2, '0') },
                  { label: 'Seconds', value: String(countdown.seconds).padStart(2, '0') },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-3 px-2 text-center"
                  >
                    <div className="font-mono-data text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-none">
                      {unit.value}
                    </div>
                    <div className="text-[11px] font-medium text-[var(--text-muted)] mt-1.5">
                      {unit.label}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] py-4 px-4 flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-[var(--text-muted)]">
                    Program Status (Osaka JST)
                  </div>
                  <div className="text-xl font-bold text-[var(--accent-emerald)] mt-0.5 tabular-nums">
                    {countdown.phase === 'active'
                      ? `Live in Osaka — Day ${countdown.activeDay} of 13`
                      : 'Winter Program 2027 Completed'}
                  </div>
                </div>
                <TrainFront className="w-6 h-6 text-[var(--accent-emerald)]" />
              </div>
            )}
          </div>

          {/* Primary Actions & Progress Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setFlywireOpen(true)}
                className="btn-primary"
              >
                <CreditCard className="w-4 h-4" />
                Flywire ¥85,000 Guide
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('itinerary')}
                className="btn-secondary"
              >
                13-Day Timetable
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-4 text-xs text-[var(--text-secondary)]">
              <span className="tabular-nums">
                Readiness{' '}
                <strong className="font-mono-data text-[var(--text-primary)]">
                  {checklistStats.done}/{checklistStats.total}
                </strong>
              </span>
              <span className="tabular-nums">
                Packed{' '}
                <strong className="font-mono-data text-[var(--text-primary)]">
                  {packingStats.packed}/{packingStats.total}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Dynamic Next-Deadline Spotlight (5 cols) */}
        <div className="lg:col-span-5 surface-card p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Next Priority Action
              </h2>
              {checklistStats.nextUrgent && (
                <span className="font-mono-data text-[11px] font-semibold px-2.5 py-1 rounded-[8px] bg-[var(--accent-vermilion-soft)] text-[var(--accent-vermilion)] border border-[var(--accent-vermilion-border)]">
                  {checklistStats.nextUrgent.dueLabel}
                </span>
              )}
            </div>

            {checklistStats.nextUrgent ? (
              <div className="space-y-3">
                <div className="text-lg font-bold text-[var(--text-primary)] leading-snug">
                  {checklistStats.nextUrgent.title}
                </div>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {checklistStats.nextUrgent.summary}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {checklistStats.nextUrgent.opensFlywire ? (
                    <button
                      type="button"
                      onClick={() => setFlywireOpen(true)}
                      className="btn-primary"
                    >
                      Open Step-by-Step Guide
                    </button>
                  ) : checklistStats.nextUrgent.actionUrl ? (
                    <a
                      href={checklistStats.nextUrgent.actionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary"
                    >
                      {checklistStats.nextUrgent.actionLabel ?? 'Open Link'}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => toggleChecklistItem(checklistStats.nextUrgent!.itemKey)}
                    className="btn-secondary"
                  >
                    <Check className="w-4 h-4 text-[var(--accent-emerald)]" />
                    Mark Complete
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-[12px] bg-[var(--accent-emerald-soft)] border border-[var(--accent-emerald-border)] space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--accent-emerald)]">
                  <CheckCircle2 className="w-4 h-4" />
                  All 8 Pre-Departure Deadlines Cleared
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  You are cleared for departure to Kansai International Airport on Jan 17, 2027.
                </p>
              </div>
            )}
          </div>

          {/* Operational Context Footer: Dorm + Osaka January Weather */}
          <div className="space-y-2.5 pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-start gap-2.5 text-xs">
              <Snowflake className="w-4 h-4 text-[var(--accent-jr-blue)] shrink-0 mt-0.5" />
              <div className="text-[var(--text-secondary)] leading-relaxed">
                <strong className="text-[var(--text-primary)]">Osaka January Climate:</strong>{' '}
                <span className="font-mono-data">8–10°C</span> day /{' '}
                <span className="font-mono-data">1–3°C</span> night. Pack windproof outer layers
                for Uji & Awaji Island.
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs surface-subtle px-3 py-2">
              <span className="text-[var(--text-secondary)] truncate">
                Dorm: <strong className="text-[var(--text-primary)]">Noe (KH05) Exit 1</strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('transit')}
                className="min-h-[44px] inline-flex items-center px-2 -my-2 -mr-2 font-semibold text-[var(--accent-emerald)] hover:underline shrink-0 cursor-pointer"
              >
                Route & Kanji Card →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Row 2: Pre-Departure Checklist (7 cols) + Flight Itinerary & Auto-ETA (5 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Pre-Departure Readiness Checklist */}
        <div className="lg:col-span-7 surface-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Pre-Departure Action Timeline
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Follow in exact sequence — updated deadlines include Jan 9 Flywire & Jan 12 Flight
                Itinerary.
              </p>
            </div>

            {/* Concentric Filter Tabs */}
            <div className="inline-flex items-center p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
              {(
                [
                  { id: 'all', label: `All (${checklistStats.total})` },
                  { id: 'todo', label: `Due (${checklistStats.total - checklistStats.done})` },
                  { id: 'done', label: `Done (${checklistStats.done})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setChecklistFilter(f.id)}
                  className={`min-h-[44px] px-3 rounded-[8px] text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    checklistFilter === f.id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden mb-4">
            <motion.div
              className="h-full rounded-full bg-[var(--accent-emerald)]"
              initial={false}
              animate={{ width: `${checklistStats.pct}%` }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>

          <ul className="divide-y divide-[var(--border-subtle)]">
            {filteredChecklist.map((item) => (
              <li key={item.itemKey} className="py-3 first:pt-1 last:pb-1">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={item.isDone}
                    aria-label={`Mark "${item.title}" as ${item.isDone ? 'incomplete' : 'complete'}`}
                    onClick={() => toggleChecklistItem(item.itemKey)}
                    className="min-w-[44px] min-h-[44px] -ml-2 -my-1.5 inline-flex items-center justify-center rounded-[10px] shrink-0 cursor-pointer group"
                  >
                    <span
                      className={`w-5 h-5 rounded-[6px] border flex items-center justify-center transition-all duration-150 ${
                        item.isDone
                          ? 'bg-[var(--btn-emerald-bg)] border-[var(--btn-emerald-bg)] text-white scale-100'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] group-hover:border-[var(--accent-emerald)]'
                      }`}
                    >
                      {item.isDone && <Check className="w-3.5 h-3.5" strokeWidth={2.8} />}
                    </span>
                  </button>

                  <div className="flex-1 min-w-0 pt-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-semibold transition-colors ${
                          item.isDone
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.title}
                      </span>
                      <span
                        className={`font-mono-data text-[11px] font-medium px-2 py-0.5 rounded-[6px] ${
                          item.isDone
                            ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                            : item.urgency === 'urgent'
                              ? 'bg-[var(--accent-vermilion-soft)] text-[var(--accent-vermilion)]'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {item.dueLabel}
                        {item.isExtended ? ' · Ext.' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {item.summary}
                    </p>
                  </div>

                  {item.opensFlywire ? (
                    <button
                      type="button"
                      onClick={() => setFlywireOpen(true)}
                      className="min-h-[44px] px-3.5 rounded-[9px] text-xs font-semibold bg-[var(--accent-vermilion-soft)] text-[var(--accent-vermilion)] border border-[var(--accent-vermilion-border)] hover:opacity-90 shrink-0 cursor-pointer"
                    >
                      Guide
                    </button>
                  ) : item.actionUrl ? (
                    <a
                      href={item.actionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-3.5 rounded-[9px] text-xs font-semibold bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-default)] hover:border-[var(--border-strong)] inline-flex items-center gap-1 shrink-0"
                    >
                      {item.actionLabel}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
            {filteredChecklist.length === 0 && (
              <li className="py-6 text-center text-xs text-[var(--text-muted)]">
                No tasks in this filter.
              </li>
            )}
          </ul>
        </div>

        {/* Flight Itinerary & Auto-Computed Dorm / Airport ETA Card */}
        <div className="lg:col-span-5 surface-card p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Flight & Airport Transfer Calculator
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Enter your CEB ⇄ KIX flight times (JST) to calculate International House check-in ETA
              and Jan 29 dorm move-out cutoff.
            </p>
          </div>

          {/* Jan 17 Arrival Block */}
          <div className="surface-subtle p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                <PlaneLanding className="w-4 h-4 text-[var(--accent-emerald)]" />
                Sun, Jan 17 · Arrival at KIX
              </span>
              <span className="font-mono-data text-[11px] text-[var(--text-muted)]">CEB → KIX</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="arrival-flight"
                  className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                >
                  Flight Number
                </label>
                <input
                  id="arrival-flight"
                  type="text"
                  placeholder="e.g. PR 410"
                  value={profile.arrivalFlight}
                  onChange={(e) => void updateProfile({ arrivalFlight: e.target.value })}
                  className="input-field font-mono-data uppercase"
                  maxLength={16}
                />
              </div>
              <div>
                <label
                  htmlFor="arrival-time"
                  className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                >
                  Landing Time (JST)
                </label>
                <input
                  id="arrival-time"
                  type="time"
                  value={profile.arrivalTime || '15:30'}
                  onChange={(e) => void updateProfile({ arrivalTime: e.target.value })}
                  className="input-field font-mono-data"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">JR KIX Rapid Board</div>
                <div className="font-mono-data text-sm font-bold text-[var(--text-primary)] mt-0.5">
                  ~{flightEta.icPickup} JST
                </div>
              </div>
              <div className="rounded-[8px] bg-[var(--bg-surface)] border border-[var(--accent-emerald-border)] p-2.5">
                <div className="text-[11px] text-[var(--accent-emerald)] font-medium">
                  Est. Dorm Check-In
                </div>
                <div className="font-mono-data text-sm font-bold text-[var(--accent-emerald)] mt-0.5">
                  ~{flightEta.dormArrival} JST
                </div>
              </div>
            </div>

            {flightEta.lateArrival && (
              <div className="flex items-start gap-2 text-[11px] text-[var(--accent-amber)] bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] rounded-[8px] p-2.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Late landing after 21:00 JST — notify Naoki Ito on LINE and Dorm Reception (
                  <span className="font-mono-data">{KEY_LOCATIONS.dorm.phone}</span>) ahead of time.
                </span>
              </div>
            )}
          </div>

          {/* Jan 29 Departure Block */}
          <div className="surface-subtle p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                <PlaneTakeoff className="w-4 h-4 text-[var(--accent-vermilion)]" />
                Fri, Jan 29 · Departure from KIX
              </span>
              <span className="font-mono-data text-[11px] text-[var(--text-muted)]">KIX → CEB</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="departure-flight"
                  className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                >
                  Flight Number
                </label>
                <input
                  id="departure-flight"
                  type="text"
                  placeholder="e.g. PR 409"
                  value={profile.departureFlight}
                  onChange={(e) => void updateProfile({ departureFlight: e.target.value })}
                  className="input-field font-mono-data uppercase"
                  maxLength={16}
                />
              </div>
              <div>
                <label
                  htmlFor="departure-time"
                  className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                >
                  Takeoff Time (JST)
                </label>
                <input
                  id="departure-time"
                  type="time"
                  value={profile.departureTime || '16:45'}
                  onChange={(e) => void updateProfile({ departureTime: e.target.value })}
                  className="input-field font-mono-data"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-[8px] bg-[var(--bg-surface)] border border-[var(--accent-vermilion-border)] p-2.5">
                <div className="text-[11px] text-[var(--accent-vermilion)] font-medium">
                  Leave Dorm By (-4h)
                </div>
                <div className="font-mono-data text-sm font-bold text-[var(--accent-vermilion)] mt-0.5">
                  {flightEta.leaveDormBy} JST
                </div>
              </div>
              <div className="rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">Target KIX Check-In</div>
                <div className="font-mono-data text-sm font-bold text-[var(--text-primary)] mt-0.5">
                  {flightEta.kixArrivalTarget} JST
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Submit itinerary to Ms. Jessa by Jan 12
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('toolkit', 'cohort')}
              className="min-h-[44px] inline-flex items-center px-2 -my-2 -mr-2 font-semibold text-[var(--accent-emerald)] hover:underline cursor-pointer"
            >
              Share with Cohort →
            </button>
          </div>
        </div>
      </section>

      {/* Row 3: Live Operational Quick-Jump Cards */}
      <section aria-label="Quick module shortcuts" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('itinerary')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-all hover:-translate-y-0.5 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <CalendarDays className="w-5 h-5 text-[var(--accent-emerald)]" strokeWidth={2} />
            <span className="font-mono-data text-xs text-[var(--text-muted)]">
              {pollVotes.length} poll {pollVotes.length === 1 ? 'vote' : 'votes'}
            </span>
          </div>
          <div className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-emerald)] transition-colors">
            13-Day Timetable & Poll
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Kamada & Fujimoto classes, Uji, Awaji Island & Sun Jan 24 excursion vote.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('transit')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-all hover:-translate-y-0.5 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <TrainFront className="w-5 h-5 text-[var(--accent-jr-blue)]" strokeWidth={2} />
            <span className="font-mono-data text-xs text-[var(--text-muted)]">KH05 → KH17</span>
          </div>
          <div className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-emerald)] transition-colors">
            Transit & Kanji Cards
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            KIX Rapid Cars 1–4, Noe Local warning, Neyagawashi Bus Stop #3 & taxi cards.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('budget')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-all hover:-translate-y-0.5 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <Wallet className="w-5 h-5 text-[var(--accent-vermilion)]" strokeWidth={2} />
            <span className="font-mono-data text-xs text-[var(--text-muted)]">
              ¥1 = ₱{fxRate.toFixed(2)}
            </span>
          </div>
          <div className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-emerald)] transition-colors">
            Budget & JPY⇄PHP
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1 tabular-nums">
            {expenseStats.count > 0
              ? `Logged ¥${expenseStats.totalJpy.toLocaleString()} (~₱${expenseStats.totalPhp.toLocaleString()}) across ${expenseStats.count} items.`
              : 'Instant Tax-Free converter, ¥85k baseline & 7-Bank ATM guide.'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('packing')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-all hover:-translate-y-0.5 cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <Luggage className="w-5 h-5 text-[var(--accent-amber)]" strokeWidth={2} />
            <span className="font-mono-data text-xs text-[var(--text-muted)]">
              {packingStats.checkInKg.toFixed(1)} / 20 kg
            </span>
          </div>
          <div className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-emerald)] transition-colors">
            Winter Packing & Weight
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1 tabular-nums">
            {packingStats.packed} of {packingStats.total} packed — 1°C–9°C Osaka layering &
            power bank carry-on alerts.
          </p>
        </button>
      </section>

      {/* Interactive Flywire ¥85,000 Slide-Over Drawer */}
      <AnimatePresence>
        {flywireOpen && (
          <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="flywire-drawer-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setFlywireOpen(false)}
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-lg h-[100dvh] bg-[var(--bg-elevated)] border-l border-[var(--border-default)] flex flex-col"
              style={{ boxShadow: 'var(--shadow-modal)' }}
            >
              <div className="px-6 py-5 border-b border-[var(--border-subtle)] flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="flywire-drawer-title"
                    className="text-lg font-bold text-[var(--text-primary)]"
                  >
                    Flywire Payment Guide — ¥85,000
                  </h2>
                  <p className="text-xs text-[var(--accent-vermilion)] font-medium mt-0.5">
                    Due {PROGRAM_INFO.flywire.deadlineLabel} · Screenshot receipt for Ms. Jessa
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFlywireOpen(false)}
                  aria-label="Close Flywire guide"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                {/* 1-Tap Copy Cards for Exact Flywire Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="surface-subtle p-3.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-medium text-[var(--text-muted)]">
                        Exact Amount (JPY)
                      </div>
                      <div className="font-mono-data text-lg font-bold text-[var(--text-primary)] mt-0.5">
                        85000
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText('amount', '85000')}
                      className="min-h-[44px] px-3 rounded-[9px] bg-[var(--bg-surface)] border border-[var(--border-default)] hover:border-[var(--border-strong)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'amount' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--accent-emerald)]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>

                  <div className="surface-subtle p-3.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-medium text-[var(--text-muted)]">
                        Invoice Number
                      </div>
                      <div className="font-mono-data text-lg font-bold text-[var(--accent-vermilion)] mt-0.5">
                        {PROGRAM_INFO.flywire.invoiceCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText('invoice', PROGRAM_INFO.flywire.invoiceCode)
                      }
                      className="min-h-[44px] px-3 rounded-[9px] bg-[var(--bg-surface)] border border-[var(--border-default)] hover:border-[var(--border-strong)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'invoice' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--accent-emerald)]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Interactive 7-Step Payment Walkthrough */}
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Step-by-Step Checklist
                  </div>
                  <ol className="space-y-2">
                    {PROGRAM_INFO.flywire.steps.map((step, idx) => {
                      const done = flywireStepsDone.includes(idx);
                      return (
                        <li key={idx}>
                          <button
                            type="button"
                            onClick={() => toggleFlywireStep(idx)}
                            className={`w-full min-h-[44px] p-3 rounded-[10px] border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                              done
                                ? 'bg-[var(--accent-emerald-soft)] border-[var(--accent-emerald-border)]'
                                : 'bg-[var(--bg-surface)] border-[var(--border-default)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-full shrink-0 font-mono-data text-xs font-bold flex items-center justify-center mt-0.5 ${
                                done
                                  ? 'bg-[var(--btn-emerald-bg)] text-white'
                                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                            </span>
                            <span
                              className={`text-xs leading-relaxed ${
                                done
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {step}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </div>

                {/* Visa Timing Tip */}
                <div className="p-3.5 rounded-[12px] bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] text-xs text-[var(--text-primary)] leading-relaxed">
                  <strong className="font-semibold text-[var(--accent-amber)]">
                    Visa Timing Tip:
                  </strong>{' '}
                  {PROGRAM_INFO.flywire.tip}
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const feeItem = checklist.find((c) => c.itemKey === 'flywire_fee');
                    if (feeItem && !feeItem.isDone) toggleChecklistItem('flywire_fee');
                    setFlywireOpen(false);
                  }}
                  className="btn-secondary"
                >
                  <Check className="w-4 h-4 text-[var(--accent-emerald)]" />
                  Mark Fee Paid
                </button>
                <a
                  href={PROGRAM_INFO.flywire.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                >
                  Open Flywire Portal
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
