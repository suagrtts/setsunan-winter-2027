import { useEffect, useMemo, useState } from 'react';
import { Check, Coins, RotateCcw, Timer, Undo2 } from 'lucide-react';
import { useTripStore } from '../../lib/store';

interface CoinMeta {
  value: number;
  kanji: string;
  material: string;
  cue: string;
  hasHole?: boolean;
  fillLight: string;
  strokeColor: string;
  inkColor: string;
  sizePx: number;
}

const JAPAN_COINS: CoinMeta[] = [
  {
    value: 1,
    kanji: '一円',
    material: 'Aluminum',
    cue: 'Feather-light · young tree',
    fillLight: '#e3e5e8',
    strokeColor: '#9ea3aa',
    inkColor: '#2c2f34',
    sizePx: 42,
  },
  {
    value: 5,
    kanji: '五円',
    material: 'Brass · Hole',
    cue: 'No "5" numeral — only 五円',
    hasHole: true,
    fillLight: '#d8c596',
    strokeColor: '#9b8652',
    inkColor: '#3a2f15',
    sizePx: 44,
  },
  {
    value: 10,
    kanji: '十円',
    material: 'Bronze',
    cue: 'Byodoin Temple (Uji Jan 21)',
    fillLight: '#c79c7e',
    strokeColor: '#865d43',
    inkColor: '#331f13',
    sizePx: 46,
  },
  {
    value: 50,
    kanji: '五十円',
    material: 'Silver · Hole',
    cue: 'Silver coin with center hole',
    hasHole: true,
    fillLight: '#d8dbe0',
    strokeColor: '#8d939c',
    inkColor: '#23262b',
    sizePx: 44,
  },
  {
    value: 100,
    kanji: '百円',
    material: 'Silver',
    cue: 'Sakura · vending machines',
    fillLight: '#dfe1e6',
    strokeColor: '#8c919b',
    inkColor: '#202227',
    sizePx: 46,
  },
  {
    value: 500,
    kanji: '五百円',
    material: 'Bi-metal',
    cue: 'Largest coin · ~₱200 value',
    fillLight: '#d9d1b2',
    strokeColor: '#8e835c',
    inkColor: '#2e2918',
    sizePx: 50,
  },
];

const QUICK_TOTALS = [432, 648, 875, 1263];
const DENOMS = [1000, 500, 100, 50, 10, 5, 1] as const;
const COIN_DENOMS = [500, 100, 50, 10, 5, 1] as const;

function countCoins(amount: number): number {
  let rem = Math.max(0, Math.round(amount));
  let count = 0;
  for (const d of COIN_DENOMS) {
    const n = Math.floor(rem / d);
    count += n;
    rem -= n * d;
  }
  return count;
}

function breakdownDenoms(amount: number): string {
  let rem = Math.max(0, Math.round(amount));
  const parts: string[] = [];
  for (const d of DENOMS) {
    const n = Math.floor(rem / d);
    if (n > 0) {
      parts.push(n > 1 ? `${n}×¥${d.toLocaleString()}` : `¥${d.toLocaleString()}`);
      rem -= n * d;
    }
  }
  return parts.join(' + ');
}

interface ChangeOption {
  handAmount: number;
  changeBack: number;
  coinsBack: number;
  handBreakdown: string;
  changeBreakdown: string;
  headline: string;
}

function computeCoinClearSuggestions(total: number): {
  naivePay: number;
  naiveChange: number;
  naiveCoins: number;
  options: ChangeOption[];
} {
  const safe = Math.max(1, Math.round(total));
  const naivePay = Math.max(1000, Math.ceil(safe / 1000) * 1000);
  const naiveChange = naivePay - safe;
  const naiveCoins = countCoins(naiveChange);

  const candidates = new Set<number>();

  // 1. Hand total + ¥500 -> returns 1 crisp ¥500 coin (e.g., ¥648 -> hand ¥1,148 -> get ¥500 back)
  if (safe % 500 !== 0) {
    candidates.add(safe + 500);
  }
  // 2. Hand total + ¥100 -> returns 1 crisp ¥100 coin (great for totals like ¥432 -> ¥532)
  if (safe % 100 !== 0) {
    candidates.add(safe + 100);
  }
  // 3. Hand next ¥1,000 bill + exact small digits (clears all ¥1/¥5/¥10/¥50 coins)
  if (safe % 100 !== 0) {
    const withOnes = naivePay + (safe % 100);
    if (withOnes !== safe + 500 && withOnes !== safe + 100) {
      candidates.add(withOnes);
    }
  }
  // 4. Hand total + ¥50 when tens digit is under 50
  if (safe % 50 !== 0) {
    candidates.add(safe + 50);
  }

  const options: ChangeOption[] = [];
  for (const handAmount of candidates) {
    const changeBack = handAmount - safe;
    if (changeBack <= 0) continue;
    const coinsBack = countCoins(changeBack);
    if (coinsBack >= naiveCoins && naiveCoins > 1) continue;

    const changeBreakdown = breakdownDenoms(changeBack);
    const headline =
      coinsBack === 1
        ? `Get 1 clean ¥${changeBack} coin back`
        : `Get ¥${changeBack.toLocaleString()} back (${coinsBack} clean coins)`;

    options.push({
      handAmount,
      changeBack,
      coinsBack,
      handBreakdown: breakdownDenoms(handAmount),
      changeBreakdown,
      headline,
    });
  }

  // Prioritize returning 1 clean ¥500 coin first, then 1 clean ¥100 coin, then fewest coins back
  options.sort((a, b) => {
    const score = (opt: ChangeOption) => {
      if (opt.changeBack === 500) return 0;
      if (opt.changeBack === 100) return 1;
      if (opt.coinsBack === 1) return 2;
      return 3 + opt.coinsBack;
    };
    return score(a) - score(b);
  });

  return {
    naivePay,
    naiveChange,
    naiveCoins,
    options: options.slice(0, 2),
  };
}

function generateDrillTarget(): number {
  const pool = [168, 245, 315, 432, 540, 635, 648, 725, 815, 875, 960, 1140, 1265, 1380];
  return pool[Math.floor(Math.random() * pool.length)];
}

function CoinSvg({ coin, size = coin.sizePx }: { coin: CoinMeta; size?: number }) {
  const r = 22;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="24"
        cy="24"
        r={r}
        fill={coin.fillLight}
        stroke={coin.strokeColor}
        strokeWidth="2"
      />
      <circle
        cx="24"
        cy="24"
        r={r - 3.5}
        fill="none"
        stroke={coin.strokeColor}
        strokeWidth="0.8"
        strokeDasharray={coin.value === 500 ? '2 1.5' : undefined}
        opacity="0.65"
      />
      {coin.hasHole ? (
        <>
          <circle
            cx="24"
            cy="24"
            r="5.5"
            fill="var(--bg-surface)"
            stroke={coin.strokeColor}
            strokeWidth="1.5"
          />
          <text
            x="24"
            y="14"
            textAnchor="middle"
            fill={coin.inkColor}
            fontSize="8.5"
            fontWeight="700"
            fontFamily="var(--font-jp)"
          >
            {coin.value === 5 ? '五円' : '50'}
          </text>
          <text
            x="24"
            y="38.5"
            textAnchor="middle"
            fill={coin.inkColor}
            fontSize="7"
            fontWeight="600"
            fontFamily="var(--font-mono)"
          >
            ¥{coin.value}
          </text>
        </>
      ) : (
        <>
          <text
            x="24"
            y="26.5"
            textAnchor="middle"
            fill={coin.inkColor}
            fontSize={coin.value >= 100 ? '11.5' : '13'}
            fontWeight="700"
            fontFamily="var(--font-mono)"
          >
            {coin.value}
          </text>
          <text
            x="24"
            y="36.5"
            textAnchor="middle"
            fill={coin.inkColor}
            fontSize="6.5"
            fontWeight="600"
            fontFamily="var(--font-jp)"
            opacity="0.8"
          >
            {coin.kanji}
          </text>
        </>
      )}
    </svg>
  );
}

export function CoinHelper() {
  const { fxRate } = useTripStore();

  const [subTab, setSubTab] = useState<'guide' | 'drill'>('guide');
  const [totalStr, setTotalStr] = useState('648');

  // 30-second Register Speed Drill state
  const [drillTarget, setDrillTarget] = useState<number>(() => 635);
  const [tappedValues, setTappedValues] = useState<number[]>([]);
  const [drillStartedAt, setDrillStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestSec, setBestSec] = useState<number | null>(null);
  const [justSolved, setJustSolved] = useState<string | null>(null);

  const numericTotal = Math.max(0, Math.min(99999, Number(totalStr.replace(/,/g, '')) || 0));

  const changePlan = useMemo(
    () => (numericTotal > 0 ? computeCoinClearSuggestions(numericTotal) : null),
    [numericTotal]
  );

  const drillCurrentSum = useMemo(
    () => tappedValues.reduce((sum, v) => sum + v, 0),
    [tappedValues]
  );

  useEffect(() => {
    if (subTab !== 'drill' || drillStartedAt === null || justSolved) return;
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - drillStartedAt);
    }, 100);
    return () => window.clearInterval(id);
  }, [drillStartedAt, justSolved, subTab]);

  const handleTapCoinInDrill = (value: number) => {
    if (justSolved) return;
    const now = Date.now();
    const start = drillStartedAt ?? now;
    if (drillStartedAt === null) {
      setDrillStartedAt(now);
    }

    const nextTapped = [...tappedValues, value];
    const nextSum = nextTapped.reduce((s, v) => s + v, 0);
    setTappedValues(nextTapped);

    if (nextSum === drillTarget) {
      const sec = Math.max(0.1, (now - start) / 1000);
      setElapsedMs(now - start);
      setStreak((s) => s + 1);
      setBestSec((prev) => (prev === null || sec < prev ? sec : prev));
      setJustSolved(`Exact ¥${drillTarget.toLocaleString()} in ${sec.toFixed(1)}s`);

      window.setTimeout(() => {
        setDrillTarget(generateDrillTarget());
        setTappedValues([]);
        setDrillStartedAt(null);
        setElapsedMs(0);
        setJustSolved(null);
      }, 1100);
    }
  };

  const handleResetDrillRound = () => {
    setTappedValues([]);
    setDrillStartedAt(null);
    setElapsedMs(0);
    setJustSolved(null);
  };

  const handleNextDrillTarget = () => {
    setDrillTarget(generateDrillTarget());
    setTappedValues([]);
    setDrillStartedAt(null);
    setElapsedMs(0);
    setJustSolved(null);
  };

  return (
    <div className="space-y-5">
      {/* Sub-mode switcher: Coin Guide & Smart Change vs Speed Drill */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="grid grid-cols-2 sm:inline-flex rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1 w-full sm:w-auto max-w-full"
          role="group"
          aria-label="Japanese coin helper mode"
        >
          <button
            type="button"
            onClick={() => setSubTab('guide')}
            aria-pressed={subTab === 'guide'}
            className="min-h-[44px] px-2.5 sm:px-3.5 rounded-[8px] text-xs font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 min-w-0"
            style={
              subTab === 'guide'
                ? {
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }
                : { color: 'var(--text-muted)' }
            }
          >
            <Coins className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
            <span className="truncate">Coin Guide & Clear</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('drill')}
            aria-pressed={subTab === 'drill'}
            className="min-h-[44px] px-2.5 sm:px-3.5 rounded-[8px] text-xs font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 min-w-0"
            style={
              subTab === 'drill'
                ? {
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }
                : { color: 'var(--text-muted)' }
            }
          >
            <Timer className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} />
            <span className="truncate">Practice Fast</span>
          </button>
        </div>

        <span className="text-xs text-[var(--text-muted)]">
          Works 100% offline in convenience store lines
        </span>
      </div>

      {subTab === 'guide' ? (
        <div className="space-y-5">
          {/* 6 Visual Japanese Coins Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {JAPAN_COINS.map((coin) => {
              const phpVal = coin.value * fxRate;
              const phpDisplay =
                phpVal < 1 ? `₱${phpVal.toFixed(2)}` : `₱${Math.round(phpVal)}`;
              return (
                <div
                  key={coin.value}
                  className="surface-subtle p-3.5 flex flex-col items-center text-center gap-2 min-w-0"
                >
                  <CoinSvg coin={coin} />
                  <div className="space-y-0.5 min-w-0 w-full">
                    <div className="flex items-baseline justify-center gap-1.5 tabular-nums">
                      <span className="text-sm font-mono-data font-semibold text-[var(--text-primary)]">
                        ¥{coin.value}
                      </span>
                      <span className="text-xs font-mono-data text-[var(--text-muted)]">
                        {phpDisplay}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                      {coin.material}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                      {coin.cue}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* "Clear My Coins" Smart Change Calculator */}
          <div className="surface-subtle p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Clear My Coins — Smart Change Helper
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Enter your register total to hand over loose coins and get clean ¥500 or ¥100 coins back.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative sm:w-44 shrink-0">
                <label htmlFor="coin-clear-total" className="sr-only">
                  Cashier total in Japanese Yen
                </label>
                <span
                  aria-hidden="true"
                  className="font-mono-data text-sm text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 select-none"
                >
                  ¥
                </span>
                <input
                  id="coin-clear-total"
                  type="text"
                  inputMode="numeric"
                  value={totalStr}
                  onChange={(e) => setTotalStr(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="648"
                  className="input-field !bg-[var(--bg-surface)] !pl-7 font-mono-data tabular-nums font-semibold"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[var(--text-muted)] mr-1">Try:</span>
                {QUICK_TOTALS.map((amt) => {
                  const active = numericTotal === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTotalStr(String(amt))}
                      aria-pressed={active}
                      className="min-h-[44px] px-3 rounded-[10px] border text-xs font-mono-data font-medium tabular-nums transition-colors cursor-pointer"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--bg-active)',
                              borderColor: 'var(--border-strong)',
                              color: 'var(--text-primary)',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-default)',
                              color: 'var(--text-secondary)',
                            }
                      }
                    >
                      ¥{amt.toLocaleString()}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Smart Change Results */}
            {changePlan && (
              <div className="space-y-2.5">
                {changePlan.options.length > 0 ? (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {changePlan.options.map((opt, idx) => (
                        <div
                          key={opt.handAmount}
                          className="rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-1.5"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs font-medium text-[var(--text-muted)]">
                              {idx === 0 ? 'Best coin-clearer' : 'Alternate option'}
                            </span>
                            <span className="text-xs font-mono-data text-[var(--text-secondary)] tabular-nums">
                              Change: ¥{opt.changeBack.toLocaleString()}
                            </span>
                          </div>
                          <p className="text-base font-semibold text-[var(--text-primary)] tabular-nums">
                            Hand{' '}
                            <span className="font-mono-data">
                              ¥{opt.handAmount.toLocaleString()}
                            </span>
                          </p>
                          <p className="text-xs font-mono-data text-[var(--text-secondary)] tabular-nums">
                            {opt.handBreakdown}
                          </p>
                          <p className="text-xs font-medium text-[var(--text-primary)] pt-0.5">
                            → {opt.headline}
                          </p>
                        </div>
                      ))}
                    </div>

                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      Compared to handing{' '}
                      <span className="font-mono-data text-[var(--text-secondary)]">
                        ¥{changePlan.naivePay.toLocaleString()}
                      </span>{' '}
                      (gives back{' '}
                      <span className="font-mono-data text-[var(--text-secondary)]">
                        ¥{changePlan.naiveChange.toLocaleString()}
                      </span>{' '}
                      = {changePlan.naiveCoins} loose coins).
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">
                    ¥{numericTotal.toLocaleString()} is already a clean round amount — pay exact or hand the next ¥500 / ¥1,000 bill.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* 30-Second Register Speed Drill */
        <div className="surface-subtle p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Cashier asks for</p>
              <div className="flex items-baseline gap-2.5 mt-0.5 tabular-nums">
                <span className="text-3xl font-mono-data font-semibold text-[var(--text-primary)]">
                  ¥{drillTarget.toLocaleString()}
                </span>
                <span className="text-xs font-mono-data text-[var(--text-muted)]">
                  ≈ ₱{Math.round(drillTarget * fxRate).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
              <div>
                <span className="text-[var(--text-muted)] block">Time</span>
                <span className="font-mono-data font-semibold text-[var(--text-primary)]">
                  {(elapsedMs / 1000).toFixed(1)}s
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)] block">Streak</span>
                <span className="font-mono-data font-semibold text-[var(--text-primary)]">
                  {streak}
                </span>
              </div>
              {bestSec !== null && (
                <div>
                  <span className="text-[var(--text-muted)] block">Best</span>
                  <span className="font-mono-data font-semibold text-[var(--text-primary)]">
                    {bestSec.toFixed(1)}s
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Live Payment Tray Status */}
          <div className="rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              {justSolved ? (
                <p className="text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <Check
                    className="w-4 h-4 shrink-0"
                    strokeWidth={2.3}
                    style={{ color: 'var(--accent-done)' }}
                  />
                  <span>{justSolved}</span>
                </p>
              ) : (
                <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
                  <span className="text-xs text-[var(--text-muted)]">Your tray:</span>
                  <span
                    className="text-base font-mono-data font-semibold"
                    style={{
                      color:
                        drillCurrentSum > drillTarget
                          ? 'var(--accent-urgent)'
                          : 'var(--text-primary)',
                    }}
                  >
                    ¥{drillCurrentSum.toLocaleString()}
                  </span>
                  {drillCurrentSum < drillTarget && (
                    <span className="text-xs font-mono-data text-[var(--text-muted)]">
                      (¥{(drillTarget - drillCurrentSum).toLocaleString()} left)
                    </span>
                  )}
                  {drillCurrentSum > drillTarget && (
                    <span
                      className="text-xs font-medium"
                      style={{ color: 'var(--accent-urgent)' }}
                    >
                      Over by ¥{(drillCurrentSum - drillTarget).toLocaleString()} — tap Undo
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTappedValues((prev) => prev.slice(0, -1))}
                disabled={tappedValues.length === 0 || Boolean(justSolved)}
                className="btn-ghost !text-xs !px-2.5 disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                <span>Undo</span>
              </button>
              <button
                type="button"
                onClick={handleResetDrillRound}
                disabled={tappedValues.length === 0 || Boolean(justSolved)}
                className="btn-ghost !text-xs !px-2.5 disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.9} />
                <span>Clear</span>
              </button>
              <button
                type="button"
                onClick={handleNextDrillTarget}
                className="btn-secondary !text-xs !px-3"
              >
                New price
              </button>
            </div>
          </div>

          {/* Interactive Tap Coins + ¥1,000 Bill */}
          <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
            <button
              type="button"
              onClick={() => handleTapCoinInDrill(1000)}
              className="min-h-[68px] p-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-active)] hover:border-[var(--border-strong)] transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer"
              aria-label="Add 1,000 Yen bill"
            >
              <span className="text-xs font-mono-data font-semibold px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                BILL
              </span>
              <span className="text-xs font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                ¥1,000
              </span>
            </button>

            {[...JAPAN_COINS].reverse().map((coin) => (
              <button
                key={coin.value}
                type="button"
                onClick={() => handleTapCoinInDrill(coin.value)}
                className="min-h-[68px] p-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-active)] hover:border-[var(--border-strong)] transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer"
                aria-label={`Add ${coin.value} Yen coin`}
              >
                <CoinSvg coin={coin} size={34} />
                <span className="text-xs font-mono-data font-semibold text-[var(--text-primary)] tabular-nums">
                  ¥{coin.value}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
