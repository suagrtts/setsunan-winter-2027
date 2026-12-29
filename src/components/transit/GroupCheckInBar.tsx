import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ChevronDown, MapPin, Users, X } from 'lucide-react';
import { useTripStore, type GroupCheckInItem } from '../../lib/store';

export interface CheckInLocationOption {
  nodeId: string;
  label: string;
}

export const CHECKIN_LOCATIONS: CheckInLocationOption[] = [
  { nodeId: 'noe', label: 'At Dorm' },
  { nodeId: 'setsunan', label: 'Setsunan Campus' },
  { nodeId: 'dotonbori', label: 'Dotonbori' },
  { nodeId: 'umeda', label: 'Umeda' },
  { nodeId: 'kyoto', label: 'Kyoto' },
  { nodeId: 'kyobashi', label: 'Kyobashi' },
  { nodeId: 'usj', label: 'USJ' },
  { nodeId: 'nara', label: 'Nara' },
];

export const NODE_LABEL_BY_ID: Record<string, string> = {
  noe: 'Noe (Dorm)',
  setsunan: 'Setsunan Campus',
  dotonbori: 'Dotonbori',
  umeda: 'Umeda',
  kyoto: 'Kyoto / Gion',
  kyobashi: 'Kyobashi',
  usj: 'USJ',
  nara: 'Nara Park',
  kix: 'KIX Airport',
  tennoji: 'Tennoji',
  neyagawashi: 'Neyagawashi',
  uji: 'Uji',
  fushimi: 'Fushimi Inari',
  castle: 'Osaka Castle',
  kobe: 'Kobe',
  awaji: 'Awaji Island',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatRemainingTime(expiresAtIso: string, nowMs: number): string {
  const diffMin = Math.max(
    1,
    Math.ceil((new Date(expiresAtIso).getTime() - nowMs) / 60000)
  );
  if (diffMin < 60) return `${diffMin}m left`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return m === 0 ? `${h}h left` : `${h}h ${m}m left`;
}

interface GroupCheckInBarProps {
  compact?: boolean;
  onSelectMapNode?: (nodeId: string) => void;
}

export function GroupCheckInBar({
  compact = false,
  onSelectMapNode,
}: GroupCheckInBarProps) {
  const {
    groupCheckins,
    myCheckin,
    checkinsSyncMode,
    setMyCheckin,
    clearMyCheckin,
    profile,
    user,
  } = useTripStore();

  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    myCheckin?.nodeId ?? 'dotonbori'
  );
  const [note, setNote] = useState<string>(myCheckin?.note ?? '');
  const [openToJoin, setOpenToJoin] = useState<boolean>(
    myCheckin?.openToJoin ?? true
  );
  const [submitting, setSubmitting] = useState(false);
  const [expandedInCompact, setExpandedInCompact] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (myCheckin) {
      setSelectedNodeId(myCheckin.nodeId);
      setNote(myCheckin.note);
      setOpenToJoin(myCheckin.openToJoin);
    } else {
      setSelectedNodeId('dotonbori');
      setNote('');
      setOpenToJoin(true);
    }
  }, [myCheckin, user?.id]);

  useEffect(() => {
    const onFocusSection = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail !== 'group-checkin-bar') return;
      if (compact) setExpandedInCompact(true);
      if (!compact) {
        window.requestAnimationFrame(() => {
          const el = document.getElementById('group-checkin-bar');
          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          const noteInput = document.getElementById('checkin-note');
          if (noteInput instanceof HTMLInputElement) {
            noteInput.focus({ preventScroll: true });
          }
        });
      }
    };
    window.addEventListener('kansai27:focus-section', onFocusSection);
    return () => window.removeEventListener('kansai27:focus-section', onFocusSection);
  }, [compact]);

  const activeCheckins = useMemo(
    () =>
      groupCheckins.filter(
        (c) => new Date(c.expiresAt).getTime() > nowMs
      ),
    [groupCheckins, nowMs]
  );

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    setSubmitting(true);
    try {
      const displayName =
        profile.displayName && profile.displayName !== 'CIT-U Delegate'
          ? profile.displayName
          : user?.email?.split('@')[0] || 'Student';
      const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      await setMyCheckin({
        nodeId: selectedNodeId,
        note: note.trim(),
        openToJoin,
        expiresAt,
        durationMinutes: 120,
        displayName,
      });
      onSelectMapNode?.(selectedNodeId);
      if (compact) setExpandedInCompact(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClear = async () => {
    setSubmitting(true);
    try {
      await clearMyCheckin();
      setNote('');
    } finally {
      setSubmitting(false);
    }
  };

  const showComposer = !compact || expandedInCompact;

  return (
    <section
      id={compact ? undefined : 'group-checkin-bar'}
      aria-labelledby={compact ? 'compact-checkin-heading' : 'group-checkin-heading'}
      className="surface-card p-4 sm:p-5 space-y-4 min-w-0"
    >
      {/* Top Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id={compact ? 'compact-checkin-heading' : 'group-checkin-heading'}
              className="text-sm sm:text-base font-semibold text-[var(--text-primary)]"
            >
              Where's the Group?
            </h2>
            <span className="font-mono-data text-xs text-[var(--text-muted)] tabular-nums">
              · {activeCheckins.length} checked in
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed text-pretty">
            Opt-in pin · Only visible to verified CIT-U students until it expires or you clear it.
          </p>
          {checkinsSyncMode === 'local_preview' && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Preview mode · Run 003 SQL for live 12-student sync
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full sm:shrink-0">
          {myCheckin && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-[var(--text-secondary)] min-w-0">
              <span className="font-medium text-[var(--text-primary)]">
                You: {NODE_LABEL_BY_ID[myCheckin.nodeId] ?? myCheckin.nodeId}
              </span>
              <span className="font-mono-data text-[11px] text-[var(--text-muted)] tabular-nums">
                Expires in {formatRemainingTime(myCheckin.expiresAt, nowMs).replace(' left', '')}
              </span>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleClear()}
                className="btn-secondary min-h-[44px]"
              >
                <X className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Clear my pin</span>
              </button>
            </div>
          )}

          {compact && (
            <button
              type="button"
              aria-expanded={expandedInCompact}
              onClick={() => setExpandedInCompact((prev) => !prev)}
              className="btn-secondary"
            >
              <MapPin className="w-4 h-4" strokeWidth={1.9} />
              <span>{myCheckin ? 'Update Spot' : 'Check In'}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-150 ${
                  expandedInCompact ? 'rotate-180' : ''
                }`}
                strokeWidth={1.9}
              />
            </button>
          )}
        </div>
      </div>

      {/* Live Checked-In Classmates Strip */}
      {activeCheckins.length > 0 && (
        <div
          aria-label="Classmates currently checked in"
          className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          {activeCheckins.map((item: GroupCheckInItem) => {
            const locLabel = NODE_LABEL_BY_ID[item.nodeId] ?? item.nodeId;
            return (
              <button
                key={item.userId}
                type="button"
                onClick={() => onSelectMapNode?.(item.nodeId)}
                className="min-h-[48px] shrink-0 max-w-[260px] text-left px-3 py-2 rounded-[10px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors flex items-center gap-2.5 cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] font-mono-data text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                  {getInitials(item.displayName)}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-semibold text-[var(--text-primary)] truncate">
                      {item.displayName}
                    </span>
                    <span className="text-[var(--text-muted)] shrink-0">·</span>
                    <span className="font-medium text-[var(--text-secondary)] truncate">
                      {locLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] truncate">
                    {item.note ? (
                      <span className="truncate">{item.note}</span>
                    ) : (
                      <span>{item.openToJoin ? 'Open to join' : 'Checked in'}</span>
                    )}
                    {item.note && item.openToJoin && (
                      <span className="shrink-0">· Open to join</span>
                    )}
                    <span className="font-mono-data shrink-0 tabular-nums">
                      · {formatRemainingTime(item.expiresAt, nowMs)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Check-In Composer */}
      {showComposer && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-3 pt-3 border-t border-[var(--border-subtle)]"
        >
          {/* 1-Tap Location Chips */}
          <div
            role="radiogroup"
            aria-label="Choose your current location"
            className="flex flex-wrap gap-1.5"
          >
            {CHECKIN_LOCATIONS.map((loc) => {
              const active = selectedNodeId === loc.nodeId;
              return (
                <button
                  key={loc.nodeId}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedNodeId(loc.nodeId)}
                  className={`min-h-[44px] px-3 rounded-[8px] text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border-[var(--text-primary)] font-semibold'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {loc.label}
                </button>
              );
            })}
          </div>

          {/* Note Input + Open-to-Join Toggle + Submit */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 min-w-0">
            <label htmlFor={compact ? 'checkin-note-compact' : 'checkin-note'} className="sr-only">
              Optional check-in note
            </label>
            <input
              id={compact ? 'checkin-note-compact' : 'checkin-note'}
              type="text"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note (e.g. Eating ramen — join!)"
              className="input-field flex-1 min-w-0"
            />

            <button
              type="button"
              role="switch"
              aria-checked={openToJoin}
              onClick={() => setOpenToJoin((prev) => !prev)}
              className={`min-h-[44px] px-3.5 rounded-[10px] text-xs font-medium border inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                openToJoin
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)] border-[var(--text-primary)] font-semibold'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Users className="w-3.5 h-3.5" strokeWidth={1.9} />
              <span>Open to join</span>
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary shrink-0 disabled:opacity-50"
            >
              {myCheckin ? 'Update Check-In (2h)' : 'Check In (2h)'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
