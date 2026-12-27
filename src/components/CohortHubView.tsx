import { useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Cloud,
  Copy,
  ExternalLink,
  HardDrive,
  LogIn,
  Mail,
  MessageSquare,
  Phone,
  Plane,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { KEY_LOCATIONS, PROGRAM_INFO } from '../data/tripData';
import {
  useTripStore,
  type CohortMessageItem,
  type CohortTag,
} from '../lib/store';

type FilterTag = 'All' | 'Flights' | 'Meetup' | 'Food' | 'Question';

const FILTER_TAGS: FilterTag[] = ['All', 'Flights', 'Meetup', 'Food', 'Question'];
const COMPOSER_TAGS: CohortTag[] = ['Flights', 'Meetup', 'Food', 'Question', 'General'];

const AVATAR_TONES = [
  'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border-[var(--accent-emerald-border)]',
  'bg-[var(--accent-jr-blue-soft)] text-[var(--accent-jr-blue)] border-[var(--accent-jr-blue-border)]',
  'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]',
  'bg-[var(--accent-vermilion-soft)] text-[var(--accent-vermilion)] border-[var(--accent-vermilion-border)]',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CI';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAvatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function getTagStyle(tag: CohortTag): string {
  switch (tag) {
    case 'Flights':
      return 'bg-[var(--accent-jr-blue-soft)] text-[var(--accent-jr-blue)] border-[var(--accent-jr-blue-border)]';
    case 'Meetup':
      return 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border-[var(--accent-emerald-border)]';
    case 'Food':
      return 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]';
    case 'Question':
      return 'bg-[var(--accent-vermilion-soft)] text-[var(--accent-vermilion)] border-[var(--accent-vermilion-border)]';
    default:
      return 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-default)]';
  }
}

function formatMessageTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function CohortHubView() {
  const prefersReducedMotion = useReducedMotion();
  const {
    user,
    profile,
    voterId,
    isCloudEnabled,
    openAuthModal,
    cohortMessages,
    cohortLoading,
    postCohortMessage,
    deleteCohortMessage,
    checklist,
  } = useTripStore();

  const [activeFilter, setActiveFilter] = useState<FilterTag>('All');
  const [authorName, setAuthorName] = useState(
    profile.displayName === 'CIT-U Delegate' ? '' : profile.displayName
  );
  const [tag, setTag] = useState<CohortTag>('Flights');
  const [flightInfo, setFlightInfo] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'emerald' | 'amber' | 'vermilion';
    text: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredMessages = useMemo(() => {
    if (activeFilter === 'All') return cohortMessages;
    return cohortMessages.filter((m) => m.tag === activeFilter);
  }, [activeFilter, cohortMessages]);

  const countsByTag = useMemo(() => {
    const counts: Record<FilterTag, number> = {
      All: cohortMessages.length,
      Flights: 0,
      Meetup: 0,
      Food: 0,
      Question: 0,
    };
    for (const msg of cohortMessages) {
      if (msg.tag in counts) {
        counts[msg.tag as Exclude<FilterTag, 'All'>] += 1;
      }
    }
    return counts;
  }, [cohortMessages]);

  const msJessaDeadlines = useMemo(
    () =>
      checklist.filter((item) =>
        ['line_naoki', 'visa_fee', 'pre_survey', 'flywire_fee', 'flight_itinerary'].includes(
          item.itemKey
        )
      ),
    [checklist]
  );

  const savedFlightSnippet = useMemo(() => {
    const parts: string[] = [];
    if (profile.arrivalFlight.trim()) {
      parts.push(`Arr: ${profile.arrivalFlight.trim()} (${profile.arrivalTime})`);
    }
    if (profile.departureFlight.trim()) {
      parts.push(`Dep: ${profile.departureFlight.trim()} (${profile.departureTime})`);
    }
    return parts.join(' · ');
  }, [
    profile.arrivalFlight,
    profile.arrivalTime,
    profile.departureFlight,
    profile.departureTime,
  ]);

  const canDeleteMessage = (msg: CohortMessageItem): boolean => {
    if (msg.id.startsWith('starter-')) return false;
    if (user && msg.authorId === user.id) return true;
    if (msg.isLocalOnly && msg.authorId === voterId) return true;
    return false;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim()) {
      setFeedback({
        tone: 'vermilion',
        text: 'Write a message before posting to the board.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await postCohortMessage({
        authorName: authorName.trim() || profile.displayName || 'CIT-U Delegate',
        tag,
        body: body.trim(),
        flightInfo: flightInfo.trim(),
      });

      if (result.error && result.mode === 'local') {
        setFeedback({
          tone: 'amber',
          text: 'Saved on this device (cloud sync returned a notice).',
        });
      } else if (result.mode === 'cloud') {
        setFeedback({
          tone: 'emerald',
          text: 'Broadcasted live to the CIT-U cohort board.',
        });
      } else {
        setFeedback({
          tone: 'amber',
          text: 'Saved locally on this device. Sign in to broadcast live to all 12 students.',
        });
      }

      setBody('');
      setFlightInfo('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const cituPercent = Math.round(
    (PROGRAM_INFO.cituCount / PROGRAM_INFO.cohortTotal) * 100
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            CIT-U Cohort Hub
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Coordinate CEB ⇄ KIX flights, Noe dorm meetups, dinner spots, and pre-departure questions with our 12 CIT-U delegates.
          </p>
        </div>

        {/* Cloud Broadcast Status Pill */}
        {user && isCloudEnabled ? (
          <div className="inline-flex items-center gap-2 px-3.5 min-h-[44px] rounded-[10px] bg-[var(--accent-emerald-soft)] border border-[var(--accent-emerald-border)] text-xs font-semibold text-[var(--accent-emerald)] shrink-0">
            <Cloud className="w-4 h-4" strokeWidth={2.2} />
            <span>Live Cloud Broadcast · {profile.displayName}</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={openAuthModal}
            className="btn-secondary shrink-0"
          >
            <LogIn className="w-4 h-4 text-[var(--accent-emerald)]" strokeWidth={2} />
            Sign in to broadcast live to all 12 CIT-U students
          </button>
        )}
      </div>

      {/* Asymmetrical 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Main Column: Live Cohort Board */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          {/* Composer Card */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="surface-card p-5 space-y-4"
            aria-labelledby="cohort-composer-heading"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare
                  className="w-4 h-4 text-[var(--accent-vermilion)]"
                  strokeWidth={2.2}
                />
                <h2
                  id="cohort-composer-heading"
                  className="text-base font-bold text-[var(--text-primary)]"
                >
                  Post an Update to the Board
                </h2>
              </div>

              {!user && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  <HardDrive className="w-3.5 h-3.5" />
                  Guest drafts stay local until signed in
                </span>
              )}
            </div>

            {/* Tag Selector Pills */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                Topic Tag
              </span>
              <div className="flex flex-wrap gap-2">
                {COMPOSER_TAGS.map((t) => {
                  const selected = tag === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setTag(t)}
                      className={`min-h-[44px] px-3.5 rounded-[10px] text-xs font-semibold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--btn-emerald-bg)] text-white border-transparent'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-default)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Display Name + Optional Flight Window */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="cohort-author-name"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Your Display Name
                </label>
                <input
                  id="cohort-author-name"
                  type="text"
                  maxLength={48}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder={profile.displayName || 'e.g. Kieth (BSCS)'}
                  className="input-field"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="cohort-flight-info"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Flight / Window (optional)
                  </label>
                  {savedFlightSnippet && (
                    <button
                      type="button"
                      onClick={() => setFlightInfo(savedFlightSnippet)}
                      className="min-h-[44px] px-2 text-xs font-semibold text-[var(--accent-emerald)] hover:underline cursor-pointer -my-2"
                    >
                      Use my flight
                    </button>
                  )}
                </div>
                <input
                  id="cohort-flight-info"
                  type="text"
                  maxLength={80}
                  value={flightInfo}
                  onChange={(e) => setFlightInfo(e.target.value)}
                  placeholder="e.g. Jan 17 · 5J 5108 · 15:30 KIX"
                  className="input-field font-mono-data"
                />
              </div>
            </div>

            {/* Message Body */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cohort-message-body"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Message *
                </label>
                <span className="font-mono-data text-[11px] text-[var(--text-muted)] tabular-nums">
                  {body.length} / 400
                </span>
              </div>
              <textarea
                id="cohort-message-body"
                rows={3}
                maxLength={400}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  if (feedback) setFeedback(null);
                }}
                placeholder="Share arrival timing to split JR Rapid seats, suggest a Dotonbori ramen meetup, or ask about Flywire/packing..."
                className="input-field py-2.5 resize-y"
              />
            </div>

            {/* Feedback + Action Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="text-xs min-h-[20px]">
                {feedback && (
                  <span
                    className={
                      feedback.tone === 'emerald'
                        ? 'text-[var(--accent-emerald)] font-semibold'
                        : feedback.tone === 'vermilion'
                          ? 'text-[var(--accent-vermilion)] font-semibold'
                          : 'text-[var(--accent-amber)] font-semibold'
                    }
                  >
                    {feedback.text}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                {!user && isCloudEnabled && (
                  <button
                    type="button"
                    onClick={openAuthModal}
                    className="btn-secondary"
                  >
                    Sign in
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary disabled:opacity-50"
                >
                  <Send className="w-4 h-4" strokeWidth={2} />
                  {user && isCloudEnabled ? 'Broadcast Live' : 'Post Note'}
                </button>
              </div>
            </div>
          </form>

          {/* Filter Pills Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter cohort messages by tag"
              className="flex flex-wrap items-center gap-2"
            >
              {FILTER_TAGS.map((f) => {
                const active = activeFilter === f;
                return (
                  <button
                    key={f}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveFilter(f)}
                    className={`min-h-[44px] px-3.5 rounded-[10px] text-xs sm:text-sm font-semibold border transition-colors inline-flex items-center gap-2 cursor-pointer ${
                      active
                        ? 'bg-[var(--btn-emerald-bg)] text-white border-transparent'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{f}</span>
                    <span
                      className={`font-mono-data text-[11px] px-1.5 py-0.5 rounded-[6px] tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                      }`}
                    >
                      {countsByTag[f]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cohort Message Feed */}
          {cohortLoading && cohortMessages.length === 0 ? (
            <div className="space-y-3" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="surface-card p-5 space-y-3 animate-pulse"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[var(--bg-subtle)]" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-32 rounded bg-[var(--bg-subtle)]" />
                      <div className="h-3 w-20 rounded bg-[var(--bg-subtle)]" />
                    </div>
                  </div>
                  <div className="h-4 w-full rounded bg-[var(--bg-subtle)]" />
                  <div className="h-4 w-2/3 rounded bg-[var(--bg-subtle)]" />
                </div>
              ))}
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="surface-card p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No updates tagged “{activeFilter}” yet
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Start the conversation above or switch back to All messages.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setActiveFilter('All')}
                  className="btn-secondary"
                >
                  Show All Messages
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <AnimatePresence initial={false}>
                {filteredMessages.map((msg) => {
                  const deletable = canDeleteMessage(msg);
                  const isStarter = msg.id.startsWith('starter-');

                  return (
                    <motion.article
                      key={msg.id}
                      layout={!prefersReducedMotion}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.98 }
                      }
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="surface-card p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-full border flex items-center justify-center font-mono-data text-xs font-bold shrink-0 ${getAvatarTone(
                              msg.authorName
                            )}`}
                          >
                            {getInitials(msg.authorName)}
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                                {msg.authorName}
                              </span>
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-[6px] border ${getTagStyle(
                                  msg.tag
                                )}`}
                              >
                                {msg.tag}
                              </span>
                              {isStarter ? (
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-[6px] bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                                  Pinned Tip
                                </span>
                              ) : msg.isLocalOnly ? (
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-[6px] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border border-[var(--accent-amber-border)]">
                                  Local Draft
                                </span>
                              ) : (
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-[6px] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border border-[var(--accent-emerald-border)]">
                                  Live
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                              <span className="font-mono-data tabular-nums">
                                {formatMessageTime(msg.createdAt)}
                              </span>
                              {msg.flightInfo && (
                                <span className="inline-flex items-center gap-1 font-mono-data text-[11px] px-2 py-0.5 rounded-[6px] bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                                  <Plane className="w-3 h-3 text-[var(--accent-jr-blue)]" />
                                  {msg.flightInfo}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {deletable && (
                          <button
                            type="button"
                            onClick={() => void deleteCohortMessage(msg.id)}
                            aria-label={`Delete post by ${msg.authorName}`}
                            className="min-h-[44px] min-w-[44px] -mr-1.5 -mt-1.5 rounded-[8px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent-vermilion)] hover:bg-[var(--accent-vermilion-soft)] transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={2} />
                          </button>
                        )}
                      </div>

                      <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap break-words sm:pl-[52px]">
                        {msg.body}
                      </p>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Right Sidebar: Cohort Roster & Shared Program Info */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Program Cohort Composition */}
          <section className="surface-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--accent-emerald)]" strokeWidth={2.2} />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Program Cohort Overview
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="surface-subtle p-3">
                <div className="font-mono-data text-xl font-bold text-[var(--accent-vermilion)] tabular-nums">
                  {PROGRAM_INFO.cituCount}
                </div>
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  CIT-U
                </div>
              </div>
              <div className="surface-subtle p-3">
                <div className="font-mono-data text-xl font-bold text-[var(--text-primary)] tabular-nums">
                  {PROGRAM_INFO.cohortTotal}
                </div>
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Total
                </div>
              </div>
              <div className="surface-subtle p-3">
                <div className="font-mono-data text-xl font-bold text-[var(--accent-emerald)] tabular-nums">
                  {PROGRAM_INFO.universitiesCount}
                </div>
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Universities
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">
                  CIT-U share of Winter 2027 cohort
                </span>
                <span className="font-mono-data font-bold text-[var(--text-primary)] tabular-nums">
                  {cituPercent}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent-emerald)]"
                  style={{ width: `${cituPercent}%` }}
                />
              </div>
              <p className="text-xs text-[var(--text-muted)] pt-1">
                {PROGRAM_INFO.cohortSummary}.
              </p>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-xs text-[var(--text-secondary)]">
              <div className="flex items-start gap-2">
                <Building2 className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">
                    {KEY_LOCATIONS.dorm.nameEn}
                  </div>
                  <div className="font-mono-data text-[11px]">
                    {KEY_LOCATIONS.dorm.addressEn}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1 font-mono-data text-[11px] text-[var(--text-muted)]">
                <span>{PROGRAM_INFO.datesLabel}</span>
                <span>{PROGRAM_INFO.durationLabel}</span>
              </div>
            </div>
          </section>

          {/* Setsunan LINE & Naoki Ito Reminder */}
          <section className="surface-card p-5 space-y-3">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Setsunan Official LINE & Global Center
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {PROGRAM_INFO.lineContact.instruction}
            </p>

            <div className="space-y-2 pt-1">
              <a
                href={PROGRAM_INFO.lineContact.appUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-emerald w-full"
              >
                <ExternalLink className="w-4 h-4" />
                Open LINE — Add {PROGRAM_INFO.lineContact.name.split(' (')[0]}
              </a>

              <div className="surface-subtle p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono-data text-[var(--text-primary)] truncate">
                    <Mail className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    <span className="truncate">{KEY_LOCATIONS.campus.email}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy('email', KEY_LOCATIONS.campus.email ?? '')
                    }
                    aria-label="Copy Setsunan Global Center email"
                    className="min-h-[44px] min-w-[44px] -mr-1.5 rounded-[8px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer shrink-0"
                  >
                    {copiedKey === 'email' ? (
                      <Check className="w-4 h-4 text-[var(--accent-emerald)]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)]">
                  <a
                    href={`tel:${KEY_LOCATIONS.campus.phone}`}
                    className="min-h-[44px] inline-flex items-center gap-1.5 font-mono-data font-semibold text-[var(--accent-emerald)] hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    {KEY_LOCATIONS.campus.phone}
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy('phone', KEY_LOCATIONS.campus.phone ?? '')
                    }
                    aria-label="Copy Setsunan Global Center phone"
                    className="min-h-[44px] min-w-[44px] -mr-1.5 rounded-[8px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer shrink-0"
                  >
                    {copiedKey === 'phone' ? (
                      <Check className="w-4 h-4 text-[var(--accent-emerald)]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Ms. Jessa & Program Deadlines Quick Summary */}
          <section className="surface-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock
                  className="w-4 h-4 text-[var(--accent-vermilion)]"
                  strokeWidth={2.2}
                />
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Ms. Jessa Key Deadlines
                </h2>
              </div>
              <span className="font-mono-data text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                {msJessaDeadlines.filter((d) => d.isDone).length}/{msJessaDeadlines.length}
              </span>
            </div>

            <ul className="space-y-2">
              {msJessaDeadlines.map((item) => (
                <li
                  key={item.itemKey}
                  className="surface-subtle p-3 flex items-start gap-2.5 text-xs"
                >
                  {item.isDone ? (
                    <CheckCircle2
                      className="w-4 h-4 text-[var(--accent-emerald)] shrink-0 mt-0.5"
                      strokeWidth={2.2}
                    />
                  ) : (
                    <Circle
                      className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5"
                      strokeWidth={2}
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div
                      className={`font-semibold ${
                        item.isDone
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono-data text-[11px] text-[var(--text-muted)]">
                      <span>{item.dueLabel}</span>
                      {item.itemKey === 'flywire_fee' && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold">
                          WINTER2027
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
