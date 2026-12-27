import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  ExternalLink,
  GraduationCap,
  MapPin,
  PlaneLanding,
  PlaneTakeoff,
  StickyNote,
  ThermometerSnowflake,
  TrainFront,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ITINERARY_DAYS,
  type AppTab,
  type ItineraryDay,
  type OfficialSession,
  type ToolkitSubTab,
} from '../data/tripData';
import { useTripStore } from '../lib/store';
import { FreeDayPoll } from './itinerary/FreeDayPoll';
import { DayNotesSection } from './itinerary/DayNotesSection';

interface ItineraryViewProps {
  onNavigateTab?: (tab: AppTab, subTab?: ToolkitSubTab) => void;
}

type DayCategoryMeta = {
  label: string;
  dotColor: string;
  badgeClass: string;
};

function getDayCategoryMeta(dayType: ItineraryDay['dayType']): DayCategoryMeta {
  switch (dayType) {
    case 'field-trip':
      return {
        label: 'Official Field Trip',
        dotColor: 'var(--accent-vermilion)',
        badgeClass:
          'bg-[var(--accent-vermilion-soft)] text-[var(--accent-vermilion)] border-[var(--accent-vermilion-border)]',
      };
    case 'culture':
      return {
        label: 'Cultural Event',
        dotColor: 'var(--accent-amber)',
        badgeClass:
          'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]',
      };
    case 'graduation':
      return {
        label: 'Presentation & Farewell',
        dotColor: 'var(--accent-vermilion)',
        badgeClass:
          'bg-[var(--accent-vermilion-soft)] text-[var(--accent-vermilion)] border-[var(--accent-vermilion-border)]',
      };
    case 'free-day':
      return {
        label: 'Full Free Day',
        dotColor: 'var(--accent-emerald)',
        badgeClass:
          'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border-[var(--accent-emerald-border)]',
      };
    case 'class':
      return {
        label: 'Campus Class Day',
        dotColor: 'var(--accent-jr-blue)',
        badgeClass:
          'bg-[var(--accent-jr-blue-soft)] text-[var(--accent-jr-blue)] border-[var(--accent-jr-blue-border)]',
      };
    case 'arrival':
      return {
        label: 'Arrival Day',
        dotColor: 'var(--accent-emerald)',
        badgeClass:
          'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border-[var(--accent-emerald-border)]',
      };
    case 'departure':
      return {
        label: 'Departure Day',
        dotColor: 'var(--text-muted)',
        badgeClass:
          'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-default)]',
      };
  }
}

function getSessionKindBadge(kind: OfficialSession['kind']): {
  label: string;
  className: string;
} {
  switch (kind) {
    case 'academic':
      return {
        label: 'Class',
        className:
          'bg-[var(--accent-jr-blue-soft)] text-[var(--accent-jr-blue)] border-[var(--accent-jr-blue-border)]',
      };
    case 'trip':
      return {
        label: 'Field Trip',
        className:
          'bg-[var(--accent-vermilion-soft)] text-[var(--accent-vermilion)] border-[var(--accent-vermilion-border)]',
      };
    case 'culture':
      return {
        label: 'Culture',
        className:
          'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]',
      };
    case 'event':
      return {
        label: 'Program Event',
        className:
          'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border-[var(--accent-emerald-border)]',
      };
    default:
      return {
        label: 'Schedule',
        className:
          'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-default)]',
      };
  }
}

export function ItineraryView({ onNavigateTab }: ItineraryViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const { dayNotes, pollVotes, fxRate } = useTripStore();

  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const selectedDay = ITINERARY_DAYS[selectedDayIndex] ?? ITINERARY_DAYS[0];
  const dayMeta = getDayCategoryMeta(selectedDay.dayType);

  const notesCountByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const note of dayNotes) {
      map[note.tripDay] = (map[note.tripDay] ?? 0) + 1;
    }
    return map;
  }, [dayNotes]);

  const handleJumpToFreeDay = () => {
    const freeIdx = ITINERARY_DAYS.findIndex((d) => d.hasFreeDayPoll);
    if (freeIdx >= 0) setSelectedDayIndex(freeIdx);
  };

  const handleStepDay = (delta: number) => {
    setSelectedDayIndex((prev) => {
      const next = prev + delta;
      if (next < 0) return 0;
      if (next >= ITINERARY_DAYS.length) return ITINERARY_DAYS.length - 1;
      return next;
    });
  };

  const commutePhp = Math.round(selectedDay.commuteCostJpy * fxRate);
  const isCriticalCold = Boolean(
    selectedDay.weatherTip?.toUpperCase().includes('CRITICAL')
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            13-Day Program Schedule
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Sun Jan 17 – Fri Jan 29, 2027 · Official Setsunan classes, field trips, and Kansai free-time plans.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleJumpToFreeDay}
            className={`min-h-[44px] px-3.5 rounded-[10px] text-xs font-semibold border inline-flex items-center gap-2 transition-colors cursor-pointer ${
              selectedDay.hasFreeDayPoll
                ? 'bg-[var(--btn-emerald-bg)] text-white border-transparent'
                : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)] hover:border-[var(--border-strong)]'
            }`}
          >
            <Users className="w-4 h-4" strokeWidth={2} />
            Sun Jan 24 Poll
            <span
              className={`font-mono-data text-[11px] px-1.5 py-0.5 rounded-[6px] tabular-nums ${
                selectedDay.hasFreeDayPoll
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {pollVotes.length}
            </span>
          </button>

          <div className="inline-flex items-center rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden">
            <button
              type="button"
              disabled={selectedDayIndex === 0}
              onClick={() => handleStepDay(-1)}
              aria-label="Previous trip day"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={2.2} />
            </button>
            <span className="font-mono-data text-xs font-semibold px-2.5 text-[var(--text-secondary)] border-x border-[var(--border-subtle)] tabular-nums">
              D{String(selectedDay.dayNumber).padStart(2, '0')} / 13
            </span>
            <button
              type="button"
              disabled={selectedDayIndex === ITINERARY_DAYS.length - 1}
              onClick={() => handleStepDay(1)}
              aria-label="Next trip day"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </div>

      {/* Category Color Legend Strip */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-jr-blue)' }}
          />
          Campus Class
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-vermilion)' }}
          />
          Field Trip / Graduation (Uji Jan 21 · Awaji Jan 26 · Farewell Jan 28)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-amber)' }}
          />
          Cultural Event (Welcome · Takoyaki · Wadaiko)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: 'var(--accent-emerald)' }}
          />
          Full Free Day (Sun Jan 24)
        </span>
      </div>

      {/* Mobile & Tablet Horizontal 13-Day Date Rail */}
      <div className="lg:hidden">
        <div
          role="tablist"
          aria-label="Trip days horizontal selector"
          className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {ITINERARY_DAYS.map((day, idx) => {
            const active = idx === selectedDayIndex;
            const meta = getDayCategoryMeta(day.dayType);
            const noteCount = notesCountByDate[day.dateIso] ?? 0;

            return (
              <button
                key={day.dateIso}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDayIndex(idx)}
                className={`shrink-0 min-h-[64px] min-w-[76px] px-3 py-2 rounded-[12px] border text-left transition-colors flex flex-col justify-between cursor-pointer ${
                  active
                    ? 'bg-[var(--btn-emerald-bg)] text-white border-transparent'
                    : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span
                    className={`font-mono-data text-[10px] font-semibold uppercase ${
                      active ? 'text-white/80' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {day.weekday}
                  </span>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: active ? '#ffffff' : meta.dotColor,
                    }}
                  />
                </div>
                <div className="flex items-baseline justify-between gap-1.5 mt-1">
                  <span className="font-mono-data text-sm font-bold tabular-nums">
                    {day.shortDate.replace('Jan ', '1/')}
                  </span>
                  {noteCount > 0 && (
                    <span
                      className={`font-mono-data text-[10px] font-bold tabular-nums ${
                        active ? 'text-white/90' : 'text-[var(--accent-emerald)]'
                      }`}
                    >
                      +{noteCount}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Workspace: Vertical Sticky Rail (lg+) + Detailed Day Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Desktop Vertical 13-Day Rail */}
        <aside
          aria-label="13-day schedule navigation"
          className="hidden lg:block lg:col-span-4 xl:col-span-3 surface-card p-2.5 sticky top-20"
        >
          <div role="tablist" aria-orientation="vertical" className="space-y-1">
            {ITINERARY_DAYS.map((day, idx) => {
              const active = idx === selectedDayIndex;
              const meta = getDayCategoryMeta(day.dayType);
              const noteCount = notesCountByDate[day.dateIso] ?? 0;
              const showWeekHeader = idx === 0 || day.dayNumber === 9;

              return (
                <div key={day.dateIso}>
                  {showWeekHeader && (
                    <div
                      className={`px-2.5 pb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] ${
                        idx === 0 ? 'pt-1' : 'pt-3 mt-1.5 border-t border-[var(--border-subtle)]'
                      }`}
                    >
                      <span>Week {day.week}</span>
                      <span className="font-mono-data font-medium">
                        {day.week === 1 ? 'Jan 17–24' : 'Jan 25–29'}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedDayIndex(idx)}
                    className={`w-full min-h-[48px] px-2.5 py-2 rounded-[10px] text-left transition-colors flex items-center gap-2.5 cursor-pointer border ${
                      active
                        ? 'bg-[var(--accent-emerald-soft)] border-[var(--accent-emerald-border)] text-[var(--text-primary)]'
                        : 'bg-transparent border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <div
                      className={`w-10 shrink-0 rounded-[8px] py-1 text-center border ${
                        active
                          ? 'bg-[var(--btn-emerald-bg)] text-white border-transparent'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <div
                        className={`text-[10px] font-semibold uppercase leading-none ${
                          active ? 'text-white/80' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {day.weekday}
                      </div>
                      <div className="font-mono-data text-xs font-bold mt-0.5 tabular-nums leading-none">
                        {day.shortDate.replace('Jan ', '')}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: meta.dotColor }}
                        />
                        <span
                          className={`text-xs font-semibold truncate ${
                            active
                              ? 'text-[var(--text-primary)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {day.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[var(--text-muted)]">
                        <span className="truncate">{meta.label}</span>
                        {noteCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 font-mono-data text-[var(--accent-emerald)] font-semibold shrink-0 tabular-nums">
                            <StickyNote className="w-3 h-3" />
                            {noteCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Detailed Day Canvas */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-5 min-w-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selectedDay.dateIso}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              {/* Primary Day Header & Operational Strip */}
              <section className="surface-card p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-data text-xs font-bold px-2.5 py-1 rounded-[8px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--text-primary)] tabular-nums">
                        Day {String(selectedDay.dayNumber).padStart(2, '0')} · {selectedDay.weekday}, {selectedDay.shortDate}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-[8px] border ${dayMeta.badgeClass}`}
                      >
                        {dayMeta.label}
                      </span>
                      <span className="font-mono-data text-xs text-[var(--text-muted)]">
                        Week {selectedDay.week}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                      {selectedDay.title}
                    </h2>
                  </div>

                  {selectedDay.dayType === 'arrival' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-[10px] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border border-[var(--accent-emerald-border)]">
                      <PlaneLanding className="w-4 h-4" strokeWidth={2} />
                      KIX → Noe Dorm
                    </span>
                  )}
                  {selectedDay.dayType === 'departure' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-[10px] bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-default)]">
                      <PlaneTakeoff className="w-4 h-4" strokeWidth={2} />
                      Noe Dorm → KIX
                    </span>
                  )}
                </div>

                {/* Operational Metrics Trio */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="surface-subtle p-3.5 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-default)] inline-flex items-center justify-center shrink-0">
                      <Clock
                        className="w-5 h-5 text-[var(--accent-vermilion)]"
                        strokeWidth={2}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Recommended Leave Dorm
                      </div>
                      <div className="font-mono-data text-base font-bold text-[var(--text-primary)] tabular-nums truncate">
                        {selectedDay.leaveDormTime ?? 'Flexible'}
                      </div>
                    </div>
                  </div>

                  <div className="surface-subtle p-3.5 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-default)] inline-flex items-center justify-center shrink-0">
                      <CalendarDays
                        className="w-5 h-5 text-[var(--accent-emerald)]"
                        strokeWidth={2}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Primary Base
                      </div>
                      <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                        {selectedDay.dayType === 'field-trip'
                          ? 'Setsunan Field Excursion'
                          : selectedDay.campusDay
                            ? 'Setsunan Neyagawa'
                            : 'Osaka / Kansai'}
                      </div>
                    </div>
                  </div>

                  <div className="surface-subtle p-3.5 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-default)] inline-flex items-center justify-center shrink-0">
                      <Wallet
                        className="w-5 h-5 text-[var(--accent-jr-blue)]"
                        strokeWidth={2}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Core Day Transit
                      </div>
                      <div className="font-mono-data text-sm font-bold text-[var(--text-primary)] tabular-nums truncate">
                        {selectedDay.commuteCostJpy > 0
                          ? `¥${selectedDay.commuteCostJpy.toLocaleString()} (≈₱${commutePhp.toLocaleString()})`
                          : selectedDay.dayType === 'field-trip'
                            ? 'Included in ¥85k'
                            : 'Depends on choice'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Weather / Preparation Tip */}
                {selectedDay.weatherTip && (
                  <div
                    className={`rounded-[10px] p-3.5 border flex items-start gap-3 text-sm ${
                      isCriticalCold
                        ? 'bg-[var(--accent-vermilion-soft)] border-[var(--accent-vermilion-border)] text-[var(--text-primary)]'
                        : 'bg-[var(--accent-amber-soft)] border-[var(--accent-amber-border)] text-[var(--text-primary)]'
                    }`}
                  >
                    {isCriticalCold ? (
                      <AlertTriangle
                        className="w-4 h-4 text-[var(--accent-vermilion)] shrink-0 mt-0.5"
                        strokeWidth={2.2}
                      />
                    ) : (
                      <ThermometerSnowflake
                        className="w-4 h-4 text-[var(--accent-amber)] shrink-0 mt-0.5"
                        strokeWidth={2.2}
                      />
                    )}
                    <p className="text-xs sm:text-sm leading-relaxed">
                      {selectedDay.weatherTip}
                    </p>
                  </div>
                )}
              </section>

              {/* On Sunday Jan 24, spotlight the Live Cohort Poll right at the top of the day! */}
              {selectedDay.hasFreeDayPoll && <FreeDayPoll />}

              {/* Official Setsunan Timetable */}
              <section
                aria-labelledby="official-timetable-heading"
                className="surface-card p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    id="official-timetable-heading"
                    className="text-base font-bold text-[var(--text-primary)]"
                  >
                    Official Setsunan Timetable
                  </h3>
                  <span className="font-mono-data text-xs text-[var(--text-muted)]">
                    JST (UTC+9)
                  </span>
                </div>

                <div className="divide-y divide-[var(--border-subtle)] rounded-[12px] border border-[var(--border-default)] overflow-hidden">
                  {selectedDay.officialSessions.map((session, sIdx) => {
                    const badge = getSessionKindBadge(session.kind);
                    return (
                      <div
                        key={`${selectedDay.dateIso}-session-${sIdx}`}
                        className="p-4 bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5"
                      >
                        <div className="sm:w-36 shrink-0">
                          <span className="font-mono-data text-xs font-bold px-2.5 py-1 rounded-[6px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)] inline-block tabular-nums">
                            {session.time}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                              {session.title}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-[6px] border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                            {session.instructor && (
                              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                                <GraduationCap
                                  className="w-3.5 h-3.5 text-[var(--accent-jr-blue)]"
                                  strokeWidth={2}
                                />
                                {session.instructor}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin
                                className="w-3.5 h-3.5 text-[var(--text-muted)]"
                                strokeWidth={2}
                              />
                              {session.location}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Curated Kansai Free-Time Plan + Personal Day Notes */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Curated Free-Time Plan */}
                <section
                  aria-labelledby="freetime-plan-heading"
                  className="xl:col-span-7 surface-card p-5 sm:p-6 space-y-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-emerald)]">
                      <Compass className="w-4 h-4" strokeWidth={2} />
                      <span>{selectedDay.freeTimePlan.area}</span>
                    </div>
                    <h3
                      id="freetime-plan-heading"
                      className="text-lg font-bold text-[var(--text-primary)]"
                    >
                      {selectedDay.freeTimePlan.headline}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {selectedDay.freeTimePlan.summary}
                    </p>
                  </div>

                  <ul className="space-y-2">
                    {selectedDay.freeTimePlan.highlights.map((hl) => (
                      <li
                        key={hl}
                        className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-emerald)] mt-2 shrink-0" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Transit Shortcut Box */}
                  <div className="surface-subtle p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <TrainFront
                        className="w-4 h-4 text-[var(--accent-emerald)] shrink-0 mt-0.5"
                        strokeWidth={2.2}
                      />
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-xs font-bold text-[var(--text-primary)]">
                          Transit Shortcut
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {selectedDay.freeTimePlan.transitShortcut}
                        </p>
                      </div>
                    </div>

                    {selectedDay.freeTimePlan.budgetTip && (
                      <p className="text-xs text-[var(--text-secondary)] pt-2 border-t border-[var(--border-subtle)]">
                        <strong className="text-[var(--text-primary)]">
                          Practical tip:
                        </strong>{' '}
                        {selectedDay.freeTimePlan.budgetTip}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {onNavigateTab && (
                        <button
                          type="button"
                          onClick={() => onNavigateTab('transit')}
                          className="btn-secondary"
                        >
                          <TrainFront className="w-4 h-4 text-[var(--accent-emerald)]" />
                          Open Transit Guide
                        </button>
                      )}
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          selectedDay.freeTimePlan.mapQuery
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary"
                      >
                        <ExternalLink className="w-4 h-4" />
                        View on Maps
                      </a>
                    </div>
                  </div>
                </section>

                {/* Personal Day Notes CRUD */}
                <div className="xl:col-span-5 min-w-0">
                  <DayNotesSection
                    tripDayIso={selectedDay.dateIso}
                    dayShortLabel={selectedDay.shortDate}
                  />
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Show Live Jan 24 Poll cleanly below on non-Jan-24 days too so students can vote anytime */}
          {!selectedDay.hasFreeDayPoll && (
            <div className="pt-2">
              <FreeDayPoll compactHeader />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
