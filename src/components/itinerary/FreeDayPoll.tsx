import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, Circle, Compass, TrainFront } from 'lucide-react';
import {
  FREE_DAY_POLL_OPTIONS,
  type FreeDayPollOption,
} from '../../data/tripData';
import { useTripStore, type PollOptionKey } from '../../lib/store';

interface FreeDayPollProps {
  compactHeader?: boolean;
}

function cleanDefaultName(name: string): string {
  if (!name || name === 'CIT-U Delegate') return '';
  return name;
}

export function FreeDayPoll({ compactHeader = false }: FreeDayPollProps) {
  const prefersReducedMotion = useReducedMotion();
  const {
    pollVotes,
    myVoteOption,
    castPollVote,
    pollLoading,
    profile,
    fxRate,
  } = useTripStore();

  const [voterNameInput, setVoterNameInput] = useState(
    cleanDefaultName(profile.displayName)
  );
  const [pendingOption, setPendingOption] = useState<PollOptionKey | null>(null);

  const countsByOption = useMemo(() => {
    const counts: Record<PollOptionKey, { count: number; voters: string[] }> = {
      usj: { count: 0, voters: [] },
      nara: { count: 0, voters: [] },
      'west-kyoto': { count: 0, voters: [] },
    };
    for (const vote of pollVotes) {
      if (counts[vote.optionKey]) {
        counts[vote.optionKey].count += 1;
        counts[vote.optionKey].voters.push(vote.voterName || 'Student');
      }
    }
    return counts;
  }, [pollVotes]);

  const totalVotes = pollVotes.length;

  const leadingKey = useMemo<PollOptionKey | null>(() => {
    if (totalVotes === 0) return null;
    let bestKey: PollOptionKey | null = null;
    let bestCount = 0;
    for (const opt of FREE_DAY_POLL_OPTIONS) {
      const c = countsByOption[opt.optionKey].count;
      if (c > bestCount) {
        bestCount = c;
        bestKey = opt.optionKey;
      }
    }
    return bestKey;
  }, [countsByOption, totalVotes]);

  const handleVote = async (optionKey: PollOptionKey) => {
    setPendingOption(optionKey);
    try {
      const fallbackName = cleanDefaultName(profile.displayName) || 'Student';
      await castPollVote(optionKey, voterNameInput.trim() || fallbackName);
    } finally {
      setPendingOption(null);
    }
  };

  return (
    <section
      aria-labelledby="jan24-poll-heading"
      className="surface-card p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <p className="text-xs text-[var(--text-muted)]">
            Free Sunday ·{' '}
            <span className="font-mono-data tabular-nums">
              {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
            </span>
          </p>
          <h3
            id="jan24-poll-heading"
            className={`${
              compactHeader ? 'text-lg' : 'text-xl'
            } font-semibold text-[var(--text-primary)]`}
          >
            Jan 24 Group Poll
          </h3>
          <p className="text-sm text-[var(--text-secondary)]">
            Vote on where we should go on our free Sunday. Tap a place to vote or change your pick.
          </p>
        </div>

        <div className="flex items-center gap-2 sm:w-[220px] shrink-0">
          <label htmlFor="poll-voter-name" className="sr-only">
            Your name on the poll
          </label>
          <input
            id="poll-voter-name"
            type="text"
            maxLength={40}
            value={voterNameInput}
            onChange={(e) => setVoterNameInput(e.target.value)}
            placeholder={`Your name (${cleanDefaultName(profile.displayName) || 'Student'})`}
            className="input-field"
          />
        </div>
      </div>

      {pollLoading && totalVotes === 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 space-y-3 animate-pulse"
            >
              <div className="h-3.5 w-20 rounded bg-[var(--border-default)]" />
              <div className="h-5 w-3/4 rounded bg-[var(--border-default)]" />
              <div className="h-3 w-full rounded bg-[var(--border-subtle)]" />
              <div className="h-1.5 w-full rounded-full bg-[var(--border-default)]" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {FREE_DAY_POLL_OPTIONS.map((option: FreeDayPollOption) => {
            const stat = countsByOption[option.optionKey];
            const percent =
              totalVotes > 0 ? Math.round((stat.count / totalVotes) * 100) : 0;
            const isSelected = myVoteOption === option.optionKey;
            const isLeading = leadingKey === option.optionKey && totalVotes > 0;
            const estPhp = Math.round(option.estimatedCostJpy * fxRate);
            const isBusy = pendingOption === option.optionKey;

            return (
              <button
                key={option.optionKey}
                type="button"
                disabled={isBusy}
                aria-pressed={isSelected}
                onClick={() => void handleVote(option.optionKey)}
                className={`group text-left rounded-[12px] p-4 border transition-colors flex flex-col justify-between gap-4 min-h-[44px] cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--bg-active)] border-[var(--text-primary)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <div className="space-y-3.5 w-full">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      {option.code}
                      {isLeading ? ' · Leading' : ''}
                    </span>
                    <span
                      className={`shrink-0 ${
                        isSelected
                          ? 'text-[var(--accent-done)]'
                          : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {isSelected ? (
                        <CheckCircle2 className="w-5 h-5" strokeWidth={2} />
                      ) : (
                        <Circle className="w-5 h-5" strokeWidth={1.8} />
                      )}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-base font-semibold text-[var(--text-primary)]">
                      {option.title}
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      {option.subtitle}
                    </p>
                  </div>

                  {/* Monochrome Vote Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono-data text-base font-semibold text-[var(--text-primary)] tabular-nums">
                        {percent}%
                      </span>
                      <span className="font-mono-data text-xs text-[var(--text-muted)] tabular-nums">
                        {stat.count} {stat.count === 1 ? 'vote' : 'votes'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{
                          backgroundColor: isSelected
                            ? 'var(--text-primary)'
                            : 'var(--text-muted)',
                        }}
                        initial={false}
                        animate={{ width: `${percent}%` }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
                        }
                      />
                    </div>
                  </div>

                  {/* Transit & Budget Facts */}
                  <div className="space-y-1.5 pt-1 text-xs text-[var(--text-secondary)]">
                    <div className="flex items-start gap-2">
                      <TrainFront
                        className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 mt-0.5"
                        strokeWidth={1.9}
                      />
                      <span>{option.transit}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Compass
                        className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
                        strokeWidth={1.9}
                      />
                      <span className="font-mono-data tabular-nums text-[var(--text-primary)] font-medium">
                        ~¥{option.estimatedCostJpy.toLocaleString()}
                      </span>
                      <span className="font-mono-data tabular-nums text-[var(--text-muted)]">
                        (≈₱{estPhp.toLocaleString()})
                      </span>
                    </div>
                  </div>
                </div>

                <div className="w-full space-y-2 pt-3 border-t border-[var(--border-subtle)]">
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    {option.bookingTip}
                  </p>
                  {stat.voters.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {stat.voters.slice(0, 6).map((name, idx) => (
                        <span
                          key={`${option.optionKey}-voter-${idx}`}
                          className="chip-neutral"
                        >
                          {name}
                        </span>
                      ))}
                      {stat.voters.length > 6 && (
                        <span className="font-mono-data text-[11px] px-1.5 py-0.5 text-[var(--text-muted)] tabular-nums">
                          +{stat.voters.length - 6}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
