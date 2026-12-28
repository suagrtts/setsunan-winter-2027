import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  Cloud,
  CloudRain,
  CloudSnow,
  Copy,
  CreditCard,
  ExternalLink,
  Luggage,
  MapPin,
  MessageSquare,
  Navigation,
  PlaneLanding,
  PlaneTakeoff,
  Printer,
  RotateCcw,
  Send,
  Sun,
  TrainFront,
  Wallet,
  Wind,
  X,
} from 'lucide-react';
import {
  ITINERARY_DAYS,
  KEY_LOCATIONS,
  PROGRAM_INFO,
  type AppTab,
  type ItineraryDay,
  type ToolkitSubTab,
} from '../data/tripData';
import { useTripStore, type ChecklistStateItem } from '../lib/store';
import { getAmbientContext, type AmbientActionKind } from '../lib/ambientContext';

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

const URGENCY_RANK: Record<ChecklistStateItem['urgency'], number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  standard: 3,
};

function sortByUrgency(items: ChecklistStateItem[]): ChecklistStateItem[] {
  return [...items].sort((a, b) => {
    const uDiff = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    if (uDiff !== 0) return uDiff;
    return a.dueDateIso.localeCompare(b.dueDateIso);
  });
}

function getHeroCtaMeta(
  item: ChecklistStateItem
): { label: string; kind: 'flywire' | 'external' | 'flight' | 'packing' | 'mark' } {
  if (item.opensFlywire) {
    return { label: 'Flywire ¥85,000 Guide', kind: 'flywire' };
  }
  if (item.itemKey === 'flight_itinerary') {
    return { label: 'Add Flight Details', kind: 'flight' };
  }
  if (item.itemKey === 'final_pack') {
    return { label: 'Open Packing List', kind: 'packing' };
  }
  if (item.actionUrl) {
    return { label: item.actionLabel ?? 'Open Link', kind: 'external' };
  }
  return { label: `Mark "${shortTaskName(item.title)}" Done`, kind: 'mark' };
}

function shortTaskName(title: string): string {
  const map: Record<string, string> = {
    'Install LINE & Add Naoki Ito': 'Install LINE',
    'Prepare ₱5,700 Visa Application Fee': 'Visa Fee',
    'Book CEB ⇄ KIX Flights & Travel Insurance': 'Flights & Insurance',
    'Complete Japanese Proficiency Pre-Survey': 'Pre-Survey',
    'Pay Program Fee (¥85,000 via Flywire)': 'Flywire ¥85,000',
    'Submit Flight Itinerary to Ms. Jessa & Setsunan': 'Flight Details',
    'Visit Japan Web, PH eTravel & 15-Day Japan eSIM': 'Digital Entry & eSIM',
    'Final Pack & Luggage Weigh-In': 'Final Pack',
  };
  return map[title] ?? (title.length > 26 ? `${title.slice(0, 25)}…` : title);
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

function getGreeting(displayName: string, nowMs: number): string {
  const hour = new Date(nowMs).getHours();
  const timeWord =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const clean = displayName.trim();
  const isGeneric =
    !clean || /^cit-u\s+(student|delegate)$/i.test(clean) || /^student$/i.test(clean);
  if (isGeneric) return timeWord;
  const firstName = clean.split(/\s+/)[0];
  return `${timeWord}, ${firstName}`;
}

function WeatherGlyph({ code }: { code: number }) {
  if (code === 0 || code === 1) {
    return <Sun className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />;
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return (
      <CloudSnow className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
    );
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) {
    return (
      <CloudRain className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
    );
  }
  if (code === 45 || code === 48) {
    return <Wind className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />;
  }
  return <Cloud className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />;
}

function FlightMeridianArc({
  arrivalFlight,
  countdown,
}: {
  arrivalFlight: string;
  countdown: CountdownParts;
}) {
  const statusChip =
    countdown.phase === 'upcoming'
      ? `${countdown.days}d ${String(countdown.hours).padStart(2, '0')}h to takeoff`
      : countdown.phase === 'active'
        ? `Day ${countdown.activeDay} of 13 in Osaka`
        : 'Trip completed';

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-mono-data text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            CEB
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">Cebu · PHT</div>
        </div>

        <div className="flex-1 min-w-[110px] px-2">
          <svg
            viewBox="0 0 240 42"
            fill="none"
            className="w-full h-9 overflow-visible"
            aria-label="Flight route from Cebu to Osaka Kansai Airport"
          >
            <path
              d="M 8 32 Q 120 -6 232 32"
              stroke="var(--border-strong)"
              strokeWidth="1.25"
              strokeDasharray="3 4"
              strokeLinecap="round"
            />
            <circle cx="8" cy="32" r="3" fill="var(--text-primary)" />
            <circle
              cx="232"
              cy="32"
              r="3.2"
              fill="var(--bg-surface)"
              stroke="var(--text-primary)"
              strokeWidth="1.75"
            />
            {/* Minimal monochrome airplane at arc apex */}
            <g transform="translate(120, 12) rotate(0)">
              <path
                d="M -6 0 L 6 0 M 0 -5 L 3 0 L 0 5 M -5 -2.5 L -3 0 L -5 2.5"
                stroke="var(--text-primary)"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </svg>
        </div>

        <div className="text-right">
          <div className="font-mono-data text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            KIX
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">Osaka · JST</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] font-mono-data">
        <span>2,970 km · ~4h 15m · +1h JST</span>
        <span>
          {arrivalFlight.trim() ? `${arrivalFlight.trim().toUpperCase()} · ` : ''}
          {statusChip}
        </span>
      </div>
    </div>
  );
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
    liveWeather,
    postCohortMessage,
    openPrintSheet,
    flywireDrawerOpen,
    openFlywireDrawer,
    closeFlywireDrawer,
    commandPaletteOpen,
    openAssistant,
    setActiveDayId,
    simulatedOsakaDay,
    setSimulatedOsakaDay,
    openGetMeHome,
    openCheckpointDeck,
    openReportModal,
  } = useTripStore();

  const shouldReduceMotion = useReducedMotion();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showAllOpen, setShowAllOpen] = useState(false);
  const [completedOpen, setCompletedOpen] = useState(false);
  const [justCompletedKeys, setJustCompletedKeys] = useState<string[]>([]);
  const [undoToast, setUndoToast] = useState<{ itemKey: string; label: string } | null>(null);
  const [flightOpen, setFlightOpen] = useState(false);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [flightShared, setFlightShared] = useState(false);
  const [flightSharing, setFlightSharing] = useState(false);
  const [dormKanjiOpen, setDormKanjiOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [flywireStepsDone, setFlywireStepsDone] = useState<number[]>([]);

  const settleTimersRef = useRef<Record<string, number>>({});
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const flightShareTimerRef = useRef<number | null>(null);
  const flightScrollTimerRef = useRef<number | null>(null);
  const flightSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      Object.values(settleTimersRef.current).forEach((t) => window.clearTimeout(t));
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (flightShareTimerRef.current) window.clearTimeout(flightShareTimerRef.current);
      if (flightScrollTimerRef.current) window.clearTimeout(flightScrollTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!flywireDrawerOpen && !dormKanjiOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || commandPaletteOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (dormKanjiOpen) setDormKanjiOpen(false);
        else closeFlywireDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeFlywireDrawer, commandPaletteOpen, dormKanjiOpen, flywireDrawerOpen]);

  const countdown = useMemo(() => getCountdownParts(nowMs), [nowMs]);

  // Active On-The-Ground Osaka Day: auto-activates Jan 17–29, 2027 OR via Preview toggle
  const osakaModeDay: ItineraryDay | null = useMemo(() => {
    if (simulatedOsakaDay) {
      return ITINERARY_DAYS.find((d) => d.dateIso === simulatedOsakaDay) ?? ITINERARY_DAYS[4];
    }
    if (countdown.phase === 'active') {
      return ITINERARY_DAYS[Math.max(0, Math.min(12, countdown.activeDay - 1))] ?? null;
    }
    return null;
  }, [countdown.activeDay, countdown.phase, simulatedOsakaDay]);

  const isPreviewingOsaka = Boolean(simulatedOsakaDay);
  const inOsakaMode = Boolean(osakaModeDay);

  const ambient = useMemo(
    () =>
      getAmbientContext({
        now: new Date(nowMs),
        liveWeather,
        simulatedOsakaDay,
        checklist,
        hasFlights: Boolean(profile.arrivalFlight.trim() || profile.departureFlight.trim()),
      }),
    [checklist, liveWeather, nowMs, profile.arrivalFlight, profile.departureFlight, simulatedOsakaDay]
  );

  const handleAmbientAction = (kind?: AmbientActionKind) => {
    if (!kind) return;
    if (kind === 'get_me_home') openGetMeHome();
    else if (kind === 'lens_train') openCheckpointDeck();
    else if (kind === 'transit') onNavigateTab('transit');
    else if (kind === 'itinerary') onNavigateTab('itinerary');
    else if (kind === 'packing') onNavigateTab('packing');
    else if (kind === 'checklist') {
      checklistSectionRef.current?.scrollIntoView({
        behavior: shouldReduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const handleTaskToggle = useCallback(
    (item: ChecklistStateItem) => {
      const willComplete = !item.isDone;
      toggleChecklistItem(item.itemKey);

      if (willComplete) {
        const settleMs = shouldReduceMotion ? 120 : 520;
        setJustCompletedKeys((prev) =>
          prev.includes(item.itemKey) ? prev : [...prev, item.itemKey]
        );
        if (settleTimersRef.current[item.itemKey]) {
          window.clearTimeout(settleTimersRef.current[item.itemKey]);
        }
        settleTimersRef.current[item.itemKey] = window.setTimeout(() => {
          setJustCompletedKeys((prev) => prev.filter((k) => k !== item.itemKey));
          delete settleTimersRef.current[item.itemKey];
        }, settleMs);

        setUndoToast({ itemKey: item.itemKey, label: shortTaskName(item.title) });
        if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => {
          setUndoToast(null);
          toastTimerRef.current = null;
        }, 4200);
      } else {
        // Unchecking clears any pending settle timer & matching undo toast
        if (settleTimersRef.current[item.itemKey]) {
          window.clearTimeout(settleTimersRef.current[item.itemKey]);
          delete settleTimersRef.current[item.itemKey];
        }
        setJustCompletedKeys((prev) => prev.filter((k) => k !== item.itemKey));
        setUndoToast((prev) => (prev?.itemKey === item.itemKey ? null : prev));
      }
    },
    [shouldReduceMotion, toggleChecklistItem]
  );

  const handleUndoToast = useCallback(() => {
    if (!undoToast) return;
    const target = checklist.find((c) => c.itemKey === undoToast.itemKey);
    if (target && target.isDone) {
      handleTaskToggle(target);
    }
    setUndoToast(null);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, [checklist, handleTaskToggle, undoToast]);

  const checklistModel = useMemo(() => {
    const total = checklist.length;
    const allOpen = sortByUrgency(checklist.filter((i) => !i.isDone));
    const allDone = checklist.filter((i) => i.isDone);
    const doneCount = allDone.length;
    const pct = total ? Math.round((doneCount / total) * 100) : 0;

    // Active list includes open tasks PLUS items currently in their ~520ms settling cross-off window
    const settlingSet = new Set(justCompletedKeys);
    const activeRail = sortByUrgency(
      checklist.filter((i) => !i.isDone || settlingSet.has(i.itemKey))
    );
    const settledDone = checklist.filter((i) => i.isDone && !settlingSet.has(i.itemKey));

    const nextUrgent = allOpen[0] ?? null;
    const flywireItem = checklist.find((i) => i.itemKey === 'flywire_fee') ?? null;

    return {
      total,
      doneCount,
      pct,
      allOpen,
      activeRail,
      settledDone,
      nextUrgent,
      flywireItem,
      allComplete: allOpen.length === 0,
    };
  }, [checklist, justCompletedKeys]);

  const visibleActiveTasks = useMemo(() => {
    if (showAllOpen) return checklistModel.activeRail;
    return checklistModel.activeRail.slice(0, 4);
  }, [checklistModel.activeRail, showAllOpen]);

  const hiddenOpenCount = Math.max(0, checklistModel.activeRail.length - visibleActiveTasks.length);

  const heroCta = useMemo(() => {
    if (!checklistModel.nextUrgent) return null;
    return {
      item: checklistModel.nextUrgent,
      ...getHeroCtaMeta(checklistModel.nextUrgent),
    };
  }, [checklistModel.nextUrgent]);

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
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // Ignore clipboard failure cleanly
    }
  };

  const toggleFlywireStep = (idx: number) => {
    setFlywireStepsDone((prev) =>
      prev.includes(idx) ? prev.filter((n) => n !== idx) : [...prev, idx]
    );
  };

  const openFlightConfigurator = () => {
    setFlightOpen(true);
    if (flightScrollTimerRef.current) window.clearTimeout(flightScrollTimerRef.current);
    flightScrollTimerRef.current = window.setTimeout(() => {
      flightSectionRef.current?.scrollIntoView({
        behavior: shouldReduceMotion ? 'auto' : 'smooth',
        block: 'center',
      });
      flightScrollTimerRef.current = null;
    }, 60);
  };

  const handleShareFlightToBoard = async () => {
    if (!flightEta.hasSavedFlights || flightSharing) return;
    setFlightSharing(true);
    try {
      const arrPart = profile.arrivalFlight.trim()
        ? `Arriving Jan 17 on ${profile.arrivalFlight.trim().toUpperCase()} (${profile.arrivalTime || '15:30'} JST)`
        : '';
      const depPart = profile.departureFlight.trim()
        ? `Departing Jan 29 on ${profile.departureFlight.trim().toUpperCase()} (${profile.departureTime || '16:45'} JST)`
        : '';
      const flightTag = [
        profile.arrivalFlight.trim()
          ? `Jan 17 · ${profile.arrivalFlight.trim().toUpperCase()} · ${profile.arrivalTime || '15:30'} KIX`
          : '',
        profile.departureFlight.trim()
          ? `Jan 29 · ${profile.departureFlight.trim().toUpperCase()} · ${profile.departureTime || '16:45'}`
          : '',
      ]
        .filter(Boolean)
        .join(' / ');

      await postCohortMessage({
        authorName: profile.displayName || 'CIT-U Student',
        tag: 'Flights',
        flightInfo: flightTag,
        body: [
          arrPart,
          depPart,
          'Happy to meet at KIX and ride the airport train to Noe together!',
        ]
          .filter(Boolean)
          .join('. '),
      });
      setFlightShared(true);
      if (flightShareTimerRef.current) window.clearTimeout(flightShareTimerRef.current);
      flightShareTimerRef.current = window.setTimeout(() => {
        setFlightShared(false);
        flightShareTimerRef.current = null;
      }, 3500);
    } finally {
      setFlightSharing(false);
    }
  };

  const greeting = useMemo(
    () => getGreeting(profile.displayName, nowMs),
    [nowMs, profile.displayName]
  );

  const weatherBounds = useMemo(() => {
    if (!liveWeather || liveWeather.daily.length === 0) return { min: 0, max: 12 };
    const min = Math.min(...liveWeather.daily.map((d) => d.minC));
    const max = Math.max(...liveWeather.daily.map((d) => d.maxC));
    return { min, max: max === min ? min + 1 : max };
  }, [liveWeather]);

  const checklistSectionRef = useRef<HTMLElement | null>(null);
  const flywireIsDone = Boolean(checklistModel.flywireItem?.isDone);

  return (
    <div className="space-y-8">
      {/* Row 1: Calm Spacious Hero + Dynamic Up Next */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        <div className="lg:col-span-7 min-w-0 surface-card p-5 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {inOsakaMode && osakaModeDay
                  ? `In Osaka · Day ${osakaModeDay.dayNumber} of 13 · ${osakaModeDay.weekday}, ${osakaModeDay.shortDate}`
                  : `${greeting} · ${PROGRAM_INFO.datesLabel} · Osaka`}
              </p>

              {countdown.phase !== 'active' && (
                <button
                  type="button"
                  onClick={() =>
                    setSimulatedOsakaDay(isPreviewingOsaka ? null : '2027-01-21')
                  }
                  className="min-h-[44px] -my-2 -mr-2 px-2.5 rounded-[8px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                >
                  {isPreviewingOsaka ? 'Back to Countdown' : 'Preview Osaka Day'}
                </button>
              )}
            </div>

            <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.03em] leading-[1.15] text-[var(--text-primary)]">
              {inOsakaMode && osakaModeDay
                ? osakaModeDay.title
                : 'Setsunan University Winter Program 2027'}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-[54ch] leading-relaxed">
              {inOsakaMode && osakaModeDay
                ? `${osakaModeDay.freeTimePlan.area} — ${osakaModeDay.freeTimePlan.headline}.`
                : 'Your deadlines, 13-day schedule, Osaka train directions from the dorm, and winter packing checklist.'}
            </p>
          </div>

          <div className="border-y border-[var(--border-subtle)] py-5 space-y-5">
            {inOsakaMode && osakaModeDay ? (
              <div className="space-y-4">
                {/* Inline Day Picker Strip while previewing Osaka Mode */}
                {isPreviewingOsaka && (
                  <div
                    role="tablist"
                    aria-label="Preview Osaka trip day"
                    className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-1"
                  >
                    {ITINERARY_DAYS.map((day) => {
                      const active = day.dateIso === osakaModeDay.dateIso;
                      return (
                        <button
                          key={day.dateIso}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSimulatedOsakaDay(day.dateIso)}
                          className={`min-h-[44px] px-2.5 rounded-[8px] text-xs font-mono-data shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] font-semibold'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          D{day.dayNumber} · {day.shortDate.replace('Jan ', '1/')}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Live Right-Now-In-Osaka Ambient Strip (pure monochrome, zero clutter) */}
                <div className="rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)]/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-mono-data text-[11px] text-[var(--text-muted)]">
                      Right Now in Osaka · {ambient.badge}
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
                      {ambient.headline}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {ambient.detail}
                    </p>
                  </div>
                  {ambient.actionLabel && ambient.actionKind && (
                    <button
                      type="button"
                      onClick={() => handleAmbientAction(ambient.actionKind)}
                      className="btn-secondary min-h-[44px] px-3 text-xs shrink-0 self-start sm:self-center"
                    >
                      {ambient.actionLabel}
                    </button>
                  )}
                </div>

                {/* Live On-The-Ground Morning / Class / Afternoon Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="surface-subtle p-3.5">
                    <div className="text-[11px] text-[var(--text-muted)]">Leave dorm</div>
                    <div className="font-mono-data text-base font-semibold text-[var(--text-primary)] mt-0.5">
                      {osakaModeDay.leaveDormTime ?? 'Flexible'}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {osakaModeDay.campusDay ? 'Noe → Neyagawashi' : 'No classes today'}
                    </div>
                  </div>
                  <div className="surface-subtle p-3.5">
                    <div className="text-[11px] text-[var(--text-muted)]">Main schedule</div>
                    <div className="text-xs font-semibold text-[var(--text-primary)] mt-1 line-clamp-2">
                      {osakaModeDay.officialSessions[0]?.title}
                    </div>
                  </div>
                  <div className="surface-subtle p-3.5">
                    <div className="text-[11px] text-[var(--text-muted)]">Afternoon plan</div>
                    <div className="text-xs font-semibold text-[var(--text-primary)] mt-1 line-clamp-2">
                      {osakaModeDay.freeTimePlan.area}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <FlightMeridianArc
                  arrivalFlight={profile.arrivalFlight}
                  countdown={countdown}
                />

                {countdown.phase === 'upcoming' && (
                  <div className="grid grid-cols-4 divide-x divide-[var(--border-subtle)] pt-4 border-t border-[var(--border-subtle)]">
                    {[
                      { label: 'Days', value: String(countdown.days).padStart(2, '0') },
                      { label: 'Hours', value: String(countdown.hours).padStart(2, '0') },
                      { label: 'Minutes', value: String(countdown.minutes).padStart(2, '0') },
                      { label: 'Seconds', value: String(countdown.seconds).padStart(2, '0') },
                    ].map((unit) => (
                      <div key={unit.label} className="px-1.5 sm:px-4 first:pl-0 last:pr-0 min-w-0">
                        <div className="font-mono-data text-xl sm:text-[28px] font-semibold text-[var(--text-primary)] leading-none">
                          {unit.value}
                        </div>
                        <div className="text-[11px] sm:text-xs text-[var(--text-muted)] mt-1.5 truncate">
                          {unit.label}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Monochrome 4-Segment Trip Progress Bar */}
            <div
              aria-label="Trip preparation summary"
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-4 border-t border-[var(--border-subtle)]"
            >
              {[
                {
                  id: 'tasks',
                  label: 'Tasks',
                  value: `${checklistModel.doneCount}/${checklistModel.total}`,
                  pct: checklistModel.pct,
                  onClick: () =>
                    checklistSectionRef.current?.scrollIntoView({
                      behavior: shouldReduceMotion ? 'auto' : 'smooth',
                      block: 'start',
                    }),
                },
                {
                  id: 'packing',
                  label: 'Packing',
                  value: `${packingStats.packed}/${packingStats.total}`,
                  pct: packingStats.total
                    ? Math.round((packingStats.packed / packingStats.total) * 100)
                    : 0,
                  onClick: () => onNavigateTab('packing'),
                },
                {
                  id: 'flights',
                  label: 'Flights',
                  value: flightEta.hasSavedFlights ? 'Added' : 'Pending',
                  pct: flightEta.hasSavedFlights ? 100 : 0,
                  onClick: openFlightConfigurator,
                },
                {
                  id: 'budget',
                  label: 'Budget',
                  value:
                    expenseStats.totalJpy > 0
                      ? `¥${expenseStats.totalJpy.toLocaleString()}`
                      : '¥0 spent',
                  pct: Math.min(100, Math.round((expenseStats.totalJpy / 85000) * 100)),
                  onClick: () => onNavigateTab('budget'),
                },
              ].map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={seg.onClick}
                  className="min-h-[48px] px-2.5 py-2 rounded-[8px] text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer flex flex-col justify-between gap-2"
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-[11px] text-[var(--text-muted)]">{seg.label}</span>
                    <span className="font-mono-data text-[11px] font-medium text-[var(--text-primary)] truncate">
                      {seg.value}
                    </span>
                  </div>
                  <div className="h-[2px] w-full bg-[var(--border-subtle)] overflow-hidden rounded-full">
                    <div
                      className="h-full bg-[var(--text-primary)] transition-all duration-200"
                      style={{ width: `${seg.pct}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic Primary CTA (tracks On-The-Ground Osaka Day OR #1 urgent open task) */}
          <div className="flex flex-wrap items-center gap-3">
            {inOsakaMode && osakaModeDay ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    openAssistant(
                      `Give me a practical game plan for Day ${osakaModeDay.dayNumber} (${osakaModeDay.weekday}, ${osakaModeDay.shortDate}): ${osakaModeDay.title}. Include exact train steps, what to wear, and Yen + PHP food tips around ${osakaModeDay.freeTimePlan.area}.`
                    )
                  }
                  className="btn-primary"
                >
                  <MessageSquare className="w-4 h-4" />
                  Ask AI about today
                </button>
                <button
                  type="button"
                  onClick={openGetMeHome}
                  className="btn-secondary"
                >
                  <Navigation className="w-4 h-4" />
                  Get Me Home
                </button>
                <button
                  type="button"
                  onClick={() => setDormKanjiOpen(true)}
                  className="btn-secondary"
                >
                  <MapPin className="w-4 h-4" />
                  Show Dorm Kanji
                </button>
                <button
                  type="button"
                  onClick={openReportModal}
                  className="btn-ghost text-xs sm:text-sm"
                >
                  <BookOpen className="w-4 h-4 text-[var(--text-muted)]" />
                  Night Recap & Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDayId(osakaModeDay.dateIso);
                    onNavigateTab('itinerary');
                  }}
                  className="btn-ghost text-xs sm:text-sm"
                >
                  Full day details
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                {heroCta ? (
                  heroCta.kind === 'flywire' ? (
                    <button type="button" onClick={openFlywireDrawer} className="btn-primary">
                      <CreditCard className="w-4 h-4" />
                      {heroCta.label}
                    </button>
                  ) : heroCta.kind === 'external' && heroCta.item.actionUrl ? (
                    <a
                      href={heroCta.item.actionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary"
                    >
                      {heroCta.label}
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  ) : heroCta.kind === 'flight' ? (
                    <button type="button" onClick={openFlightConfigurator} className="btn-primary">
                      <PlaneLanding className="w-4 h-4" />
                      {heroCta.label}
                    </button>
                  ) : heroCta.kind === 'packing' ? (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('packing')}
                      className="btn-primary"
                    >
                      <Luggage className="w-4 h-4" />
                      {heroCta.label}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleTaskToggle(heroCta.item)}
                      className="btn-primary"
                    >
                      <Check className="w-4 h-4" />
                      {heroCta.label}
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('itinerary')}
                    className="btn-primary"
                  >
                    View 13-Day Schedule
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {heroCta?.kind !== 'flywire' && (
                  <button
                    type="button"
                    onClick={openFlywireDrawer}
                    className="btn-ghost text-xs sm:text-sm"
                  >
                    {flywireIsDone ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[var(--accent-done)]" />
                        Flywire paid · View guide
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-4 h-4 text-[var(--text-muted)]" />
                        Flywire ¥85,000 guide
                      </>
                    )}
                  </button>
                )}

                {heroCta?.kind === 'flywire' && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('itinerary')}
                    className="btn-ghost"
                  >
                    View schedule
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={openPrintSheet}
                  className="btn-ghost text-xs sm:text-sm"
                >
                  <Printer className="w-4 h-4 text-[var(--text-muted)]" />
                  Pocket PDF
                </button>

                <button
                  type="button"
                  onClick={openReportModal}
                  className="btn-ghost text-xs sm:text-sm"
                >
                  <BookOpen className="w-4 h-4 text-[var(--text-muted)]" />
                  Night Recap & Report
                </button>
              </>
            )}
          </div>
        </div>

        {/* Dynamic Up Next Card (Today's Osaka Schedule in Osaka Mode OR #1 open task pre-trip) */}
        <div className="lg:col-span-5 min-w-0 surface-card p-5 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {inOsakaMode && osakaModeDay ? `Day ${osakaModeDay.dayNumber} Schedule` : 'Up Next'}
              </h2>
              {inOsakaMode && osakaModeDay ? (
                <span className="font-mono-data text-xs text-[var(--text-muted)]">
                  {osakaModeDay.weekday}, {osakaModeDay.shortDate}
                </span>
              ) : (
                checklistModel.nextUrgent && (
                  <span
                    className={`text-xs font-medium ${
                      checklistModel.nextUrgent.urgency === 'urgent'
                        ? 'text-[var(--accent-urgent)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {checklistModel.nextUrgent.dueLabel}
                  </span>
                )
              )}
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {inOsakaMode && osakaModeDay ? (
                <motion.div
                  key={`osaka-${osakaModeDay.dateIso}`}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-4"
                >
                  <ul className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                    {osakaModeDay.officialSessions.map((session, i) => (
                      <li key={i} className="py-2.5 flex items-baseline justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--text-primary)]">
                            {session.title}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {session.instructor ? `${session.instructor} · ` : ''}
                            {session.location}
                          </div>
                        </div>
                        <span className="font-mono-data text-[11px] text-[var(--text-secondary)] shrink-0">
                          {session.time}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="space-y-1">
                    <div className="text-xs font-medium text-[var(--text-muted)]">
                      Afternoon highlight
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {osakaModeDay.freeTimePlan.summary}
                    </p>
                  </div>
                </motion.div>
              ) : checklistModel.nextUrgent ? (
                <motion.div
                  key={checklistModel.nextUrgent.itemKey}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-3"
                >
                  <div className="text-lg font-semibold text-[var(--text-primary)] leading-snug">
                    {checklistModel.nextUrgent.title}
                  </div>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {checklistModel.nextUrgent.summary}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {checklistModel.nextUrgent.opensFlywire ? (
                      <button
                        type="button"
                        onClick={openFlywireDrawer}
                        className="btn-secondary"
                      >
                        Open payment steps
                      </button>
                    ) : checklistModel.nextUrgent.actionUrl ? (
                      <a
                        href={checklistModel.nextUrgent.actionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary"
                      >
                        {checklistModel.nextUrgent.actionLabel ?? 'Open link'}
                        <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      </a>
                    ) : checklistModel.nextUrgent.itemKey === 'flight_itinerary' ? (
                      <button
                        type="button"
                        onClick={openFlightConfigurator}
                        className="btn-secondary"
                      >
                        Add flight times
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => handleTaskToggle(checklistModel.nextUrgent!)}
                      className="btn-ghost"
                    >
                      <Check className="w-4 h-4" />
                      Mark done
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="all-set"
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-3 pt-1"
                >
                  <div className="flex items-center gap-2 text-lg font-semibold text-[var(--text-primary)]">
                    <Check className="w-5 h-5 text-[var(--accent-done)]" />
                    All set for Osaka
                  </div>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    All {checklistModel.total} pre-departure tasks are complete. Review your 13-day
                    schedule or check Osaka train directions anytime.
                  </p>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('itinerary')}
                      className="btn-secondary"
                    >
                      View schedule
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <button
                type="button"
                onClick={() => setWeatherOpen((v) => !v)}
                aria-expanded={weatherOpen}
                className="min-h-[44px] -my-2 -ml-2 px-2 rounded-[8px] inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer truncate"
              >
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {liveWeather
                    ? `Osaka now ${liveWeather.tempC}°C · ${liveWeather.condition}`
                    : 'Dorm · Noe Station · 1–9°C in Jan'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    weatherOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('transit')}
                className="min-h-[44px] inline-flex items-center px-2 -my-2 -mr-2 font-medium text-[var(--text-primary)] hover:underline shrink-0 cursor-pointer"
              >
                Trains & Maps →
              </button>
            </div>

            <AnimatePresence initial={false}>
              {weatherOpen && (
                <motion.div
                  initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={shouldReduceMotion ? undefined : { height: 0, opacity: 0 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="surface-subtle p-3.5 mt-1 space-y-2.5 text-xs">
                    {liveWeather ? (
                      <>
                        <div className="text-[var(--text-secondary)] leading-relaxed">
                          {liveWeather.layeringTip}
                        </div>
                        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-1">
                          {liveWeather.daily.map((d) => {
                            const span = Math.max(1, weatherBounds.max - weatherBounds.min);
                            const leftPct = Math.max(
                              0,
                              Math.round(((d.minC - weatherBounds.min) / span) * 100)
                            );
                            const widthPct = Math.max(
                              12,
                              Math.round(((d.maxC - d.minC) / span) * 100)
                            );
                            return (
                              <div
                                key={d.dateIso}
                                className="grid grid-cols-[40px_22px_28px_1fr_28px] items-center gap-2 py-1.5"
                              >
                                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                                  {d.weekday}
                                </span>
                                <WeatherGlyph code={d.weatherCode} />
                                <span className="font-mono-data text-[11px] text-[var(--text-muted)] text-right">
                                  {d.minC}°
                                </span>
                                <div className="h-[4px] rounded-full bg-[var(--border-default)] relative overflow-hidden">
                                  <div
                                    className="absolute top-0 bottom-0 rounded-full bg-[var(--text-primary)]"
                                    style={{
                                      left: `${leftPct}%`,
                                      width: `${Math.min(100 - leftPct, widthPct)}%`,
                                    }}
                                  />
                                </div>
                                <span className="font-mono-data text-[11px] font-semibold text-[var(--text-primary)]">
                                  {d.maxC}°
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className="text-[var(--text-secondary)]">
                        January Osaka averages 8–10°C daytime highs and 1–3°C at night. Pack thermal
                        base layers and a windproof coat for Uji and Awaji Island.
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Row 2: Before You Fly — Smart Urgency List + Settling Cross-Off + Collapsible Completed */}
      <section ref={checklistSectionRef} className="surface-card p-5 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Before You Fly
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Sorted by urgency — completed items cross off and move to Completed so what matters
              next rises to the top.
            </p>
          </div>
          <span className="font-mono-data text-xs text-[var(--text-muted)]">
            {checklistModel.doneCount} / {checklistModel.total} done
          </span>
        </div>

        {/* Clean thin monochrome progress bar */}
        <div className="h-[2px] w-full bg-[var(--border-subtle)] overflow-hidden mb-5">
          <motion.div
            className="h-full bg-[var(--text-primary)]"
            initial={false}
            animate={{ width: `${checklistModel.pct}%` }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>

        {/* Active Open Tasks (plus items currently settling after check-off) */}
        {visibleActiveTasks.length > 0 ? (
          <ul className="divide-y divide-[var(--border-subtle)]">
            <AnimatePresence initial={false}>
              {visibleActiveTasks.map((item, idx) => {
                const isSettlingDone = item.isDone;
                const isTopPriority = idx === 0 && !isSettlingDone;
                return (
                  <motion.li
                    key={item.itemKey}
                    layout={!shouldReduceMotion}
                    initial={shouldReduceMotion ? false : { opacity: 0, y: -4 }}
                    animate={{ opacity: isSettlingDone ? 0.55 : 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, height: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="py-3.5 first:pt-0 last:pb-0 overflow-hidden"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={item.isDone}
                        aria-label={`Mark "${item.title}" as ${item.isDone ? 'not done' : 'done'}`}
                        onClick={() => handleTaskToggle(item)}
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
                            className={`text-sm transition-colors ${
                              item.isDone
                                ? 'line-through text-[var(--text-muted)] font-normal'
                                : isTopPriority
                                  ? 'text-[var(--text-primary)] font-semibold'
                                  : 'text-[var(--text-primary)] font-medium'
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
                          onClick={openFlywireDrawer}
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
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        ) : (
          <div className="py-4 flex items-center gap-2.5 text-sm text-[var(--text-primary)]">
            <Check className="w-4 h-4 text-[var(--accent-done)] shrink-0" />
            <span className="font-medium">
              All {checklistModel.total} pre-departure tasks complete.
            </span>
          </div>
        )}

        {/* Show all remaining toggle (only when > 4 active open tasks exist) */}
        {checklistModel.activeRail.length > 4 && (
          <div className="pt-3.5 mt-3.5 border-t border-[var(--border-subtle)] flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowAllOpen((v) => !v)}
              className="btn-ghost -ml-3 text-xs text-[var(--text-primary)]"
            >
              {showAllOpen
                ? 'Show top 4'
                : `Show all ${checklistModel.activeRail.length} remaining`}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showAllOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {hiddenOpenCount > 0 && (
              <span className="text-xs text-[var(--text-muted)]">
                +{hiddenOpenCount} more later
              </span>
            )}
          </div>
        )}

        {/* Collapsible Completed (N) Drawer */}
        {checklistModel.settledDone.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setCompletedOpen((v) => !v)}
              aria-expanded={completedOpen || checklistModel.allComplete}
              className="w-full min-h-[44px] flex items-center justify-between text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[var(--accent-done)]" />
                <span>Completed ({checklistModel.settledDone.length})</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${
                  completedOpen || checklistModel.allComplete ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence initial={false}>
              {(completedOpen || checklistModel.allComplete) && (
                <motion.ul
                  initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={shouldReduceMotion ? undefined : { height: 0, opacity: 0 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden divide-y divide-[var(--border-subtle)] mt-1"
                >
                  {checklistModel.settledDone.map((item) => (
                    <li key={item.itemKey} className="py-2.5 first:pt-1 last:pb-0">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={true}
                          aria-label={`Uncheck "${item.title}"`}
                          onClick={() => handleTaskToggle(item)}
                          className="min-w-[44px] min-h-[44px] -ml-2.5 -my-2 inline-flex items-center justify-center rounded-[8px] shrink-0 cursor-pointer"
                        >
                          <span className="w-[18px] h-[18px] rounded-[5px] bg-[var(--ink-solid-bg)] border border-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] flex items-center justify-center">
                            <Check className="w-3 h-3" strokeWidth={2.6} />
                          </span>
                        </button>

                        <div className="flex-1 min-w-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <span className="text-sm line-through text-[var(--text-muted)]">
                            {item.title}
                          </span>
                          <span className="text-xs text-[var(--text-muted)]">{item.dueLabel}</span>
                        </div>

                        {item.opensFlywire && (
                          <button
                            type="button"
                            onClick={openFlywireDrawer}
                            className="btn-ghost text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                          >
                            View guide
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* Row 3: Collapsible Flight Times & Airport Transfer */}
      <section ref={flightSectionRef} className="surface-card overflow-hidden">
        <button
          type="button"
          onClick={() => setFlightOpen((v) => !v)}
          aria-expanded={flightOpen}
          className="w-full min-h-[60px] px-5 sm:px-8 py-4 flex items-center justify-between gap-3 sm:gap-4 text-left hover:bg-[var(--bg-subtle)]/50 transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Flight times & airport transfer
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
              {flightEta.hasSavedFlights
                ? `${profile.arrivalFlight || 'Jan 17'} → Dorm ~${flightEta.dormArrival} JST · Leave Jan 29 by ${flightEta.leaveDormBy} JST`
                : 'Add your flight times to see when you reach the dorm and when to leave for the airport'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] shrink-0">
            <span>{flightOpen ? 'Hide' : 'Add times'}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${flightOpen ? 'rotate-180' : ''}`}
            />
          </span>
        </button>

        <AnimatePresence initial={false}>
          {flightOpen && (
            <motion.div
              initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={shouldReduceMotion ? undefined : { height: 0, opacity: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="px-5 sm:px-8 pb-6 sm:pb-7 pt-4 border-t border-[var(--border-subtle)] space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                  <div className="surface-subtle p-4 space-y-3.5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                        <PlaneLanding className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                        Sun, Jan 17 · Landing in Osaka
                      </span>
                      <span className="font-mono-data text-[var(--text-muted)]">CEB → KIX</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                          Landing time (JST)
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
                        Airport train{' '}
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
                          Landing after 21:00 JST — let Naoki Ito on LINE and Dorm Reception (
                          <span className="font-mono-data">{KEY_LOCATIONS.dorm.phone}</span>) know
                          ahead of time.
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="surface-subtle p-4 space-y-3.5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                        <PlaneTakeoff className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                        Fri, Jan 29 · Flying Home
                      </span>
                      <span className="font-mono-data text-[var(--text-muted)]">KIX → CEB</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                          Flight time (JST)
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
                        Airport check-in{' '}
                        <span className="font-mono-data text-[var(--text-secondary)]">
                          {flightEta.kixArrivalTarget}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
                  <span>Send your flight details to Ms. Jessa by Jan 12, 2027</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {flightEta.hasSavedFlights && (
                      <button
                        type="button"
                        onClick={() => void handleShareFlightToBoard()}
                        disabled={flightSharing}
                        className="btn-secondary min-h-[44px] px-3 text-xs"
                      >
                        {flightShared ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[var(--accent-done)]" />
                            Posted to Group Board
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            {flightSharing ? 'Posting…' : 'Share flight to Group Board'}
                          </>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigateTab('toolkit', 'cohort')}
                      className="min-h-[44px] inline-flex items-center px-2 -my-2 -mr-2 font-medium text-[var(--text-primary)] hover:underline cursor-pointer"
                    >
                      Open Group Board →
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Row 4: Quiet 4-Column Quick Links */}
      <section aria-label="Trip sections" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('itinerary')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <CalendarDays className="w-[18px] h-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span className="font-mono-data text-xs text-[var(--text-muted)]">
              {pollVotes.length} {pollVotes.length === 1 ? 'vote' : 'votes'}
            </span>
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">Schedule & Poll</div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            13 days · Uji · Awaji · Jan 24
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('transit')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <TrainFront className="w-[18px] h-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span className="text-xs text-[var(--text-muted)]">Noe Station</span>
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">Trains & Maps</div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Airport · School bus · City routes
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('budget')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <Wallet className="w-[18px] h-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span className="font-mono-data text-xs text-[var(--text-muted)]">
              ¥1 = ₱{fxRate.toFixed(2)}
            </span>
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">Budget & Yen</div>
          <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
            {expenseStats.count > 0
              ? `¥${expenseStats.totalJpy.toLocaleString()} (~₱${expenseStats.totalPhp.toLocaleString()})`
              : 'Yen converter & trip expenses'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('packing')}
          className="surface-card p-5 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer"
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

      {/* Quiet Bottom-Right Undo Toast Pill (4s window after checking off a task) */}
      <AnimatePresence>
        {undoToast && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-[76px] lg:bottom-6 inset-x-3 sm:inset-x-auto sm:right-6 z-40 flex items-center justify-between gap-3 pl-4 pr-2 py-1.5 rounded-[12px] bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)]"
            style={{ boxShadow: 'var(--shadow-floating)' }}
          >
            <span className="text-xs font-medium">Completed: {undoToast.label}</span>
            <button
              type="button"
              onClick={handleUndoToast}
              className="min-h-[44px] px-3 rounded-[8px] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-80 transition-opacity cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Dorm Kanji Show-to-Driver Modal (from Osaka Day Mode) */}
      <AnimatePresence>
        {dormKanjiOpen && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dorm-kanji-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setDormKanjiOpen(false)}
              className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            />

            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-lg rounded-[18px] bg-white text-[#141413] p-6 sm:p-8 space-y-5"
              style={{ boxShadow: 'var(--shadow-modal)' }}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="text-xs font-medium text-[#575752]">
                  Show to Taxi Driver or Station Staff
                </div>
                <button
                  type="button"
                  onClick={() => setDormKanjiOpen(false)}
                  aria-label="Close Dorm Kanji card"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-[8px] text-[#575752] hover:bg-[#f3f3ef] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 border-y border-black/10 py-5">
                <div className="font-jp text-xs text-[#575752]">
                  この住所までお願いします。
                </div>
                <h2
                  id="dorm-kanji-title"
                  className="font-jp text-2xl sm:text-3xl font-bold leading-snug text-[#141413]"
                >
                  {KEY_LOCATIONS.dorm.nameJp}
                </h2>
                <div className="font-jp text-lg sm:text-xl font-semibold text-[#141413]">
                  {KEY_LOCATIONS.dorm.addressJp}
                </div>
                <div className="font-jp text-sm text-[#575752]">
                  {KEY_LOCATIONS.dorm.stationJp}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#575752]">
                <div>
                  <div className="font-medium text-[#141413]">{KEY_LOCATIONS.dorm.nameEn}</div>
                  <div className="font-mono-data mt-0.5">{KEY_LOCATIONS.dorm.phone}</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      'dorm-jp',
                      `${KEY_LOCATIONS.dorm.nameJp} ${KEY_LOCATIONS.dorm.addressJp}`
                    )
                  }
                  className="min-h-[44px] px-3.5 rounded-[10px] bg-[#141413] text-white font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'dorm-jp' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Japanese Address
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Slide-Over Flywire ¥85,000 Payment Guide */}
      <AnimatePresence>
        {flywireDrawerOpen && (
          <div
            className="fixed inset-0 z-[60] flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="flywire-drawer-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={closeFlywireDrawer}
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            />

            <motion.div
              initial={shouldReduceMotion ? { opacity: 0 } : { x: '100%' }}
              animate={shouldReduceMotion ? { opacity: 1 } : { x: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { x: '100%' }}
              transition={{ duration: shouldReduceMotion ? 0.1 : 0.22, ease: [0.22, 1, 0.36, 1] }}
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
                    Due{' '}
                    <span className="text-[var(--accent-urgent)] font-medium">
                      {PROGRAM_INFO.flywire.deadlineLabel}
                    </span>{' '}
                    · Send receipt screenshot to Ms. Jessa
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeFlywireDrawer}
                  aria-label="Close Flywire guide"
                  className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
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

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  <strong className="font-semibold text-[var(--text-primary)]">
                    Visa timing note:
                  </strong>{' '}
                  {PROGRAM_INFO.flywire.tip}
                </p>
              </div>

              <div className="px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3">
                {checklistModel.flywireItem && (
                  <button
                    type="button"
                    onClick={() => {
                      handleTaskToggle(checklistModel.flywireItem!);
                      if (!flywireIsDone) closeFlywireDrawer();
                    }}
                    className="btn-secondary"
                  >
                    {flywireIsDone ? (
                      <>
                        <RotateCcw className="w-4 h-4" />
                        Marked as Paid (Undo)
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        Mark Flywire Paid (¥85,000)
                      </>
                    )}
                  </button>
                )}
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
