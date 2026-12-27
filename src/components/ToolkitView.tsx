import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpDown,
  BookOpen,
  Bus,
  Check,
  Copy,
  ExternalLink,
  IdCard,
  Layers,
  Mail,
  Maximize2,
  MessageSquare,
  Phone,
  Search,
  ShoppingBag,
  Smartphone,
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

function EtiquetteIcon({ index }: { index: number }) {
  const props = {
    className: 'w-4 h-4 shrink-0 mt-0.5 text-[var(--accent-emerald)]',
    strokeWidth: 2,
  };
  if (index === 0) return <ArrowUpDown {...props} />;
  if (index === 1) return <VolumeX {...props} />;
  if (index === 2) return <ShoppingBag {...props} />;
  if (index === 3) return <Bus {...props} />;
  return <IdCard {...props} />;
}

export function ToolkitView() {
  const prefersReduced = useReducedMotion();
  const speech = useJapaneseSpeech();

  const [mode, setMode] = useState<'phrasebook' | 'flashcards'>('phrasebook');
  const [selectedCategory, setSelectedCategory] = useState<'All' | PhraseCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [largePhrase, setLargePhrase] = useState<PhraseEntry | null>(null);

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

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1500);
    } catch {
      // Fallback copy via temporary input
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
    <div className="space-y-6 pb-8">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
          Japanese Survival Toolkit
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Spoken Osaka phrases, flashcard practice for Classes 1–9, Setsunan emergency numbers, and local rules.
        </p>
      </div>

      {/* Section 1: Interactive Japanese Survival Phrasebook & Flashcards */}
      <section
        aria-label="Japanese Survival Phrasebook and Flashcards"
        className="surface-card p-5 sm:p-6 space-y-5 min-w-0"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
              Japanese Survival Phrasebook
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Tap Speak JP for pronunciation or switch to Flashcard Study Mode before the Jan 8 Pre-Survey and Classes 1–9.
            </p>
          </div>

          {/* Mode Toggle: Phrasebook vs Flashcard Study */}
          <div
            className="flex rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1 shrink-0"
            role="group"
            aria-label="Phrasebook display mode"
          >
            <button
              type="button"
              onClick={() => setMode('phrasebook')}
              aria-pressed={mode === 'phrasebook'}
              className="min-h-[44px] px-3.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
              style={
                mode === 'phrasebook'
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }
                  : { color: 'var(--text-muted)' }
              }
            >
              <BookOpen className="w-4 h-4" strokeWidth={2} />
              <span>Phrasebook</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('flashcards')}
              aria-pressed={mode === 'flashcards'}
              className="min-h-[44px] px-3.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
              style={
                mode === 'flashcards'
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }
                  : { color: 'var(--text-muted)' }
              }
            >
              <Layers className="w-4 h-4" strokeWidth={2} />
              <span>Flashcard Study</span>
            </button>
          </div>
        </div>

        {/* Speech fallback / status banner */}
        {speech.statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-[10px] border px-3.5 py-2.5 text-xs text-[var(--text-secondary)]"
            style={{
              backgroundColor: 'var(--accent-amber-soft)',
              borderColor: 'var(--accent-amber-border)',
            }}
          >
            {speech.statusMessage}
          </div>
        )}

        {/* Category Filter Tabs + Search */}
        <div className="space-y-3">
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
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
                  onClick={() => setSelectedCategory(cat)}
                  className="min-h-[44px] px-3.5 rounded-[10px] border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent-emerald-soft)',
                          borderColor: 'var(--accent-emerald-border)',
                          color: 'var(--accent-emerald)',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  <span>{cat}</span>
                  <span className="font-mono-data tabular-nums opacity-75">({count})</span>
                </button>
              );
            })}
          </div>

          {mode === 'phrasebook' && (
            <div className="relative">
              <Search
                className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={2}
              />
              <label htmlFor="phrase-search" className="sr-only">
                Search Japanese phrases
              </label>
              <input
                id="phrase-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search English, Romaji, or Japanese (e.g., Noe, Tax-Free, ookini…)"
                className="input-field !pl-9"
              />
            </div>
          )}
        </div>

        {/* Phrasebook List OR Flashcard Deck */}
        {mode === 'flashcards' ? (
          <FlashcardDeck phrases={filteredPhrases} speech={speech} />
        ) : filteredPhrases.length === 0 ? (
          <div className="surface-subtle p-6 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              No phrases matched “{searchQuery}”
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Try searching for Noe, bus, ICOCA, Tax-Free, or Osaka-ben.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredPhrases.map((entry) => {
              const isSpeaking = speech.speakingId === entry.id;
              const isCopied = copiedKey === entry.id;
              const isEmergency = entry.category === 'Emergency';

              return (
                <article
                  key={entry.id}
                  className="surface-subtle p-4 flex flex-col justify-between gap-3 min-w-0"
                  style={
                    isEmergency
                      ? {
                          backgroundColor: 'var(--accent-vermilion-soft)',
                          borderColor: 'var(--accent-vermilion-border)',
                        }
                      : undefined
                  }
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                        {entry.english}
                      </p>
                      <span
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0"
                        style={
                          isEmergency
                            ? {
                                backgroundColor: 'var(--bg-surface)',
                                color: 'var(--accent-vermilion)',
                              }
                            : {
                                backgroundColor: 'var(--bg-surface)',
                                color: 'var(--text-muted)',
                              }
                        }
                      >
                        {entry.category}
                      </span>
                    </div>

                    <div className="space-y-1 pt-0.5">
                      <p className="font-jp text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-snug break-words">
                        {entry.japanese}
                      </p>
                      <p className="font-jp text-xs text-[var(--text-secondary)] leading-relaxed">
                        {entry.kana}
                      </p>
                      <p className="text-xs font-mono-data font-semibold text-[var(--accent-emerald)] break-words">
                        {entry.romaji}
                      </p>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {entry.contextNote}
                    </p>
                  </div>

                  {/* Card Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => speech.speak(entry.id, entry.japanese, 0.95)}
                      className={
                        isSpeaking
                          ? 'btn-emerald !text-xs !px-3 flex-1 sm:flex-none'
                          : 'btn-secondary !text-xs !px-3 flex-1 sm:flex-none'
                      }
                      aria-label={
                        isSpeaking
                          ? `Stop speaking ${entry.english}`
                          : `Speak Japanese for ${entry.english}`
                      }
                    >
                      {isSpeaking ? (
                        <>
                          <VolumeX className="w-4 h-4 shrink-0" strokeWidth={2} />
                          <span>Speaking…</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-4 h-4 shrink-0" strokeWidth={2} />
                          <span>Speak JP</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(entry.id, entry.japanese)}
                      className="btn-secondary !text-xs !px-3"
                      aria-label={`Copy Japanese text for ${entry.english}`}
                    >
                      {isCopied ? (
                        <>
                          <Check
                            className="w-3.5 h-3.5 shrink-0"
                            strokeWidth={2.4}
                            style={{ color: 'var(--accent-emerald)' }}
                          />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setLargePhrase(entry)}
                      className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer transition-colors"
                      aria-label={`Show large Japanese card for ${entry.english}`}
                      title="Show large text to staff"
                    >
                      <Maximize2 className="w-4 h-4" strokeWidth={2} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Official & Emergency Contacts Panel */}
      <section
        aria-label="Official and Emergency Contacts"
        className="surface-card p-5 sm:p-6 space-y-5 min-w-0"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-tight">
              Official & Emergency Contacts
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              One-tap dial, email, or copy numbers for Setsunan Global Center, dorm reception, and Japan 24/7 hotlines.
            </p>
          </div>
        </div>

        {/* LINE Naoki Ito Reminder */}
        <div
          className="rounded-[12px] border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--accent-emerald-soft)',
            borderColor: 'var(--accent-emerald-border)',
          }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <MessageSquare
              className="w-4 h-4 mt-0.5 shrink-0"
              strokeWidth={2}
              style={{ color: 'var(--accent-emerald)' }}
            />
            <div className="min-w-0">
              <h3
                className="text-xs font-bold"
                style={{ color: 'var(--accent-emerald)' }}
              >
                LINE Required — {PROGRAM_INFO.lineContact.name}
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
            className="btn-emerald !text-xs !px-3.5 shrink-0"
          >
            <span>Open LINE</span>
            <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
          </a>
        </div>

        {/* Contact Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {EMERGENCY_CONTACTS.map((contact) => {
            const isEmergency = contact.priority === 'emergency';
            const phoneCopyKey = `phone-${contact.id}`;
            const emailCopyKey = `email-${contact.id}`;
            const addrCopyKey = `addr-${contact.id}`;

            return (
              <div
                key={contact.id}
                className="rounded-[12px] border p-4 flex flex-col justify-between gap-3 min-w-0"
                style={
                  isEmergency
                    ? {
                        backgroundColor: 'var(--accent-vermilion-soft)',
                        borderColor: 'var(--accent-vermilion-border)',
                      }
                    : {
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }
                }
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                        {contact.title}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {contact.subtitle}
                      </p>
                    </div>
                    {contact.phone && (
                      <span
                        className="font-mono-data text-sm sm:text-base font-bold tabular-nums shrink-0"
                        style={{
                          color: isEmergency
                            ? 'var(--accent-vermilion)'
                            : 'var(--text-primary)',
                        }}
                      >
                        {contact.phone}
                      </span>
                    )}
                  </div>

                  {contact.address && (
                    <p className="text-xs font-mono-data text-[var(--text-secondary)] break-words">
                      {contact.address}
                    </p>
                  )}

                  {contact.email && (
                    <p className="text-xs font-mono-data text-[var(--accent-emerald)] break-all">
                      {contact.email}
                    </p>
                  )}

                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {contact.note}
                  </p>
                </div>

                {/* One-tap actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  {contact.phone && (
                    <>
                      <a
                        href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}
                        className={
                          isEmergency
                            ? 'btn-primary !text-xs !px-3'
                            : 'btn-emerald !text-xs !px-3'
                        }
                      >
                        <Phone className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>Call {contact.phone}</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleCopy(phoneCopyKey, contact.phone!)}
                        className="btn-secondary !text-xs !px-3"
                        aria-label={`Copy phone number for ${contact.title}`}
                      >
                        {copiedKey === phoneCopyKey ? (
                          <>
                            <Check
                              className="w-3.5 h-3.5"
                              strokeWidth={2.4}
                              style={{ color: 'var(--accent-emerald)' }}
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" strokeWidth={2} />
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
                        <Mail className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>Email</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleCopy(emailCopyKey, contact.email!)}
                        className="btn-secondary !text-xs !px-3"
                        aria-label={`Copy email for ${contact.title}`}
                      >
                        {copiedKey === emailCopyKey ? (
                          <>
                            <Check
                              className="w-3.5 h-3.5"
                              strokeWidth={2.4}
                              style={{ color: 'var(--accent-emerald)' }}
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" strokeWidth={2} />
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
                      className="btn-secondary !text-xs !px-3"
                      aria-label={`Copy address for ${contact.title}`}
                    >
                      {copiedKey === addrCopyKey ? (
                        <>
                          <Check
                            className="w-3.5 h-3.5"
                            strokeWidth={2.4}
                            style={{ color: 'var(--accent-emerald)' }}
                          />
                          <span>Address Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" strokeWidth={2} />
                          <span>Copy Address</span>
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

      {/* Section 3: Quick Japan Etiquette & Essential Apps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section
          aria-label="Quick Japan Etiquette and Survival Rules"
          className="lg:col-span-7 surface-card p-5 sm:p-6 space-y-4 min-w-0"
        >
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
              Osaka & Japan Survival Etiquette
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Five quick local habits that keep daily commuting and shopping effortless.
            </p>
          </div>

          <div className="space-y-2.5">
            {JAPAN_ETIQUETTE_RULES.map((rule, idx) => (
              <div key={rule.title} className="surface-subtle p-3.5 flex items-start gap-3">
                <EtiquetteIcon index={idx} />
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {rule.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {rule.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section
          aria-label="Essential Japan Travel Apps"
          className="lg:col-span-5 surface-card p-5 sm:p-6 space-y-4 min-w-0"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
                Pre-Departure App Kit
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Install and set up before leaving Cebu.
              </p>
            </div>
            <Smartphone className="w-5 h-5 text-[var(--accent-emerald)] shrink-0" strokeWidth={2} />
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {ESSENTIAL_APPS.map((app) => (
              <div key={app.name} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {app.name}
                    </span>
                    {app.required && (
                      <span
                        className="text-[11px] font-semibold px-1.5 py-0.5 rounded shrink-0"
                        style={{
                          backgroundColor: 'var(--accent-vermilion-soft)',
                          color: 'var(--accent-vermilion)',
                        }}
                      >
                        Required
                      </span>
                    )}
                  </div>
                  {app.url && (
                    <a
                      href={app.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${app.name} website`}
                      className="min-h-[44px] min-w-[44px] -my-2 -mr-2 rounded-[10px] flex items-center justify-center text-[var(--accent-emerald)] hover:bg-[var(--bg-subtle)] transition-colors shrink-0"
                    >
                      <ExternalLink className="w-4 h-4" strokeWidth={2} />
                    </a>
                  )}
                </div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {app.role}
                </p>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  {app.platformNote}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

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
            className="fixed inset-0 z-50 bg-black/60 p-4 flex items-center justify-center"
          >
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="surface-modal w-full max-w-xl p-6 sm:p-8 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                    {largePhrase.category}
                  </span>
                  <p className="text-sm font-semibold text-[var(--text-secondary)] mt-2">
                    {largePhrase.english}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLargePhrase(null)}
                  aria-label="Close large phrase card"
                  className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" strokeWidth={2} />
                </button>
              </div>

              <div className="surface-subtle p-6 text-center space-y-3">
                <p className="font-jp text-3xl sm:text-4xl font-bold text-[var(--text-primary)] leading-snug break-words">
                  {largePhrase.japanese}
                </p>
                <p className="font-jp text-base text-[var(--text-secondary)]">
                  {largePhrase.kana}
                </p>
                <p className="text-sm font-mono-data font-semibold text-[var(--accent-emerald)]">
                  {largePhrase.romaji}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => speech.speak(largePhrase.id, largePhrase.japanese, 0.9)}
                  className="btn-emerald"
                >
                  <Volume2 className="w-4 h-4" strokeWidth={2} />
                  <span>
                    {speech.speakingId === largePhrase.id ? 'Stop Audio' : 'Speak Japanese'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setLargePhrase(null)}
                  className="btn-secondary"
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
