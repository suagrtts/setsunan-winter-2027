import { useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  ExternalLink,
  Send,
  Trash2,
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

function cleanDefaultName(name: string): string {
  if (!name || name === 'CIT-U Delegate') return '';
  return name;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CI';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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
    cohortMessages,
    cohortLoading,
    postCohortMessage,
    deleteCohortMessage,
    checklist,
  } = useTripStore();

  const [activeFilter, setActiveFilter] = useState<FilterTag>('All');
  const [authorName, setAuthorName] = useState(
    cleanDefaultName(profile.displayName)
  );
  const [tag, setTag] = useState<CohortTag>('Flights');
  const [flightInfo, setFlightInfo] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deadlinesOpen, setDeadlinesOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    urgent?: boolean;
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
        urgent: true,
        text: 'Write a message before posting to the board.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const fallbackName = cleanDefaultName(profile.displayName) || 'CIT-U Student';
      const result = await postCohortMessage({
        authorName: authorName.trim() || fallbackName,
        tag,
        body: body.trim(),
        flightInfo: flightInfo.trim(),
      });

      if (result.error) {
        setFeedback({
          urgent: true,
          text: 'Could not sync right now — saved on this device.',
        });
      } else {
        setFeedback({
          text: 'Posted to the group board.',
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

  const signedInLabel = cleanDefaultName(profile.displayName) || user?.email || 'Student';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
            CIT-U Group Board
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Share flight times, plan dorm meetups, drop food spots, and ask classmates questions.
          </p>
        </div>

        <p className="text-xs font-medium text-[var(--text-muted)] shrink-0">
          Posting as <span className="text-[var(--text-primary)]">{signedInLabel}</span>
        </p>
      </div>

      {/* Asymmetrical 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Main Column: Live Group Board */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          {/* Composer Card */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="surface-card p-6 space-y-4"
            aria-labelledby="group-composer-heading"
          >
            <h2
              id="group-composer-heading"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Post to the Group
            </h2>

            {/* Topic Tags */}
            <div className="flex flex-wrap gap-1.5">
              {COMPOSER_TAGS.map((t) => {
                const selected = tag === t;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setTag(t)}
                    className={`min-h-[44px] px-3.5 rounded-[10px] text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)]'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>

            {/* Name + Optional Flight Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="group-author-name"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Your Name
                </label>
                <input
                  id="group-author-name"
                  type="text"
                  maxLength={48}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder={cleanDefaultName(profile.displayName) || 'e.g. Kieth'}
                  className="input-field"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="group-flight-info"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Flight / Arrival time (optional)
                  </label>
                  {savedFlightSnippet && (
                    <button
                      type="button"
                      onClick={() => setFlightInfo(savedFlightSnippet)}
                      className="min-h-[44px] px-2 text-xs font-medium text-[var(--text-primary)] underline underline-offset-2 cursor-pointer -my-2"
                    >
                      Use my flight
                    </button>
                  )}
                </div>
                <input
                  id="group-flight-info"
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
                  htmlFor="group-message-body"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Message *
                </label>
                <span className="font-mono-data text-[11px] text-[var(--text-muted)] tabular-nums">
                  {body.length} / 400
                </span>
              </div>
              <textarea
                id="group-message-body"
                rows={3}
                maxLength={400}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  if (feedback) setFeedback(null);
                }}
                placeholder="Share your flight arrival time, suggest a dinner spot, or ask classmates a question..."
                className="input-field py-2.5 resize-y"
              />
            </div>

            {/* Feedback + Action Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="text-xs min-h-[20px]">
                {feedback && (
                  <span
                    className={
                      feedback.urgent
                        ? 'text-[var(--accent-urgent)] font-medium'
                        : 'text-[var(--text-secondary)] font-medium'
                    }
                  >
                    {feedback.text}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary disabled:opacity-50 self-end sm:self-auto"
              >
                <Send className="w-4 h-4" strokeWidth={1.9} />
                Post Message
              </button>
            </div>
          </form>

          {/* Filter Pills Bar */}
          <div
            role="tablist"
            aria-label="Filter group messages by topic"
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
                  className={`min-h-[44px] px-3.5 rounded-[10px] text-xs sm:text-sm font-medium border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{f}</span>
                  <span className="font-mono-data text-xs opacity-70 tabular-nums">
                    {countsByTag[f]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Group Message Feed */}
          {cohortLoading && cohortMessages.length === 0 ? (
            <div className="space-y-3" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="surface-card p-5 space-y-3 animate-pulse"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-[var(--bg-subtle)]" />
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
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No posts under “{activeFilter}” yet
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Start the thread above or view all posts.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setActiveFilter('All')}
                  className="btn-secondary"
                >
                  Show All Posts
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
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="surface-card p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--text-primary)] flex items-center justify-center font-mono-data text-xs font-semibold shrink-0">
                            {getInitials(msg.authorName)}
                          </div>

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                {msg.authorName}
                              </span>
                              <span className="chip-neutral">{msg.tag}</span>
                              {isStarter && (
                                <span className="text-xs text-[var(--text-muted)]">
                                  Pinned
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
                              <span className="font-mono-data tabular-nums">
                                {formatMessageTime(msg.createdAt)}
                              </span>
                              {msg.flightInfo && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono-data text-[var(--text-secondary)]">
                                    {msg.flightInfo}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {deletable && (
                          <button
                            type="button"
                            onClick={() => void deleteCohortMessage(msg.id)}
                            aria-label={`Delete post by ${msg.authorName}`}
                            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-[8px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent-urgent)] hover:bg-[var(--bg-subtle)] transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                          </button>
                        )}
                      </div>

                      <p className="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap break-words sm:pl-12">
                        {msg.body}
                      </p>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Right Sidebar: Trip Group & Official Contacts */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Trip Group Summary */}
          <section className="surface-card p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Trip Group
              </h2>
              <p className="text-xs text-[var(--text-muted)] font-mono-data tabular-nums">
                {PROGRAM_INFO.cituCount} CIT-U · {PROGRAM_INFO.cohortTotal} students · {PROGRAM_INFO.universitiesCount} schools
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--text-primary)]"
                  style={{ width: `${cituPercent}%` }}
                />
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                12 CIT-U students joining 28 total participants from 4 partner universities in Osaka.
              </p>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5 text-xs text-[var(--text-secondary)]">
              <div className="font-medium text-[var(--text-primary)]">
                {KEY_LOCATIONS.dorm.nameEn}
              </div>
              <div className="font-mono-data text-[11px] text-[var(--text-muted)]">
                {KEY_LOCATIONS.dorm.addressEn}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] pt-1">
                {PROGRAM_INFO.datesLabel} · {PROGRAM_INFO.durationLabel}
              </div>
            </div>
          </section>

          {/* Setsunan LINE & Contact */}
          <section className="surface-card p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Setsunan LINE & Contact
              </h2>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {PROGRAM_INFO.lineContact.instruction}
              </p>
            </div>

            <a
              href={PROGRAM_INFO.lineContact.appUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary w-full"
            >
              <span>Open LINE ({PROGRAM_INFO.lineContact.name.split(' (')[0]})</span>
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.9} />
            </a>

            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] text-xs">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="font-mono-data text-[var(--text-primary)] truncate">
                  {KEY_LOCATIONS.campus.email}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy('email', KEY_LOCATIONS.campus.email ?? '')
                  }
                  aria-label="Copy Setsunan email"
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-[8px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0"
                >
                  {copiedKey === 'email' ? (
                    <Check className="w-4 h-4 text-[var(--accent-done)]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="py-2 pb-0 flex items-center justify-between gap-2">
                <a
                  href={`tel:${KEY_LOCATIONS.campus.phone}`}
                  className="min-h-[44px] inline-flex items-center font-mono-data font-medium text-[var(--text-primary)] hover:underline"
                >
                  {KEY_LOCATIONS.campus.phone}
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy('phone', KEY_LOCATIONS.campus.phone ?? '')
                  }
                  aria-label="Copy Setsunan phone number"
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-[8px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0"
                >
                  {copiedKey === 'phone' ? (
                    <Check className="w-4 h-4 text-[var(--accent-done)]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Collapsible Ms. Jessa's Deadlines */}
          <section className="surface-card overflow-hidden">
            <button
              type="button"
              aria-expanded={deadlinesOpen}
              onClick={() => setDeadlinesOpen((prev) => !prev)}
              className="w-full min-h-[56px] px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Ms. Jessa's Deadlines
                </h2>
                <p className="text-xs text-[var(--text-muted)] font-mono-data tabular-nums">
                  {msJessaDeadlines.filter((d) => d.isDone).length} / {msJessaDeadlines.length} done
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-150 shrink-0 ${
                  deadlinesOpen ? 'rotate-180' : ''
                }`}
                strokeWidth={1.9}
              />
            </button>

            {deadlinesOpen && (
              <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] px-6 py-2">
                {msJessaDeadlines.map((item) => (
                  <li
                    key={item.itemKey}
                    className="py-3 flex items-start gap-2.5 text-xs"
                  >
                    {item.isDone ? (
                      <CheckCircle2
                        className="w-4 h-4 text-[var(--accent-done)] shrink-0 mt-0.5"
                        strokeWidth={2}
                      />
                    ) : (
                      <Circle
                        className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5"
                        strokeWidth={1.8}
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div
                        className={`font-medium ${
                          item.isDone
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {item.dueLabel}
                        {item.itemKey === 'flywire_fee' && (
                          <span className="font-mono-data text-[var(--text-secondary)]">
                            {' '}· WINTER2027
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
