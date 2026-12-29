import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useTripStore } from '../../lib/store';
import {
  readUserJson,
  subscribeVaultHydrated,
  writeUserJson,
} from '../../lib/userStorage';

type DeckId = 'airport' | 'campus';

interface CheckpointStep {
  locationLabel: string;
  lookForJp: string;
  lookForEn: string;
  detail: string;
  avoidJp?: string;
  avoidEn?: string;
  aiContext: string;
}

interface CheckpointProgressState {
  deck: DeckId;
  stepIndex: number;
}

const DEFAULT_CHECKPOINT_STATE: CheckpointProgressState = {
  deck: 'airport',
  stepIndex: 0,
};

const DECKS: Record<DeckId, { label: string; steps: CheckpointStep[] }> = {
  airport: {
    label: 'Airport → Dorm',
    steps: [
      {
        locationLabel: 'Kansai Airport (KIX) · JR Platform',
        lookForJp: '関空快速 · 1〜4号車',
        lookForEn: 'JR Kansai Airport Rapid · Cars 1 to 4',
        detail:
          'Walk across the skybridge to JR Station, tap your ICOCA / Welcome Suica, and board Cars 1–4 bound for Tennoji / Osaka (~45–55 min).',
        avoidJp: '5〜8号車（和歌山方面）',
        avoidEn: 'Cars 5–8 split off at Hineno Station and go south to Wakayama.',
        aiContext: 'Boarding JR Kansai Airport Rapid from KIX toward Tennoji (must be Cars 1–4, NOT Wakayama Cars 5–8)',
      },
      {
        locationLabel: 'Tennoji Station · Stay Inside JR Gates',
        lookForJp: 'JR大阪環状線 · 鶴橋・京橋方面',
        lookForEn: 'JR Osaka Loop Line · Outer Loop toward Tsuruhashi & Kyobashi',
        detail:
          'Do not exit JR gates at Tennoji. Follow platform signs for the JR Osaka Loop Line heading toward Tsuruhashi and Kyobashi (~15 min), then exit JR at Kyobashi.',
        avoidJp: '内回り（新今宮・西九条方面）',
        avoidEn: 'Inner Loop goes the longer way around Osaka.',
        aiContext: 'Transferring at Tennoji to JR Osaka Loop Line toward Tsuruhashi and Kyobashi',
      },
      {
        locationLabel: 'Kyobashi Station · Keihan Railway Transfer',
        lookForJp: '京阪電車 · 普通 LOCAL（京都方面）',
        lookForEn: 'Keihan Main Line · LOCAL only toward Kyoto (1 stop)',
        detail:
          'Follow signs to Keihan Railway, tap in (¥180), and board a LOCAL (普通) train northbound. Get off at the very next stop: Noe (3 min).',
        avoidJp: '急行 / 準急 / 特急',
        avoidEn: 'Express, Sub-Express, and Limited Express trains skip Noe Station!',
        aiContext: 'Transferring at Kyobashi onto Keihan Main Line heading north to Noe Station (must be LOCAL 普通 only, skip Express/Sub-Express/Limited Express)',
      },
      {
        locationLabel: 'Keihan Noe Station · Ticket Gate & Exit',
        lookForJp: '野江駅 · 1番出口 → LAWSON',
        lookForEn: 'Noe Station · Exit 1 beside Lawson',
        detail:
          'Turn LEFT after tapping out at the ticket gate, go out Exit 1 next to Lawson, then turn RIGHT and walk straight 400m alongside the elevated tracks.',
        aiContext: 'Exiting Keihan Noe Station via Exit 1 beside Lawson to walk 400m along the tracks to International House',
      },
      {
        locationLabel: 'Arrive · 2-2-26 Chuo, Joto-ku',
        lookForJp: '国際学生宿舎',
        lookForEn: 'Josho Gakuen International House',
        detail:
          'Look for the brown brick building with a green roof right beside Gamou Park. Head inside to reception with your passport to check in and get your room key.',
        aiContext: 'Confirming arrival at International House of Josho Gakuen (brown brick building with green roof beside Gamou Park)',
      },
    ],
  },
  campus: {
    label: 'Dorm → Setsunan',
    steps: [
      {
        locationLabel: 'Keihan Noe Station · Northbound Platform',
        lookForJp: '野江駅 · 普通（京都・出町柳方面）',
        lookForEn: 'Keihan Local northbound toward Kyoto (~20 min, ¥280)',
        detail:
          'Walk 400m back along the tracks to Noe Station and board the northbound Local train toward Neyagawashi. Leave the dorm by 08:10 for 9:20 AM classes.',
        avoidJp: '淀屋橋・中之島方面',
        avoidEn: 'Southbound platform goes back toward central Osaka.',
        aiContext: 'Boarding Keihan Local northbound from Noe Station toward Neyagawashi for Setsunan University',
      },
      {
        locationLabel: 'Neyagawashi Station · Ticket Gate',
        lookForJp: '寝屋川市駅 · 西口',
        lookForEn: 'Neyagawashi Station · West Exit (Nishi-guchi)',
        detail:
          'Tap out at Neyagawashi Station and follow overhead signs for West Exit (西口) down to the main bus rotary.',
        avoidJp: '東口（East Exit）',
        avoidEn: 'Wrong side of the station — the Setsunan bus stop is at West Exit.',
        aiContext: 'Finding Neyagawashi Station West Exit (西口) down to the bus rotary',
      },
      {
        locationLabel: 'Neyagawashi West Exit · Bus Rotary',
        lookForJp: '3番のりば · 3 / 5 / 10 / 11 / 12',
        lookForEn: 'Bus Stop #3 · Routes 3, 5, 10, 11, 12 or Direct Uni Bus',
        detail:
          'Line up at Bus Stop #3 (~¥230–¥270). Board through the rear or middle door (tap ICOCA if a reader is present), and keep your card ready for exiting.',
        aiContext: 'Confirming Keihan Bus Stop #3 at Neyagawashi West Exit (Routes 3, 5, 10, 11, 12 or Direct University Bus to Setsunan University)',
      },
      {
        locationLabel: 'Setsunan University · Campus Stop',
        lookForJp: '摂南大学',
        lookForEn: 'Setsunan University (~15 min bus ride)',
        detail:
          'Press the stop button when 摂南大学 appears on the front display. Exit at the front door and tap your ICOCA card beside the driver.',
        aiContext: 'Checking bus display screen for Setsunan University (摂南大学) stop',
      },
    ],
  },
};

function loadSavedCheckpointForUser(
  userId: string | null
): CheckpointProgressState {
  const parsed = readUserJson<Record<string, unknown>>(
    userId,
    'signage_checkpoints',
    {}
  );
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return DEFAULT_CHECKPOINT_STATE;
  }
  const deck: DeckId = parsed.deck === 'campus' ? 'campus' : 'airport';
  const maxIdx = DECKS[deck].steps.length - 1;
  const stepIndex =
    typeof parsed.stepIndex === 'number' && parsed.stepIndex >= 0
      ? Math.min(Math.floor(parsed.stepIndex), maxIdx)
      : 0;
  return { deck, stepIndex };
}

export function SignageCheckpointDeck() {
  const prefersReducedMotion = useReducedMotion();
  const { user, checkpointDeckOpen, closeCheckpointDeck, openAssistant } =
    useTripStore();

  const userId = user?.id ?? null;

  const [state, setState] = useState<CheckpointProgressState>(() =>
    loadSavedCheckpointForUser(userId)
  );
  const stateRef = useRef<CheckpointProgressState>(state);
  stateRef.current = state;

  // Re-hydrate checkpoint progress when account changes or vault sync completes
  useEffect(() => {
    const next = loadSavedCheckpointForUser(userId);
    stateRef.current = next;
    setState(next);
    return subscribeVaultHydrated((hydratedUid) => {
      if (hydratedUid !== null && hydratedUid !== userId) return;
      const hydrated = loadSavedCheckpointForUser(userId);
      stateRef.current = hydrated;
      setState(hydrated);
    });
  }, [userId]);

  const updateCheckpointState = useCallback(
    (
      nextOrUpdater:
        | CheckpointProgressState
        | ((prev: CheckpointProgressState) => CheckpointProgressState)
    ) => {
      const prev = stateRef.current;
      const next =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater;
      if (next.deck === prev.deck && next.stepIndex === prev.stepIndex) return;
      stateRef.current = next;
      setState(next);
      writeUserJson(userId, 'signage_checkpoints', next);
    },
    [userId]
  );

  useEffect(() => {
    if (!checkpointDeckOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeCheckpointDeck();
      } else if (e.key === 'ArrowRight') {
        updateCheckpointState((prev) => {
          const max = DECKS[prev.deck].steps.length - 1;
          return prev.stepIndex < max
            ? { ...prev, stepIndex: prev.stepIndex + 1 }
            : prev;
        });
      } else if (e.key === 'ArrowLeft') {
        updateCheckpointState((prev) =>
          prev.stepIndex > 0 ? { ...prev, stepIndex: prev.stepIndex - 1 } : prev
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkpointDeckOpen, closeCheckpointDeck, updateCheckpointState]);

  const activeDeck = DECKS[state.deck];
  const step = activeDeck.steps[state.stepIndex] ?? activeDeck.steps[0];
  const totalSteps = activeDeck.steps.length;

  const handleSelectDeck = (deck: DeckId) => {
    updateCheckpointState({ deck, stepIndex: 0 });
  };

  const handleSnapSign = () => {
    const prompt = `Look at this station sign or train board. Tell me YES to board or WAIT if I should skip it for my current step: ${step.aiContext}.`;
    closeCheckpointDeck();
    openAssistant(prompt, 'train_sign');
  };

  return (
    <AnimatePresence>
      {checkpointDeckOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="signage-deck-heading"
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
            onClick={closeCheckpointDeck}
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          <motion.div
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.97, y: 8 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.98, y: 6 }
            }
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-xl max-h-[92dvh] overflow-y-auto surface-modal p-5 sm:p-7 space-y-5"
          >
            {/* Top Bar */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <h2
                  id="signage-deck-heading"
                  className="text-lg font-semibold text-[var(--text-primary)]"
                >
                  Match-Your-Eyes Station Signs
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Works offline · Your current step stays saved if your phone locks.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCheckpointDeck}
                aria-label="Close station sign guide"
                className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={2} />
              </button>
            </div>

            {/* Deck Switcher */}
            <div
              role="tablist"
              aria-label="Choose checkpoint route"
              className="grid grid-cols-2 p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-default)] gap-1"
            >
              {(
                [
                  { id: 'airport' as const, label: 'Airport → Dorm (5)' },
                  { id: 'campus' as const, label: 'Dorm → Setsunan (4)' },
                ] as const
              ).map((item) => {
                const active = state.deck === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectDeck(item.id)}
                    className={`min-h-[44px] px-3 rounded-[8px] text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Step Card */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${state.deck}-${state.stepIndex}`}
                initial={prefersReducedMotion ? false : { opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
                transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span className="font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                    Step {state.stepIndex + 1} of {totalSteps}
                  </span>
                  <span className="truncate">{step.locationLabel}</span>
                </div>

                {/* High-Contrast LOOK FOR Station Board Sign */}
                <div className="rounded-[14px] border border-[var(--border-strong)] bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] p-5 sm:p-6 space-y-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider opacity-70 block">
                    Look for on overhead signs
                  </span>
                  <p className="font-jp text-2xl sm:text-3xl font-bold leading-snug tracking-tight">
                    {step.lookForJp}
                  </p>
                  <p className="text-sm font-medium opacity-85">
                    {step.lookForEn}
                  </p>
                </div>

                {/* Plain-English Instruction */}
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {step.detail}
                </p>

                {/* AVOID Contrast Line (Zero Red/Neon Box — Pure Hairline Typography) */}
                {step.avoidJp && (
                  <div className="surface-subtle p-4 space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-urgent)]">
                      Avoid
                    </div>
                    <div className="font-jp text-base sm:text-lg font-semibold text-[var(--text-primary)]">
                      {step.avoidJp}
                    </div>
                    {step.avoidEn && (
                      <p className="text-xs text-[var(--text-secondary)]">
                        {step.avoidEn}
                      </p>
                    )}
                  </div>
                )}

                {/* 1-Tap AI Train Board Verifier */}
                <button
                  type="button"
                  onClick={handleSnapSign}
                  className="btn-secondary w-full"
                >
                  <Camera className="w-4 h-4" strokeWidth={1.9} />
                  <span>Snap Sign / Board (AI)</span>
                </button>
              </motion.div>
            </AnimatePresence>

            {/* Step Progress Segments + Prev / Next Footer */}
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <div
                className="flex items-center gap-1.5"
                aria-label="Step progress"
              >
                {activeDeck.steps.map((s, idx) => {
                  const isCurrent = idx === state.stepIndex;
                  const isCompleted = idx < state.stepIndex;
                  return (
                    <button
                      key={s.lookForJp}
                      type="button"
                      aria-label={`Go to step ${idx + 1}: ${s.lookForEn}`}
                      aria-current={isCurrent ? 'step' : undefined}
                      onClick={() =>
                        updateCheckpointState((prev) => ({ ...prev, stepIndex: idx }))
                      }
                      className="min-h-[44px] min-w-[44px] flex-1 inline-flex items-center justify-center cursor-pointer group"
                    >
                      <span
                        className={`block w-full h-1.5 rounded-full transition-colors ${
                          isCurrent
                            ? 'bg-[var(--text-primary)]'
                            : isCompleted
                              ? 'bg-[var(--text-secondary)]'
                              : 'bg-[var(--border-default)] group-hover:bg-[var(--border-strong)]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={state.stepIndex === 0}
                  onClick={() =>
                    updateCheckpointState((prev) => ({
                      ...prev,
                      stepIndex: Math.max(0, prev.stepIndex - 1),
                    }))
                  }
                  className="btn-secondary disabled:opacity-35 disabled:pointer-events-none"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={2} />
                  Prev
                </button>

                <span className="font-mono-data text-xs text-[var(--text-muted)] tabular-nums">
                  {state.stepIndex + 1} / {totalSteps}
                </span>

                {state.stepIndex < totalSteps - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      updateCheckpointState((prev) => ({
                        ...prev,
                        stepIndex: Math.min(totalSteps - 1, prev.stepIndex + 1),
                      }))
                    }
                    className="btn-primary"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" strokeWidth={2} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={closeCheckpointDeck}
                    className="btn-primary"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
