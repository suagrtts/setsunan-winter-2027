import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  CheckCircle2,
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
  const [masteredIds, setMasteredIds] = useState<Set<string>>(() => new Set());

  // Sync deck order when filtered phrase set changes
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

  const masteredInDeck = orderedPhrases.filter((p) => masteredIds.has(p.id)).length;
  const masteryPct =
    orderedPhrases.length > 0
      ? Math.round((masteredInDeck / orderedPhrases.length) * 100)
      : 0;

  if (!current) {
    return (
      <div className="surface-subtle p-6 text-center">
        <p className="text-sm font-semibold text-[var(--text-primary)]">
          No phrases match this filter
        </p>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Select another category or clear your search to study flashcards.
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
          aria-label="Flashcard prompt language"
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
                className="min-h-[44px] px-3 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer"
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
            className="btn-secondary !text-xs !px-3"
          >
            <Shuffle className="w-3.5 h-3.5" strokeWidth={2} />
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
              className="btn-secondary !text-xs !px-3"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Reset Mastery</span>
            </button>
          )}
        </div>
      </div>

      {/* Mastery Progress Strip */}
      <div className="surface-subtle p-3.5 space-y-2">
        <div className="flex items-center justify-between text-xs tabular-nums">
          <span className="font-semibold text-[var(--text-secondary)]">
            Card{' '}
            <strong className="font-mono-data text-[var(--text-primary)]">
              {safeIndex + 1}
            </strong>{' '}
            of{' '}
            <strong className="font-mono-data text-[var(--text-primary)]">
              {orderedPhrases.length}
            </strong>
          </span>
          <span className="font-mono-data font-semibold text-[var(--accent-emerald)]">
            {masteredInDeck} / {orderedPhrases.length} mastered ({masteryPct}%)
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-200"
            style={{
              width: `${masteryPct}%`,
              backgroundColor: 'var(--accent-emerald)',
            }}
          />
        </div>
      </div>

      {/* Interactive Flashcard Stage */}
      <div style={{ perspective: '1000px' }}>
        <div className="surface-card p-6 sm:p-8 min-h-[290px] flex flex-col justify-between gap-4">
          {/* Card top bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
              {current.category}
            </span>

            <div className="flex items-center gap-2">
              {isMastered && (
                <span
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1"
                  style={{
                    backgroundColor: 'var(--accent-emerald-soft)',
                    color: 'var(--accent-emerald)',
                  }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.2} />
                  <span>Mastered</span>
                </span>
              )}
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {flipped ? 'Answer' : 'Prompt · Tap card to flip'}
              </span>
            </div>
          </div>

          {/* Dedicated Flip Button Region (sibling to footer toolbar — zero nested interactive controls) */}
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-pressed={flipped}
            aria-label={
              flipped
                ? `Flashcard back showing answer for ${current.english}. Activate to flip back.`
                : `Flashcard front for ${current.english}. Activate to reveal answer.`
            }
            className="w-full flex-1 min-h-[164px] rounded-[10px] px-3 py-4 flex flex-col items-center justify-center text-center hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer select-none"
          >
            <AnimatePresence mode="wait" initial={false}>
              {!flipped ? (
                <motion.div
                  key={`front-${current.id}-${direction}`}
                  initial={prefersReduced ? false : { opacity: 0, rotateX: -12 }}
                  animate={{ opacity: 1, rotateX: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, rotateX: 12 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-3 w-full"
                >
                  {direction === 'en-to-jp' ? (
                    <>
                      <p className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-snug max-w-xl mx-auto">
                        {current.english}
                      </p>
                      {showHint ? (
                        <p className="text-sm font-mono-data text-[var(--accent-emerald)]">
                          {current.romaji}
                        </p>
                      ) : (
                        <p className="text-xs text-[var(--text-muted)]">
                          How do you say this naturally in Osaka?
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="font-jp text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-snug">
                        {current.japanese}
                      </p>
                      {showHint && (
                        <div className="space-y-1">
                          <p className="font-jp text-sm text-[var(--text-secondary)]">
                            {current.kana}
                          </p>
                          <p className="text-xs font-mono-data text-[var(--accent-emerald)]">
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
                  initial={prefersReduced ? false : { opacity: 0, rotateX: 12 }}
                  animate={{ opacity: 1, rotateX: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, rotateX: -12 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-2.5 w-full"
                >
                  <p className="font-jp text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-snug">
                    {current.japanese}
                  </p>
                  <p className="font-jp text-sm text-[var(--text-secondary)]">
                    {current.kana}
                  </p>
                  <p className="text-sm font-mono-data font-semibold text-[var(--accent-emerald)]">
                    {current.romaji}
                  </p>
                  <p className="text-sm font-semibold text-[var(--text-primary)] pt-1">
                    {current.english}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] max-w-lg mx-auto">
                    {current.contextNote}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </button>

          {/* Card Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => speech.speak(current.id, current.japanese, 0.95)}
                className={isSpeaking ? 'btn-emerald !text-xs !px-3.5' : 'btn-secondary !text-xs !px-3.5'}
                aria-label={`Speak ${current.english} in Japanese`}
              >
                {isSpeaking ? (
                  <>
                    <VolumeX className="w-4 h-4" strokeWidth={2} />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" strokeWidth={2} />
                    <span>Speak JP</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => speech.speak(`${current.id}-slow`, current.japanese, 0.68)}
                className="btn-secondary !text-xs !px-3"
                aria-label={`Speak ${current.english} slowly in Japanese`}
              >
                <span className="font-mono-data">0.7× Slow</span>
              </button>

              {!flipped && (
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className="btn-secondary !text-xs !px-3"
                  aria-pressed={showHint}
                >
                  <Eye className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>{showHint ? 'Hide Hint' : 'Romaji Hint'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="btn-primary !text-xs !px-4"
            >
              {flipped ? 'Show Prompt' : 'Reveal Answer'}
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
            aria-label="Previous flashcard"
            className="btn-secondary !px-3.5"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={2.2} />
            <span>Prev</span>
          </button>
          <button
            type="button"
            onClick={() => goTo(safeIndex + 1)}
            aria-label="Next flashcard"
            className="btn-secondary !px-3.5"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" strokeWidth={2.2} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => markResult(false)}
            className="btn-secondary !text-xs !px-3.5"
          >
            Still Practicing
          </button>
          <button
            type="button"
            onClick={() => markResult(true)}
            className="btn-emerald !text-xs !px-4"
          >
            <CheckCircle2 className="w-4 h-4" strokeWidth={2.2} />
            <span>Got It</span>
          </button>
        </div>
      </div>
    </div>
  );
}
