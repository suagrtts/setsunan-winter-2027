import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Bus,
  Compass,
  CreditCard,
  ExternalLink,
  Footprints,
  MapPin,
  Maximize2,
  Navigation,
  Store,
  TrainFront,
} from 'lucide-react';
import {
  ARRIVAL_ROUTE_STEPS,
  COMMUTE_ROUTE_STEPS,
  DORM_NEIGHBORHOOD,
  FREE_TIME_ROUTES,
  KEY_LOCATIONS,
  type FreeTimeRoute,
  type TransitStep,
} from '../data/tripData';
import { useTripStore } from '../lib/store';
import {
  KanjiAddressModal,
  type KanjiLocationKey,
} from './transit/KanjiAddressModal';
import { CommuteCalculator } from './transit/CommuteCalculator';

type RouteTab = 'arrival' | 'commute' | 'freetime';
type AreaFilter = 'All' | FreeTimeRoute['area'];

const AREA_FILTERS: AreaFilter[] = ['All', 'Osaka', 'Kyoto', 'Nara', 'Kobe'];

const QUICK_KANJI_CARDS: { key: KanjiLocationKey; shortEn: string; jp: string }[] = [
  { key: 'dorm', shortEn: 'Dormitory', jp: '国際学生宿舎' },
  { key: 'campus', shortEn: 'Setsunan Campus', jp: '摂南大学' },
  { key: 'neyagawashi', shortEn: 'Neyagawashi Stop #3', jp: '寝屋川市駅 西口' },
  { key: 'kix', shortEn: 'Kansai Airport', jp: '関西国際空港' },
];

function getToneStyles(tone: TransitStep['lineTone']) {
  switch (tone) {
    case 'jr':
      return {
        nodeBg: '#0b5ea8',
        pillClass:
          'bg-[var(--accent-jr-blue-soft)] text-[var(--accent-jr-blue)] border-[var(--accent-jr-blue-border)]',
        trackColor: 'var(--accent-jr-blue-border)',
      };
    case 'emerald':
      return {
        nodeBg: 'var(--btn-emerald-bg)',
        pillClass:
          'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border-[var(--accent-emerald-border)]',
        trackColor: 'var(--accent-emerald-border)',
      };
    case 'amber':
      return {
        nodeBg: '#8f5600',
        pillClass:
          'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]',
        trackColor: 'var(--accent-amber-border)',
      };
    default:
      return {
        nodeBg: '#474e5c',
        pillClass:
          'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-default)]',
        trackColor: 'var(--border-default)',
      };
  }
}

function getOperatorIcon(operator: TransitStep['operator']) {
  switch (operator) {
    case 'IC Card':
      return CreditCard;
    case 'Keihan Bus':
      return Bus;
    case 'Walk':
      return Footprints;
    default:
      return TrainFront;
  }
}

function RailwayStepTimeline({ steps }: { steps: TransitStep[] }) {
  return (
    <ol className="space-y-0">
      {steps.map((step, idx) => {
        const tone = getToneStyles(step.lineTone);
        const Icon = getOperatorIcon(step.operator);
        const isLast = idx === steps.length - 1;

        return (
          <li key={step.stepNumber} className="relative flex gap-3.5 sm:gap-4 pb-5 last:pb-0">
            {/* Railway Track Spine & Station Node */}
            <div className="flex flex-col items-center shrink-0 w-9">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-white font-mono-data text-xs font-bold shrink-0 z-10 border-2 border-[var(--bg-surface)]"
                style={{ backgroundColor: tone.nodeBg }}
              >
                {String(step.stepNumber).padStart(2, '0')}
              </div>
              {!isLast && (
                <div
                  className="w-[3px] flex-1 mt-1 rounded-full"
                  style={{ backgroundColor: tone.trackColor }}
                />
              )}
            </div>

            {/* Step Content Card */}
            <div className="flex-1 min-w-0 rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {step.lineCode && (
                    <span
                      className={`font-mono-data text-[11px] font-bold px-2 py-0.5 rounded-[6px] border ${tone.pillClass}`}
                    >
                      {step.lineCode}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    <Icon className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={2} />
                    {step.lineName}
                  </span>
                </div>

                <div className="flex items-center gap-2 font-mono-data text-xs tabular-nums">
                  <span className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-subtle)] text-[var(--text-primary)] font-semibold border border-[var(--border-subtle)]">
                    {step.durationMin}
                  </span>
                  {step.fareJpy && (
                    <span className="px-2 py-0.5 rounded-[6px] bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                      {step.fareJpy}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                <span>{step.from}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                <span className="text-[var(--text-primary)]">{step.to}</span>
              </div>

              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                {step.instruction}
              </p>

              {step.alert && (
                <div className="rounded-[8px] px-3 py-2.5 bg-[var(--accent-vermilion-soft)] border border-[var(--accent-vermilion-border)] flex items-start gap-2 text-xs font-semibold text-[var(--accent-vermilion)]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={2.2} />
                  <span>{step.alert}</span>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function TransitView() {
  const prefersReducedMotion = useReducedMotion();
  const { fxRate } = useTripStore();

  const [activeTab, setActiveTab] = useState<RouteTab>('arrival');
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('All');
  const [kanjiModalKey, setKanjiModalKey] = useState<KanjiLocationKey | null>(null);

  const filteredRoutes = useMemo(() => {
    if (areaFilter === 'All') return FREE_TIME_ROUTES;
    return FREE_TIME_ROUTES.filter((r) => r.area === areaFilter);
  }, [areaFilter]);

  const arrivalPhp = Math.round(1400 * fxRate);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
          Kansai Transit Navigator
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Station exits, boarding car rules, daily Setsunan commute timing, and full-screen Japanese address cards.
        </p>
      </div>

      {/* Show-to-Staff / Taxi Kanji Cards Quick Strip */}
      <section
        aria-labelledby="kanji-quick-heading"
        className="surface-card p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Maximize2 className="w-4 h-4 text-[var(--accent-emerald)]" strokeWidth={2.2} />
            <h2
              id="kanji-quick-heading"
              className="text-sm font-bold text-[var(--text-primary)]"
            >
              Show-to-Staff / Taxi Japanese Address Cards
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            Tap any card for full-screen Kanji & one-tap copy
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {QUICK_KANJI_CARDS.map((card) => (
            <button
              key={card.key}
              type="button"
              onClick={() => setKanjiModalKey(card.key)}
              className="min-h-[56px] px-3.5 py-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] hover:border-[var(--accent-emerald)] hover:bg-[var(--accent-emerald-soft)] text-left transition-colors flex flex-col justify-center cursor-pointer group"
            >
              <span className="text-xs font-bold text-[var(--text-primary)] flex items-center justify-between gap-1">
                <span className="truncate">{card.shortEn}</span>
                <Maximize2
                  className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent-emerald)] shrink-0"
                  strokeWidth={2}
                />
              </span>
              <span className="font-jp text-sm font-semibold text-[var(--accent-emerald)] truncate mt-0.5">
                {card.jp}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Interactive Route Tabs */}
      <div
        role="tablist"
        aria-label="Transit route guides"
        className="inline-flex flex-wrap items-center p-1.5 rounded-[14px] bg-[var(--bg-subtle)] border border-[var(--border-default)] gap-1 w-full sm:w-auto"
      >
        {[
          {
            id: 'arrival' as const,
            label: 'Airport Arrival (KIX → Dorm)',
            short: 'KIX → Dorm',
          },
          {
            id: 'commute' as const,
            label: 'Daily Campus Commute',
            short: 'Campus Commute',
          },
          {
            id: 'freetime' as const,
            label: 'Kansai Free-Time Routes',
            short: 'Kansai Free-Time',
          },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] flex-1 sm:flex-initial px-4 rounded-[10px] text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.short}</span>
            </button>
          );
        })}
      </div>

      {/* Active Route Tab Panel */}
      <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'arrival' && (
          <motion.div
            key="tab-arrival"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            {/* Railway Schematic Header */}
            <section className="surface-card p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                    Kansai Airport (KIX) → International House (Noe)
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Standard JR Kansai Airport Rapid + Keihan Main Line Local route to Exit 1.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 font-mono-data tabular-nums">
                  <span className="px-3 py-1.5 rounded-[8px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-xs font-bold text-[var(--text-primary)]">
                    ~75–85 min
                  </span>
                  <span className="px-3 py-1.5 rounded-[8px] bg-[var(--accent-emerald-soft)] border border-[var(--accent-emerald-border)] text-xs font-bold text-[var(--accent-emerald)]">
                    ~¥1,400 (≈₱{arrivalPhp.toLocaleString()})
                  </span>
                </div>
              </div>

              {/* Station-to-Station Line Schematic */}
              <div className="surface-subtle p-3.5 overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-2 min-w-max text-xs font-semibold">
                  <span className="px-2.5 py-1 rounded-[6px] bg-[#0b5ea8] text-white font-mono-data">
                    KIX
                  </span>
                  <span className="font-mono-data text-[11px] text-[var(--accent-jr-blue)]">
                    — JR Rapid (Cars 1–4) →
                  </span>
                  <span className="px-2.5 py-1 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-primary)]">
                    Tennoji
                  </span>
                  <span className="font-mono-data text-[11px] text-[var(--accent-jr-blue)]">
                    — JR Loop (Tsuruhashi) →
                  </span>
                  <span className="px-2.5 py-1 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-primary)]">
                    Kyobashi
                  </span>
                  <span className="font-mono-data text-[11px] text-[var(--accent-emerald)]">
                    — Keihan Local (KH04→05) →
                  </span>
                  <span className="px-2.5 py-1 rounded-[6px] bg-[var(--btn-emerald-bg)] text-white">
                    Noe Exit 1
                  </span>
                  <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
                    — 400m →
                  </span>
                  <span className="px-2.5 py-1 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-primary)]">
                    Dormitory
                  </span>
                </div>
              </div>

              {/* Two Critical Car & Train Boarding Warnings */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-[10px] p-3.5 bg-[var(--accent-vermilion-soft)] border border-[var(--accent-vermilion-border)] flex items-start gap-2.5">
                  <AlertTriangle
                    className="w-4 h-4 text-[var(--accent-vermilion)] shrink-0 mt-0.5"
                    strokeWidth={2.2}
                  />
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-[var(--accent-vermilion)]">
                      JR Rapid: Board Cars 1–4 ONLY
                    </div>
                    <p className="text-[var(--text-secondary)]">
                      Cars 5–8 decouple at Hineno Station and head south toward Wakayama instead of Tennoji/Osaka.
                    </p>
                  </div>
                </div>

                <div className="rounded-[10px] p-3.5 bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] flex items-start gap-2.5">
                  <AlertTriangle
                    className="w-4 h-4 text-[var(--accent-amber)] shrink-0 mt-0.5"
                    strokeWidth={2.2}
                  />
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-[var(--accent-amber)]">
                      Keihan at Kyobashi: LOCAL (普通) ONLY
                    </div>
                    <p className="text-[var(--text-secondary)]">
                      Express, Sub-Express, and Limited Express skip Noe Station (KH05). Board Local for 1 stop.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Vertical Step-by-Step Timeline */}
            <section className="surface-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Step-by-Step Arrival Sequence
                </h3>
                <button
                  type="button"
                  onClick={() => setKanjiModalKey('dorm')}
                  className="btn-secondary"
                >
                  <Maximize2 className="w-4 h-4 text-[var(--accent-emerald)]" />
                  Dorm Kanji Card
                </button>
              </div>
              <RailwayStepTimeline steps={ARRIVAL_ROUTE_STEPS} />
            </section>
          </motion.div>
        )}

        {activeTab === 'commute' && (
          <motion.div
            key="tab-commute"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            {/* Interactive Target Arrival Calculator + Bus Stop #3 + Cost Tracker */}
            <CommuteCalculator />

            {/* Vertical Step-by-Step Daily Commute Sequence */}
            <section className="surface-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    Daily Commute Sequence (Noe KH05 → Neyagawashi KH17 → Setsunan)
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Total travel ~43 min door-to-door (~60–70 min with morning bus queue buffer).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setKanjiModalKey('neyagawashi')}
                    className="btn-secondary"
                  >
                    <Bus className="w-4 h-4 text-[var(--accent-amber)]" />
                    Stop #3 Kanji
                  </button>
                  <button
                    type="button"
                    onClick={() => setKanjiModalKey('campus')}
                    className="btn-secondary"
                  >
                    <Maximize2 className="w-4 h-4 text-[var(--accent-emerald)]" />
                    Campus Kanji
                  </button>
                </div>
              </div>
              <RailwayStepTimeline steps={COMMUTE_ROUTE_STEPS} />
            </section>
          </motion.div>
        )}

        {activeTab === 'freetime' && (
          <motion.div
            key="tab-freetime"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            {/* Area Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter Kansai destinations by city"
                className="flex flex-wrap items-center gap-2"
              >
                {AREA_FILTERS.map((area) => {
                  const active = areaFilter === area;
                  const count =
                    area === 'All'
                      ? FREE_TIME_ROUTES.length
                      : FREE_TIME_ROUTES.filter((r) => r.area === area).length;
                  return (
                    <button
                      key={area}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setAreaFilter(area)}
                      className={`min-h-[44px] px-4 rounded-[10px] text-xs sm:text-sm font-semibold border transition-colors inline-flex items-center gap-2 cursor-pointer ${
                        active
                          ? 'bg-[var(--btn-emerald-bg)] text-white border-transparent'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{area}</span>
                      <span
                        className={`font-mono-data text-[11px] px-1.5 py-0.5 rounded-[6px] tabular-nums ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <span className="text-xs text-[var(--text-muted)]">
                All fares & times measured one-way from Keihan Noe Station (KH05)
              </span>
            </div>

            {/* Route Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredRoutes.map((route) => {
                const phpApprox = Math.round(route.fareJpy * fxRate);
                const isDirectKeihanKyoto = route.id === 'kyoto-keihan';

                return (
                  <article
                    key={route.id}
                    className="surface-card p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-[6px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--text-secondary)]">
                              {route.area}
                            </span>
                            {route.linkedDay && (
                              <span className="font-mono-data text-[11px] font-semibold text-[var(--accent-emerald)]">
                                {route.linkedDay}
                              </span>
                            )}
                            {isDirectKeihanKyoto && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border border-[var(--accent-emerald-border)]">
                                Direct Keihan Rail
                              </span>
                            )}
                          </div>
                          <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] mt-1.5">
                            {route.destination}
                          </h3>
                          <p className="font-jp text-xs text-[var(--text-muted)]">
                            {route.destinationJp}
                          </p>
                        </div>
                      </div>

                      {/* Precision Metrics Row */}
                      <div className="grid grid-cols-3 gap-2">
                        <div className="surface-subtle px-3 py-2">
                          <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">
                            Time
                          </div>
                          <div className="font-mono-data text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums mt-0.5">
                            {route.durationMin}
                          </div>
                        </div>
                        <div className="surface-subtle px-3 py-2">
                          <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">
                            One-Way
                          </div>
                          <div className="font-mono-data text-xs sm:text-sm font-bold text-[var(--accent-emerald)] tabular-nums mt-0.5">
                            ¥{route.fareJpy.toLocaleString()}
                            <span className="text-[10px] font-normal text-[var(--text-muted)] ml-1">
                              ≈₱{phpApprox}
                            </span>
                          </div>
                        </div>
                        <div className="surface-subtle px-3 py-2">
                          <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">
                            Transfers
                          </div>
                          <div className="font-mono-data text-xs sm:text-sm font-bold text-[var(--text-primary)] tabular-nums mt-0.5">
                            {route.transfers === 0
                              ? 'Direct'
                              : `${route.transfers}x`}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                        <div className="flex items-start gap-2">
                          <Navigation
                            className="w-3.5 h-3.5 text-[var(--accent-emerald)] shrink-0 mt-0.5"
                            strokeWidth={2}
                          />
                          <span className="leading-relaxed">{route.routeSummary}</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Compass
                            className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 mt-0.5"
                            strokeWidth={2}
                          />
                          <span>{route.bestFor}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-end">
                      <a
                        href={route.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary w-full sm:w-auto"
                      >
                        <ExternalLink className="w-4 h-4" />
                        Transit Directions in Google Maps
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Noe Dorm Neighborhood Strip */}
      <section
        aria-labelledby="noe-neighborhood-heading"
        className="surface-card p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-[var(--accent-emerald)]" strokeWidth={2.2} />
              <h2
                id="noe-neighborhood-heading"
                className="text-base sm:text-lg font-bold text-[var(--text-primary)]"
              >
                Noe Exit 1 Neighborhood & 400m Dorm Walk
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Exit LEFT at Keihan Noe ticket gate → Exit 1 beside Lawson → turn RIGHT straight along the elevated rail tracks to{' '}
              <span className="font-mono-data font-semibold text-[var(--text-primary)]">
                2-2-26 Chuo, Joto-ku
              </span>
              .
            </p>
          </div>

          <a
            href={KEY_LOCATIONS.dorm.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary shrink-0"
          >
            <MapPin className="w-4 h-4 text-[var(--accent-emerald)]" />
            Dorm Pin on Maps
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {DORM_NEIGHBORHOOD.map((spot) => (
            <div
              key={spot.name}
              className="surface-subtle p-4 space-y-1.5 flex flex-col justify-between"
            >
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {spot.name}
                </h3>
                <div className="font-mono-data text-[11px] font-semibold text-[var(--accent-emerald)]">
                  {spot.distance}
                </div>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-1">
                {spot.tip}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Full-Screen Kanji Show-to-Staff Modal */}
      <KanjiAddressModal
        activeKey={kanjiModalKey}
        onSelectKey={(k) => setKanjiModalKey(k)}
        onClose={() => setKanjiModalKey(null)}
      />
    </div>
  );
}
