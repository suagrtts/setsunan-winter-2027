import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  ExternalLink,
  Luggage,
  PlaneLanding,
  PlaneTakeoff,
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
  const [showAllChecklist, setShowAllChecklist] = useState(false);
  const [flightOpen, setFlightOpen] = useState(false);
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

  // Progressive disclosure: show top 4 upcoming (incomplete first) unless expanded
  const visibleChecklist = useMemo(() => {
    if (showAllChecklist) return checklist;
    const ordered = [
      ...checklist.filter((i) => !i.isDone),
      ...checklist.filter((i) => i.isDone),
    ];
    return ordered.slice(0, 4);
  }, [checklist, showAllChecklist]);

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

  const flightEta = useMemo(() => {
    const arr = profile.arrivalTime || '15:30';
    const dep = profile.departureTime || '16:45';
    const icPickup = shiftHHMM(arr, 45);
    const dormArrival = shiftHHMM(arr, 120);
    const leaveDormBy = shiftHHMM(dep, -240);
    const kixArrivalTarget = shiftHHMM(dep, -150);
    const arrHour = Number(arr.split(':')[0] ?? 15);
    const lateArrival = Number.isFinite(arrHour) && arrHour >= 21;
    const hasSavedFlights = Boolean(
      profile.arrivalFlight.trim() || profile.departureFlight.trim()
    );
    return {
      icPickup,
      dormArrival,
      leaveDormBy,
      kixArrivalTarget,
      lateArrival,
      hasSavedFlights,
    };
  }, [
    profile.arrivalFlight,
    profile.arrivalTime,
    profile.departureFlight,
    profile.departureTime,
  ]);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failure cleanly
    }
  };

  const toggleFlywireStep = (idx: number) => {
    setFlywireStepsDone((prev) =>
      prev.includes(idx) ? prev.filter((n) => n !== idx) : [...prev, idx]
    );
  };

  return (
    <div className="space-y-8">
      {/* Row 1: Calm Spacious Hero + Single Priority Action */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Flagship Countdown Card */}
        <div className="lg:col-span-7 surface-card p-6 sm:p-8 flex flex-col justify-between gap-7">
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {PROGRAM_INFO.datesLabel} · Osaka · {PROGRAM_INFO.cituCount} CIT-U delegates
            </p>
            <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.03em] leading-[1.15] text-[var(--text-primary)]">
              Setsunan University Winter Program 2027
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-[54ch] leading-relaxed">
              Pre-departure deadlines, 13-day campus schedule, Keihan rail commutes from Noe
              Dormitory, and winter essentials.
            </p>
          </div>

          {/* Open Architectural Countdown Strip (subtle vertical hairlines, zero noisy nested boxes) */}
          <div className="border-y border-[var(--border-subtle)] py-5">
            {countdown.phase === 'upcoming' ? (
              <div className="grid grid-cols-4 divide-x divide-[var(--border-subtle)]">
                {[
                  { label: 'Days', value: String(countdown.days).padStart(2, '0') },
                  { label: 'Hours', value: String(countdown.hours).padStart(2, '0') },
                  { label: 'Minutes', value: String(countdown.minutes).padStart(2, '0') },
                  { label: 'Seconds', value: String(countdown.seconds).padStart(2, '0') },
                ].map((unit) => (
                  <div key={unit.label} className="px-2 sm:px-4 first:pl-0 last:pr-0">
                    <div className="font-mono-data text-2xl sm:text-[30px] font-semibold text-[var(--text-primary)] leading-none">
                      {unit.value}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] mt-2">{unit.label}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Program status (Osaka JST)</div>
                  <div className="text-xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
                    {countdown.phase === 'active'
                      ? `Live in Osaka — Day ${countdown.activeDay} of 13`
                      : 'Winter Program 2027 Completed'}
                  </div>
                </div>
                <TrainFront className="w-5 h-5 text-[var(--text-muted)]" />
              </div>
            )}
          </div>

          {/* Primary CTA + Quiet Secondary Link */}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setFlywireOpen(true)} className="btn-primary">
              <CreditCard className="w-4 h-4" />
              Flywire ¥85,000 Guide
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('itinerary')}
              className="btn-ghost"
            >
              View timetable
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Next Priority Action Card */}
        <div className="lg:col-span-5 surface-card p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Next action</h2>
              {checklistStats.nextUrgent && (
                <span
                  className={`text-xs font-medium ${
                    checklistStats.nextUrgent.urgency === 'urgent'
                      ? 'text-[var(--accent-urgent)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {checklistStats.nextUrgent.dueLabel}
                </span>
              )}
            </div>

            {checklistStats.nextUrgent ? (
              <div className="space-y-3">
                <div className="text-lg font-semibold text-[var(--text-primary)] leading-snug">
                  {checklistStats.nextUrgent.title}
                </div>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {checklistStats.nextUrgent.summary}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {checklistStats.nextUrgent.opensFlywire ? (
                    <button
                      type="button"
                      onClick={() => setFlywireOpen(true)}
                      className="btn-secondary"
                    >
                      Open payment guide
                    </button>
                  ) : checklistStats.nextUrgent.actionUrl ? (
                    <a
                      href={checklistStats.nextUrgent.actionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary"
                    >
                      {checklistStats.nextUrgent.actionLabel ?? 'Open link'}
                      <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    </a>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => toggleChecklistItem(checklistStats.nextUrgent!.itemKey)}
                    className="btn-ghost"
                  >
                    <Check className="w-4 h-4" />
                    Mark complete
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 pt-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <Check className="w-4 h-4 text-[var(--accent-done)]" />
                  All 8 pre-departure deadlines cleared
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  You are cleared for departure to Kansai International Airport on Jan 17, 2027.
                </p>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
            <span className="truncate">Dormitory · Noe Station Exit 1 · 1–9°C Jan</span>
            <button
              type="button"
              onClick={() => onNavigateTab('transit')}
              className="min-h-[44px] inline-flex items-center px-2 -my-2 -mr-2 font-medium text-[var(--text-primary)] hover:underline shrink-0 cursor-pointer"
            >
              Transit →
            </button>
          </div>
        </div>
      </section>

      {/* Row 2: Calm Pre-Departure Checklist (Top 4 by Default + Show All 8) */}
      <section className="surface-card p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Pre-departure checklist
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Updated deadlines include Jan 9 Flywire fee and Jan 12 flight itinerary.
            </p>
          </div>
          <span className="font-mono-data text-xs text-[var(--text-muted)]">
            {checklistStats.done} / {checklistStats.total} done
          </span>
        </div>

        {/* Ultra-thin 2px Monochrome Progress Line */}
        <div className="h-[2px] w-full bg-[var(--border-subtle)] overflow-hidden mb-5">
          <motion.div
            className="h-full bg-[var(--text-primary)]"
            initial={false}
            animate={{ width: `${checklistStats.pct}%` }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>

        <ul className="divide-y divide-[var(--border-subtle)]">
          {visibleChecklist.map((item) => (
            <li key={item.itemKey} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.isDone}
                  aria-label={`Mark "${item.title}" as ${item.isDone ? 'incomplete' : 'complete'}`}
                  onClick={() => toggleChecklistItem(item.itemKey)}
                  className="min-w-[44px] min-h-[44px] -ml-2.5 -my-1.5 inline-flex items-center justify-center rounded-[8px] shrink-0 cursor-pointer group"
                >
                  <span
                    className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center transition-colors ${
                      item.isDone
                        ? 'bg-[var(--ink-solid-bg)] border-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)]'
                        : 'border-[var(--border-strong)] bg-transparent group-hover:border-[var(--text-primary)]'
                    }`}
                  >
                    {item.isDone && <Check className="w-3 h-3" strokeWidth={2.6} />}
                  </span>
                </button>

                <div className="flex-1 min-w-0 pt-0.5">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span
                      className={`text-sm font-medium transition-colors ${
                        item.isDone
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.title}
                    </span>
                    <span
                      className={`text-xs ${
                        item.isDone
                          ? 'text-[var(--text-muted)]'
                          : item.urgency === 'urgent'
                            ? 'text-[var(--accent-urgent)] font-medium'
                            : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {item.dueLabel}
                      {item.isExtended ? ' · Extended' : ''}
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
                    className="btn-ghost text-xs text-[var(--text-primary)] shrink-0"
                  >
                    Guide
                  </button>
                ) : item.actionUrl ? (
                  <a
                    href={item.actionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-ghost text-xs text-[var(--text-primary)] shrink-0"
                  >
                    {item.actionLabel}
                    <ExternalLink className="w-3 h-3 text-[var(--text-muted)]" />
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>

        {checklist.length > 4 && (
          <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowAllChecklist((v) => !v)}
              className="btn-ghost -ml-3 text-xs text-[var(--text-primary)]"
            >
              {showAllChecklist
                ? 'Show fewer'
                : `Show all ${checklist.length} items`}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  showAllChecklist ? 'rotate-180' : ''
                }`}
              />
            </button>
            <span className="text-xs text-[var(--text-muted)]">
              {checklistStats.total - checklistStats.done} remaining
            </span>
          </div>
        )}
      </section>

      {/* Row 3: Collapsible Flight Transfer Calculator (Collapsed Summary by Default) */}
      <section className="surface-card overflow-hidden">
        <button
          type="button"
          onClick={() => setFlightOpen((v) => !v)}
          aria-expanded={flightOpen}
          className="w-full min-h-[60px] px-6 sm:px-8 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--bg-subtle)]/50 transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Flight transfer calculator
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
              {flightEta.hasSavedFlights
                ? `${profile.arrivalFlight || 'Jan 17'} → Dorm ~${flightEta.dormArrival} JST · Leave Jan 29 by ${flightEta.leaveDormBy} JST`
                : 'Add flight times to calculate KIX transfer ETA & Jan 29 dorm cutoff'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] shrink-0">
            <span>{flightOpen ? 'Hide' : 'Configure'}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${flightOpen ? 'rotate-180' : ''}`}
            />
          </span>
        </button>

        <AnimatePresence initial={false}>
          {flightOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="px-6 sm:px-8 pb-7 pt-4 border-t border-[var(--border-subtle)] space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Arrival Block */}
                  <div className="surface-subtle p-4 space-y-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                        <PlaneLanding className="w-4 h-4 text-[var(--text-muted)]" />
                        Sun, Jan 17 · Arrival at KIX
                      </span>
                      <span className="font-mono-data text-[var(--text-muted)]">CEB → KIX</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="arrival-flight"
                          className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                        >
                          Flight number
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
                          Landing (JST)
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

                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
                      <span className="text-[var(--text-muted)]">
                        JR Rapid{' '}
                        <span className="font-mono-data text-[var(--text-secondary)]">
                          ~{flightEta.icPickup}
                        </span>
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        Dorm check-in{' '}
                        <strong className="font-mono-data text-[var(--text-primary)]">
                          ~{flightEta.dormArrival} JST
                        </strong>
                      </span>
                    </div>

                    {flightEta.lateArrival && (
                      <p className="flex items-start gap-2 text-xs text-[var(--accent-urgent)] pt-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          Landing after 21:00 JST — alert Naoki Ito on LINE and Dorm Reception (
                          <span className="font-mono-data">{KEY_LOCATIONS.dorm.phone}</span>).
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Departure Block */}
                  <div className="surface-subtle p-4 space-y-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                        <PlaneTakeoff className="w-4 h-4 text-[var(--text-muted)]" />
                        Fri, Jan 29 · Departure from KIX
                      </span>
                      <span className="font-mono-data text-[var(--text-muted)]">KIX → CEB</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="departure-flight"
                          className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                        >
                          Flight number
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
                          Takeoff (JST)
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

                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
                      <span className="text-[var(--text-secondary)]">
                        Leave dorm by{' '}
                        <strong className="font-mono-data text-[var(--accent-urgent)]">
                          {flightEta.leaveDormBy} JST
                        </strong>
                      </span>
                      <span className="text-[var(--text-muted)]">
                        KIX check-in{' '}
                        <span className="font-mono-data text-[var(--text-secondary)]">
                          {flightEta.kixArrivalTarget}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>Submit itinerary to Ms. Jessa by Jan 12, 2027</span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('toolkit', 'cohort')}
                    className="min-h-[44px] inline-flex items-center px-2 -my-2 -mr-2 font-medium text-[var(--text-primary)] hover:underline cursor-pointer"
                  >
                    Share with cohort →
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Row 4: Quiet 4-Column Navigation Grid */}
      <section aria-label="Workspace shortcuts" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('itinerary')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <CalendarDays className="w-[18px] h-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span className="font-mono-data text-xs text-[var(--text-muted)]">
              {pollVotes.length} {pollVotes.length === 1 ? 'vote' : 'votes'}
            </span>
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">Itinerary & Poll</div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            13 days · Uji · Awaji · Sun Jan 24
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('transit')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <TrainFront className="w-[18px] h-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span className="font-mono-data text-xs text-[var(--text-muted)]">KH05 → KH17</span>
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">Transit & Kanji</div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            KIX Rapid · Noe Local · Bus Stop #3
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('budget')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <Wallet className="w-[18px] h-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span className="font-mono-data text-xs text-[var(--text-muted)]">
              ¥1 = ₱{fxRate.toFixed(2)}
            </span>
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">Budget & FX</div>
          <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
            {expenseStats.count > 0
              ? `¥${expenseStats.totalJpy.toLocaleString()} (~₱${expenseStats.totalPhp.toLocaleString()})`
              : 'JPY⇄PHP converter & baseline'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('packing')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <Luggage className="w-[18px] h-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span className="font-mono-data text-xs text-[var(--text-muted)]">
              {packingStats.checkInKg.toFixed(1)} / 20 kg
            </span>
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">Winter Packing</div>
          <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
            {packingStats.packed} of {packingStats.total} items packed
          </p>
        </button>
      </section>

      {/* Slide-Over Flywire ¥85,000 Payment Guide */}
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
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-lg h-[100dvh] bg-[var(--bg-elevated)] border-l border-[var(--border-default)] flex flex-col"
              style={{ boxShadow: 'var(--shadow-modal)' }}
            >
              <div className="px-6 py-5 border-b border-[var(--border-subtle)] flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="flywire-drawer-title"
                    className="text-lg font-semibold text-[var(--text-primary)]"
                  >
                    Flywire payment guide
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Due <span className="text-[var(--accent-urgent)] font-medium">{PROGRAM_INFO.flywire.deadlineLabel}</span> · Send confirmation screenshot to Ms. Jessa
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFlywireOpen(false)}
                  aria-label="Close Flywire guide"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
                {/* 1-Tap Copy Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="surface-subtle p-3.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-[var(--text-muted)]">Exact amount (JPY)</div>
                      <div className="font-mono-data text-lg font-semibold text-[var(--text-primary)] mt-0.5">
                        85000
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText('amount', '85000')}
                      className="btn-secondary min-h-[44px] px-3 text-xs"
                    >
                      {copiedKey === 'amount' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--accent-done)]" />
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
                      <div className="text-[11px] text-[var(--text-muted)]">Invoice number</div>
                      <div className="font-mono-data text-lg font-semibold text-[var(--text-primary)] mt-0.5">
                        {PROGRAM_INFO.flywire.invoiceCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText('invoice', PROGRAM_INFO.flywire.invoiceCode)
                      }
                      className="btn-secondary min-h-[44px] px-3 text-xs"
                    >
                      {copiedKey === 'invoice' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--accent-done)]" />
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

                {/* 7-Step Checklist */}
                <div className="space-y-2.5">
                  <div className="text-xs font-medium text-[var(--text-muted)]">
                    Step-by-step instructions
                  </div>
                  <ol className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                    {PROGRAM_INFO.flywire.steps.map((step, idx) => {
                      const done = flywireStepsDone.includes(idx);
                      return (
                        <li key={idx}>
                          <button
                            type="button"
                            onClick={() => toggleFlywireStep(idx)}
                            className="w-full min-h-[48px] py-3 text-left flex items-start gap-3 hover:bg-[var(--bg-subtle)]/40 transition-colors cursor-pointer"
                          >
                            <span
                              className={`w-5 h-5 rounded-full shrink-0 font-mono-data text-[11px] font-semibold flex items-center justify-center mt-0.5 ${
                                done
                                  ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)]'
                                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {done ? <Check className="w-3 h-3" /> : idx + 1}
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

                {/* Quiet Timing Note (No tinted amber box) */}
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  <strong className="font-semibold text-[var(--text-primary)]">
                    Visa timing note:
                  </strong>{' '}
                  {PROGRAM_INFO.flywire.tip}
                </p>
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
                  <Check className="w-4 h-4" />
                  Mark fee paid
                </button>
                <a
                  href={PROGRAM_INFO.flywire.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                >
                  Open Flywire portal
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
