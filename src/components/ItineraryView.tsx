import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ThermometerSnowflake,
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

function getDayCategoryLabel(dayType: ItineraryDay['dayType']): string {
  switch (dayType) {
    case 'field-trip':
      return 'Official Field Trip';
    case 'culture':
      return 'Cultural Event';
    case 'graduation':
      return 'Presentation & Farewell';
    case 'free-day':
      return 'Full Free Day';
    case 'class':
      return 'Campus Classes';
    case 'arrival':
      return 'Arrival';
    case 'departure':
      return 'Departure';
  }
}

function getSessionKindLabel(kind: OfficialSession['kind']): string | null {
  switch (kind) {
    case 'trip':
      return 'Field Trip';
    case 'culture':
      return 'Culture';
    case 'event':
      return 'Program Event';
    default:
      return null;
  }
}

export function ItineraryView({ onNavigateTab }: ItineraryViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const { dayNotes, pollVotes, fxRate } = useTripStore();

  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [pollExpandedElsewhere, setPollExpandedElsewhere] = useState(false);

  const selectedDay = ITINERARY_DAYS[selectedDayIndex] ?? ITINERARY_DAYS[0];
  const dayCategoryLabel = getDayCategoryLabel(selectedDay.dayType);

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

  const baseLabel =
    selectedDay.dayType === 'field-trip'
      ? 'Setsunan Field Excursion'
      : selectedDay.campusDay
        ? 'Setsunan Neyagawa'
        : 'Osaka / Kansai';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
            13-Day Program Schedule
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Jan 17 – Jan 29, 2027 · Official Setsunan timetable, excursions, and Kansai afternoons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleJumpToFreeDay}
            className={
              selectedDay.hasFreeDayPoll ? 'btn-primary' : 'btn-secondary'
            }
          >
            <span>Sun Jan 24 Poll</span>
            <span className="font-mono-data text-xs opacity-75 tabular-nums">
              ({pollVotes.length})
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
              <ChevronLeft className="w-4 h-4" strokeWidth={2} />
            </button>
            <span className="font-mono-data text-xs font-medium px-3 text-[var(--text-secondary)] border-x border-[var(--border-subtle)] tabular-nums">
              {String(selectedDay.dayNumber).padStart(2, '0')} / 13
            </span>
            <button
              type="button"
              disabled={selectedDayIndex === ITINERARY_DAYS.length - 1}
              onClick={() => handleStepDay(1)}
              aria-label="Next trip day"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
        </div>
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
            const noteCount = notesCountByDate[day.dateIso] ?? 0;

            return (
              <button
                key={day.dateIso}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDayIndex(idx)}
                className={`shrink-0 min-h-[60px] min-w-[74px] px-3 py-2 rounded-[10px] border text-left transition-colors flex flex-col justify-between cursor-pointer ${
                  active
                    ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent'
                    : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span
                    className={`text-[11px] font-medium ${
                      active ? 'opacity-75' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {day.weekday}
                  </span>
                  {noteCount > 0 && (
                    <span className="font-mono-data text-[10px] opacity-80 tabular-nums">
                      ·{noteCount}
                    </span>
                  )}
                </div>
                <span className="font-mono-data text-sm font-semibold tabular-nums mt-1">
                  {day.shortDate.replace('Jan ', 'Jan ')}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Workspace: Quiet Vertical Sticky Rail (lg+) + Spacious Day Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Vertical 13-Day Rail */}
        <aside
          aria-label="13-day schedule navigation"
          className="hidden lg:block lg:col-span-4 xl:col-span-3 surface-card p-2 sticky top-20"
        >
          <div role="tablist" aria-orientation="vertical" className="space-y-0.5">
            {ITINERARY_DAYS.map((day, idx) => {
              const active = idx === selectedDayIndex;
              const noteCount = notesCountByDate[day.dateIso] ?? 0;
              const showWeekHeader = idx === 0 || day.dayNumber === 9;
              const subLabel = getDayCategoryLabel(day.dayType);

              return (
                <div key={day.dateIso}>
                  {showWeekHeader && (
                    <div
                      className={`px-3 pb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)] ${
                        idx === 0
                          ? 'pt-1.5'
                          : 'pt-3.5 mt-2 border-t border-[var(--border-subtle)]'
                      }`}
                    >
                      <span>Week {day.week}</span>
                      <span className="font-mono-data tabular-nums">
                        {day.week === 1 ? 'Jan 17–24' : 'Jan 25–29'}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedDayIndex(idx)}
                    className={`relative w-full min-h-[48px] px-3 py-2 rounded-[10px] text-left transition-colors flex items-center gap-3 cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {/* Crisp 2px neutral left indicator on active row */}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2.5 bottom-2.5 w-[2px] rounded-full bg-[var(--text-primary)]"
                      />
                    )}

                    <div
                      className={`w-10 shrink-0 rounded-[8px] py-1 text-center ${
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="text-[10px] font-medium uppercase leading-none text-[var(--text-muted)]">
                        {day.weekday}
                      </div>
                      <div className="font-mono-data text-xs font-semibold mt-1 tabular-nums leading-none">
                        {day.shortDate.replace('Jan ', '')}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-xs truncate ${
                          active
                            ? 'font-semibold text-[var(--text-primary)]'
                            : 'font-medium text-[var(--text-primary)]'
                        }`}
                      >
                        {day.title}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[var(--text-muted)]">
                        <span className="truncate">{subLabel}</span>
                        {noteCount > 0 && (
                          <span className="font-mono-data shrink-0 tabular-nums">
                            · {noteCount} {noteCount === 1 ? 'note' : 'notes'}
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
        <div className="lg:col-span-8 xl:col-span-9 space-y-6 min-w-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selectedDay.dateIso}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              {/* Clean Architectural Day Header + Single Inline Metadata Strip */}
              <section className="surface-card p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
                      Day {String(selectedDay.dayNumber).padStart(2, '0')} · {selectedDay.weekday}, {selectedDay.shortDate} · Week {selectedDay.week} · {dayCategoryLabel}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-semibold text-[var(--text-primary)]">
                      {selectedDay.title}
                    </h2>
                  </div>

                  {onNavigateTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('transit')}
                      className="btn-ghost shrink-0 -mr-2"
                    >
                      <span>Transit route</span>
                      <ArrowRight className="w-4 h-4" strokeWidth={1.9} />
                    </button>
                  )}
                </div>

                {/* Single Clean Inline Operational Strip (replaces 3 boxed cards) */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-4 border-t border-[var(--border-subtle)] text-sm">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs text-[var(--text-muted)]">
                      Leave dorm
                    </span>
                    <span className="font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                      {selectedDay.leaveDormTime ?? 'Flexible'}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-xs text-[var(--text-muted)]">
                      Base
                    </span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {baseLabel}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-xs text-[var(--text-muted)]">
                      Core transit
                    </span>
                    <span className="font-mono-data font-medium text-[var(--text-primary)] tabular-nums">
                      {selectedDay.commuteCostJpy > 0
                        ? `¥${selectedDay.commuteCostJpy.toLocaleString()}`
                        : selectedDay.dayType === 'field-trip'
                          ? 'Included'
                          : 'Varies'}
                    </span>
                    {selectedDay.commuteCostJpy > 0 && (
                      <span className="font-mono-data text-xs text-[var(--text-muted)] tabular-nums">
                        (≈₱{commutePhp.toLocaleString()})
                      </span>
                    )}
                  </div>
                </div>

                {/* Quiet Inline Weather / Prep Note (NO glowing tinted box) */}
                {selectedDay.weatherTip && (
                  <div className="flex items-start gap-2.5 pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] leading-relaxed">
                    {isCriticalCold ? (
                      <AlertTriangle
                        className="w-4 h-4 text-[var(--accent-urgent)] shrink-0 mt-0.5"
                        strokeWidth={2}
                      />
                    ) : (
                      <ThermometerSnowflake
                        className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5"
                        strokeWidth={1.9}
                      />
                    )}
                    <p>
                      {isCriticalCold && (
                        <span className="font-semibold text-[var(--accent-urgent)] mr-1">
                          Cold wind note:
                        </span>
                      )}
                      {selectedDay.weatherTip.replace(/^CRITICAL COLD ALERT:\s*/i, '')}
                    </p>
                  </div>
                )}
              </section>

              {/* Spotlight Live Cohort Poll upfront on Sun Jan 24 */}
              {selectedDay.hasFreeDayPoll && <FreeDayPoll />}

              {/* Official Setsunan Timetable */}
              <section
                aria-labelledby="official-timetable-heading"
                className="surface-card p-6 space-y-4"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h3
                    id="official-timetable-heading"
                    className="text-base font-semibold text-[var(--text-primary)]"
                  >
                    Official Setsunan Timetable
                  </h3>
                  <span className="font-mono-data text-xs text-[var(--text-muted)]">
                    JST (UTC+9)
                  </span>
                </div>

                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {selectedDay.officialSessions.map((session, sIdx) => {
                    const kindLabel = getSessionKindLabel(session.kind);
                    return (
                      <div
                        key={`${selectedDay.dateIso}-session-${sIdx}`}
                        className="py-4 first:pt-4 last:pb-0 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6"
                      >
                        <div className="sm:w-32 shrink-0 font-mono-data text-xs font-medium text-[var(--text-muted)] tabular-nums">
                          {session.time}
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm sm:text-base font-medium text-[var(--text-primary)]">
                              {session.title}
                            </span>
                            {kindLabel && (
                              <span className="chip-neutral">{kindLabel}</span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {session.instructor && (
                              <span className="text-[var(--text-secondary)] font-medium">
                                {session.instructor}
                              </span>
                            )}
                            {session.instructor && ' · '}
                            <span>{session.location}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Curated Kansai Free-Time Plan + Personal Day Notes */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <section
                  aria-labelledby="freetime-plan-heading"
                  className="xl:col-span-7 surface-card p-6 space-y-4"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[var(--text-muted)]">
                      Free-Time Plan · {selectedDay.freeTimePlan.area}
                    </p>
                    <h3
                      id="freetime-plan-heading"
                      className="text-lg font-semibold text-[var(--text-primary)]"
                    >
                      {selectedDay.freeTimePlan.headline}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed pt-0.5">
                      {selectedDay.freeTimePlan.summary}
                    </p>
                  </div>

                  <ul className="space-y-2 pt-1">
                    {selectedDay.freeTimePlan.highlights.map((hl) => (
                      <li
                        key={hl}
                        className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)] mt-2 shrink-0" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Quiet Neutral Transit Shortcut */}
                  <div className="surface-subtle p-4 space-y-3">
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-[var(--text-muted)]">
                        Transit shortcut
                      </div>
                      <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                        {selectedDay.freeTimePlan.transitShortcut}
                      </p>
                    </div>

                    {selectedDay.freeTimePlan.budgetTip && (
                      <p className="text-xs text-[var(--text-secondary)] pt-2.5 border-t border-[var(--border-subtle)]">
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
                          Open Transit Guide
                        </button>
                      )}
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          selectedDay.freeTimePlan.mapQuery
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost"
                      >
                        <span>View on Maps</span>
                        <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.9} />
                      </a>
                    </div>
                  </div>
                </section>

                <div className="xl:col-span-5 min-w-0">
                  <DayNotesSection
                    tripDayIso={selectedDay.dateIso}
                    dayShortLabel={selectedDay.shortDate}
                  />
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Progressive Disclosure for Jan 24 Poll on Non-Free Days */}
          {!selectedDay.hasFreeDayPoll && (
            <div className="surface-card overflow-hidden">
              <button
                type="button"
                aria-expanded={pollExpandedElsewhere}
                onClick={() => setPollExpandedElsewhere((prev) => !prev)}
                className="w-full min-h-[56px] px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    Sunday, Jan 24 Free Day Cohort Poll
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    <span className="font-mono-data tabular-nums">
                      {pollVotes.length} {pollVotes.length === 1 ? 'vote' : 'votes'}
                    </span>{' '}
                    · USJ vs. Nara + Shinsekai vs. West Kyoto
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] shrink-0">
                  <span>{pollExpandedElsewhere ? 'Hide' : 'Vote'}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-150 ${
                      pollExpandedElsewhere ? 'rotate-180' : ''
                    }`}
                    strokeWidth={1.9}
                  />
                </span>
              </button>

              {pollExpandedElsewhere && (
                <div className="border-t border-[var(--border-subtle)] p-2">
                  <FreeDayPoll compactHeader />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
