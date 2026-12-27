import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Shuffle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PhraseEntry } from '../../data/tripData';
import type { JapaneseSpeechState } from './useJapaneseSpeech';

const PHRASE_CATEGORY_DISPLAY: Record<PhraseEntry['category'], string> = {
  'Arrival & Transit': 'Airport & Trains',
  'Keihan Bus & Campus': 'Bus & School',
  'Dining & Conbini': 'Food & Convenience Stores',
  'Shopping & Tax-Free': 'Shopping & Tax-Free',
  'Osaka-ben Fun': 'Osaka Slang',
  Emergency: 'Emergency',
};

interface FlashcardDeckProps {
  phrases: PhraseEntry[];
  speech: JapaneseSpeechState;
}

export function FlashcardDeck({ phrases, speech }: FlashcardDeckProps) {
  const prefersReduced = useReducedMotion();

  const [deckOrder, setDeckOrder] = useState<string[]>(() => phrases.map((p) => p.id));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [direction, setDirection] = useState<'en-to-jp' | 'jp-to-en'>('en-to-jp');
  const [speechSpeed, setSpeechSpeed] = useState<'normal' | 'slow'>('normal');
  const [masteredIds, setMasteredIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setDeckOrder(phrases.map((p) => p.id));
    setIndex(0);
    setFlipped(false);
    setShowHint(false);
  }, [phrases]);

  const orderedPhrases = useMemo(() => {
    const map = new Map(phrases.map((p) => [p.id, p]));
    const resolved = deckOrder
      .map((id) => map.get(id))
      .filter((p): p is PhraseEntry => Boolean(p));
    return resolved.length > 0 ? resolved : phrases;
  }, [deckOrder, phrases]);

  const safeIndex = Math.min(index, Math.max(0, orderedPhrases.length - 1));
  const current = orderedPhrases[safeIndex];
  const activeRate = speechSpeed === 'slow' ? 0.7 : 1.0;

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
        speech.stop();
        setIndex((i) => (i + 1) % orderedPhrases.length);
        setFlipped(false);
        setShowHint(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        speech.stop();
        setIndex((i) => (i - 1 + orderedPhrases.length) % orderedPhrases.length);
        setFlipped(false);
        setShowHint(false);
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        speech.speak(current.id, current.japanese, activeRate);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRate, current, orderedPhrases.length, speech]);

  const masteredInDeck = orderedPhrases.filter((p) => masteredIds.has(p.id)).length;
  const masteryPct =
    orderedPhrases.length > 0
      ? Math.round((masteredInDeck / orderedPhrases.length) * 100)
      : 0;

  if (!current) {
    return (
      <div className="surface-subtle p-6 text-center">
        <p className="text-sm font-medium text-[var(--text-primary)]">
          No phrases match this filter
        </p>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Select another category to start practicing.
        </p>
      </div>
    );
  }

  const isMastered = masteredIds.has(current.id);
  const isSpeaking = speech.speakingId === current.id;

  const goTo = (nextIdx: number) => {
    speech.stop();
    const wrapped = (nextIdx + orderedPhrases.length) % orderedPhrases.length;
    setIndex(wrapped);
    setFlipped(false);
    setShowHint(false);
  };

  const handleShuffle = () => {
    speech.stop();
    const copy = [...orderedPhrases.map((p) => p.id)];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setDeckOrder(copy);
    setIndex(0);
    setFlipped(false);
    setShowHint(false);
  };

  const markResult = (known: boolean) => {
    setMasteredIds((prev) => {
      const next = new Set(prev);
      if (known) next.add(current.id);
      else next.delete(current.id);
      return next;
    });
    goTo(safeIndex + 1);
  };

  return (
    <div className="space-y-4">
      {/* Study Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="flex rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1"
          role="group"
          aria-label="Practice card language direction"
        >
          {(
            [
              { key: 'en-to-jp', label: 'English → Japanese' },
              { key: 'jp-to-en', label: 'Japanese → English' },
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
                className="min-h-[44px] px-3.5 rounded-[8px] text-xs font-medium transition-colors cursor-pointer"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }
                    : { color: 'var(--text-muted)' }
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleShuffle}
            className="btn-secondary !text-xs !px-3.5"
          >
            <Shuffle className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.9} />
            <span>Shuffle</span>
          </button>

          {masteredInDeck > 0 && (
            <button
              type="button"
              onClick={() => {
                setMasteredIds(new Set());
                setIndex(0);
                setFlipped(false);
              }}
              className="btn-ghost !text-xs !px-3"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Calm Mastery Progress Strip */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs tabular-nums">
          <span className="text-[var(--text-secondary)]">
            Card{' '}
            <strong className="font-mono-data text-[var(--text-primary)]">
              {safeIndex + 1}
            </strong>{' '}
            of{' '}
            <strong className="font-mono-data text-[var(--text-primary)]">
              {orderedPhrases.length}
            </strong>
          </span>
          <span className="font-mono-data text-[var(--text-muted)]">
            {masteredInDeck}/{orderedPhrases.length} learned ({masteryPct}%)
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-200"
            style={{
              width: `${masteryPct}%`,
              backgroundColor: 'var(--ink-solid-bg)',
            }}
          />
        </div>
      </div>

      {/* Interactive Flashcard Stage (Zero Nested Interactive Controls) */}
      <div style={{ perspective: '1000px' }}>
        <div className="surface-subtle p-5 sm:p-7 min-h-[290px] flex flex-col justify-between gap-4">
          {/* Top metadata row */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-muted)] font-medium">
              {PHRASE_CATEGORY_DISPLAY[current.category]}
            </span>

            <div className="flex items-center gap-2 text-[var(--text-muted)]">
              {isMastered && (
                <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                  <Check
                    className="w-3.5 h-3.5"
                    strokeWidth={2.3}
                    style={{ color: 'var(--accent-done)' }}
                  />
                  <span>Learned</span>
                  <span>·</span>
                </span>
              )}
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

          {/* Footer Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => speech.speak(current.id, current.japanese, activeRate)}
                className={
                  isSpeaking ? 'btn-primary !text-xs !px-3.5' : 'btn-secondary !text-xs !px-3.5'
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
        </div>
      </div>

      {/* Navigation & Self-Check Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => markResult(false)}
            className="btn-secondary !text-xs !px-3.5"
          >
            Practice Again
          </button>
          <button
            type="button"
            onClick={() => markResult(true)}
            className="btn-primary !text-xs !px-4"
          >
            <Check className="w-4 h-4" strokeWidth={2.2} />
            <span>Got It</span>
          </button>
        </div>
      </div>

      {/* Desktop Keyboard Shortcuts Legend */}
      <p className="hidden md:block text-xs text-[var(--text-muted)] text-center">
        Keyboard shortcuts: <span className="font-mono-data text-[var(--text-secondary)]">Space</span> flip ·{' '}
        <span className="font-mono-data text-[var(--text-secondary)]">← / →</span> prev or next ·{' '}
        <span className="font-mono-data text-[var(--text-secondary)]">S</span> speak Japanese
      </p>
    </div>
  );
}
