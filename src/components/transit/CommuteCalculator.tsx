import { useMemo, useState } from 'react';
import {
  Bus,
  Clock,
  Footprints,
  GraduationCap,
  TrainFront,
  Wallet,
} from 'lucide-react';
import { useTripStore } from '../../lib/store';

type PresetId = '09:20' | '11:00' | '08:50' | 'custom';

function parseHHMM(value: string): number {
  const [hStr, mStr] = value.split(':');
  const h = Number.parseInt(hStr ?? '9', 10);
  const m = Number.parseInt(mStr ?? '20', 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 9 * 60 + 20;
  return ((h % 24) + 24) % 24 * 60 + (((m % 60) + 60) % 60);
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
    // Standard campus commute breakdown:
    // Walk dorm -> Noe Station: 5m
    // Platform wait: 4m
    // Keihan Local Noe -> Neyagawashi: 20m
    // Walk to West Exit Bus Stop #3 + bus queue: 8m (rush) / 5m (off-peak)
    // Keihan Bus Stop #3 -> Setsunan University: 15m
    // Walk to classroom & settle buffer: 18m (rush) / 11m (off-peak)
    // Total = 70m (09:20 -> 08:10!) in comfortable rush buffer, or 60m (11:00 -> 10:00!)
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
      arriveNeyagawashi: formatHHMM(arriveNeyagawashi),
      boardBus: formatHHMM(boardBus),
      arriveCampus: formatHHMM(arriveCampus),
      classroomBuffer,
      totalLeadMin,
    };
  }, [extraRushBuffer, targetTimeStr]);

  const dailyLowPhp = Math.round(1020 * fxRate);
  const dailyHighPhp = Math.round(1100 * fxRate);
  const nineDayPhp = Math.round(9540 * fxRate);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Interactive Target Arrival Calculator */}
      <div className="xl:col-span-8 surface-card p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-[var(--text-primary)]">
              Campus Departure Calculator
            </h3>
            <p className="text-sm text-[var(--text-secondary)]">
              Select your target arrival bell at Setsunan University to calculate exact dorm and train departure times.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-[10px] bg-[var(--bg-subtle)] border border-[var(--border-default)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={extraRushBuffer}
              onChange={(e) => setExtraRushBuffer(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent-emerald)]"
            />
            Morning rush buffer (+10m)
          </label>
        </div>

        {/* Preset Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { id: '09:20' as const, label: '09:20 Class', sub: 'Mon–Thu & Sat' },
            { id: '11:00' as const, label: '11:00 Class', sub: 'Fri Jan 22' },
            { id: '08:50' as const, label: '08:50 Early', sub: 'Orientation / Final' },
            { id: 'custom' as const, label: 'Custom Time', sub: 'Pick exact time' },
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
                    ? 'bg-[var(--accent-emerald-soft)] border-[var(--accent-emerald)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-subtle)] border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="font-mono-data text-sm font-bold text-[var(--text-primary)] tabular-nums">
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
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              Target arrival at Setsunan Campus:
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

        {/* Computed Railway Departure Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-[10px] p-3.5 bg-[var(--accent-vermilion-soft)] border border-[var(--accent-vermilion-border)]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-vermilion)]">
              <Footprints className="w-3.5 h-3.5" strokeWidth={2.2} />
              Leave Dorm
            </div>
            <div className="font-mono-data text-2xl font-bold text-[var(--text-primary)] mt-1 tabular-nums">
              {schedule.leaveDorm}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              400m walk to Noe
            </div>
          </div>

          <div className="rounded-[10px] p-3.5 bg-[var(--accent-emerald-soft)] border border-[var(--accent-emerald-border)]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-emerald)]">
              <TrainFront className="w-3.5 h-3.5" strokeWidth={2.2} />
              Board Keihan
            </div>
            <div className="font-mono-data text-2xl font-bold text-[var(--text-primary)] mt-1 tabular-nums">
              {schedule.boardKeihan}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Noe KH05 Local North
            </div>
          </div>

          <div className="rounded-[10px] p-3.5 bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-amber)]">
              <Bus className="w-3.5 h-3.5" strokeWidth={2.2} />
              Bus Stop #3
            </div>
            <div className="font-mono-data text-2xl font-bold text-[var(--text-primary)] mt-1 tabular-nums">
              {schedule.boardBus}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Neyagawashi West Exit
            </div>
          </div>

          <div className="rounded-[10px] p-3.5 bg-[var(--bg-subtle)] border border-[var(--border-default)]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <GraduationCap className="w-3.5 h-3.5" strokeWidth={2.2} />
              Campus Gate
            </div>
            <div className="font-mono-data text-2xl font-bold text-[var(--text-primary)] mt-1 tabular-nums">
              {schedule.arriveCampus}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
              {schedule.classroomBuffer}m before {targetTimeStr}
            </div>
          </div>
        </div>
      </div>

      {/* Bus Stop #3 & Daily Cost Card */}
      <div className="xl:col-span-4 surface-card p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Neyagawashi Stop #3
            </h3>
            <span className="font-jp text-xs font-bold px-2 py-0.5 rounded-[6px] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border border-[var(--accent-amber-border)]">
              西口 3番のりば
            </span>
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            Exit <span className="font-semibold text-[var(--text-primary)]">West Exit (西口)</span> at Neyagawashi Station, head to Bus Stop #3, and board any route below to{' '}
            <span className="font-jp font-semibold text-[var(--text-primary)]">
              摂南大学
            </span>{' '}
            (Setsunan University):
          </p>

          <div className="flex flex-wrap gap-1.5">
            {['Route 3', 'Route 5', 'Route 10', 'Route 11', 'Route 12', 'Direct Uni Bus'].map(
              (bus) => (
                <span
                  key={bus}
                  className="font-mono-data text-xs font-bold px-2.5 py-1 rounded-[8px] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)] border border-[var(--accent-emerald-border)]"
                >
                  {bus}
                </span>
              )
            )}
          </div>
        </div>

        {/* Cost Tracker */}
        <div className="surface-subtle p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-[var(--accent-vermilion)]" />
              Daily Roundtrip Cost
            </span>
            <span className="font-mono-data text-sm font-bold text-[var(--text-primary)] tabular-nums">
              ¥1,020–¥1,100
            </span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] space-y-1 font-mono-data tabular-nums">
            <div className="flex justify-between">
              <span>Keihan Rail (KH05 ⇄ KH17)</span>
              <span>¥560 RT</span>
            </div>
            <div className="flex justify-between">
              <span>Keihan Bus (Stop #3 ⇄ Uni)</span>
              <span>¥460–¥540 RT</span>
            </div>
            <div className="flex justify-between pt-1 border-t border-[var(--border-subtle)] text-[var(--text-secondary)] font-semibold">
              <span>Daily approx (PHP)</span>
              <span>
                ₱{dailyLowPhp.toLocaleString()}–₱{dailyHighPhp.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>9 campus days est.</span>
              <span>~¥9,540 (≈₱{nineDayPhp.toLocaleString()})</span>
            </div>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1 pt-1">
            <Clock className="w-3 h-3 shrink-0" />
            Not included in ¥85,000 fee — load ¥10,000 on ICOCA.
          </p>
        </div>
      </div>
    </div>
  );
}
