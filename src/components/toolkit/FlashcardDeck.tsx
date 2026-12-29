import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Mic,
  RotateCcw,
  Shuffle,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { PhraseEntry } from '../../data/tripData';
import {
  AudioRecorderController,
  formatRecordingDuration,
  type RecordedWavResult,
} from '../../lib/audioRecorder';
import {
  SETSUNAN_CLASS_DECK,
  computeNextSm2State,
  countDueCards,
  formatNextDueLabel,
  formatSm2IntervalPreview,
  isCardDue,
  loadSm2Store,
  loadStudyStreak,
  recordCardReview,
  resetSm2Store,
  saveSm2Store,
  type Sm2CardStore,
  type Sm2Grade,
  type StudyPhraseCard,
  type StudyStreakState,
} from '../../lib/sm2';
import { useTripStore } from '../../lib/store';
import { buildTripAiContext } from '../../lib/tripAiContext';
import {
  sanitizeAssistantReply,
  streamTripAssistant,
  type AssistantAction,
} from '../../lib/tripAssistantApi';
import { subscribeVaultHydrated } from '../../lib/userStorage';
import { MessageContent } from '../assistant/MessageContent';
import type { JapaneseSpeechState } from './useJapaneseSpeech';

type DeckFilterKey = 'due' | 'all' | 'class_intro' | 'trains_stores' | 'osaka_slang';

const PHRASE_CATEGORY_DISPLAY: Record<StudyPhraseCard['category'], string> = {
  'Class & Intro': 'Class & Intro',
  'Arrival & Transit': 'Airport & Trains',
  'Keihan Bus & Campus': 'Bus & School',
  'Dining & Conbini': 'Food & Stores',
  'Shopping & Tax-Free': 'Shopping & Tax-Free',
  'Osaka-ben Fun': 'Osaka Slang',
  Emergency: 'Emergency',
};

const DEFAULT_WAVE_BARS: number[] = Array.from({ length: 16 }, () => 0.14);

interface AccentResultState {
  cardId: string;
  text: string;
  shadowPhrases: Array<{ label: string; japanese: string }>;
}

interface FlashcardDeckProps {
  phrases: PhraseEntry[];
  speech: JapaneseSpeechState;
  onDueCountChange?: (dueCount: number) => void;
}

export function FlashcardDeck({
  phrases,
  speech,
  onDueCountChange,
}: FlashcardDeckProps) {
  const {
    user,
    profile,
    checklist,
    packingItems,
    expenses,
    fxRate,
    includeUsj,
    dayNotes,
    journalEntries,
    pollVotes,
    liveWeather,
    activeDayId,
    simulatedOsakaDay,
    groupSplits,
    groupCheckins,
  } = useTripStore();

  const userId = user?.id ?? null;
  const prefersReduced = useReducedMotion();

  // Unified card library: curated Setsunan Class & Intro deck + everyday phrasebook
  const allStudyCards = useMemo<StudyPhraseCard[]>(() => {
    const seen = new Set<string>();
    const combined: StudyPhraseCard[] = [];
    for (const card of [...SETSUNAN_CLASS_DECK, ...phrases]) {
      if (seen.has(card.id)) continue;
      seen.add(card.id);
      combined.push(card);
    }
    return combined;
  }, [phrases]);

  const [sm2Store, setSm2Store] = useState<Sm2CardStore>(() => loadSm2Store(userId));
  const [streak, setStreak] = useState<StudyStreakState>(() =>
    loadStudyStreak(userId)
  );
  const [deckFilter, setDeckFilter] = useState<DeckFilterKey>('all');
  const [customOrder, setCustomOrder] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [direction, setDirection] = useState<'en-to-jp' | 'jp-to-en'>('en-to-jp');
  const [speechSpeed, setSpeechSpeed] = useState<'normal' | 'slow'>('normal');
  const [lastRatedFeedback, setLastRatedFeedback] = useState<string | null>(null);

  // Live Gemini "Check My Accent (AI)" state
  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [waveBars, setWaveBars] = useState<number[]>(DEFAULT_WAVE_BARS);
  const [accentChecking, setAccentChecking] = useState(false);
  const [accentError, setAccentError] = useState<string | null>(null);
  const [accentResult, setAccentResult] = useState<AccentResultState | null>(null);

  const recorderRef = useRef<AudioRecorderController | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const dueCountAll = useMemo(
    () => countDueCards(allStudyCards, sm2Store),
    [allStudyCards, sm2Store]
  );

  useEffect(() => {
    onDueCountChange?.(dueCountAll);
  }, [dueCountAll, onDueCountChange]);

  const filteredCards = useMemo<StudyPhraseCard[]>(() => {
    const nowMs = Date.now();
    switch (deckFilter) {
      case 'due':
        return allStudyCards.filter((card) => isCardDue(sm2Store[card.id], nowMs));
      case 'class_intro':
        return allStudyCards.filter(
          (card) =>
            card.category === 'Class & Intro' ||
            card.category === 'Keihan Bus & Campus'
        );
      case 'trains_stores':
        return allStudyCards.filter(
          (card) =>
            card.category === 'Arrival & Transit' ||
            card.category === 'Dining & Conbini' ||
            card.category === 'Shopping & Tax-Free'
        );
      case 'osaka_slang':
        return allStudyCards.filter((card) => card.category === 'Osaka-ben Fun');
      case 'all':
      default:
        return allStudyCards;
    }
  }, [allStudyCards, deckFilter, sm2Store]);

  const orderedCards = useMemo<StudyPhraseCard[]>(() => {
    if (!customOrder) return filteredCards;
    const map = new Map(filteredCards.map((c) => [c.id, c]));
    const resolved: StudyPhraseCard[] = [];
    for (const id of customOrder) {
      const hit = map.get(id);
      if (hit) {
        resolved.push(hit);
        map.delete(id);
      }
    }
    for (const remaining of map.values()) {
      resolved.push(remaining);
    }
    return resolved;
  }, [customOrder, filteredCards]);

  const safeIndex = Math.min(index, Math.max(0, orderedCards.length - 1));
  const current = orderedCards[safeIndex];
  const currentSm2 = current ? sm2Store[current.id] : undefined;
  const activeRate = speechSpeed === 'slow' ? 0.7 : 1.0;

  const cancelAccentCapture = useCallback(() => {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;
    setRecording(false);
    setRecordingSec(0);
    setWaveBars(DEFAULT_WAVE_BARS);
    setAccentChecking(false);
  }, []);

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      recorderRef.current = null;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const resetCardTransientUi = useCallback(() => {
    cancelAccentCapture();
    setAccentError(null);
    setAccentResult(null);
  }, [cancelAccentCapture]);

  // Re-hydrate user-scoped SM-2 progress & streak whenever user changes or cloud vault syncs
  useEffect(() => {
    resetCardTransientUi();
    setLastRatedFeedback(null);
    setFlipped(false);
    setShowHint(false);
    setSm2Store(loadSm2Store(userId));
    setStreak(loadStudyStreak(userId));
  }, [resetCardTransientUi, userId]);

  useEffect(() => {
    return subscribeVaultHydrated((hydratedUid) => {
      if (!userId) {
        setSm2Store({});
        setStreak(loadStudyStreak(null));
        return;
      }
      if (hydratedUid && hydratedUid !== userId) return;
      setSm2Store(loadSm2Store(userId));
      setStreak(loadStudyStreak(userId));
    });
  }, [userId]);

  const goTo = useCallback(
    (nextIdx: number) => {
      if (orderedCards.length === 0) return;
      speech.stop();
      resetCardTransientUi();
      const wrapped = (nextIdx + orderedCards.length) % orderedCards.length;
      setIndex(wrapped);
      setFlipped(false);
      setShowHint(false);
    },
    [orderedCards.length, resetCardTransientUi, speech]
  );

  const handleGrade = useCallback(
    (grade: Sm2Grade) => {
      if (!current) return;
      speech.stop();
      resetCardTransientUi();

      const now = new Date();
      const nextCardState = computeNextSm2State(
        current.id,
        sm2Store[current.id],
        grade,
        now
      );
      const nextStore: Sm2CardStore = {
        ...sm2Store,
        [current.id]: nextCardState,
      };
      saveSm2Store(userId, nextStore);
      setSm2Store(nextStore);
      setStreak((prev) => recordCardReview(userId, prev, now));

      const nextIntervalText = formatSm2IntervalPreview(sm2Store[current.id], grade);
      setLastRatedFeedback(
        grade === 'again'
          ? `Scheduled again in ${nextIntervalText}`
          : `Saved · next review in ${nextIntervalText}`
      );

      setFlipped(false);
      setShowHint(false);

      if (deckFilter === 'due') {
        // Card leaves Due Now queue; keep index clamped smoothly on next due card
        setIndex((i) => Math.max(0, Math.min(i, Math.max(0, orderedCards.length - 2))));
      } else if (orderedCards.length > 1) {
        setIndex((i) => (i + 1) % orderedCards.length);
      }
    },
    [current, deckFilter, orderedCards.length, resetCardTransientUi, sm2Store, speech, userId]
  );

  // Desktop keyboard shortcuts (Space flip, ←/→ nav, S speak, 1/2/3 SM-2 grade when flipped)
  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === ' ') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goTo(safeIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(safeIndex - 1);
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        speech.speak(current.id, current.japanese, activeRate);
      } else if (flipped && e.key === '1') {
        e.preventDefault();
        handleGrade('again');
      } else if (flipped && e.key === '2') {
        e.preventDefault();
        handleGrade('good');
      } else if (flipped && e.key === '3') {
        e.preventDefault();
        handleGrade('easy');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRate, current, flipped, goTo, handleGrade, safeIndex, speech]);

  const sendAccentAttempt = useCallback(
    async (wav: RecordedWavResult, card: StudyPhraseCard) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setAccentChecking(true);
      setAccentError(null);
      setAccentResult({ cardId: card.id, text: '', shadowPhrases: [] });

      const tripContext = buildTripAiContext({
        userId,
        activeTab: 'toolkit',
        activeDayId,
        simulatedOsakaDay,
        profile,
        checklist,
        packingItems,
        expenses,
        fxRate,
        includeUsj,
        dayNotes,
        journalEntries,
        pollVotes,
        liveWeather,
        groupSplits,
        groupCheckins,
      });

      const targetLine = `${card.japanese} (${card.romaji}) — "${card.english}"`;
      let streamed = '';

      const res = await streamTripAssistant({
        messages: [
          {
            role: 'user',
            text: `Grade my Japanese pronunciation of this phrase: ${targetLine}`,
          },
        ],
        tripContext,
        audio: { base64: wav.base64, mimeType: wav.mimeType },
        voiceIntent: 'pronunciation_coach',
        targetPhrase: card.japanese,
        activeTab: 'toolkit',
        mode: 'fast',
        signal: controller.signal,
        onDelta: (chunk) => {
          streamed += chunk;
          const live = streamed;
          setAccentResult((prev) =>
            prev && prev.cardId === card.id ? { ...prev, text: live } : prev
          );
        },
      });

      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setAccentChecking(false);

      if (!res.ok) {
        setAccentResult(null);
        setAccentError(
          res.error || 'Could not check your pronunciation right now. Try again in a moment.'
        );
        return;
      }

      const finalText = sanitizeAssistantReply(res.reply ?? streamed);
      const shadowPhrases = (res.actions ?? [])
        .filter(
          (a): a is Extract<AssistantAction, { type: 'speak_japanese' }> =>
            a.type === 'speak_japanese'
        )
        .slice(0, 2)
        .map((a) => ({ label: a.label, japanese: a.japanese }));

      setAccentResult({
        cardId: card.id,
        text: finalText || 'Clear attempt — tap Speak to shadow the rhythm once more.',
        shadowPhrases,
      });
    },
    [
      activeDayId,
      checklist,
      dayNotes,
      expenses,
      fxRate,
      groupCheckins,
      groupSplits,
      includeUsj,
      journalEntries,
      liveWeather,
      packingItems,
      pollVotes,
      profile,
      simulatedOsakaDay,
      userId,
    ]
  );

  const handleStartAccentMic = async () => {
    if (!current || accentChecking) return;
    if (recording) {
      cancelAccentCapture();
      return;
    }

    speech.stop();
    setAccentError(null);

    const targetCard = current;
    const controller = new AudioRecorderController();
    recorderRef.current = controller;

    try {
      await controller.start({
        onLevels: (bars) => setWaveBars(bars.slice(0, 16)),
        onDuration: (sec) => setRecordingSec(sec),
        onAutoStop: (wav) => {
          recorderRef.current = null;
          setRecording(false);
          setRecordingSec(0);
          setWaveBars(DEFAULT_WAVE_BARS);
          void sendAccentAttempt(wav, targetCard);
        },
        onError: (msg) => {
          setAccentError(msg);
        },
      });
      setRecording(true);
    } catch (err) {
      recorderRef.current = null;
      setRecording(false);
      setRecordingSec(0);
      setWaveBars(DEFAULT_WAVE_BARS);
      setAccentError(
        err instanceof Error
          ? err.message
          : 'Microphone unavailable in this browser. Allow mic access or tap Speak to shadow aloud.'
      );
    }
  };

  const handleFinishAccentMic = () => {
    if (!current) return;
    const controller = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    setRecordingSec(0);
    setWaveBars(DEFAULT_WAVE_BARS);

    const wav = controller?.stop() ?? null;
    if (!wav || !wav.base64) {
      setAccentError('No audio was captured. Speak a bit closer to your microphone.');
      return;
    }

    void sendAccentAttempt(wav, current);
  };

  const handleShuffle = () => {
    speech.stop();
    resetCardTransientUi();
    const copy = orderedCards.map((c) => c.id);
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setCustomOrder(copy);
    setIndex(0);
    setFlipped(false);
    setShowHint(false);
  };

  const handleResetProgress = () => {
    speech.stop();
    resetCardTransientUi();
    resetSm2Store(userId);
    setSm2Store({});
    setCustomOrder(null);
    setIndex(0);
    setFlipped(false);
    setLastRatedFeedback(null);
  };

  const reviewedCountInLibrary = useMemo(
    () => allStudyCards.filter((c) => (sm2Store[c.id]?.repetitions ?? 0) > 0).length,
    [allStudyCards, sm2Store]
  );
  const dailyGoalTarget = 10;
  const dailyProgressPct = Math.min(
    100,
    Math.round((streak.reviewedToday / dailyGoalTarget) * 100)
  );

  const deckTabs: Array<{ key: DeckFilterKey; label: string; count: number }> = [
    { key: 'due', label: 'Due Now', count: dueCountAll },
    { key: 'all', label: 'All', count: allStudyCards.length },
    {
      key: 'class_intro',
      label: 'Class & Intro',
      count: allStudyCards.filter(
        (c) => c.category === 'Class & Intro' || c.category === 'Keihan Bus & Campus'
      ).length,
    },
    {
      key: 'trains_stores',
      label: 'Trains & Shops',
      count: allStudyCards.filter(
        (c) =>
          c.category === 'Arrival & Transit' ||
          c.category === 'Dining & Conbini' ||
          c.category === 'Shopping & Tax-Free'
      ).length,
    },
    {
      key: 'osaka_slang',
      label: 'Osaka Slang',
      count: allStudyCards.filter((c) => c.category === 'Osaka-ben Fun').length,
    },
  ];

  const isSpeaking = current ? speech.speakingId === current.id : false;

  return (
    <div
      className="space-y-4"
      data-sm2-grading={current && flipped ? 'true' : undefined}
    >
      {/* Deck Filter Chips */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
        role="tablist"
        aria-label="Choose Japanese study deck"
      >
        {deckTabs.map((tab) => {
          const active = deckFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                speech.stop();
                resetCardTransientUi();
                setDeckFilter(tab.key);
                setCustomOrder(null);
                setIndex(0);
                setFlipped(false);
                setShowHint(false);
              }}
              className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5"
              style={
                active
                  ? {
                      backgroundColor: 'var(--bg-active)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }
                  : {
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-secondary)',
                    }
              }
            >
              <span>{tab.label}</span>
              <span className="font-mono-data tabular-nums text-[var(--text-muted)]">
                ({tab.count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Study Direction + Shuffle / Reset Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="grid grid-cols-2 sm:flex rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1 w-full sm:w-auto max-w-full"
          role="group"
          aria-label="Practice card language direction"
        >
          {(
            [
              { key: 'en-to-jp', label: 'EN → JP', fullLabel: 'English → Japanese' },
              { key: 'jp-to-en', label: 'JP → EN', fullLabel: 'Japanese → English' },
            ] as const
          ).map((opt) => {
            const active = direction === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setDirection(opt.key);
                  setFlipped(false);
                  setShowHint(false);
                }}
                aria-pressed={active}
                className="min-h-[44px] px-2.5 sm:px-3 rounded-[8px] text-xs font-medium transition-colors cursor-pointer text-center"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }
                    : { color: 'var(--text-muted)' }
                }
              >
                <span className="sm:hidden">{opt.label}</span>
                <span className="hidden sm:inline">{opt.fullLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleShuffle}
            disabled={orderedCards.length <= 1}
            className="btn-secondary !text-xs !px-3.5 disabled:opacity-45"
          >
            <Shuffle className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.9} />
            <span>Shuffle</span>
          </button>

          {reviewedCountInLibrary > 0 && (
            <button
              type="button"
              onClick={handleResetProgress}
              className="btn-ghost !text-xs !px-3"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} />
              <span>Reset Schedule</span>
            </button>
          )}
        </div>
      </div>

      {/* Daily Study Progress & Streak Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <span className="text-[var(--text-secondary)]">
            Reviewed today:{' '}
            <strong className="font-mono-data text-[var(--text-primary)]">
              {streak.reviewedToday}
            </strong>{' '}
            · Streak{' '}
            <strong className="font-mono-data text-[var(--text-primary)]">
              {streak.streakDays}d
            </strong>
          </span>

          <span className="font-mono-data text-[var(--text-muted)]">
            {orderedCards.length > 0
              ? `Card ${safeIndex + 1} of ${orderedCards.length}`
              : '0 due right now'}{' '}
            · {reviewedCountInLibrary}/{allStudyCards.length} scheduled
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-200"
            style={{
              width: `${dailyProgressPct}%`,
              backgroundColor: 'var(--ink-solid-bg)',
            }}
          />
        </div>
        {lastRatedFeedback && (
          <p role="status" className="text-xs text-[var(--text-muted)]">
            {lastRatedFeedback}
          </p>
        )}
      </div>

      {/* Empty "Due Now" Caught-Up State */}
      {!current ? (
        <div className="surface-subtle p-7 text-center space-y-3">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[var(--bg-surface)] border border-[var(--border-default)]">
            <Check
              className="w-5 h-5"
              strokeWidth={2.4}
              style={{ color: 'var(--accent-done)' }}
            />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              All due cards reviewed
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Great work preparing for Jan 8 & Setsunan classes. Switch to All or Class & Intro to keep practicing ahead.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setDeckFilter('class_intro');
                setIndex(0);
              }}
              className="btn-primary !text-xs !px-4"
            >
              Practice Class & Intro
            </button>
            <button
              type="button"
              onClick={() => {
                setDeckFilter('all');
                setIndex(0);
              }}
              className="btn-secondary !text-xs !px-4"
            >
              Browse All Cards
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Interactive Flashcard Stage (Zero Nested Interactive Controls) */}
          <div style={{ perspective: '1000px' }}>
            <div className="surface-subtle p-5 sm:p-7 min-h-[300px] flex flex-col justify-between gap-4">
              {/* Top metadata row */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[var(--text-muted)] font-medium">
                  {PHRASE_CATEGORY_DISPLAY[current.category]}
                </span>

                <div className="flex items-center gap-2 text-[var(--text-muted)] tabular-nums">
                  <span className="font-mono-data">
                    {formatNextDueLabel(currentSm2)}
                  </span>
                  <span>·</span>
                  <span>{flipped ? 'Answer' : 'Tap card to flip'}</span>
                </div>
              </div>

              {/* Dedicated Flip Button Region (Sibling to Footer Toolbar) */}
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                aria-pressed={flipped}
                aria-label={
                  flipped
                    ? `Answer side for ${current.english}. Activate to flip back.`
                    : `Question side for ${current.english}. Activate to show answer.`
                }
                className="w-full flex-1 min-h-[168px] rounded-[10px] px-4 py-5 flex flex-col items-center justify-center text-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] transition-colors cursor-pointer select-none"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {!flipped ? (
                    <motion.div
                      key={`front-${current.id}-${direction}`}
                      initial={prefersReduced ? false : { opacity: 0, rotateX: -10 }}
                      animate={{ opacity: 1, rotateX: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, rotateX: 10 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-3 w-full"
                    >
                      {direction === 'en-to-jp' ? (
                        <>
                          <p className="text-xl sm:text-2xl font-semibold text-[var(--text-primary)] leading-snug max-w-xl mx-auto">
                            {current.english}
                          </p>
                          {showHint ? (
                            <p className="text-sm text-[var(--text-secondary)]">
                              {current.romaji}
                            </p>
                          ) : (
                            <p className="text-xs text-[var(--text-muted)]">
                              Say it aloud in Japanese, then tap to check
                            </p>
                          )}
                        </>
                      ) : (
                        <>
                          <p className="font-jp text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] leading-snug">
                            {current.japanese}
                          </p>
                          {showHint && (
                            <div className="space-y-1">
                              <p className="font-jp text-sm text-[var(--text-secondary)]">
                                {current.kana}
                              </p>
                              <p className="text-xs text-[var(--text-muted)]">
                                {current.romaji}
                              </p>
                            </div>
                          )}
                        </>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`back-${current.id}-${direction}`}
                      initial={prefersReduced ? false : { opacity: 0, rotateX: 10 }}
                      animate={{ opacity: 1, rotateX: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, rotateX: -10 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-2.5 w-full"
                    >
                      <p className="font-jp text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] leading-snug">
                        {current.japanese}
                      </p>
                      <p className="font-jp text-sm text-[var(--text-secondary)]">
                        {current.kana}
                      </p>
                      <p className="text-sm text-[var(--text-secondary)]">
                        {current.romaji}
                      </p>
                      <p className="text-sm font-medium text-[var(--text-primary)] pt-1">
                        {current.english}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] max-w-lg mx-auto">
                        {current.contextNote}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </button>

              {/* Footer Toolbar: Speak + Speed + Check My Accent (AI) + Flip */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speech.speak(current.id, current.japanese, activeRate)}
                    className={
                      isSpeaking
                        ? 'btn-primary !text-xs !px-3.5'
                        : 'btn-secondary !text-xs !px-3.5'
                    }
                    aria-label={`Speak ${current.english} in Japanese`}
                  >
                    {isSpeaking ? (
                      <>
                        <VolumeX className="w-4 h-4" strokeWidth={1.9} />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.9} />
                        <span>Speak</span>
                      </>
                    )}
                  </button>

                  {/* 1.0× / 0.7× Speed Toggle */}
                  <div
                    className="flex rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5"
                    role="group"
                    aria-label="Speech speed"
                  >
                    {(
                      [
                        { key: 'normal', label: '1.0×' },
                        { key: 'slow', label: '0.7×' },
                      ] as const
                    ).map((spd) => {
                      const active = speechSpeed === spd.key;
                      return (
                        <button
                          key={spd.key}
                          type="button"
                          onClick={() => setSpeechSpeed(spd.key)}
                          aria-pressed={active}
                          className="min-h-[44px] min-w-[44px] px-2.5 rounded-[8px] text-xs font-mono-data font-medium transition-colors cursor-pointer"
                          style={
                            active
                              ? {
                                  backgroundColor: 'var(--bg-active)',
                                  color: 'var(--text-primary)',
                                }
                              : { color: 'var(--text-muted)' }
                          }
                        >
                          {spd.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Check My Accent (AI) */}
                  <button
                    type="button"
                    disabled={accentChecking}
                    onClick={() => void handleStartAccentMic()}
                    className={
                      recording
                        ? 'btn-primary !text-xs !px-3.5'
                        : 'btn-secondary !text-xs !px-3.5 disabled:opacity-50'
                    }
                  >
                    <Mic
                      className={`w-3.5 h-3.5 shrink-0 ${
                        recording ? '' : 'text-[var(--text-muted)]'
                      }`}
                      strokeWidth={2}
                    />
                    <span>
                      {recording
                        ? 'Recording…'
                        : accentChecking
                          ? 'Checking…'
                          : 'Check My Accent (AI)'}
                    </span>
                  </button>

                  {!flipped && (
                    <button
                      type="button"
                      onClick={() => setShowHint((h) => !h)}
                      className="btn-ghost !text-xs !px-3"
                      aria-pressed={showHint}
                    >
                      <Eye className="w-3.5 h-3.5" strokeWidth={1.9} />
                      <span>{showHint ? 'Hide Hint' : 'Hint'}</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  className="btn-primary !text-xs !px-4"
                >
                  {flipped ? 'Show Question' : 'Show Answer'}
                </button>
              </div>

              {/* Compact Live Recording Waveform Bar */}
              {recording && (
                <div
                  aria-live="polite"
                  className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full bg-[var(--accent-urgent)] animate-pulse shrink-0"
                        aria-hidden="true"
                      />
                      <span className="font-medium text-[var(--text-primary)] truncate">
                        Say <span className="font-jp">{current.japanese}</span>
                      </span>
                    </div>
                    <span className="font-mono-data tabular-nums text-[var(--text-muted)] shrink-0">
                      {formatRecordingDuration(recordingSec)} / 0:45
                    </span>
                  </div>

                  <div
                    className="h-9 px-2 rounded-[8px] bg-[var(--bg-subtle)] flex items-center justify-between gap-1"
                    role="img"
                    aria-label="Live microphone waveform"
                  >
                    {waveBars.map((level, i) => (
                      <span
                        key={i}
                        className="flex-1 rounded-full bg-[var(--text-primary)] transition-[height] duration-75"
                        style={{
                          height: `${Math.round(Math.max(14, Math.min(100, level * 100)))}%`,
                          opacity: Math.max(0.3, Math.min(1, level + 0.25)),
                        }}
                      />
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={cancelAccentCapture}
                      className="btn-secondary !text-xs !px-3.5"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Cancel</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleFinishAccentMic}
                      className="btn-primary !text-xs !px-4"
                    >
                      <ArrowUp className="w-3.5 h-3.5" strokeWidth={2.2} />
                      <span>Grade Accent</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Graceful Inline Mic / Network Error Alert */}
              {accentError && (
                <div
                  role="alert"
                  className="rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs"
                >
                  <span
                    className="font-medium leading-relaxed"
                    style={{ color: 'var(--accent-urgent)' }}
                  >
                    {accentError}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAccentError(null)}
                    aria-label="Dismiss pronunciation error"
                    className="min-h-[44px] min-w-[44px] -my-2 -mr-2 rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                </div>
              )}

              {/* Live Gemini Accent Verdict */}
              {accentResult && accentResult.cardId === current.id && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      Pronunciation Feedback (AI)
                    </span>
                    <button
                      type="button"
                      onClick={() => setAccentResult(null)}
                      aria-label="Close pronunciation feedback"
                      className="min-h-[44px] min-w-[44px] -my-2 -mr-2 rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                  </div>

                  {accentResult.text ? (
                    <div className="text-sm text-[var(--text-primary)]">
                      <MessageContent content={accentResult.text} />
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      Listening to your Japanese pronunciation…
                    </p>
                  )}

                  {accentResult.shadowPhrases.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {accentResult.shadowPhrases.map((phrase, idx) => {
                        const shadowKey = `accent-shadow-${current.id}-${idx}`;
                        const speakingShadow = speech.speakingId === shadowKey;
                        return (
                          <button
                            key={shadowKey}
                            type="button"
                            onClick={() =>
                              speech.speak(shadowKey, phrase.japanese, activeRate)
                            }
                            className={
                              speakingShadow
                                ? 'btn-primary !text-xs !px-3.5'
                                : 'btn-secondary !text-xs !px-3.5'
                            }
                          >
                            <Volume2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
                            <span>{speakingShadow ? 'Stop' : phrase.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Navigation + Persistent SM-2 Rating Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => goTo(safeIndex - 1)}
                aria-label="Previous practice card"
                className="btn-secondary !px-3.5"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={2} />
                <span>Prev</span>
              </button>
              <button
                type="button"
                onClick={() => goTo(safeIndex + 1)}
                aria-label="Next practice card"
                className="btn-secondary !px-3.5"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>

            <div
              className="grid grid-cols-3 gap-2 sm:flex sm:items-center"
              role="group"
              aria-label="Rate how well you remembered this phrase"
            >
              {(
                [
                  { grade: 'again', label: 'Again', primary: false },
                  { grade: 'good', label: 'Good', primary: true },
                  { grade: 'easy', label: 'Easy', primary: false },
                ] as const
              ).map((btn) => {
                const intervalText = formatSm2IntervalPreview(currentSm2, btn.grade);
                return (
                  <button
                    key={btn.grade}
                    type="button"
                    onClick={() => handleGrade(btn.grade)}
                    className={
                      btn.primary
                        ? 'btn-primary !text-xs !px-4 flex-col sm:flex-row !gap-1.5'
                        : 'btn-secondary !text-xs !px-3.5 flex-col sm:flex-row !gap-1.5'
                    }
                  >
                    <span>{btn.label}</span>
                    <span
                      className={`font-mono-data tabular-nums text-[11px] ${
                        btn.primary ? 'opacity-80' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {intervalText}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Desktop Keyboard Shortcuts Legend */}
          <p className="hidden md:block text-xs text-[var(--text-muted)] text-center">
            Keyboard shortcuts:{' '}
            <span className="font-mono-data text-[var(--text-secondary)]">Space</span> flip ·{' '}
            <span className="font-mono-data text-[var(--text-secondary)]">← / →</span> prev or next ·{' '}
            <span className="font-mono-data text-[var(--text-secondary)]">S</span> speak ·{' '}
            <span className="font-mono-data text-[var(--text-secondary)]">1 / 2 / 3</span> Again / Good / Easy (when flipped)
          </p>
        </>
      )}
    </div>
  );
}
