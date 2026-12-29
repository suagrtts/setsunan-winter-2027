import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
  List,
  MessageSquare,
  Mic,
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
import {
  readUserJson,
  subscribeVaultHydrated,
  writeUserJson,
} from '../lib/userStorage';
import { downloadTripCalendarIcs } from '../lib/calendarExport';
import { FreeDayPoll } from './itinerary/FreeDayPoll';
import { DayNotesSection } from './itinerary/DayNotesSection';
import { HalfDayOptimizer } from './itinerary/HalfDayOptimizer';

interface ItineraryViewProps {
  onNavigateTab?: (tab: AppTab, subTab?: ToolkitSubTab) => void;
}

type DayFilterId = 'all' | 'classes' | 'trips-events' | 'free';
type ScheduleViewMode = 'day' | 'glance';

const JP_WEEKDAY_MAP: Record<string, string> = {
  Sun: '日',
  Mon: '月',
  Tue: '火',
  Wed: '水',
  Thu: '木',
  Fri: '金',
  Sat: '土',
};

function formatJapaneseDate(day: ItineraryDay): string {
  const num = Number.parseInt(day.shortDate.replace(/[^0-9]/g, ''), 10);
  const jpDay = JP_WEEKDAY_MAP[day.weekday] ?? '';
  if (!Number.isFinite(num)) return '';
  return `1月${num}日${jpDay ? ` (${jpDay})` : ''}`;
}

const DAY_FILTERS: { id: DayFilterId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'classes', label: 'Classes' },
  { id: 'trips-events', label: 'Trips & Events' },
  { id: 'free', label: 'Free Time' },
];

function readVisitedSpotsForUser(
  userId: string | null
): Record<string, boolean> {
  const raw = readUserJson<unknown>(userId, 'visited_spots', {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'boolean') clean[k] = v;
  }
  return clean;
}

function getDayCategoryLabel(dayType: ItineraryDay['dayType']): string {
  switch (dayType) {
    case 'field-trip':
      return 'Field Trip';
    case 'culture':
      return 'Cultural Activity';
    case 'graduation':
      return 'Presentation & Farewell';
    case 'free-day':
      return 'Free Day';
    case 'class':
      return 'Classes';
    case 'arrival':
      return 'Arrival';
    case 'departure':
      return 'Departure';
  }
}

function matchesDayFilter(day: ItineraryDay, filter: DayFilterId): boolean {
  if (filter === 'all') return true;
  if (filter === 'classes') {
    return (
      day.dayType === 'class' ||
      day.officialSessions.some((s) => s.kind === 'academic')
    );
  }
  if (filter === 'trips-events') {
    return (
      day.dayType === 'field-trip' ||
      day.dayType === 'culture' ||
      day.dayType === 'graduation'
    );
  }
  return (
    day.dayType === 'free-day' ||
    day.dayType === 'arrival' ||
    day.dayType === 'departure' ||
    day.officialSessions.some((s) =>
      s.title.toLowerCase().includes('free time')
    )
  );
}

function getSessionKindLabel(kind: OfficialSession['kind']): string | null {
  switch (kind) {
    case 'trip':
      return 'Field Trip';
    case 'culture':
      return 'Activity';
    case 'event':
      return 'Event';
    default:
      return null;
  }
}

export function ItineraryView({ onNavigateTab }: ItineraryViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const {
    user,
    dayNotes,
    pollVotes,
    fxRate,
    activeDayId,
    setActiveDayId,
    openAssistant,
    openPresentationCoach,
  } = useTripStore();

  const userId = user?.id ?? null;

  const [viewMode, setViewMode] = useState<ScheduleViewMode>('day');
  const [dayFilter, setDayFilter] = useState<DayFilterId>('all');
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => {
    if (
      activeDayId &&
      ITINERARY_DAYS.some((day) => day.dateIso === activeDayId)
    ) {
      return activeDayId;
    }
    return ITINERARY_DAYS[0].dateIso;
  });
  const [pollExpandedElsewhere, setPollExpandedElsewhere] = useState(false);
  const [calendarDownloaded, setCalendarDownloaded] = useState(false);
  const [visitedSpots, setVisitedSpots] = useState<Record<string, boolean>>(() =>
    readVisitedSpotsForUser(userId)
  );

  // Sync when deep-linked from Command Palette (⌘K)
  useEffect(() => {
    if (!activeDayId) return;
    if (ITINERARY_DAYS.some((d) => d.dateIso === activeDayId)) {
      setViewMode('day');
      setDayFilter('all');
      setSelectedDateIso(activeDayId);
    }
  }, [activeDayId]);

  // Re-hydrate per-user visited spots when account changes or vault sync completes
  useEffect(() => {
    setVisitedSpots(readVisitedSpotsForUser(userId));
    return subscribeVaultHydrated((hydratedUid) => {
      if (hydratedUid !== null && hydratedUid !== userId) return;
      setVisitedSpots(readVisitedSpotsForUser(userId));
    });
  }, [userId]);

  const filteredDays = useMemo(
    () => ITINERARY_DAYS.filter((day) => matchesDayFilter(day, dayFilter)),
    [dayFilter]
  );

  const selectedDayIndex = useMemo(() => {
    const idx = ITINERARY_DAYS.findIndex((d) => d.dateIso === selectedDateIso);
    return idx >= 0 ? idx : 0;
  }, [selectedDateIso]);

  const selectedDay = ITINERARY_DAYS[selectedDayIndex] ?? ITINERARY_DAYS[0];
  const dayCategoryLabel = getDayCategoryLabel(selectedDay.dayType);

  const selectDay = (dateIso: string) => {
    setSelectedDateIso(dateIso);
    setActiveDayId(dateIso);
  };

  const handleFilterChange = (nextFilter: DayFilterId) => {
    setDayFilter(nextFilter);
    const matching = ITINERARY_DAYS.filter((day) =>
      matchesDayFilter(day, nextFilter)
    );
    if (
      matching.length > 0 &&
      !matching.some((d) => d.dateIso === selectedDay.dateIso)
    ) {
      selectDay(matching[0].dateIso);
    }
  };

  const notesCountByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const note of dayNotes) {
      map[note.tripDay] = (map[note.tripDay] ?? 0) + 1;
    }
    return map;
  }, [dayNotes]);

  const handleJumpToFreeDay = () => {
    const freeDay = ITINERARY_DAYS.find((d) => d.hasFreeDayPoll);
    if (freeDay) {
      setViewMode('day');
      setDayFilter('all');
      selectDay(freeDay.dateIso);
    }
  };

  const handleOpenDayFromGlance = (dateIso: string) => {
    selectDay(dateIso);
    setViewMode('day');
  };

  const handleStepDay = (delta: number) => {
    const nextIdx = selectedDayIndex + delta;
    if (nextIdx < 0 || nextIdx >= ITINERARY_DAYS.length) return;
    setDayFilter('all');
    selectDay(ITINERARY_DAYS[nextIdx].dateIso);
  };

  const handleExportCalendar = () => {
    downloadTripCalendarIcs();
    setCalendarDownloaded(true);
    window.setTimeout(() => setCalendarDownloaded(false), 2400);
  };

  const toggleVisitedSpot = (dateIso: string, spotIdx: number) => {
    const key = `${dateIso}::${spotIdx}`;
    const next: Record<string, boolean> = {
      ...visitedSpots,
      [key]: !visitedSpots[key],
    };
    setVisitedSpots(next);
    writeUserJson(userId, 'visited_spots', next);
  };

  const visitedCountForDay = selectedDay.freeTimePlan.highlights.filter(
    (_hl, idx) => Boolean(visitedSpots[`${selectedDay.dateIso}::${idx}`])
  ).length;

  const handleAskAiPlanAfternoon = () => {
    const startFrom = selectedDay.campusDay
      ? 'Setsunan University (Neyagawa Campus) after classes'
      : 'Josho Gakuen International House (Noe Station)';
    const prompt = `Plan a practical afternoon and evening for ${selectedDay.weekday}, ${selectedDay.shortDate} (${selectedDay.title} — ${selectedDay.freeTimePlan.headline} in ${selectedDay.freeTimePlan.area}), starting from ${startFrom}. Include exact train/bus transfers, realistic timing, food stops with prices in Yen and PHP, and the easiest way back to Noe Station.`;
    openAssistant(prompt);
  };

  const commutePhp = Math.round(selectedDay.commuteCostJpy * fxRate);
  const isCriticalCold = Boolean(
    selectedDay.weatherTip?.toUpperCase().includes('CRITICAL')
  );

  const areaLabel =
    selectedDay.dayType === 'field-trip'
      ? 'Field Trip'
      : selectedDay.campusDay
        ? 'Setsunan University'
        : 'Osaka / Kansai';

  return (
    <div className="space-y-6 min-w-0">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
            13-Day Trip Schedule
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Jan 17 – Jan 29, 2027 · Setsunan classes, field trips, and afternoon ideas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Day View | 13-Day Glance Segmented Switcher */}
          <div
            role="tablist"
            aria-label="Schedule display mode"
            className="inline-flex items-center p-1 rounded-[10px] bg-[var(--bg-subtle)] border border-[var(--border-default)]"
          >
            {(
              [
                { id: 'day' as const, label: 'Day View', Icon: List },
                { id: 'glance' as const, label: '13-Day Glance', Icon: LayoutGrid },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = viewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(id)}
                  className={`relative min-h-[44px] px-3 rounded-[8px] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="schedule-view-mode-pill"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 520, damping: 38 }
                      }
                      className="absolute inset-0 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-default)]"
                      aria-hidden="true"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10" strokeWidth={1.9} />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={openPresentationCoach}
            className="btn-secondary"
          >
            <Mic className="w-4 h-4" strokeWidth={1.9} />
            <span>Jan 28 Speech Coach</span>
          </button>

          <button
            type="button"
            onClick={handleExportCalendar}
            className="btn-secondary"
          >
            {calendarDownloaded ? (
              <>
                <Check className="w-4 h-4 text-[var(--accent-done)]" strokeWidth={2.2} />
                <span>Calendar Downloaded</span>
              </>
            ) : (
              <>
                <CalendarPlus className="w-4 h-4" strokeWidth={1.9} />
                <span>Add to Calendar (.ics)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleJumpToFreeDay}
            className={
              selectedDay.hasFreeDayPoll && viewMode === 'day'
                ? 'btn-primary'
                : 'btn-secondary'
            }
          >
            <span>Jan 24 Group Poll</span>
            <span className="font-mono-data text-xs opacity-75 tabular-nums">
              ({pollVotes.length})
            </span>
          </button>

          {viewMode === 'day' && (
            <div className="inline-flex items-center rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden">
              <button
                type="button"
                disabled={selectedDayIndex === 0}
                onClick={() => handleStepDay(-1)}
                aria-label="Previous day"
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
                aria-label="Next day"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Quick Day Filters */}
      <div
        role="tablist"
        aria-label="Filter schedule days"
        className="flex flex-wrap items-center gap-2"
      >
        {DAY_FILTERS.map((f) => {
          const active = dayFilter === f.id;
          const count = ITINERARY_DAYS.filter((d) =>
            matchesDayFilter(d, f.id)
          ).length;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleFilterChange(f.id)}
              className={`min-h-[44px] px-3.5 rounded-[10px] text-xs sm:text-sm font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                active
                  ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{f.label}</span>
              <span className="font-mono-data text-xs opacity-70 tabular-nums">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 13-Day Glance Architectural Overview OR Detailed Day View */}
      {viewMode === 'glance' ? (
        <div className="space-y-8">
          {([1, 2] as const).map((weekNum) => {
            const weekDays = filteredDays.filter((d) => d.week === weekNum);
            if (weekDays.length === 0) return null;
            return (
              <section key={`glance-week-${weekNum}`} className="space-y-3">
                <div className="flex items-baseline justify-between gap-2 px-0.5">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Week {weekNum}
                  </h2>
                  <span className="font-mono-data text-xs text-[var(--text-muted)] tabular-nums">
                    {weekNum === 1 ? 'Jan 17 – Jan 24' : 'Jan 25 – Jan 29'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                  {weekDays.map((day) => {
                    const isSelected = day.dateIso === selectedDay.dateIso;
                    const dayVisited = day.freeTimePlan.highlights.filter(
                      (_hl, idx) => Boolean(visitedSpots[`${day.dateIso}::${idx}`])
                    ).length;
                    const primaryEvent =
                      day.officialSessions.find((s) => s.kind !== 'logistics')?.title ??
                      day.officialSessions[0]?.title ??
                      day.title;
                    const noteCount = notesCountByDate[day.dateIso] ?? 0;

                    return (
                      <button
                        key={`glance-${day.dateIso}`}
                        type="button"
                        onClick={() => handleOpenDayFromGlance(day.dateIso)}
                        className={`surface-card p-4 text-left flex flex-col justify-between gap-3.5 min-h-[168px] transition-colors cursor-pointer hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] ${
                          isSelected ? 'border-[var(--text-primary)] bg-[var(--bg-subtle)]' : ''
                        }`}
                      >
                        <div className="space-y-2 w-full">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-mono-data text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                              {day.weekday}, {day.shortDate}
                            </span>
                            <span className="font-jp text-[11px] text-[var(--text-muted)]">
                              {formatJapaneseDate(day)}
                            </span>
                          </div>

                          <div className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
                            {day.title}
                          </div>

                          <div className="space-y-1 text-xs text-[var(--text-secondary)]">
                            <p className="truncate">{primaryEvent}</p>
                            <p className="text-[var(--text-muted)] truncate">
                              Afternoon: {day.freeTimePlan.area}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] w-full">
                          <span>{getDayCategoryLabel(day.dayType)}</span>
                          <span className="font-mono-data tabular-nums">
                            {dayVisited}/{day.freeTimePlan.highlights.length} spots
                            {noteCount > 0 ? ` · ${noteCount}n` : ''}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <>
          {/* Mobile & Tablet Horizontal Date Rail */}
          <div className="lg:hidden">
        <div
          role="tablist"
          aria-label="Choose a trip day"
          className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {filteredDays.map((day) => {
            const active = day.dateIso === selectedDay.dateIso;
            const noteCount = notesCountByDate[day.dateIso] ?? 0;

            return (
              <button
                key={day.dateIso}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectDay(day.dateIso)}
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
                  {day.shortDate}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Vertical Date Rail */}
        <aside
          aria-label="13-day schedule list"
          className="hidden lg:block lg:col-span-4 xl:col-span-3 surface-card p-2 sticky top-20"
        >
          <div role="tablist" aria-orientation="vertical" className="space-y-0.5">
            {filteredDays.map((day, idx) => {
              const active = day.dateIso === selectedDay.dateIso;
              const noteCount = notesCountByDate[day.dateIso] ?? 0;
              const prevDay = idx > 0 ? filteredDays[idx - 1] : null;
              const showWeekHeader = idx === 0 || (prevDay && prevDay.week !== day.week);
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
                    onClick={() => selectDay(day.dateIso)}
                    className={`relative w-full min-h-[48px] px-3 py-2 rounded-[10px] text-left transition-colors flex items-center gap-3 cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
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
              {/* Day Header + Inline Info Strip */}
              <section className="surface-card p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
                      Day {String(selectedDay.dayNumber).padStart(2, '0')} · {selectedDay.weekday}, {selectedDay.shortDate}{' '}
                      <span className="font-jp">· {formatJapaneseDate(selectedDay)}</span> · Week {selectedDay.week} · {dayCategoryLabel}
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
                      <span>Directions</span>
                      <ArrowRight className="w-4 h-4" strokeWidth={1.9} />
                    </button>
                  )}
                </div>

                {/* Single Clean Inline Info Strip */}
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
                      Area
                    </span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {areaLabel}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-xs text-[var(--text-muted)]">
                      Est. fare
                    </span>
                    <span className="font-mono-data font-medium text-[var(--text-primary)] tabular-nums">
                      {selectedDay.commuteCostJpy > 0
                        ? `¥${selectedDay.commuteCostJpy.toLocaleString()}`
                        : selectedDay.dayType === 'field-trip'
                          ? 'Included'
                          : 'Depends on plan'}
                    </span>
                    {selectedDay.commuteCostJpy > 0 && (
                      <span className="font-mono-data text-xs text-[var(--text-muted)] tabular-nums">
                        (≈₱{commutePhp.toLocaleString()})
                      </span>
                    )}
                  </div>
                </div>

                {/* Quiet Weather / Prep Tip */}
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
                          Cold wind tip:
                        </span>
                      )}
                      {selectedDay.weatherTip.replace(/^CRITICAL COLD ALERT:\s*/i, '')}
                    </p>
                  </div>
                )}

                {/* Inline Jan 27 & Jan 28 Presentation Coach Launch Row */}
                {(selectedDay.dateIso === '2027-01-27' ||
                  selectedDay.dateIso === '2027-01-28') && (
                  <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-secondary)]">
                      {selectedDay.dateIso === '2027-01-27'
                        ? 'Presentation prep day — build your script and check your timing.'
                        : 'Final Presentation today (9:20–10:50) — run a quick warm-up before class.'}
                    </span>
                    <button
                      type="button"
                      onClick={openPresentationCoach}
                      className="btn-ghost shrink-0 -mr-2"
                    >
                      <span>Prepare & rehearse your Japanese speech</span>
                      <ArrowRight className="w-4 h-4" strokeWidth={1.9} />
                    </button>
                  </div>
                )}
              </section>

              {/* Show Jan 24 Group Poll upfront on Sunday Jan 24 */}
              {selectedDay.hasFreeDayPoll && <FreeDayPoll />}

              {/* Setsunan Class & Program Schedule */}
              <section
                aria-labelledby="official-timetable-heading"
                className="surface-card p-6 space-y-4"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h3
                    id="official-timetable-heading"
                    className="text-base font-semibold text-[var(--text-primary)]"
                  >
                    Setsunan Schedule
                  </h3>
                  <span className="font-mono-data text-xs text-[var(--text-muted)]">
                    Japan time (JST)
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

              {/* Interactive Afternoon Spot Checklist + Personal Day Notes */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <section
                  aria-labelledby="freetime-plan-heading"
                  className="xl:col-span-7 surface-card p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-medium text-[var(--text-muted)]">
                        Free-Time Idea · {selectedDay.freeTimePlan.area} ·{' '}
                        <span className="font-mono-data tabular-nums">
                          {visitedCountForDay} / {selectedDay.freeTimePlan.highlights.length} visited
                        </span>
                      </p>
                      <h3
                        id="freetime-plan-heading"
                        className="text-lg font-semibold text-[var(--text-primary)]"
                      >
                        {selectedDay.freeTimePlan.headline}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={handleAskAiPlanAfternoon}
                      className="btn-ghost shrink-0 -mr-2"
                    >
                      <MessageSquare className="w-4 h-4" strokeWidth={1.9} />
                      <span>Ask AI to plan this afternoon</span>
                    </button>
                  </div>

                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {selectedDay.freeTimePlan.summary}
                  </p>

                  {/* Checkable Afternoon Spots */}
                  <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                    {selectedDay.freeTimePlan.highlights.map((hl, idx) => {
                      const isChecked = Boolean(
                        visitedSpots[`${selectedDay.dateIso}::${idx}`]
                      );
                      return (
                        <li key={hl}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isChecked}
                            onClick={() => toggleVisitedSpot(selectedDay.dateIso, idx)}
                            className="w-full min-h-[44px] py-2.5 text-left flex items-start gap-3 hover:text-[var(--text-primary)] transition-colors cursor-pointer group"
                          >
                            <span
                              className={`mt-0.5 w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors ${
                                isChecked
                                  ? 'bg-[var(--ink-solid-bg)] border-transparent text-[var(--ink-solid-fg)]'
                                  : 'bg-[var(--bg-surface)] border-[var(--border-strong)] group-hover:border-[var(--text-primary)]'
                              }`}
                            >
                              {isChecked && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                            </span>
                            <span
                              className={`text-sm leading-snug ${
                                isChecked
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {hl}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Campus-Launch Half-Day Route Optimizer */}
                  <HalfDayOptimizer day={selectedDay} />

                  {/* How to Get There Box */}
                  <div className="surface-subtle p-4 space-y-3">
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-[var(--text-muted)]">
                        How to get there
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
                          Open Trains & Maps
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

                <div className="xl:col-span-5 min-w-0 space-y-2">
                  <DayNotesSection
                    tripDayIso={selectedDay.dateIso}
                    dayShortLabel={selectedDay.shortDate}
                  />
                  <p className="text-[11px] text-[var(--text-muted)] px-1">
                    Private · Only you can see your notes.
                  </p>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Collapsible Jan 24 Group Poll on Other Days */}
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
                    Jan 24 Group Poll
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    <span className="font-mono-data tabular-nums">
                      {pollVotes.length} {pollVotes.length === 1 ? 'vote' : 'votes'}
                    </span>{' '}
                    · Vote on where we should go on our free Sunday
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
        </>
      )}
    </div>
  );
}
