import { ITINERARY_DAYS, PROGRAM_INFO } from '../data/tripData';
import type { LiveWeatherData } from './liveData';
import type { ChecklistStateItem } from './store';

export type AmbientActionKind =
  | 'get_me_home'
  | 'transit'
  | 'itinerary'
  | 'packing'
  | 'checklist'
  | 'lens_train';

export interface AmbientContextResult {
  badge: string;
  headline: string;
  detail: string;
  actionLabel?: string;
  actionKind?: AmbientActionKind;
}

export interface AmbientContextInput {
  now: Date;
  liveWeather: LiveWeatherData | null;
  simulatedOsakaDay: string | null;
  checklist: ChecklistStateItem[];
  hasFlights: boolean;
}

function getJstParts(date: Date): {
  dateIso: string;
  hour: number;
  minute: number;
} {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
    const hourNum = Number(get('hour')) % 24;
    return {
      dateIso: `${get('year')}-${get('month')}-${get('day')}`,
      hour: Number.isFinite(hourNum) ? hourNum : 12,
      minute: Number(get('minute')) || 0,
    };
  } catch {
    return { dateIso: '2027-01-17', hour: 12, minute: 0 };
  }
}

function isRainLikely(weather: LiveWeatherData | null): boolean {
  if (!weather) return false;
  const code = weather.weatherCode;
  const wetCode =
    (code >= 51 && code <= 67) ||
    (code >= 71 && code <= 86) ||
    code >= 95;
  const todayPrecip = weather.daily[0]?.precipChance ?? 0;
  return wetCode || todayPrecip >= 40;
}

export function getAmbientContext(input: AmbientContextInput): AmbientContextResult {
  const { now, liveWeather, simulatedOsakaDay, checklist, hasFlights } = input;
  const jst = getJstParts(now);
  const minutesOfDay = jst.hour * 60 + jst.minute;
  const rainLikely = isRainLikely(liveWeather);

  const startMs = new Date(PROGRAM_INFO.departureIsoJst).getTime();
  const endMs = new Date(PROGRAM_INFO.endIsoJst).getTime();
  const nowMs = now.getTime();

  const liveTripDay =
    nowMs >= startMs && nowMs <= endMs
      ? ITINERARY_DAYS.find((d) => d.dateIso === jst.dateIso) ?? ITINERARY_DAYS[0]
      : null;

  const activeOsakaDay = simulatedOsakaDay
    ? ITINERARY_DAYS.find((d) => d.dateIso === simulatedOsakaDay) ?? ITINERARY_DAYS[4]
    : liveTripDay;

  // 1. On-the-ground Osaka Time-of-Day Intelligence (real Jan 17–29 OR Preview Osaka Day)
  if (activeOsakaDay) {
    const timeLabel = `${String(jst.hour).padStart(2, '0')}:${String(jst.minute).padStart(2, '0')} JST`;

    // 21:30 – 00:30 JST: Last Train Watch
    if (minutesOfDay >= 21 * 60 + 30 || minutesOfDay <= 30) {
      return {
        badge: `Right now · ${timeLabel}`,
        headline: 'Last Train Watch active — Noe Station is Keihan Local only',
        detail:
          'Express trains skip Noe Station. Check your exact last-train cutoff or switch straight to Taxi Rescue.',
        actionLabel: 'Get Me Home',
        actionKind: 'get_me_home',
      };
    }

    // 06:45 – 08:15 JST on campus days
    if (
      activeOsakaDay.campusDay &&
      minutesOfDay >= 6 * 60 + 45 &&
      minutesOfDay <= 8 * 60 + 15
    ) {
      const targetLeave = activeOsakaDay.leaveDormTime ?? '08:10';
      return {
        badge: `Morning commute · ${timeLabel}`,
        headline: `Leave dorm by ${targetLeave} for Setsunan classes`,
        detail: rainLikely
          ? `Rain or chilly wind in Osaka (${liveWeather?.tempC ?? 6}°C) — bring your folding umbrella and warm coat for Neyagawashi Bus Stop #3.`
          : `${liveWeather ? `${liveWeather.tempC}°C ${liveWeather.condition.toLowerCase()} in Osaka — ` : ''}Keihan Local northbound from Noe to Neyagawashi, then West Exit Bus Stop #3.`,
        actionLabel: 'Station Sign Guide',
        actionKind: 'lens_train',
      };
    }

    // 12:25 – 14:30 JST: Post-class transition + weather-aware indoor Plan B
    if (minutesOfDay >= 12 * 60 + 25 && minutesOfDay <= 14 * 60 + 30) {
      return {
        badge: `Afternoon window · ${timeLabel}`,
        headline: activeOsakaDay.campusDay
          ? 'Classes wrapping up — head out straight from Setsunan'
          : `Afternoon plan — ${activeOsakaDay.freeTimePlan.area}`,
        detail: rainLikely
          ? 'Rain is likely today — indoor Plan B: Tenjinbashisuji covered shopping arcade, Den Den Town, or Yodobashi Camera Umeda.'
          : `${activeOsakaDay.freeTimePlan.area}: ${activeOsakaDay.freeTimePlan.headline}.`,
        actionLabel: 'Trains & Maps',
        actionKind: 'transit',
      };
    }

    // 15:00 – 16:00 JST on Osaka city days: Kuromon 4 PM close reminder
    if (
      activeOsakaDay.dayType !== 'field-trip' &&
      minutesOfDay >= 15 * 60 &&
      minutesOfDay <= 16 * 60
    ) {
      return {
        badge: `Closing alert · ${timeLabel}`,
        headline: 'Kuromon Market wraps up around 16:00',
        detail:
          'Most seafood and street-food stalls close early. Head there now if nearby, or stroll Shinsaibashi and Dotonbori.',
        actionLabel: 'View Schedule',
        actionKind: 'itinerary',
      };
    }

    // 19:15 – 20:45 JST: Hankyu Oasis bento markdown window
    if (minutesOfDay >= 19 * 60 + 15 && minutesOfDay <= 20 * 60 + 45) {
      return {
        badge: `Dinner saver · ${timeLabel}`,
        headline: 'Hankyu Oasis bento markdowns live now (3 min from Noe Dorm)',
        detail:
          'Look for 20%–50% off stickers on fresh dinner bentos, sushi, and fruit right near International House.',
        actionLabel: 'Get Me Home',
        actionKind: 'get_me_home',
      };
    }

    // General Osaka day fallback
    return {
      badge: `Right now · ${timeLabel}`,
      headline: `Day ${activeOsakaDay.dayNumber} · ${activeOsakaDay.title}`,
      detail: liveWeather
        ? `${liveWeather.tempC}°C (${liveWeather.condition}) — ${liveWeather.layeringTip}.`
        : activeOsakaDay.weatherTip ??
          `${activeOsakaDay.freeTimePlan.area}: ${activeOsakaDay.freeTimePlan.headline}.`,
      actionLabel: 'Get Me Home',
      actionKind: 'get_me_home',
    };
  }

  // 2. Final 72 Hours Pre-Flight Window
  const hoursUntilFlight = (startMs - nowMs) / 3_600_000;
  if (hoursUntilFlight > 0 && hoursUntilFlight <= 72) {
    return {
      badge: 'Final 72-hour check',
      headline: 'Complete PH eTravel, Visit Japan Web QR & carry-on power bank check',
      detail:
        'Save offline screenshots of both Visit Japan Web QR codes, verify your power bank is in carry-on (never checked bag), and print your dorm address.',
      actionLabel: 'Check Packing',
      actionKind: 'packing',
    };
  }

  // 3. Early Pre-Departure Prep (> 72h)
  const openTasks = checklist.filter((c) => !c.isDone);
  if (openTasks.length > 0) {
    const urgentCount = openTasks.filter((c) => c.urgency === 'urgent').length;
    return {
      badge: 'Pre-trip status',
      headline: `${openTasks.length} pre-departure ${openTasks.length === 1 ? 'task' : 'tasks'} left${urgentCount > 0 ? ` (${urgentCount} urgent)` : ''}`,
      detail: hasFlights
        ? `Next up: ${openTasks[0].title} (${openTasks[0].dueLabel}).`
        : `Next up: ${openTasks[0].title}. Add your CEB ⇄ KIX flight times once booked.`,
      actionLabel: 'Review Checklist',
      actionKind: 'checklist',
    };
  }

  return {
    badge: 'Pre-trip status',
    headline: 'All 8 pre-departure tasks complete',
    detail:
      'Review your winter packing weights or test Preview Osaka Day to rehearse your KIX → Noe transfer.',
    actionLabel: 'Check Packing',
    actionKind: 'packing',
  };
}
