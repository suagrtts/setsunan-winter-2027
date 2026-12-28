export interface GroupSplitItem {
  id: string;
  createdBy: string | null;
  title: string;
  paidByName: string;
  amountJpy: number;
  participants: string[];
  spentDate: string;
  notes: string;
  isSettled: boolean;
  createdAt: string;
  isLocalOnly?: boolean;
}

export interface GroupBalanceItem {
  name: string;
  paidJpy: number;
  shareJpy: number;
  netJpy: number;
  netPhp: number;
}

export interface SettleUpTransfer {
  from: string;
  to: string;
  amountJpy: number;
  amountPhp: number;
}

export interface GroupSettleUpResult {
  balances: GroupBalanceItem[];
  transfers: SettleUpTransfer[];
  totalActiveJpy: number;
  totalActivePhp: number;
  activeSplitCount: number;
  settledSplitCount: number;
  naiveTransferCount: number;
  savedTransferCount: number;
}

function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/**
 * Pure greedy minimum-cash-flow solver for shared group bills.
 * - Ignores settled splits.
 * - Normalizes & deduplicates participant names case-insensitively while preserving display casing.
 * - Each participant owes `amountJpy / participants.length`; `paidByName` is credited `+amountJpy`.
 *   Handles both payer-included and payer-not-eating bills cleanly.
 * - Greedily matches largest debtor to largest creditor until all residuals are <= ¥1.
 */
export function computeGroupSettleUp(
  splits: GroupSplitItem[],
  fxRate: number
): GroupSettleUpResult {
  const safeFx = Number.isFinite(fxRate) && fxRate > 0 ? fxRate : 0.37;
  const activeSplits = splits.filter(
    (s) => !s.isSettled && Number.isFinite(s.amountJpy) && s.amountJpy > 0
  );
  const settledSplitCount = splits.filter((s) => s.isSettled).length;

  const displayNameByKey = new Map<string, string>();
  const ledger = new Map<string, { paidJpy: number; shareJpy: number }>();

  const registerPerson = (raw: string): string => {
    const clean = normalizeName(raw) || 'Student';
    const key = clean.toLowerCase();
    if (!displayNameByKey.has(key)) {
      displayNameByKey.set(key, clean);
    }
    if (!ledger.has(key)) {
      ledger.set(key, { paidJpy: 0, shareJpy: 0 });
    }
    return key;
  };

  let totalActiveJpyExact = 0;
  let naiveTransferCount = 0;

  for (const split of activeSplits) {
    const amount = Number(split.amountJpy);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    totalActiveJpyExact += amount;
    const payerKey = registerPerson(split.paidByName || 'Student');

    const uniqueParticipantKeys: string[] = [];
    const seen = new Set<string>();
    for (const rawParticipant of split.participants ?? []) {
      const cleaned = normalizeName(rawParticipant);
      if (!cleaned) continue;
      const pKey = registerPerson(cleaned);
      if (!seen.has(pKey)) {
        seen.add(pKey);
        uniqueParticipantKeys.push(pKey);
      }
    }

    // Prevent divide-by-zero if a malformed split arrives without participants
    if (uniqueParticipantKeys.length === 0) {
      uniqueParticipantKeys.push(payerKey);
    }

    const payerEntry = ledger.get(payerKey)!;
    payerEntry.paidJpy += amount;

    const perPersonShare = amount / uniqueParticipantKeys.length;
    for (const pKey of uniqueParticipantKeys) {
      const pEntry = ledger.get(pKey)!;
      pEntry.shareJpy += perPersonShare;
      if (pKey !== payerKey) {
        naiveTransferCount += 1;
      }
    }
  }

  const exactEntries: Array<{
    name: string;
    paidJpy: number;
    shareJpy: number;
    netJpy: number;
  }> = [];

  for (const [key, entry] of ledger.entries()) {
    const name = displayNameByKey.get(key) ?? key;
    const netJpy = entry.paidJpy - entry.shareJpy;
    exactEntries.push({
      name,
      paidJpy: entry.paidJpy,
      shareJpy: entry.shareJpy,
      netJpy,
    });
  }

  // Sort creditors first (largest positive net), then settled, then debtors
  exactEntries.sort((a, b) => {
    const diff = b.netJpy - a.netJpy;
    if (Math.abs(diff) > 0.01) return diff;
    return a.name.localeCompare(b.name);
  });

  const balances: GroupBalanceItem[] = exactEntries.map((entry) => {
    const roundedNet = Math.abs(entry.netJpy) <= 1 ? 0 : Math.round(entry.netJpy);
    return {
      name: entry.name,
      paidJpy: Math.round(entry.paidJpy),
      shareJpy: Math.round(entry.shareJpy),
      netJpy: roundedNet,
      netPhp: Math.round(roundedNet * safeFx),
    };
  });

  // Greedy min-cash-flow matching (<= ¥1 rounding tolerance)
  const creditors = exactEntries
    .filter((e) => e.netJpy > 1)
    .map((e) => ({ name: e.name, amount: e.netJpy }));

  const debtors = exactEntries
    .filter((e) => e.netJpy < -1)
    .map((e) => ({ name: e.name, amount: -e.netJpy }));

  const transfers: SettleUpTransfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
    debtors.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));

    const creditor = creditors[0];
    const debtor = debtors[0];
    const settleExact = Math.min(creditor.amount, debtor.amount);

    if (settleExact > 1) {
      const amountJpy = Math.round(settleExact);
      transfers.push({
        from: debtor.name,
        to: creditor.name,
        amountJpy,
        amountPhp: Math.round(amountJpy * safeFx),
      });
    }

    creditor.amount -= settleExact;
    debtor.amount -= settleExact;

    if (creditor.amount <= 1) creditors.shift();
    if (debtor.amount <= 1) debtors.shift();
  }

  const totalActiveJpy = Math.round(totalActiveJpyExact);
  const totalActivePhp = Math.round(totalActiveJpy * safeFx);

  return {
    balances,
    transfers,
    totalActiveJpy,
    totalActivePhp,
    activeSplitCount: activeSplits.length,
    settledSplitCount,
    naiveTransferCount,
    savedTransferCount: Math.max(0, naiveTransferCount - transfers.length),
  };
}

/**
 * Formats a clean Messenger / LINE / GCash-ready settle-up summary.
 */
export function formatGcashSettleUpSummary(
  transfers: SettleUpTransfer[],
  fxRate: number,
  totalActiveJpy: number
): string {
  const safeFx = Number.isFinite(fxRate) && fxRate > 0 ? fxRate : 0.37;
  const totalPhp = Math.round(Math.max(0, totalActiveJpy) * safeFx);

  if (transfers.length === 0) {
    return "Kansai '27 Group Settle-Up — All settled. No transfers needed.";
  }

  const lines = [
    "Kansai '27 Group Settle-Up (GCash / Cash)",
    `Active group bills: ¥${Math.round(totalActiveJpy).toLocaleString()} (~₱${totalPhp.toLocaleString()} at 1 JPY = ₱${safeFx.toFixed(4)})`,
    '',
    `Transfers needed (${transfers.length}):`,
    ...transfers.map(
      (t, idx) =>
        `${idx + 1}. ${t.from} → ${t.to}: ¥${t.amountJpy.toLocaleString()} (~₱${t.amountPhp.toLocaleString()})`
    ),
    '',
    'Send via GCash (PHP) or exact Yen cash, then tap "Mark Settled" in Budget.',
  ];

  return lines.join('\n');
}
