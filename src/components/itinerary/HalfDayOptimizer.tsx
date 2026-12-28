import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  CloudRain,
  Compass,
  MessageSquare,
  TrainFront,
} from 'lucide-react';
import type { ItineraryDay } from '../../data/tripData';
import { useTripStore } from '../../lib/store';

type StartPoint = 'setsunan' | 'dorm';
type SpendingPace = 'tight' | 'normal';
type WeatherMode = 'auto' | 'rain';

interface RainySwapItem {
  spot: string;
  detail: string;
  estJpy: number;
}

const RAINY_INDOOR_SWAPS: Record<string, RainySwapItem[]> = {
  kyoto: [
    {
      spot: 'Nishiki Market (Covered Arcade)',
      detail: '400m roofed food street right near Kawaramachi / Gion-Shijo — stay completely dry.',
      estJpy: 1200,
    },
    {
      spot: 'Teramachi & Shinkyogoku Shotengai',
      detail: 'Connected covered shopping streets next to Nishiki for matcha sweets and gifts.',
      estJpy: 900,
    },
  ],
  osaka: [
    {
      spot: 'Tenjinbashisuji Covered Arcade',
      detail: '2.6 km roofed street (1 stop + short walk from Kyobashi) with cheap sushi and croquettes.',
      estJpy: 950,
    },
    {
      spot: 'Umeda Underground & Yodobashi Camera',
      detail: 'Miles of weather-proof subterranean malls directly connected to Osaka Station.',
      estJpy: 1100,
    },
    {
      spot: 'Namba Walk & Den Den Town Arcades',
      detail: 'Underground dining corridor connecting Namba to Nipponbashi electronics shops.',
      estJpy: 1100,
    },
    {
      spot: 'Kuromon Covered Market (before 16:00)',
      detail: 'Fully roofed market stalls — hit this first right after class before 4 PM closing.',
      estJpy: 1300,
    },
  ],
};

function getBacktrackInsight(
  day: ItineraryDay,
  startPoint: StartPoint,
  pace: SpendingPace,
  fxRate: number
): {
  headline: string;
  detail: string;
  estSpendJpy: number;
  estSpendPhp: number;
} {
  const tightCap = 1400;

  if (day.dateIso === '2027-01-23') {
    if (startPoint === 'setsunan') {
      const est = pace === 'tight' ? 1250 : 2800;
      return {
        headline: 'Stay northbound from Neyagawashi — saves ~42 min & ¥560 vs. going back to Noe Dorm',
        detail:
          'Right after 10:50 AM Wadaiko, take the bus to Neyagawashi and ride Keihan straight north to Fushimi Inari & Gion-Shijo. Return southbound directly to Noe at night.',
        estSpendJpy: est,
        estSpendPhp: Math.round(est * fxRate),
      };
    }
    const est = pace === 'tight' ? 1500 : 3200;
    return {
      headline: 'Starting from Noe Dorm adds ~42 min roundtrip backtracking to Kyoto',
      detail:
        'If you drop off bags at Noe first, switch at Kyobashi or Moriguchishi onto a Keihan Express northbound to reach Fushimi Inari in ~50 min.',
      estSpendJpy: est,
      estSpendPhp: Math.round(est * fxRate),
    };
  }

  if (day.campusDay && day.dayType !== 'field-trip') {
    if (startPoint === 'setsunan') {
      const est = pace === 'tight' ? tightCap : 2600;
      return {
        headline: `Launch straight from Setsunan at 12:30 PM — saves ~25 min & ¥360`,
        detail:
          day.dateIso === '2027-01-20'
            ? 'Ride straight through Kyobashi/Yodoyabashi to hit Kuromon Market before 4:00 PM closing, or drop your school bag in a Kyobashi coin locker (¥400).'
            : day.dateIso === '2027-01-27'
              ? 'Rehearse at campus or a quiet café near Kyobashi, then take JR Kobe Line straight to Motomachi without doubling back to Noe.'
              : 'Skip returning to Noe after class — drop your backpack in a Kyobashi coin locker (¥400) or carry a light daypack straight to your afternoon stop.',
        estSpendJpy: est,
        estSpendPhp: Math.round(est * fxRate),
      };
    }
    const est = pace === 'tight' ? tightCap : 2600;
    return {
      headline: 'Quick dorm drop-off before heading out (~35–40 min detour)',
      detail:
        'Useful if you want to swap shoes, grab your passport for Tax-Free shopping, or recharge your power bank before evening plans.',
      estSpendJpy: est,
      estSpendPhp: Math.round(est * fxRate),
    };
  }

  if (day.dayType === 'field-trip') {
    const est = pace === 'tight' ? 1200 : 2500;
    return {
      headline: 'Official all-day Setsunan excursion — keep evening low-key near Noe',
      detail:
        'Check Naoki Ito’s LINE message for return drop-off. After returning, grab 20%–50% discounted bentos at Hankyu Oasis after 19:30 (3 min from Noe Dorm).',
      estSpendJpy: est,
      estSpendPhp: Math.round(est * fxRate),
    };
  }

  const est = pace === 'tight' ? 1400 : 3200;
  return {
    headline: 'Direct departure from Noe Station (Keihan Local)',
    detail:
      'Leave Noe via Keihan Local (1 stop to Kyobashi for JR Loop, or southbound to Yodoyabashi for Midosuji Metro). Carry ¥3,000+ cash for small stalls.',
    estSpendJpy: est,
    estSpendPhp: Math.round(est * fxRate),
  };
}

interface HalfDayOptimizerProps {
  day: ItineraryDay;
}

export function HalfDayOptimizer({ day }: HalfDayOptimizerProps) {
  const { liveWeather, fxRate, openAssistant } = useTripStore();

  const isCampusAfternoonDay =
    day.campusDay && day.dayType !== 'field-trip';

  const [expanded, setExpanded] = useState<boolean>(isCampusAfternoonDay);
  const [startPoint, setStartPoint] = useState<StartPoint>(
    day.campusDay ? 'setsunan' : 'dorm'
  );
  const [pace, setPace] = useState<SpendingPace>('normal');
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('auto');

  useEffect(() => {
    setStartPoint(day.campusDay ? 'setsunan' : 'dorm');
    setExpanded(day.campusDay && day.dayType !== 'field-trip');
  }, [day.campusDay, day.dateIso, day.dayType]);

  const liveRainDetected = useMemo(() => {
    if (!liveWeather) return false;
    const todayPrecip = liveWeather.daily[0]?.precipChance ?? 0;
    const cond = liveWeather.condition.toLowerCase();
    return (
      todayPrecip >= 40 ||
      cond.includes('rain') ||
      cond.includes('drizzle') ||
      cond.includes('shower') ||
      cond.includes('storm')
    );
  }, [liveWeather]);

  const isRainyActive = weatherMode === 'rain' || (weatherMode === 'auto' && liveRainDetected);

  const insight = useMemo(
    () => getBacktrackInsight(day, startPoint, pace, fxRate),
    [day, fxRate, pace, startPoint]
  );

  const rainySwaps = useMemo(() => {
    const isKyotoDay = day.freeTimePlan.area.toLowerCase().includes('kyoto') || day.dateIso === '2027-01-23';
    const list = isKyotoDay ? RAINY_INDOOR_SWAPS.kyoto : RAINY_INDOOR_SWAPS.osaka;
    return pace === 'tight' ? list.filter((s) => s.estJpy <= 1200) : list.slice(0, 3);
  }, [day.dateIso, day.freeTimePlan.area, pace]);

  const handleBuildAndSaveStops = () => {
    const startDesc =
      startPoint === 'setsunan'
        ? 'Setsunan University (Neyagawa Campus) right at 12:30 PM after class — avoid backtracking to Noe Dorm'
        : 'Josho Gakuen International House (Noe Station)';
    const paceDesc =
      pace === 'tight'
        ? 'Tight student budget (under ¥1,500 total for food & local transit)'
        : 'Normal student budget (~¥2,500–¥3,500)';
    const weatherDesc = isRainyActive
      ? 'Rainy Plan B (prioritize covered arcades, underground malls, and indoor spots)'
      : 'Normal winter weather (dry outdoor walking is fine)';

    const prompt = `Build an optimized half-day afternoon route for ${day.weekday}, ${day.shortDate} (${day.dateIso}, "${day.title}" — ${day.freeTimePlan.area}).
Start from: ${startDesc}.
Spending pace: ${paceDesc}.
Weather: ${weatherDesc}.
Order 2–3 realistic stops by closing time with exact train/bus transfers and Yen + PHP prices. Also emit an add_day_note action for each stop on tripDay "${day.dateIso}" so I can tap Apply All to save them directly into my schedule notes.`;

    openAssistant(prompt);
  };

  return (
    <div className="rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.9} />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
              Optimize Afternoon Route
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              {startPoint === 'setsunan' ? 'From Setsunan (12:30 PM)' : 'From Noe Dorm'} ·{' '}
              {pace === 'tight' ? 'Tight (<¥1,500)' : 'Normal pace'}
              {isRainyActive ? ' · Rainy Plan B' : ''}
            </div>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
            expanded ? 'rotate-180' : ''
          }`}
          strokeWidth={1.9}
        />
      </button>

      {expanded && (
        <div className="border-t border-[var(--border-subtle)] p-4 space-y-4">
          {/* 3 Clean Control Groups */}
          <div className="flex flex-wrap gap-3">
            {/* Start From */}
            <div className="space-y-1.5 flex-1 min-w-0 sm:min-w-[210px] basis-full sm:basis-[210px]">
              <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                Start from
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'setsunan' as const, label: 'Setsunan (12:30)', title: 'From Setsunan (12:30 PM)' },
                    { id: 'dorm' as const, label: 'Noe Dorm', title: 'From Noe Dorm' },
                  ] as const
                ).map((opt) => {
                  const active = startPoint === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setStartPoint(opt.id)}
                      className={`min-h-[44px] px-2.5 sm:px-3 rounded-[8px] text-xs font-medium border transition-colors whitespace-nowrap truncate cursor-pointer ${
                        active
                          ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)]'
                      }`}
                      title={opt.title}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Spending Pace */}
            <div className="space-y-1.5 flex-1 min-w-0 sm:min-w-[200px] basis-full sm:basis-[200px]">
              <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                Spending pace
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'tight' as const, label: 'Tight (<¥1.5k)' },
                    { id: 'normal' as const, label: 'Normal' },
                  ] as const
                ).map((opt) => {
                  const active = pace === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPace(opt.id)}
                      className={`min-h-[44px] px-2.5 sm:px-3 rounded-[8px] text-xs font-medium border transition-colors whitespace-nowrap truncate cursor-pointer ${
                        active
                          ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Weather Mode */}
            <div className="space-y-1.5 flex-1 min-w-0 sm:min-w-[200px] basis-full sm:basis-[200px]">
              <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                Weather mode
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'auto' as const, label: 'Auto (Live)' },
                    { id: 'rain' as const, label: 'Rainy Plan B' },
                  ] as const
                ).map((opt) => {
                  const active = weatherMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setWeatherMode(opt.id)}
                      className={`min-h-[44px] px-2.5 sm:px-3 rounded-[8px] text-xs font-medium border transition-colors whitespace-nowrap truncate cursor-pointer ${
                        active
                          ? 'bg-[var(--ink-solid-bg)] text-[var(--ink-solid-fg)] border-transparent font-semibold'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Zero-Backtrack Insight Box */}
          <div className="surface-subtle p-3.5 space-y-1.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2 min-w-0">
                <TrainFront
                  className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5"
                  strokeWidth={1.9}
                />
                <p className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                  {insight.headline}
                </p>
              </div>
              <span className="font-mono-data text-xs font-medium text-[var(--text-secondary)] shrink-0 tabular-nums">
                ~¥{insight.estSpendJpy.toLocaleString()} (₱{insight.estSpendPhp.toLocaleString()})
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed pl-6">
              {insight.detail}
            </p>
          </div>

          {/* Rainy Plan B Covered Swaps */}
          {isRainyActive && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <CloudRain className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.9} />
                <span>
                  Covered Winter Rain Swaps
                  {weatherMode === 'auto' && liveRainDetected ? ' (rain in live forecast)' : ''}
                </span>
              </div>
              <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {rainySwaps.map((item) => (
                  <li
                    key={item.spot}
                    className="py-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-[var(--text-primary)]">
                        {item.spot}
                      </div>
                      <p className="text-[var(--text-secondary)] leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                    <span className="font-mono-data text-[11px] text-[var(--text-muted)] shrink-0 tabular-nums">
                      ~¥{item.estJpy.toLocaleString()} (₱{Math.round(item.estJpy * fxRate).toLocaleString()})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 1-Tap AI Route Builder -> add_day_note Apply All */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-[var(--text-muted)]">
              Generates timed stops you can save to {day.shortDate} in 1 tap.
            </span>
            <button
              type="button"
              onClick={handleBuildAndSaveStops}
              className="btn-primary"
            >
              <MessageSquare className="w-4 h-4" strokeWidth={1.9} />
              <span>Build & Save Afternoon Stops (AI)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
