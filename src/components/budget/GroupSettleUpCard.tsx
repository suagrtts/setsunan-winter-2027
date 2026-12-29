import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Plus,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import {
  computeGroupSettleUp,
  formatGcashSettleUpSummary,
} from '../../lib/settleUp';
import { useTripStore } from '../../lib/store';
import {
  readUserJson,
  subscribeVaultHydrated,
  writeUserJson,
} from '../../lib/userStorage';
import { formatJpy, formatPhp } from './CurrencyConverterCard';

const DEFAULT_CLASSMATE_NAMES = [
  'Kieth',
  'Eric',
  'Lance',
  'Keira',
  'Alyssa',
  'Angela',
  'Jinky',
  'Celina',
  'Shannen',
  'Prince',
  'Rojemmarc',
  'Richemmae',
  'Carmina',
];

function cleanDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

function sanitizeCustomRoster(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === 'string')
    .map(cleanDisplayName)
    .filter(Boolean);
}

function dedupeNames(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const clean = cleanDisplayName(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function GroupSettleUpCard() {
  const {
    user,
    profile,
    fxRate,
    groupSplits,
    groupSplitsSyncMode,
    addGroupSplit,
    toggleGroupSplitSettled,
    deleteGroupSplit,
  } = useTripStore();

  const userId = user?.id ?? null;
  const defaultMyName = cleanDisplayName(profile.displayName) || 'Me';

  const [expanded, setExpanded] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#group-settle-up') {
      return true;
    }
    return true;
  });

  const [customNames, setCustomNames] = useState<string[]>(() =>
    sanitizeCustomRoster(readUserJson(userId, 'custom_roster', []))
  );
  const [billTitle, setBillTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [paidByName, setPaidByName] = useState(defaultMyName);
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>(() =>
    dedupeNames([defaultMyName, 'Eric', 'Lance'])
  );
  const [newClassmateName, setNewClassmateName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState(false);

  const [copiedSummary, setCopiedSummary] = useState(false);
  const [balancesOpen, setBalancesOpen] = useState(false);

  // Re-hydrate user-scoped custom roster on account switch or cloud vault sync
  useEffect(() => {
    if (!userId) {
      setCustomNames([]);
      return;
    }
    setCustomNames(sanitizeCustomRoster(readUserJson(userId, 'custom_roster', [])));
  }, [userId]);

  useEffect(() => {
    return subscribeVaultHydrated((hydratedUid) => {
      if (!userId) {
        setCustomNames([]);
        return;
      }
      if (hydratedUid && hydratedUid !== userId) return;
      setCustomNames(sanitizeCustomRoster(readUserJson(userId, 'custom_roster', [])));
    });
  }, [userId]);

  // Expand cleanly when jumped to via Command Palette or hash link
  useEffect(() => {
    const handleFocusSection = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail === 'group-settle-up') {
        setExpanded(true);
      }
    };
    const handleHashChange = () => {
      if (window.location.hash === '#group-settle-up') {
        setExpanded(true);
      }
    };
    window.addEventListener('kansai27:focus-section', handleFocusSection);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('kansai27:focus-section', handleFocusSection);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  // Keep "Paid by" synced if user changes profile name while untouched
  useEffect(() => {
    if (!paidByName.trim() || paidByName === 'CIT-U Student' || paidByName === 'Me') {
      setPaidByName(defaultMyName);
    }
  }, [defaultMyName, paidByName]);

  // Combine user name + recent split names + custom added names + CIT-U batch roster
  const rosterNames = useMemo(() => {
    const fromSplits: string[] = [];
    for (const s of groupSplits) {
      fromSplits.push(s.paidByName, ...s.participants);
    }
    return dedupeNames([
      defaultMyName,
      ...customNames,
      ...fromSplits,
      ...DEFAULT_CLASSMATE_NAMES,
    ]);
  }, [customNames, defaultMyName, groupSplits]);

  const settleResult = useMemo(
    () => computeGroupSettleUp(groupSplits, fxRate),
    [groupSplits, fxRate]
  );

  const parsedAmountJpy = Math.max(0, Number(amountStr.replace(/,/g, '')) || 0);
  const previewPhp = Math.round(parsedAmountJpy * fxRate);
  const participantCount = selectedParticipants.length;
  const perPersonJpy =
    parsedAmountJpy > 0 && participantCount > 0
      ? Math.round(parsedAmountJpy / participantCount)
      : 0;
  const perPersonPhp = Math.round(perPersonJpy * fxRate);

  const isParticipantSelected = (name: string) =>
    selectedParticipants.some((p) => p.toLowerCase() === name.toLowerCase());

  const toggleParticipant = (name: string) => {
    setFormError(null);
    setSelectedParticipants((prev) => {
      const exists = prev.some((p) => p.toLowerCase() === name.toLowerCase());
      if (exists) {
        return prev.filter((p) => p.toLowerCase() !== name.toLowerCase());
      }
      return [...prev, name];
    });
  };

  const handleAddClassmate = () => {
    const clean = cleanDisplayName(newClassmateName);
    if (!clean) return;
    const nextCustom = dedupeNames([...customNames, clean]);
    setCustomNames(nextCustom);
    writeUserJson(userId, 'custom_roster', nextCustom);
    setSelectedParticipants((prev) => dedupeNames([...prev, clean]));
    setNewClassmateName('');
    setFormError(null);
  };

  const handleAddGroupBill = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = billTitle.trim();
    const cleanPayer = cleanDisplayName(paidByName) || defaultMyName;
    const cleanParticipants = dedupeNames(selectedParticipants);

    if (!cleanTitle) {
      setFormError('Enter a bill title (e.g., Dotonbori Takoyaki & Ramen).');
      return;
    }
    if (!Number.isFinite(parsedAmountJpy) || parsedAmountJpy <= 0) {
      setFormError('Enter a total amount greater than ¥0.');
      return;
    }
    if (cleanParticipants.length === 0) {
      setFormError('Tap at least 1 person who shared this bill.');
      return;
    }

    addGroupSplit({
      title: cleanTitle,
      paidByName: cleanPayer,
      amountJpy: Math.round(parsedAmountJpy),
      participants: cleanParticipants,
      spentDate: new Date().toISOString().slice(0, 10),
    });

    setBillTitle('');
    setAmountStr('');
    setFormError(null);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1500);
  };

  const handleCopyGcashSummary = async () => {
    const text = formatGcashSettleUpSummary(
      settleResult.transfers,
      fxRate,
      settleResult.totalActiveJpy
    );
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = text;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        // ignore clipboard denial
      }
    }
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 1800);
  };

  const subtitleText =
    settleResult.activeSplitCount === 0
      ? groupSplits.length === 0
        ? 'Track shared meals & tickets and simplify everyone into minimum GCash transfers'
        : `All ${settleResult.settledSplitCount} shared ${settleResult.settledSplitCount === 1 ? 'bill' : 'bills'} settled · 0 transfers needed`
      : `${settleResult.activeSplitCount} active ${settleResult.activeSplitCount === 1 ? 'bill' : 'bills'} · ${settleResult.transfers.length} ${settleResult.transfers.length === 1 ? 'transfer' : 'transfers'} needed`;

  return (
    <section
      id="group-settle-up"
      aria-label="12-Student Group Splitwise and GCash Settle-Up"
      className="surface-card p-6 sm:p-7 min-w-0"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-start gap-3 min-w-0">
          <Users
            className="w-4 h-4 mt-1 text-[var(--text-muted)] shrink-0"
            strokeWidth={1.9}
          />
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--text-primary)] tracking-tight">
              12-Student Group Splitwise & GCash Settle-Up
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
              {subtitleText}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Shared with verified CIT-U students · Only the bill creator can edit or delete.
            </p>
            {groupSplitsSyncMode === 'local_preview' && (
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Preview mode · Run 003 SQL in Supabase for live 12-student sync
              </p>
            )}
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
            expanded ? 'rotate-180' : ''
          }`}
          strokeWidth={2}
        />
      </button>

      {expanded && (
        <div className="mt-5 pt-5 border-t border-[var(--border-subtle)] space-y-6">
          {/* Quick Add Group Bill Form */}
          <form
            onSubmit={handleAddGroupBill}
            className="surface-subtle p-4 sm:p-5 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label
                  htmlFor="group-split-title"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Bill Title
                </label>
                <input
                  id="group-split-title"
                  type="text"
                  value={billTitle}
                  onChange={(e) => {
                    setBillTitle(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g., Dotonbori Takoyaki & Ramen"
                  className="input-field !bg-[var(--bg-surface)]"
                />
              </div>

              <div className="md:col-span-4">
                <div className="flex items-center justify-between mb-1 gap-2">
                  <label
                    htmlFor="group-split-amount"
                    className="text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Total (JPY)
                  </label>
                  {parsedAmountJpy > 0 && (
                    <span className="text-xs font-mono-data text-[var(--text-muted)] tabular-nums">
                      ≈ {formatPhp(previewPhp)}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="font-mono-data text-sm text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 select-none"
                  >
                    ¥
                  </span>
                  <input
                    id="group-split-amount"
                    type="text"
                    inputMode="decimal"
                    value={amountStr}
                    onChange={(e) => {
                      setAmountStr(e.target.value.replace(/[^0-9.]/g, ''));
                      if (formError) setFormError(null);
                    }}
                    placeholder="6000"
                    className="input-field !bg-[var(--bg-surface)] !pl-7 font-mono-data tabular-nums"
                  />
                </div>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="group-split-payer"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Paid by
                </label>
                <input
                  id="group-split-payer"
                  type="text"
                  list="group-split-roster-datalist"
                  value={paidByName}
                  onChange={(e) => setPaidByName(e.target.value)}
                  placeholder="Who paid?"
                  className="input-field !bg-[var(--bg-surface)]"
                />
                <datalist id="group-split-roster-datalist">
                  {rosterNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Quick-Tap Participant Picker */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                  Split among ({participantCount}{' '}
                  {participantCount === 1 ? 'person' : 'people'})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedParticipants(rosterNames.slice(0, 12));
                      setFormError(null);
                    }}
                    className="btn-ghost !text-xs !px-2.5"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedParticipants([]);
                      setFormError(null);
                    }}
                    className="btn-ghost !text-xs !px-2.5"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Choose classmates sharing this bill"
              >
                {rosterNames.map((name) => {
                  const active = isParticipantSelected(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => toggleParticipant(name)}
                      aria-pressed={active}
                      className="min-h-[44px] px-3 rounded-[10px] border text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--ink-solid-bg)',
                              borderColor: 'var(--ink-solid-bg)',
                              color: 'var(--ink-solid-fg)',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-default)',
                              color: 'var(--text-secondary)',
                            }
                      }
                    >
                      {active && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />}
                      <span>{name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Add custom classmate name */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1">
                <label htmlFor="group-split-add-person" className="sr-only">
                  Add classmate name
                </label>
                <input
                  id="group-split-add-person"
                  type="text"
                  value={newClassmateName}
                  onChange={(e) => setNewClassmateName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddClassmate();
                    }
                  }}
                  placeholder="+ Add classmate name"
                  className="input-field !bg-[var(--bg-surface)] sm:max-w-xs"
                />
                <button
                  type="button"
                  onClick={handleAddClassmate}
                  disabled={!newClassmateName.trim()}
                  className="btn-secondary !text-xs !px-3.5 shrink-0 disabled:opacity-45"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Add Name</span>
                </button>
              </div>
            </div>

            {/* Live Per-Person Preview + Submit */}
            <div className="border-t border-[var(--border-subtle)] pt-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {parsedAmountJpy > 0 && participantCount > 0 ? (
                  <>
                    <span className="font-mono-data text-[var(--text-primary)] font-medium">
                      {formatJpy(parsedAmountJpy)}
                    </span>{' '}
                    ÷ {participantCount}{' '}
                    {participantCount === 1 ? 'person' : 'people'} ={' '}
                    <strong className="font-mono-data text-[var(--text-primary)]">
                      {formatJpy(perPersonJpy)}
                    </strong>{' '}
                    <span className="font-mono-data text-[var(--text-muted)]">
                      ({formatPhp(perPersonPhp)})
                    </span>{' '}
                    each
                  </>
                ) : (
                  <span>Enter total Yen and tap who shared the bill to preview each share.</span>
                )}
              </p>

              <button type="submit" className="btn-primary !text-xs !px-4 shrink-0">
                {justAdded ? (
                  <>
                    <Check className="w-4 h-4" strokeWidth={2.2} />
                    <span>Added to Splitwise</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" strokeWidth={2} />
                    <span>Add Group Bill</span>
                  </>
                )}
              </button>
            </div>

            {formError && (
              <p
                role="alert"
                className="text-xs font-medium"
                style={{ color: 'var(--accent-urgent)' }}
              >
                {formError}
              </p>
            )}
          </form>

          {/* Minimum-Transfer GCash Settle-Up Plan */}
          <div className="space-y-3" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Minimum-Transfer GCash Settle-Up
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                  {settleResult.transfers.length === 0
                    ? 'No pending transfers — everyone is square.'
                    : settleResult.savedTransferCount > 0
                      ? `Simplified from ${settleResult.naiveTransferCount} raw IOUs down to ${settleResult.transfers.length} ${settleResult.transfers.length === 1 ? 'transfer' : 'transfers'}`
                      : `${settleResult.transfers.length} ${settleResult.transfers.length === 1 ? 'transfer' : 'transfers'} across ${formatJpy(settleResult.totalActiveJpy)} (${formatPhp(settleResult.totalActivePhp)})`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void handleCopyGcashSummary()}
                disabled={settleResult.transfers.length === 0}
                className="btn-secondary !text-xs !px-3.5 shrink-0 disabled:opacity-45"
              >
                {copiedSummary ? (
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
                    <Copy
                      className="w-3.5 h-3.5 text-[var(--text-muted)]"
                      strokeWidth={1.9}
                    />
                    <span>Copy GCash Summary</span>
                  </>
                )}
              </button>
            </div>

            {settleResult.transfers.length > 0 && (
              <ul className="divide-y divide-[var(--border-subtle)] rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-subtle)] px-4">
                {settleResult.transfers.map((transfer) => (
                  <li
                    key={`${transfer.from}-${transfer.to}`}
                    className="py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0 text-sm">
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {transfer.from}
                      </span>
                      <ArrowRight
                        className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
                        strokeWidth={2}
                      />
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {transfer.to}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-2 font-mono-data tabular-nums shrink-0">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {formatJpy(transfer.amountJpy)}
                      </span>
                      <span className="text-xs text-[var(--text-secondary)]">
                        ({formatPhp(transfer.amountPhp)})
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Expandable Individual Balances Strip */}
            {settleResult.balances.length > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setBalancesOpen((v) => !v)}
                  aria-expanded={balancesOpen}
                  className="btn-ghost !text-xs -ml-3"
                >
                  <span>
                    {balancesOpen
                      ? 'Hide individual balances'
                      : `View individual balances (${settleResult.balances.length})`}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform duration-150 ${
                      balancesOpen ? 'rotate-180' : ''
                    }`}
                    strokeWidth={2}
                  />
                </button>

                {balancesOpen && (
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {settleResult.balances.map((bal) => {
                      const isPositive = bal.netJpy > 0;
                      const isNegative = bal.netJpy < 0;
                      return (
                        <div
                          key={bal.name}
                          className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2.5 flex items-center justify-between gap-2 min-w-0"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                              {bal.name}
                            </p>
                            <p className="text-[11px] font-mono-data tabular-nums text-[var(--text-muted)]">
                              Paid {formatJpy(bal.paidJpy)} · Share {formatJpy(bal.shareJpy)}
                            </p>
                          </div>
                          <div className="text-right font-mono-data tabular-nums shrink-0">
                            <p
                              className="text-xs font-semibold"
                              style={{
                                color: isNegative
                                  ? 'var(--accent-urgent)'
                                  : 'var(--text-primary)',
                              }}
                            >
                              {isPositive
                                ? `+${formatPhp(bal.netPhp)}`
                                : isNegative
                                  ? `-${formatPhp(Math.abs(bal.netPhp))}`
                                  : '₱0'}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {isPositive
                                ? 'owed back'
                                : isNegative
                                  ? 'owes'
                                  : 'settled'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Shared Bills Ledger */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Shared Bills Ledger
              </h3>
              <span className="text-xs font-mono-data tabular-nums text-[var(--text-muted)]">
                {groupSplits.length}{' '}
                {groupSplits.length === 1 ? 'bill' : 'bills'}
              </span>
            </div>

            {groupSplits.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-2">
                No shared group bills yet. Add one above or save directly from Split a Group Bill.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {groupSplits.map((split) => {
                  const canDelete = Boolean(user?.id) && split.createdBy === user?.id;
                  const phpEq = Math.round(split.amountJpy * fxRate);
                  return (
                    <li
                      key={split.id}
                      className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        split.isSettled ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span
                            className={`text-sm font-medium ${
                              split.isSettled
                                ? 'line-through text-[var(--text-muted)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {split.title}
                          </span>
                          {split.isSettled && (
                            <span className="text-[11px] font-medium text-[var(--text-muted)]">
                              · Settled
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">
                          Paid by{' '}
                          <span className="text-[var(--text-secondary)] font-medium">
                            {split.paidByName}
                          </span>{' '}
                          · {split.participants.length}{' '}
                          {split.participants.length === 1 ? 'person' : 'people'} (
                          {split.participants.join(', ')})
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:shrink-0">
                        <div className="text-left sm:text-right tabular-nums mr-1">
                          <div className="text-sm font-mono-data font-semibold text-[var(--text-primary)]">
                            {formatJpy(split.amountJpy)}
                          </div>
                          <div className="text-xs font-mono-data text-[var(--text-muted)]">
                            {formatPhp(phpEq)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleGroupSplitSettled(split.id)}
                          className="btn-secondary !text-xs !px-3"
                        >
                          {split.isSettled ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} />
                              <span>Reopen</span>
                            </>
                          ) : (
                            <>
                              <Check
                                className="w-3.5 h-3.5"
                                strokeWidth={2.2}
                                style={{ color: 'var(--accent-done)' }}
                              />
                              <span>Mark Settled</span>
                            </>
                          )}
                        </button>

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => deleteGroupSplit(split.id)}
                            aria-label={`Delete group bill ${split.title}`}
                            className="min-h-[44px] min-w-[44px] rounded-[8px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent-urgent)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
