import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ExternalLink,
  Info,
  LocateFixed,
  Maximize2,
  Signpost,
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
import { KansaiRailMap } from './transit/KansaiRailMap';
import { GroupCheckInBar } from './transit/GroupCheckInBar';

type RouteTab = 'arrival' | 'commute' | 'freetime';
type AreaFilter = 'All' | FreeTimeRoute['area'];

const AREA_FILTERS: AreaFilter[] = ['All', 'Osaka', 'Kyoto', 'Nara', 'Kobe'];

const QUICK_ADDRESS_CARDS: { key: KanjiLocationKey; shortEn: string; jp: string }[] = [
  { key: 'dorm', shortEn: 'Dormitory', jp: '国際学生宿舎' },
  { key: 'campus', shortEn: 'Setsunan University', jp: '摂南大学' },
  { key: 'neyagawashi', shortEn: 'Neyagawashi Bus Stop #3', jp: '寝屋川市駅 西口' },
  { key: 'kix', shortEn: 'Kansai Airport (KIX)', jp: '関西国際空港' },
];

const ARRIVAL_SCHEMATIC_STOPS = [
  { station: 'KIX', sub: 'JR Rapid · Cars 1–4', terminal: true },
  { station: 'Tennoji', sub: 'JR Osaka Loop', terminal: false },
  { station: 'Kyobashi', sub: 'Keihan Local only', terminal: false },
  { station: 'Noe Exit 1', sub: '400m walk', terminal: false },
  { station: 'Dormitory', sub: 'International House', terminal: true },
];

function cleanStepText(text: string): string {
  return text
    .replace(/\s*\(KH05\)/g, '')
    .replace(/\s*\(KH17\)/g, '')
    .replace(/KH04\s*→\s*KH05/g, 'Local Train')
    .replace(/KH05\s*→\s*KH17/g, 'Keihan Train');
}

function RailwayStepTimeline({ steps }: { steps: TransitStep[] }) {
  return (
    <ol className="space-y-0">
      {steps.map((step, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === steps.length - 1;
        const cleanCode = step.lineCode ? cleanStepText(step.lineCode) : null;

        return (
          <li key={step.stepNumber} className="relative flex gap-4 pb-6 last:pb-0">
            <div className="flex flex-col items-center shrink-0 w-8">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-mono-data text-xs font-semibold shrink-0 z-10 ${
                  isFirst || isLast
                    ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                }`}
              >
                {String(step.stepNumber).padStart(2, '0')}
              </div>
              {!isLast && (
                <div className="w-[1px] flex-1 mt-1.5 bg-[var(--border-strong)]" />
              )}
            </div>

            <div className="flex-1 min-w-0 pb-1 space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                    {cleanStepText(step.lineName)}
                  </span>
                  {cleanCode && (
                    <span className="chip-neutral">{cleanCode}</span>
                  )}
                </div>

                <div className="font-mono-data text-xs text-[var(--text-muted)] tabular-nums">
                  {step.durationMin}
                  {step.fareJpy ? ` · ${step.fareJpy}` : ''}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <span>{cleanStepText(step.from)}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                <span className="font-medium text-[var(--text-primary)]">
                  {cleanStepText(step.to)}
                </span>
              </div>

              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {cleanStepText(step.instruction)}
              </p>

              {step.alert && (
                <div className="flex items-start gap-2 pt-1.5 text-xs text-[var(--text-primary)]">
                  <AlertTriangle
                    className="w-3.5 h-3.5 text-[var(--accent-urgent)] shrink-0 mt-0.5"
                    strokeWidth={2}
                  />
                  <span>
                    <strong className="font-semibold text-[var(--accent-urgent)]">
                      Important:
                    </strong>{' '}
                    {cleanStepText(step.alert)}
                  </span>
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
  const { fxRate, openGetMeHome, openCheckpointDeck } = useTripStore();

  const [activeTab, setActiveTab] = useState<RouteTab>('arrival');
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('All');
  const [showAllFreeTimeRoutes, setShowAllFreeTimeRoutes] = useState(false);
  const [showNeighborhood, setShowNeighborhood] = useState(false);
  const [kanjiModalKey, setKanjiModalKey] = useState<KanjiLocationKey | null>(null);
  const [focusedMapNodeId, setFocusedMapNodeId] = useState<string | null>(null);

  const filteredRoutes = useMemo(() => {
    if (areaFilter === 'All') return FREE_TIME_ROUTES;
    return FREE_TIME_ROUTES.filter((r) => r.area === areaFilter);
  }, [areaFilter]);

  const visibleRoutes =
    areaFilter === 'All' && !showAllFreeTimeRoutes
      ? filteredRoutes.slice(0, 4)
      : filteredRoutes;

  const arrivalPhp = Math.round(1400 * fxRate);

  return (
    <div className="space-y-6 min-w-0">
      {/* Page Header + Survival Action Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
            Trains & Directions
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Airport steps, daily dorm-to-school timing, places to visit, and Japanese addresses to show drivers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openGetMeHome}
            className="btn-primary"
          >
            <LocateFixed className="w-4 h-4" strokeWidth={1.9} />
            <span>Get Me Home (GPS & Last Train)</span>
          </button>
          <button
            type="button"
            onClick={openCheckpointDeck}
            className="btn-secondary"
          >
            <Signpost className="w-4 h-4" strokeWidth={1.9} />
            <span>Station Sign Guide (Offline)</span>
          </button>
        </div>
      </div>

      {/* Live "Where's the Group?" Check-In Bar */}
      <GroupCheckInBar onSelectMapNode={(nodeId) => setFocusedMapNodeId(nodeId)} />

      {/* Interactive SVG Kansai Rail & Commute Map */}
      <KansaiRailMap
        focusNodeId={focusedMapNodeId}
        onOpenKanjiCard={(key) => setKanjiModalKey(key)}
      />

      {/* Show to Driver or Staff Cards */}
      <section
        aria-labelledby="driver-cards-heading"
        className="space-y-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="driver-cards-heading"
            className="text-sm font-semibold text-[var(--text-primary)]"
          >
            Show to Driver or Staff
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            Tap a place to show the Japanese address in large text
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {QUICK_ADDRESS_CARDS.map((card) => (
            <button
              key={card.key}
              type="button"
              onClick={() => setKanjiModalKey(card.key)}
              className="min-h-[58px] px-4 py-3 rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] text-left transition-colors flex flex-col justify-center cursor-pointer group"
            >
              <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-1.5">
                <span className="truncate">{card.shortEn}</span>
                <Maximize2
                  className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] shrink-0"
                  strokeWidth={1.9}
                />
              </span>
              <span className="font-jp text-xs text-[var(--text-muted)] truncate mt-0.5">
                {card.jp}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Route Tabs */}
      <div
        role="tablist"
        aria-label="Train and direction guides"
        className="inline-flex flex-wrap items-center p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-default)] gap-1 w-full sm:w-auto min-w-0"
      >
        {[
          { id: 'arrival' as const, label: 'Airport to Dorm' },
          { id: 'commute' as const, label: 'Dorm to School' },
          { id: 'freetime' as const, label: 'Places to Visit' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`relative min-h-[44px] flex-1 sm:flex-initial px-4 rounded-[8px] text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="transit-route-tab-pill"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 520, damping: 38 }
                  }
                  className="absolute inset-0 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-default)]"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Panel */}
      <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'arrival' && (
          <motion.div
            key="tab-arrival"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <section className="surface-card p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
                    Kansai Airport (KIX) to Dorm (Noe)
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    JR Kansai Airport Rapid and Keihan Local train to Noe Station Exit 1.
                  </p>
                </div>

                <div className="font-mono-data text-sm text-[var(--text-primary)] tabular-nums">
                  ~75–85 min · ¥1,400{' '}
                  <span className="text-xs text-[var(--text-muted)]">
                    (≈₱{arrivalPhp.toLocaleString()})
                  </span>
                </div>
              </div>

              {/* Clean Station-to-Station Sequence */}
              <div className="surface-subtle p-4 overflow-x-auto no-scrollbar">
                <div className="flex items-start justify-between gap-3 min-w-[540px]">
                  {ARRIVAL_SCHEMATIC_STOPS.map((stop, idx) => {
                    const isLast = idx === ARRIVAL_SCHEMATIC_STOPS.length - 1;
                    return (
                      <div
                        key={stop.station}
                        className="flex-1 flex flex-col items-start relative"
                      >
                        <div className="flex items-center w-full">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              stop.terminal
                                ? 'bg-[var(--text-primary)]'
                                : 'bg-[var(--bg-surface)] border-2 border-[var(--text-secondary)]'
                            }`}
                          />
                          {!isLast && (
                            <div className="h-[1px] flex-1 bg-[var(--border-strong)] mx-2" />
                          )}
                        </div>
                        <div className="mt-2.5 pr-2">
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            {stop.station}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {stop.sub}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Important Train Tips */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Important Train Tips
                </h3>
                <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  <li className="py-3 flex items-start gap-2.5 text-sm text-[var(--text-secondary)]">
                    <AlertTriangle
                      className="w-4 h-4 text-[var(--accent-urgent)] shrink-0 mt-0.5"
                      strokeWidth={2}
                    />
                    <span>
                      <strong className="font-semibold text-[var(--text-primary)]">
                        JR Rapid — Board Cars 1–4 only.
                      </strong>{' '}
                      Cars 5–8 split off at Hineno Station and go south to Wakayama instead of Tennoji.
                    </span>
                  </li>
                  <li className="py-3 pb-0 flex items-start gap-2.5 text-sm text-[var(--text-secondary)]">
                    <Info
                      className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5"
                      strokeWidth={1.9}
                    />
                    <span>
                      <strong className="font-semibold text-[var(--text-primary)]">
                        Keihan at Kyobashi — Local (普通) only.
                      </strong>{' '}
                      Express, Sub-Express, and Limited Express trains skip Noe Station.
                    </span>
                  </li>
                </ul>
              </div>
            </section>

            {/* Airport to Dorm Steps */}
            <section className="surface-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Airport to Dorm Steps
                </h3>
                <button
                  type="button"
                  onClick={() => setKanjiModalKey('dorm')}
                  className="btn-secondary"
                >
                  <Maximize2 className="w-4 h-4" strokeWidth={1.9} />
                  Show Dorm Address
                </button>
              </div>
              <RailwayStepTimeline steps={ARRIVAL_ROUTE_STEPS} />
            </section>
          </motion.div>
        )}

        {activeTab === 'commute' && (
          <motion.div
            key="tab-commute"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            <CommuteCalculator />

            <section className="surface-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    Dorm to School Steps
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Noe Station → Neyagawashi West Exit Bus Stop #3 → Setsunan University (~43 min ride, allow 60–70 min with queues).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setKanjiModalKey('neyagawashi')}
                    className="btn-secondary"
                  >
                    Show Bus Stop #3
                  </button>
                  <button
                    type="button"
                    onClick={() => setKanjiModalKey('campus')}
                    className="btn-secondary"
                  >
                    Show School Address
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
            initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            {/* City Filter Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter places by city"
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
                      className={`min-h-[44px] px-4 rounded-[10px] text-xs sm:text-sm font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{area}</span>
                      <span className="font-mono-data text-xs opacity-70 tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <span className="text-xs text-[var(--text-muted)]">
                One-way fares starting from Noe Station
              </span>
            </div>

            {/* Destination Route Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleRoutes.map((route) => {
                const phpApprox = Math.round(route.fareJpy * fxRate);

                return (
                  <article
                    key={route.id}
                    className="surface-card p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {route.area}
                          {route.linkedDay ? ` · ${route.linkedDay}` : ''}
                          {route.id === 'kyoto-keihan' ? ' · Direct Keihan Train' : ''}
                        </p>
                        <h3 className="text-base sm:text-lg font-semibold text-[var(--text-primary)] mt-1">
                          {route.destination}
                        </h3>
                        <p className="font-jp text-xs text-[var(--text-muted)] mt-0.5">
                          {route.destinationJp}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 border-y border-[var(--border-subtle)] text-xs">
                        <span className="font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                          {route.durationMin}
                        </span>
                        <span className="font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                          ¥{route.fareJpy.toLocaleString()}{' '}
                          <span className="font-normal text-[var(--text-muted)]">
                            (≈₱{phpApprox})
                          </span>
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {route.transfers === 0
                            ? 'Direct'
                            : `${route.transfers} ${route.transfers === 1 ? 'transfer' : 'transfers'}`}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                        <p className="text-[var(--text-primary)]">
                          {route.routeSummary}
                        </p>
                        <p>{route.bestFor}</p>
                      </div>
                    </div>

                    <div className="pt-1 flex items-center justify-end">
                      <a
                        href={route.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost -mr-2"
                      >
                        <span>Open in Google Maps</span>
                        <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.9} />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>

            {areaFilter === 'All' && filteredRoutes.length > 4 && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setShowAllFreeTimeRoutes((prev) => !prev)}
                  className="btn-secondary"
                >
                  {showAllFreeTimeRoutes
                    ? 'Show fewer places'
                    : `Show all ${filteredRoutes.length} places`}
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Collapsible Near the Dorm (Noe) Section */}
      <section
        aria-labelledby="near-dorm-heading"
        className="surface-card overflow-hidden"
      >
        <button
          type="button"
          aria-expanded={showNeighborhood}
          onClick={() => setShowNeighborhood((prev) => !prev)}
          className="w-full min-h-[60px] px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
        >
          <div className="space-y-0.5 min-w-0">
            <h2
              id="near-dorm-heading"
              className="text-sm sm:text-base font-semibold text-[var(--text-primary)]"
            >
              Near the Dorm (Noe)
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Lawson, 7-Eleven ATM, Hankyu Oasis discounted bento, and 400m walk from Exit 1
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] shrink-0">
            <span>{showNeighborhood ? 'Hide' : 'Details'}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${
                showNeighborhood ? 'rotate-180' : ''
              }`}
              strokeWidth={1.9}
            />
          </span>
        </button>

        {showNeighborhood && (
          <div className="border-t border-[var(--border-subtle)] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Turn left at Noe Station ticket gate → Exit 1 beside Lawson → turn right along the elevated rail tracks to{' '}
                <span className="font-mono-data text-[var(--text-primary)] font-medium">
                  2-2-26 Chuo, Joto-ku
                </span>
                .
              </p>
              <a
                href={KEY_LOCATIONS.dorm.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary shrink-0"
              >
                <ExternalLink className="w-4 h-4" strokeWidth={1.9} />
                Dorm on Maps
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:gap-4">
              {DORM_NEIGHBORHOOD.map((spot) => (
                <div
                  key={spot.name}
                  className="py-3.5 sm:p-4 sm:surface-subtle space-y-1"
                >
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {spot.name}
                  </h3>
                  <div className="text-xs text-[var(--text-muted)]">
                    {spot.distance}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-1">
                    {spot.tip}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Full-Screen Japanese Address Card Modal */}
      <KanjiAddressModal
        activeKey={kanjiModalKey}
        onSelectKey={(k) => setKanjiModalKey(k)}
        onClose={() => setKanjiModalKey(null)}
      />
    </div>
  );
}
