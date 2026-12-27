import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CheckCircle2,
  Circle,
  Compass,
  Info,
  TrainFront,
  Users,
  Wifi,
} from 'lucide-react';
import {
  FREE_DAY_POLL_OPTIONS,
  type FreeDayPollOption,
} from '../../data/tripData';
import { useTripStore, type PollOptionKey } from '../../lib/store';

interface FreeDayPollProps {
  compactHeader?: boolean;
}

export function FreeDayPoll({ compactHeader = false }: FreeDayPollProps) {
  const prefersReducedMotion = useReducedMotion();
  const {
    pollVotes,
    myVoteOption,
    castPollVote,
    pollLoading,
    isCloudEnabled,
    profile,
    fxRate,
  } = useTripStore();

  const [voterNameInput, setVoterNameInput] = useState(
    profile.displayName === 'CIT-U Delegate' ? '' : profile.displayName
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
      await castPollVote(optionKey, voterNameInput.trim() || profile.displayName);
    } finally {
      setPendingOption(null);
    }
  };

  return (
    <section
      aria-labelledby="jan24-poll-heading"
      className="surface-card p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              id="jan24-poll-heading"
              className={`${
                compactHeader ? 'text-lg' : 'text-xl'
              } font-bold text-[var(--text-primary)]`}
            >
              Sunday, Jan 24 Free Day — Cohort Poll
            </h3>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                isCloudEnabled
                  ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border-[var(--accent-emerald-border)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-default)]'
              }`}
            >
              <Wifi className="w-3.5 h-3.5" strokeWidth={2.2} />
              {isCloudEnabled ? 'Live Realtime' : 'Local Preview'}
            </span>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Vote for our full-day Sunday excursion. Tap a choice to vote or switch; tap your active pick again to withdraw.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="surface-subtle px-3.5 py-2 flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--accent-emerald)]" strokeWidth={2} />
            <span className="font-mono-data text-sm font-semibold text-[var(--text-primary)] tabular-nums">
              {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
            </span>
          </div>
        </div>
      </div>

      {/* Optional Display Name for Vote Attribution */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
        <label
          htmlFor="poll-voter-name"
          className="text-xs font-semibold text-[var(--text-secondary)] shrink-0"
        >
          Your name on poll
        </label>
        <input
          id="poll-voter-name"
          type="text"
          maxLength={40}
          value={voterNameInput}
          onChange={(e) => setVoterNameInput(e.target.value)}
          placeholder={profile.displayName || 'e.g. Kieth'}
          className="input-field sm:max-w-[260px]"
        />
        <span className="text-xs text-[var(--text-muted)]">
          {myVoteOption
            ? `Your current vote: ${
                FREE_DAY_POLL_OPTIONS.find((o) => o.optionKey === myVoteOption)?.code
              }`
            : 'No login required — votes sync live across all 12 students.'}
        </span>
      </div>

      {/* Skeleton State during Initial Cloud Fetch */}
      {pollLoading && totalVotes === 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 space-y-3 animate-pulse"
            >
              <div className="h-4 w-20 rounded bg-[var(--border-default)]" />
              <div className="h-5 w-3/4 rounded bg-[var(--border-default)]" />
              <div className="h-3 w-full rounded bg-[var(--border-subtle)]" />
              <div className="h-2 w-full rounded-full bg-[var(--border-default)]" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {FREE_DAY_POLL_OPTIONS.map((option: FreeDayPollOption) => {
            const stat = countsByOption[option.optionKey];
            const percent = totalVotes > 0 ? Math.round((stat.count / totalVotes) * 100) : 0;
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
                    ? 'bg-[var(--accent-emerald-soft)] border-[var(--accent-emerald)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <div className="space-y-3 w-full">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-data text-[11px] font-bold tracking-wide px-2 py-0.5 rounded-[6px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--text-secondary)]">
                        {option.code}
                      </span>
                      {isLeading && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border border-[var(--accent-emerald-border)]">
                          Leading
                        </span>
                      )}
                    </div>
                    <span
                      className={`shrink-0 mt-0.5 transition-transform duration-150 ${
                        isSelected ? 'text-[var(--accent-emerald)] scale-105' : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {isSelected ? (
                        <CheckCircle2 className="w-5 h-5" strokeWidth={2.2} />
                      ) : (
                        <Circle className="w-5 h-5" strokeWidth={1.9} />
                      )}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-base font-bold text-[var(--text-primary)]">
                      {option.title}
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {option.subtitle}
                    </p>
                  </div>

                  {/* Animated Vote Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono-data text-lg font-bold text-[var(--text-primary)] tabular-nums">
                        {percent}%
                      </span>
                      <span className="font-mono-data text-xs font-medium text-[var(--text-muted)] tabular-nums">
                        {stat.count} {stat.count === 1 ? 'vote' : 'votes'}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)] overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{
                          backgroundColor: isSelected
                            ? 'var(--accent-emerald)'
                            : isLeading
                              ? 'var(--accent-vermilion)'
                              : 'var(--text-muted)',
                        }}
                        initial={false}
                        animate={{ width: `${percent}%` }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
                        }
                      />
                    </div>
                  </div>

                  {/* Transit & Budget Facts */}
                  <div className="space-y-1.5 pt-1 text-xs text-[var(--text-secondary)]">
                    <div className="flex items-start gap-1.5">
                      <TrainFront
                        className="w-3.5 h-3.5 text-[var(--accent-emerald)] shrink-0 mt-0.5"
                        strokeWidth={2}
                      />
                      <span>{option.transit}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Compass
                        className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
                        strokeWidth={2}
                      />
                      <span className="font-mono-data tabular-nums text-[var(--text-primary)] font-semibold">
                        ~¥{option.estimatedCostJpy.toLocaleString()}
                      </span>
                      <span className="font-mono-data tabular-nums text-[var(--text-muted)]">
                        (≈₱{estPhp.toLocaleString()})
                      </span>
                    </div>
                  </div>

                  {/* Highlights */}
                  <ul className="space-y-1 text-xs text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
                    {option.highlights.map((hl) => (
                      <li key={hl} className="flex items-start gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-[var(--text-muted)] mt-1.5 shrink-0" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Footer Tip & Voters */}
                <div className="w-full space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="flex items-start gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={2} />
                    <span>{option.bookingTip}</span>
                  </div>
                  {stat.voters.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {stat.voters.slice(0, 6).map((name, idx) => (
                        <span
                          key={`${option.optionKey}-voter-${idx}`}
                          className="text-[11px] font-medium px-2 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-default)] text-[var(--text-secondary)]"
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
