import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpDown,
  BookOpen,
  Bus,
  Camera,
  Check,
  ChevronDown,
  Coins,
  Copy,
  ExternalLink,
  IdCard,
  Languages,
  Layers,
  Mail,
  Maximize2,
  MessageSquare,
  Phone,
  Pill,
  Recycle,
  Search,
  ShoppingBag,
  Smartphone,
  SlidersHorizontal,
  Sun,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  EMERGENCY_CONTACTS,
  ESSENTIAL_APPS,
  JAPAN_ETIQUETTE_RULES,
  PHRASEBOOK_ENTRIES,
  PROGRAM_INFO,
  type PhraseEntry,
} from '../data/tripData';
import { useTripStore, type AssistantIntent } from '../lib/store';
import {
  SETSUNAN_CLASS_DECK,
  countDueCards,
  readSm2Store,
} from '../lib/sm2';
import { CoinHelper } from './toolkit/CoinHelper';
import { FlashcardDeck } from './toolkit/FlashcardDeck';
import { useJapaneseSpeech } from './toolkit/useJapaneseSpeech';

type PhraseCategory = PhraseEntry['category'];

const PHRASE_CATEGORIES: PhraseCategory[] = [
  'Arrival & Transit',
  'Keihan Bus & Campus',
  'Dining & Conbini',
  'Shopping & Tax-Free',
  'Osaka-ben Fun',
  'Emergency',
];

const PHRASE_CATEGORY_LABELS: Record<PhraseCategory, string> = {
  'Arrival & Transit': 'Airport & Trains',
  'Keihan Bus & Campus': 'Bus & School',
  'Dining & Conbini': 'Food & Convenience Stores',
  'Shopping & Tax-Free': 'Shopping & Tax-Free',
  'Osaka-ben Fun': 'Osaka Slang',
  Emergency: 'Emergency',
};

const INITIAL_PHRASE_LIMIT = 6;

interface CameraLensCard {
  intent: AssistantIntent;
  title: string;
  subtitle: string;
  prompt: string;
  icon: 'appliance' | 'trash' | 'food_label' | 'meds';
}

const CAMERA_DECODE_LENSES: CameraLensCard[] = [
  {
    intent: 'appliance',
    title: 'Washer / AC Remote',
    subtitle: 'Dorm buttons & cycles',
    prompt:
      'Decode the Japanese buttons on this dorm washing machine, dryer, or AC/heater remote. Tell me which buttons to press and which to avoid.',
    icon: 'appliance',
  },
  {
    intent: 'trash',
    title: 'Osaka Trash Sorter',
    subtitle: 'Exact bin & cap prep',
    prompt:
      'Which Osaka dorm trash bin does this item go in, and how should I prep the cap/label?',
    icon: 'trash',
  },
  {
    intent: 'food_label',
    title: 'Pork & Allergen Check',
    subtitle: 'Convenience store labels',
    prompt:
      'Check this Japanese food label for pork, pork extract, gelatin, alcohol, and major allergens.',
    icon: 'food_label',
  },
  {
    intent: 'meds',
    title: 'Drugstore / Meds',
    subtitle: 'Dosage & banned checks',
    prompt:
      'Translate this Japanese medicine box: what it treats, adult dosage, and check for drowsiness or banned ingredients.',
    icon: 'meds',
  },
];

function LensCardIcon({ icon }: { icon: CameraLensCard['icon'] }) {
  const cls = 'w-4 h-4 text-[var(--text-muted)] shrink-0';
  if (icon === 'appliance') return <SlidersHorizontal className={cls} strokeWidth={1.9} />;
  if (icon === 'trash') return <Recycle className={cls} strokeWidth={1.9} />;
  if (icon === 'food_label') return <UtensilsCrossed className={cls} strokeWidth={1.9} />;
  return <Pill className={cls} strokeWidth={1.9} />;
}

const QUICK_COUNTER_CARDS: PhraseEntry[] = [
  {
    id: 'counter_no_bag',
    category: 'Dining & Conbini',
    english: 'No bag, thank you',
    japanese: '袋はいりません',
    kana: 'ふくろ は いりません',
    romaji: 'Fukuro wa irimasen',
    contextNote: 'Show or say at Lawson, 7-Eleven, or FamilyMart checkout.',
  },
  {
    id: 'counter_heat_up',
    category: 'Dining & Conbini',
    english: 'Please heat this up',
    japanese: '温めてください',
    kana: 'あたためて ください',
    romaji: 'Atatamete kudasai',
    contextNote: 'For convenience store bento boxes, pasta, or hot sandwiches.',
  },
  {
    id: 'counter_ic_card',
    category: 'Dining & Conbini',
    english: 'Pay with IC card',
    japanese: 'ICカードで払います',
    kana: 'あいしーかーど で はらいます',
    romaji: 'IC kaado de haraimasu',
    contextNote: 'Use when paying with ICOCA or Welcome Suica at the register.',
  },
  {
    id: 'counter_tax_free',
    category: 'Shopping & Tax-Free',
    english: 'Tax-Free please',
    japanese: '免税できますか',
    kana: 'めんぜい できますか',
    romaji: 'Menzei dekimasu ka',
    contextNote: 'For purchases ¥5,500 or more — have your physical passport ready.',
  },
  {
    id: 'counter_water',
    category: 'Dining & Conbini',
    english: 'Water please',
    japanese: 'お水ください',
    kana: 'おみず ください',
    romaji: 'Omizu kudasai',
    contextNote: 'Tap water is free and safe to drink at Japanese restaurants.',
  },
  {
    id: 'counter_check',
    category: 'Dining & Conbini',
    english: 'Check please',
    japanese: 'お会計お願いします',
    kana: 'おかいけい おねがいします',
    romaji: 'Okaikei onegaishimasu',
    contextNote: 'Many casual restaurants have you pay at the front register.',
  },
];

function EtiquetteIcon({ index }: { index: number }) {
  const props = {
    className: 'w-4 h-4 shrink-0 mt-0.5 text-[var(--text-muted)]',
    strokeWidth: 1.9,
  };
  if (index === 0) return <ArrowUpDown {...props} />;
  if (index === 1) return <VolumeX {...props} />;
  if (index === 2) return <ShoppingBag {...props} />;
  if (index === 3) return <Bus {...props} />;
  return <IdCard {...props} />;
}

export function ToolkitView() {
  const { openAssistant } = useTripStore();
  const prefersReduced = useReducedMotion();
  const speech = useJapaneseSpeech();

  const [mode, setMode] = useState<'phrasebook' | 'flashcards'>('phrasebook');
  const [selectedCategory, setSelectedCategory] = useState<'All' | PhraseCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllPhrases, setShowAllPhrases] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [largePhrase, setLargePhrase] = useState<PhraseEntry | null>(null);
  const [cardFontScale, setCardFontScale] = useState<'normal' | 'large' | 'xlarge'>('large');
  const [brightScreen, setBrightScreen] = useState(false);
  const [coinsExpanded, setCoinsExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.hash === '#japanese-coin-helper'
  );
  const [appsExpanded, setAppsExpanded] = useState(false);
  const [dueCardCount, setDueCardCount] = useState<number>(() =>
    countDueCards([...SETSUNAN_CLASS_DECK, ...PHRASEBOOK_ENTRIES], readSm2Store())
  );

  // Auto-expand Japanese Coins card when jumped to from Cmd+K / hash link
  useEffect(() => {
    const handleFocusSection = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail === 'japanese-coin-helper') {
        setCoinsExpanded(true);
      }
    };
    const handleHashChange = () => {
      if (window.location.hash === '#japanese-coin-helper') {
        setCoinsExpanded(true);
      }
    };
    window.addEventListener('kansai27:focus-section', handleFocusSection);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('kansai27:focus-section', handleFocusSection);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const openLargePhrase = (entry: PhraseEntry) => {
    setLargePhrase(entry);
    setCardFontScale('large');
  };

  useEffect(() => {
    if (!largePhrase) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLargePhrase(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [largePhrase]);

  const filteredPhrases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PHRASEBOOK_ENTRIES.filter((entry) => {
      if (selectedCategory !== 'All' && entry.category !== selectedCategory) return false;
      if (q) {
        const hay = `${entry.english} ${entry.japanese} ${entry.kana} ${entry.romaji} ${entry.contextNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [searchQuery, selectedCategory]);

  const shouldTruncate =
    mode === 'phrasebook' &&
    selectedCategory === 'All' &&
    searchQuery.trim() === '' &&
    !showAllPhrases &&
    filteredPhrases.length > INITIAL_PHRASE_LIMIT;

  const visiblePhrases = shouldTruncate
    ? filteredPhrases.slice(0, INITIAL_PHRASE_LIMIT)
    : filteredPhrases;

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1500);
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = value;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        setCopiedKey(key);
        window.setTimeout(() => {
          setCopiedKey((curr) => (curr === key ? null : curr));
        }, 1500);
      } catch {
        // ignore clipboard denial
      }
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
          Japanese Phrases & Help
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Everyday Osaka phrases, camera decoders, coin helper, practice cards, and emergency contacts.
        </p>
      </div>

      {/* Camera Point-and-Decode (AI) 4-Lens Strip */}
      <section
        aria-label="Camera Point-and-Decode AI Lenses"
        className="surface-card p-6 sm:p-7 space-y-4 min-w-0"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
              Camera Point-and-Decode (AI)
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Snap dorm machines, trash marks, convenience store labels, or medicine boxes for instant answers.
            </p>
          </div>
          <Camera className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-1" strokeWidth={1.9} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {CAMERA_DECODE_LENSES.map((lens) => (
            <button
              key={lens.intent}
              type="button"
              onClick={() => openAssistant(lens.prompt, lens.intent)}
              className="min-h-[82px] p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-active)] transition-colors text-left flex flex-col justify-between gap-2 cursor-pointer"
            >
              <LensCardIcon icon={lens.icon} />
              <div className="min-w-0">
                <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] block leading-snug">
                  {lens.title}
                </span>
                <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">
                  {lens.subtitle}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Expandable Japanese Coins & Smart Change Helper */}
      <section
        id="japanese-coin-helper"
        aria-label="Japanese Coins and Smart Change Helper"
        className="surface-card p-6 min-w-0"
      >
        <button
          type="button"
          onClick={() => setCoinsExpanded((v) => !v)}
          aria-expanded={coinsExpanded}
          className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <Coins
              className="w-4 h-4 mt-1 text-[var(--text-muted)] shrink-0"
              strokeWidth={1.9}
            />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight">
                Japanese Coins & Smart Change
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                ¥1 to ¥500 guide + Clear My Coins calculator + 30-second register speed drill
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
              coinsExpanded ? 'rotate-180' : ''
            }`}
            strokeWidth={2}
          />
        </button>

        {coinsExpanded && (
          <div className="mt-5 pt-5 border-t border-[var(--border-subtle)]">
            <CoinHelper />
          </div>
        )}
      </section>

      {/* Quick Counter Cards (Convenience Stores & Dining) */}
      <section
        aria-label="Quick Counter Cards for Convenience Stores and Dining"
        className="surface-card p-6 sm:p-7 space-y-4 min-w-0"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
              Quick Counter Cards
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Convenience stores & dining — tap any card to show staff in large text or play audio.
            </p>
          </div>

          <button
            type="button"
            onClick={() => openAssistant(undefined, 'interpret_jp')}
            className="btn-secondary !text-xs !px-3.5 shrink-0"
          >
            <Languages className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
            <span>Listen & Translate Live Japanese (Voice AI)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {QUICK_COUNTER_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => openLargePhrase(card)}
              className="min-h-[84px] p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-active)] transition-colors text-left flex flex-col justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {card.english}
                </span>
                <Maximize2
                  className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 mt-0.5"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              </div>
              <span className="font-jp text-lg font-semibold text-[var(--text-primary)] leading-snug">
                {card.japanese}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Section 1: Useful Japanese Phrases & Practice Cards */}
      <section
        aria-label="Useful Japanese Phrases and Practice Cards"
        className="surface-card p-6 sm:p-7 space-y-5 min-w-0"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
              Useful Japanese Phrases
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Tap Speak to hear it out loud, or switch to Practice Cards before Jan 8.
            </p>
          </div>

          <div
            className="grid grid-cols-2 sm:flex rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1 w-full sm:w-auto max-w-full"
            role="group"
            aria-label="Phrase display mode"
          >
            <button
              type="button"
              onClick={() => setMode('phrasebook')}
              aria-pressed={mode === 'phrasebook'}
              className="min-h-[44px] px-2.5 sm:px-3.5 rounded-[8px] text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 min-w-0"
              style={
                mode === 'phrasebook'
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }
                  : { color: 'var(--text-muted)' }
              }
            >
              <BookOpen className="w-4 h-4 shrink-0" strokeWidth={1.9} />
              <span className="truncate">Phrase List</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('flashcards')}
              aria-pressed={mode === 'flashcards'}
              className="min-h-[44px] px-2.5 sm:px-3.5 rounded-[8px] text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 min-w-0"
              style={
                mode === 'flashcards'
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }
                  : { color: 'var(--text-muted)' }
              }
            >
              <Layers className="w-4 h-4 shrink-0" strokeWidth={1.9} />
              <span className="tabular-nums truncate">
                Practice{dueCardCount > 0 ? ` · ${dueCardCount} due` : ' Cards'}
              </span>
            </button>
          </div>
        </div>

        {/* Speech status fallback notice (quiet neutral) */}
        {speech.statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className="surface-subtle px-4 py-2.5 text-xs text-[var(--text-secondary)]"
          >
            {speech.statusMessage}
          </div>
        )}

        {/* Category Tabs + Search (Phrase List mode — Practice Cards has its own SM-2 Deck Filter chips) */}
        {mode === 'phrasebook' && (
          <div className="space-y-3">
            <div
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
              role="tablist"
              aria-label="Filter phrases by situation"
            >
              {(['All', ...PHRASE_CATEGORIES] as const).map((cat) => {
                const count =
                  cat === 'All'
                    ? PHRASEBOOK_ENTRIES.length
                    : PHRASEBOOK_ENTRIES.filter((p) => p.category === cat).length;
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedCategory(cat);
                      setShowAllPhrases(false);
                    }}
                    className="min-h-[44px] px-3.5 rounded-[10px] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--bg-active)',
                            color: 'var(--text-primary)',
                          }
                        : {
                            backgroundColor: 'transparent',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    <span>{cat === 'All' ? 'All' : PHRASE_CATEGORY_LABELS[cat]}</span>
                    <span className="font-mono-data tabular-nums text-[var(--text-muted)]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.9}
              />
              <label htmlFor="phrase-search" className="sr-only">
                Search Japanese phrases
              </label>
              <input
                id="phrase-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search English, Romaji, or Japanese (Noe, Tax-Free, ookini…)"
                className="input-field !pl-9"
              />
            </div>
          </div>
        )}

        {/* Phrasebook List OR SM-2 Spaced-Repetition Japanese Tutor */}
        {mode === 'flashcards' ? (
          <FlashcardDeck
            phrases={PHRASEBOOK_ENTRIES}
            speech={speech}
            onDueCountChange={setDueCardCount}
          />
        ) : filteredPhrases.length === 0 ? (
          <div className="border-t border-[var(--border-subtle)] pt-6 pb-2 text-center space-y-1.5">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No phrases matched “{searchQuery}”
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Try searching for Noe, bus, ICOCA, Tax-Free, or Osaka slang.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visiblePhrases.map((entry) => {
                const isSpeaking = speech.speakingId === entry.id;
                const isCopied = copiedKey === entry.id;
                const isEmergency = entry.category === 'Emergency';

                return (
                  <article
                    key={entry.id}
                    className="surface-subtle p-4 sm:p-5 flex flex-col justify-between gap-3.5 min-w-0"
                  >
                    <div className="space-y-2 min-w-0">
                      <span
                        className="text-xs font-medium block"
                        style={{
                          color: isEmergency
                            ? 'var(--accent-urgent)'
                            : 'var(--text-muted)',
                        }}
                      >
                        {PHRASE_CATEGORY_LABELS[entry.category]}
                      </span>

                      <p className="font-jp text-xl sm:text-2xl font-semibold text-[var(--text-primary)] leading-snug break-words">
                        {entry.japanese}
                      </p>

                      <p className="text-sm font-medium text-[var(--text-primary)] leading-snug">
                        {entry.english}
                      </p>

                      <div className="space-y-0.5 text-xs text-[var(--text-secondary)]">
                        <p className="font-jp leading-relaxed">{entry.kana}</p>
                        <p className="text-[var(--text-muted)] break-words">{entry.romaji}</p>
                      </div>

                      <p className="text-xs text-[var(--text-muted)] leading-relaxed pt-0.5">
                        {entry.contextNote}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => speech.speak(entry.id, entry.japanese, 0.95)}
                        className={
                          isSpeaking
                            ? 'btn-primary !text-xs !px-3'
                            : 'btn-ghost !text-xs !px-3'
                        }
                        aria-label={
                          isSpeaking
                            ? `Stop speaking ${entry.english}`
                            : `Speak Japanese for ${entry.english}`
                        }
                      >
                        {isSpeaking ? (
                          <>
                            <VolumeX className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                            <span>Speak</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopy(entry.id, entry.japanese)}
                        className="btn-ghost !text-xs !px-3"
                        aria-label={`Copy Japanese text for ${entry.english}`}
                      >
                        {isCopied ? (
                          <>
                            <Check
                              className="w-3.5 h-3.5 shrink-0"
                              strokeWidth={2.3}
                              style={{ color: 'var(--accent-done)' }}
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openLargePhrase(entry)}
                        className="min-h-[44px] min-w-[44px] ml-auto rounded-[8px] hover:bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                        aria-label={`Show large Japanese card for ${entry.english}`}
                        title="Show large text to staff"
                      >
                        <Maximize2 className="w-4 h-4" strokeWidth={1.9} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {selectedCategory === 'All' &&
              searchQuery.trim() === '' &&
              filteredPhrases.length > INITIAL_PHRASE_LIMIT && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAllPhrases((v) => !v)}
                    className="btn-secondary !text-xs !px-4"
                  >
                    <span>
                      {showAllPhrases
                        ? 'Show fewer phrases'
                        : `Show all ${filteredPhrases.length} phrases`}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-150 ${
                        showAllPhrases ? 'rotate-180' : ''
                      }`}
                      strokeWidth={2}
                    />
                  </button>
                </div>
              )}
          </div>
        )}
      </section>

      {/* Section 2: Important & Emergency Contacts (Calm Airy Hairline List) */}
      <section
        aria-label="Important and Emergency Contacts"
        className="surface-card p-6 sm:p-7 space-y-4 min-w-0"
      >
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
            Important & Emergency Contacts
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Tap to call, email, or copy numbers for Setsunan University, the dorm, and 24/7 Japan hotlines.
          </p>
        </div>

        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {/* LINE Naoki Ito Reminder Row */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <MessageSquare
                className="w-4 h-4 mt-0.5 text-[var(--text-muted)] shrink-0"
                strokeWidth={1.9}
              />
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-[var(--text-primary)]">
                  LINE · {PROGRAM_INFO.lineContact.name}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  {PROGRAM_INFO.lineContact.instruction}
                </p>
              </div>
            </div>
            <a
              href={PROGRAM_INFO.lineContact.appUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary !text-xs !px-3.5 shrink-0"
            >
              <span>Open LINE</span>
              <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.9} />
            </a>
          </div>

          {/* All Official & Emergency Contacts */}
          {EMERGENCY_CONTACTS.map((contact) => {
            const isEmergency = contact.priority === 'emergency';
            const phoneCopyKey = `phone-${contact.id}`;
            const emailCopyKey = `email-${contact.id}`;
            const addrCopyKey = `addr-${contact.id}`;

            return (
              <div
                key={contact.id}
                className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h3 className="text-sm font-medium text-[var(--text-primary)]">
                      {contact.title}
                    </h3>
                    <span className="text-xs text-[var(--text-muted)]">
                      · {contact.subtitle}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {contact.phone && (
                      <span
                        className="font-mono-data font-semibold tabular-nums"
                        style={{
                          color: isEmergency
                            ? 'var(--accent-urgent)'
                            : 'var(--text-primary)',
                        }}
                      >
                        {contact.phone}
                      </span>
                    )}
                    {contact.email && (
                      <span className="font-mono-data text-[var(--text-secondary)] break-all">
                        {contact.email}
                      </span>
                    )}
                  </div>

                  {contact.address && (
                    <p className="text-xs text-[var(--text-muted)] break-words">
                      {contact.address}
                    </p>
                  )}
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {contact.note}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {contact.phone && (
                    <>
                      <a
                        href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}
                        className={
                          isEmergency
                            ? 'btn-primary !text-xs !px-3.5'
                            : 'btn-secondary !text-xs !px-3.5'
                        }
                      >
                        <Phone className="w-3.5 h-3.5" strokeWidth={1.9} />
                        <span>Call</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleCopy(phoneCopyKey, contact.phone!)}
                        className="btn-ghost !text-xs !px-3"
                        aria-label={`Copy phone number for ${contact.title}`}
                      >
                        {copiedKey === phoneCopyKey ? (
                          <>
                            <Check
                              className="w-3.5 h-3.5"
                              strokeWidth={2.3}
                              style={{ color: 'var(--accent-done)' }}
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.9} />
                            <span>Copy #</span>
                          </>
                        )}
                      </button>
                    </>
                  )}

                  {contact.email && (
                    <>
                      <a
                        href={`mailto:${contact.email}`}
                        className="btn-secondary !text-xs !px-3"
                      >
                        <Mail className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.9} />
                        <span>Email</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleCopy(emailCopyKey, contact.email!)}
                        className="btn-ghost !text-xs !px-3"
                        aria-label={`Copy email for ${contact.title}`}
                      >
                        {copiedKey === emailCopyKey ? (
                          <>
                            <Check
                              className="w-3.5 h-3.5"
                              strokeWidth={2.3}
                              style={{ color: 'var(--accent-done)' }}
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.9} />
                            <span>Copy Email</span>
                          </>
                        )}
                      </button>
                    </>
                  )}

                  {contact.address && (
                    <button
                      type="button"
                      onClick={() => handleCopy(addrCopyKey, contact.address!)}
                      className="btn-ghost !text-xs !px-3"
                      aria-label={`Copy address for ${contact.title}`}
                    >
                      {copiedKey === addrCopyKey ? (
                        <>
                          <Check
                            className="w-3.5 h-3.5"
                            strokeWidth={2.3}
                            style={{ color: 'var(--accent-done)' }}
                          />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.9} />
                          <span>Address</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3: Local Etiquette & Tips */}
      <section
        aria-label="Local Etiquette and Tips"
        className="surface-card p-6 sm:p-7 space-y-4 min-w-0"
      >
        <div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
            Local Etiquette & Tips
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Five everyday rules for trains, buses, and shopping in Osaka.
          </p>
        </div>

        <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {JAPAN_ETIQUETTE_RULES.map((rule, idx) => (
            <li key={rule.title} className="py-3.5 flex items-start gap-3">
              <EtiquetteIcon index={idx} />
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-[var(--text-primary)]">
                  {rule.title}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  {rule.detail}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Section 4: Collapsible Apps to Download */}
      <section aria-label="Apps to Download" className="surface-card p-6 min-w-0">
        <button
          type="button"
          onClick={() => setAppsExpanded((v) => !v)}
          aria-expanded={appsExpanded}
          className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <Smartphone
              className="w-4 h-4 mt-1 text-[var(--text-muted)] shrink-0"
              strokeWidth={1.9}
            />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight">
                Apps to Download
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                LINE · Welcome Suica / ICOCA · Google Maps · Google Translate · Visit Japan Web
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
              appsExpanded ? 'rotate-180' : ''
            }`}
            strokeWidth={2}
          />
        </button>

        {appsExpanded && (
          <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
            {ESSENTIAL_APPS.map((app) => (
              <div key={app.name} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm font-medium text-[var(--text-primary)]">
                      {app.name}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      · {app.role}
                      {app.required ? ' · Required' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    {app.platformNote}
                  </p>
                </div>

                {app.url && (
                  <a
                    href={app.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${app.name} website`}
                    className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors shrink-0"
                  >
                    <ExternalLink className="w-4 h-4" strokeWidth={1.9} />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Show-to-Staff Large Japanese Card Overlay */}
      <AnimatePresence>
        {largePhrase && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Large Japanese phrase card: ${largePhrase.english}`}
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setLargePhrase(null)}
            className="fixed inset-0 z-[60] bg-black/60 p-4 flex items-center justify-center"
          >
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="surface-modal w-full max-w-xl p-6 sm:p-8 space-y-5"
              style={
                brightScreen
                  ? {
                      backgroundColor: '#ffffff',
                      color: '#141413',
                      borderColor: 'rgb(0 0 0 / 0.14)',
                    }
                  : undefined
              }
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span
                    className="text-xs font-medium"
                    style={brightScreen ? { color: '#575752' } : { color: 'var(--text-muted)' }}
                  >
                    {PHRASE_CATEGORY_LABELS[largePhrase.category]}
                  </span>
                  <p
                    className="text-sm font-medium mt-1"
                    style={brightScreen ? { color: '#3b3b37' } : { color: 'var(--text-secondary)' }}
                  >
                    {largePhrase.english}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLargePhrase(null)}
                  aria-label="Close large phrase card"
                  className="min-h-[44px] min-w-[44px] rounded-[8px] border flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                  style={
                    brightScreen
                      ? {
                          backgroundColor: '#f3f3ef',
                          borderColor: 'rgb(0 0 0 / 0.12)',
                          color: '#141413',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  <X className="w-5 h-5" strokeWidth={1.9} />
                </button>
              </div>

              {/* Display Controls: A- / A+ Font Size + Bright Screen Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCardFontScale((s) =>
                        s === 'xlarge' ? 'large' : s === 'large' ? 'normal' : 'normal'
                      )
                    }
                    disabled={cardFontScale === 'normal'}
                    aria-label="Decrease Japanese text size"
                    className="min-h-[44px] min-w-[44px] px-3 rounded-[8px] border text-xs font-semibold cursor-pointer disabled:opacity-40 transition-colors"
                    style={
                      brightScreen
                        ? {
                            backgroundColor: '#f3f3ef',
                            borderColor: 'rgb(0 0 0 / 0.12)',
                            color: '#141413',
                          }
                        : {
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-default)',
                            color: 'var(--text-primary)',
                          }
                    }
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCardFontScale((s) =>
                        s === 'normal' ? 'large' : s === 'large' ? 'xlarge' : 'xlarge'
                      )
                    }
                    disabled={cardFontScale === 'xlarge'}
                    aria-label="Increase Japanese text size"
                    className="min-h-[44px] min-w-[44px] px-3 rounded-[8px] border text-xs font-semibold cursor-pointer disabled:opacity-40 transition-colors"
                    style={
                      brightScreen
                        ? {
                            backgroundColor: '#f3f3ef',
                            borderColor: 'rgb(0 0 0 / 0.12)',
                            color: '#141413',
                          }
                        : {
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-default)',
                            color: 'var(--text-primary)',
                          }
                    }
                  >
                    A+
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setBrightScreen((b) => !b)}
                  aria-pressed={brightScreen}
                  className="min-h-[44px] px-3.5 rounded-[8px] border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  style={
                    brightScreen
                      ? {
                          backgroundColor: '#141413',
                          borderColor: '#141413',
                          color: '#ffffff',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  <Sun className="w-3.5 h-3.5" strokeWidth={1.9} />
                  <span>Bright Screen</span>
                </button>
              </div>

              <div
                className="rounded-[12px] border p-6 text-center space-y-3"
                style={
                  brightScreen
                    ? {
                        backgroundColor: '#fafaf8',
                        borderColor: 'rgb(0 0 0 / 0.10)',
                      }
                    : {
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }
                }
              >
                <p
                  className={`font-jp font-semibold leading-snug break-words ${
                    cardFontScale === 'xlarge'
                      ? 'text-4xl sm:text-5xl'
                      : cardFontScale === 'large'
                        ? 'text-3xl sm:text-4xl'
                        : 'text-2xl sm:text-3xl'
                  }`}
                  style={brightScreen ? { color: '#141413' } : { color: 'var(--text-primary)' }}
                >
                  {largePhrase.japanese}
                </p>
                <p
                  className="font-jp text-base"
                  style={brightScreen ? { color: '#454540' } : { color: 'var(--text-secondary)' }}
                >
                  {largePhrase.kana}
                </p>
                <p
                  className="text-sm"
                  style={brightScreen ? { color: '#575752' } : { color: 'var(--text-muted)' }}
                >
                  {largePhrase.romaji}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => speech.speak(largePhrase.id, largePhrase.japanese, 0.9)}
                  className="min-h-[44px] px-4 rounded-[10px] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                  style={
                    brightScreen
                      ? { backgroundColor: '#141413', color: '#ffffff' }
                      : {
                          backgroundColor: 'var(--ink-solid-bg)',
                          color: 'var(--ink-solid-fg)',
                        }
                  }
                >
                  <Volume2 className="w-4 h-4" strokeWidth={1.9} />
                  <span>
                    {speech.speakingId === largePhrase.id ? 'Stop Audio' : 'Speak JP'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setLargePhrase(null)}
                  className="min-h-[44px] px-4 rounded-[10px] border text-sm font-medium cursor-pointer transition-colors"
                  style={
                    brightScreen
                      ? {
                          backgroundColor: '#ffffff',
                          borderColor: 'rgb(0 0 0 / 0.16)',
                          color: '#141413',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
