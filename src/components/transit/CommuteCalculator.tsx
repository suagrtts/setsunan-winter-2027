import { useMemo, useState } from 'react';
import { useTripStore } from '../../lib/store';

type PresetId = '09:20' | '11:00' | '08:50' | 'custom';

function parseHHMM(value: string): number {
  const [hStr, mStr] = value.split(':');
  const h = Number.parseInt(hStr ?? '9', 10);
  const m = Number.parseInt(mStr ?? '20', 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 9 * 60 + 20;
  return (((h % 24) + 24) % 24) * 60 + (((m % 60) + 60) % 60);
}

function formatHHMM(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function CommuteCalculator() {
  const { fxRate } = useTripStore();
  const [preset, setPreset] = useState<PresetId>('09:20');
  const [customTime, setCustomTime] = useState('10:30');
  const [extraRushBuffer, setExtraRushBuffer] = useState(true);

  const targetTimeStr = preset === 'custom' ? customTime : preset;

  const schedule = useMemo(() => {
    const targetMin = parseHHMM(targetTimeStr);
    const isPeakWindow = targetMin >= 8 * 60 && targetMin <= 10 * 60;
    const totalLeadMin = extraRushBuffer && isPeakWindow ? 70 : 60;

    const leaveDorm = targetMin - totalLeadMin;
    const boardKeihan = leaveDorm + 5;
    const arriveNeyagawashi = boardKeihan + 24;
    const boardBus = arriveNeyagawashi + (isPeakWindow ? 8 : 5);
    const arriveCampus = boardBus + 15;
    const classroomBuffer = targetMin - arriveCampus;

    return {
      leaveDorm: formatHHMM(leaveDorm),
      boardKeihan: formatHHMM(boardKeihan),
      boardBus: formatHHMM(boardBus),
      arriveCampus: formatHHMM(arriveCampus),
      classroomBuffer,
    };
  }, [extraRushBuffer, targetTimeStr]);

  const dailyLowPhp = Math.round(1020 * fxRate);
  const dailyHighPhp = Math.round(1100 * fxRate);
  const nineDayPhp = Math.round(9540 * fxRate);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Interactive Target Arrival Calculator */}
      <div className="xl:col-span-8 surface-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-[var(--text-primary)]">
              Campus Departure Calculator
            </h3>
            <p className="text-sm text-[var(--text-secondary)]">
              Choose your target arrival bell at Setsunan University to compute dorm and train departure times.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-[10px] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={extraRushBuffer}
              onChange={(e) => setExtraRushBuffer(e.target.checked)}
              className="w-4 h-4 accent-[var(--text-primary)]"
            />
            Morning rush buffer (+10m)
          </label>
        </div>

        {/* Preset Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { id: '09:20' as const, label: '09:20 Class', sub: 'Mon–Thu & Sat' },
            { id: '11:00' as const, label: '11:00 Class', sub: 'Fri Jan 22' },
            { id: '08:50' as const, label: '08:50 Early', sub: 'Orientation / Final' },
            { id: 'custom' as const, label: 'Custom', sub: 'Pick exact time' },
          ].map((item) => {
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPreset(item.id)}
                className={`min-h-[52px] px-3 py-2 rounded-[10px] border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-active)] border-[var(--text-primary)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="font-mono-data text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                  {item.label}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {item.sub}
                </div>
              </button>
            );
          })}
        </div>

        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 surface-subtle p-3">
            <label
              htmlFor="custom-arrival-time"
              className="text-xs font-medium text-[var(--text-secondary)]"
            >
              Target arrival at Setsunan Campus
            </label>
            <input
              id="custom-arrival-time"
              type="time"
              value={customTime}
              onChange={(e) => setCustomTime(e.target.value || '09:20')}
              className="input-field font-mono-data w-auto min-w-[140px]"
            />
          </div>
        )}

        {/* Clean Monochrome Architectural Departure Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-subtle)]">
          <div className="p-4">
            <div className="text-xs font-medium text-[var(--accent-urgent)]">
              Leave Dorm
            </div>
            <div className="font-mono-data text-2xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
              {schedule.leaveDorm}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-0.5">
              400m walk to Noe
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Board Keihan
            </div>
            <div className="font-mono-data text-2xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
              {schedule.boardKeihan}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-0.5">
              Noe KH05 Local
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Bus Stop #3
            </div>
            <div className="font-mono-data text-2xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
              {schedule.boardBus}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-0.5">
              Neyagawashi West
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Campus Gate
            </div>
            <div className="font-mono-data text-2xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
              {schedule.arriveCampus}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
              {schedule.classroomBuffer}m before {targetTimeStr}
            </div>
          </div>
        </div>
      </div>

      {/* Bus Stop #3 & Daily Cost Card */}
      <div className="xl:col-span-4 surface-card p-6 flex flex-col justify-between gap-5">
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Neyagawashi Stop #3
            </h3>
            <span className="font-jp text-xs text-[var(--text-muted)]">
              西口 3番のりば
            </span>
          </div>

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Exit <span className="font-medium text-[var(--text-primary)]">West Exit (西口)</span> at Neyagawashi Station, line up at Bus Stop #3, and alight at{' '}
            <span className="font-jp font-medium text-[var(--text-primary)]">
              摂南大学
            </span>
            .
          </p>

          <div className="flex flex-wrap gap-1.5">
            {['Route 3', 'Route 5', 'Route 10', 'Route 11', 'Route 12', 'Direct Uni Bus'].map(
              (bus) => (
                <span key={bus} className="chip-neutral font-mono-data">
                  {bus}
                </span>
              )
            )}
          </div>
        </div>

        {/* Cost Tracker */}
        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Daily Roundtrip
            </span>
            <span className="font-mono-data text-sm font-semibold text-[var(--text-primary)] tabular-nums">
              ¥1,020–¥1,100
            </span>
          </div>
          <div className="text-xs text-[var(--text-muted)] space-y-1">
            <div className="flex justify-between">
              <span>Keihan Rail (KH05 ⇄ KH17)</span>
              <span className="font-mono-data tabular-nums">¥560</span>
            </div>
            <div className="flex justify-between">
              <span>Keihan Bus (Stop #3 ⇄ Uni)</span>
              <span className="font-mono-data tabular-nums">¥460–¥540</span>
            </div>
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>PHP equivalent / day</span>
              <span className="font-mono-data tabular-nums">
                ₱{dailyLowPhp.toLocaleString()}–₱{dailyHighPhp.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>9 campus days est.</span>
              <span className="font-mono-data tabular-nums">
                ~¥9,540 (≈₱{nineDayPhp.toLocaleString()})
              </span>
            </div>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] pt-1">
            Not included in ¥85,000 fee — load ¥10,000 onto ICOCA.
          </p>
        </div>
      </div>
    </div>
  );
}
