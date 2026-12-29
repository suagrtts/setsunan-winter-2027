import {
  BUDGET_BASELINE_ITEMS,
  EMERGENCY_CONTACTS,
  FREE_DAY_POLL_OPTIONS,
  FREE_TIME_ROUTES,
  ITINERARY_DAYS,
  KEY_LOCATIONS,
  PROGRAM_INFO,
  type AppTab,
} from '../data/tripData';
import type {
  ChecklistStateItem,
  DayNoteItem,
  ExpenseItem,
  GroupCheckInItem,
  GroupSplitItem,
  JournalEntry,
  PackingItem,
  PollVoteItem,
  ProfileState,
} from './store';
import type { LiveWeatherData } from './liveData';
import { getAmbientContext } from './ambientContext';
import { computeGroupSettleUp } from './settleUp';
import { readUserJson } from './userStorage';

export interface TripAiContextSnapshot {
  userId?: string | null;
  activeTab: AppTab;
  activeDayId: string | null;
  simulatedOsakaDay?: string | null;
  profile: ProfileState;
  checklist: ChecklistStateItem[];
  packingItems: PackingItem[];
  expenses: ExpenseItem[];
  fxRate: number;
  includeUsj: boolean;
  dayNotes: DayNoteItem[];
  journalEntries?: JournalEntry[];
  groupSplits?: GroupSplitItem[];
  groupCheckins?: GroupCheckInItem[];
  pollVotes: PollVoteItem[];
  liveWeather: LiveWeatherData | null;
}

export type TripAiContextParams = TripAiContextSnapshot;

function getOsakaNowString(): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tokyo',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return new Date().toISOString();
  }
}

export function buildTripAiContext(snapshot: TripAiContextSnapshot): string {
  const {
    userId = null,
    activeTab,
    activeDayId,
    simulatedOsakaDay,
    profile,
    checklist,
    packingItems,
    expenses,
    fxRate,
    includeUsj,
    dayNotes,
    journalEntries = [],
    groupSplits = [],
    groupCheckins = [],
    pollVotes,
    liveWeather,
  } = snapshot;

  const ambient = getAmbientContext({
    now: new Date(),
    liveWeather,
    simulatedOsakaDay: simulatedOsakaDay ?? null,
    checklist,
    hasFlights: Boolean(profile.arrivalFlight.trim() || profile.departureFlight.trim()),
  });

  const openTasks = checklist.filter((c) => !c.isDone);
  const doneTasks = checklist.filter((c) => c.isDone);

  // Budget figures
  const totalLoggedJpy = expenses.reduce((sum, e) => sum + e.amountJpy, 0);
  const totalLoggedPhp = Math.round(totalLoggedJpy * fxRate);
  const plannedPhp = BUDGET_BASELINE_ITEMS.filter(
    (item) => includeUsj || !item.isOptionalUsj
  ).reduce((sum, item) => {
    if (item.amountPhp != null) return sum + item.amountPhp;
    if (item.amountJpy != null) return sum + Math.round(item.amountJpy * fxRate);
    return sum;
  }, 0);
  const remainingPhp = plannedPhp - totalLoggedPhp;

  // Packing figures
  const packedCount = packingItems.filter((i) => i.isPacked).length;
  const checkInKg = (
    packingItems
      .filter((i) => i.bag === 'check-in')
      .reduce((sum, i) => sum + i.weightG, 0) / 1000
  ).toFixed(2);
  const carryOnKg = (
    packingItems
      .filter((i) => i.bag === 'carry-on')
      .reduce((sum, i) => sum + i.weightG, 0) / 1000
  ).toFixed(2);
  const unpackedEssentials = packingItems
    .filter((i) => i.isEssential && !i.isPacked)
    .slice(0, 8)
    .map((i) => i.title);

  // Poll standings
  const pollSummary = FREE_DAY_POLL_OPTIONS.map((opt) => {
    const count = pollVotes.filter((v) => v.optionKey === opt.optionKey).length;
    return `${opt.title}: ${count}`;
  }).join(' | ');

  // Compact 13-day timetable
  const timetableLines = ITINERARY_DAYS.map((day) => {
    const sessions = day.officialSessions
      .map((s) => `${s.time} ${s.title}${s.instructor ? ` (${s.instructor})` : ''}`)
      .join('; ');
    const leave = day.leaveDormTime ? ` [Leave dorm ${day.leaveDormTime}]` : '';
    return `Day ${day.dayNumber} (${day.dateIso} ${day.weekday}): ${sessions}${leave} | Free time: ${day.freeTimePlan.area} — ${day.freeTimePlan.headline}`;
  }).join('\n');

  // Compact Kansai free-time routes
  const routeLines = FREE_TIME_ROUTES.map(
    (r) => `- ${r.destination} (${r.area}): ${r.routeSummary} (~${r.durationMin}, ¥${r.fareJpy})`
  ).join('\n');

  // Recent expenses (max 10)
  const recentExpenseLines =
    expenses.length > 0
      ? expenses
          .slice(0, 10)
          .map(
            (e) =>
              `- ${e.spentDate} ${e.title} (${e.category}, ${e.paymentMethod}): ¥${e.amountJpy.toLocaleString()} (~₱${Math.round(e.amountJpy * fxRate).toLocaleString()})`
          )
          .join('\n')
      : 'None logged yet.';

  // Day notes (max 10)
  const dayNoteLines =
    dayNotes.length > 0
      ? dayNotes
          .slice(0, 10)
          .map(
            (n) =>
              `- ${n.tripDay}${n.timeSlot ? ` ${n.timeSlot}` : ''}: ${n.title}${n.location ? ` @ ${n.location}` : ''}${n.notes ? ` (${n.notes})` : ''}`
          )
          .join('\n')
      : 'None saved yet.';

  const journalLines =
    journalEntries.length > 0
      ? journalEntries
          .slice(0, 13)
          .map((j) => `- Day ${j.dayNumber} (${j.dateIso}): ${j.text.slice(0, 280)}`)
          .join('\n')
      : 'No nightly recaps recorded yet.';

  // Active non-expired classmate map check-ins
  const nowMs = Date.now();
  const activeCheckins = groupCheckins.filter((c) => {
    const expMs = Date.parse(c.expiresAt);
    return Number.isFinite(expMs) && expMs > nowMs;
  });
  const activeCheckinLines =
    activeCheckins.length > 0
      ? activeCheckins
          .slice(0, 15)
          .map((c) => {
            const minsLeft = Math.max(1, Math.round((Date.parse(c.expiresAt) - nowMs) / 60_000));
            return `- ${c.displayName} @ ${c.nodeId}${c.note ? ` ("${c.note}")` : ''}${c.openToJoin ? ' [open to join]' : ''} (${minsLeft}m left)`;
          })
          .join('\n')
      : 'No active classmate check-ins right now.';

  // Unsettled 12-student shared group splits & settle-up summary
  const settleUp = computeGroupSettleUp(groupSplits, fxRate);
  const groupSplitSummary =
    settleUp.activeSplitCount > 0
      ? [
          `${settleUp.activeSplitCount} active shared bill(s) totaling ¥${settleUp.totalActiveJpy.toLocaleString()} (~₱${settleUp.totalActivePhp.toLocaleString()}).`,
          settleUp.transfers.length > 0
            ? `Simplified transfers (${settleUp.transfers.length}): ${settleUp.transfers
                .slice(0, 8)
                .map(
                  (t) =>
                    `${t.from} -> ${t.to} ¥${t.amountJpy.toLocaleString()} (~₱${t.amountPhp.toLocaleString()})`
                )
                .join('; ')}`
            : 'All active bills balanced (0 transfers needed).',
        ].join(' ')
      : 'No unsettled group splits right now.';

  let visitedSpotsCount = 0;
  try {
    const visited = readUserJson<unknown>(userId, 'visited_spots', {});
    if (Array.isArray(visited)) {
      visitedSpotsCount = visited.length;
    } else if (visited && typeof visited === 'object') {
      visitedSpotsCount = Object.values(visited as Record<string, unknown>).filter(Boolean).length;
    }
  } catch {
    // ignore
  }

  const weatherSummary = liveWeather
    ? `${liveWeather.tempC}°C (feels like ${liveWeather.feelsLikeC}°C), ${liveWeather.condition}, wind ${liveWeather.windKmh} km/h. 5-day: ${liveWeather.daily.map((d) => `${d.weekday} ${d.minC}-${d.maxC}°C ${d.condition}`).join(', ')}.`
    : 'Live weather unavailable; January Osaka typical range is 8-10°C daytime / 1-3°C night (windy on Awaji Island & Uji).';

  const emergencySummary = EMERGENCY_CONTACTS.map(
    (c) => `${c.title}: ${c.phone ?? ''}${c.email ? ` / ${c.email}` : ''}`
  ).join(' | ');

  return [
    `PROGRAM: ${PROGRAM_INFO.programName} (${PROGRAM_INFO.datesLabel}, ${PROGRAM_INFO.durationLabel}). ${PROGRAM_INFO.cohortSummary}.`,
    `NOW (Osaka JST): ${getOsakaNowString()} | Student: ${profile.displayName} (${profile.university}) | Viewing tab: ${activeTab}${activeDayId ? ` (day ${activeDayId})` : ''}`,
    `AMBIENT WINDOW: ${ambient.badge} — ${ambient.headline}. ${ambient.detail}`,
    `WEATHER: ${weatherSummary}`,
    `EXCHANGE RATE: 1 JPY = ${fxRate.toFixed(4)} PHP (always convert JPY figures to PHP using this rate).`,
    ``,
    `LOCATIONS & CONTACTS:`,
    `- Dormitory: ${KEY_LOCATIONS.dorm.nameEn} (${KEY_LOCATIONS.dorm.nameJp}), ${KEY_LOCATIONS.dorm.addressEn} (${KEY_LOCATIONS.dorm.addressJp}), Tel ${KEY_LOCATIONS.dorm.phone}. Near Keihan Noe Station Exit 1 (400m walk past Lawson, 7-Eleven w/ 7-Bank ATM, Hankyu Oasis supermarket w/ 20-50% evening bento discounts after 19:30, Gamou Park).`,
    `- Host Campus: ${KEY_LOCATIONS.campus.nameEn} (${KEY_LOCATIONS.campus.nameJp}), ${KEY_LOCATIONS.campus.addressEn}, Tel ${KEY_LOCATIONS.campus.phone}, Email ${KEY_LOCATIONS.campus.email}. Official messaging: LINE (Naoki Ito).`,
    `- Emergency & Support: ${emergencySummary}`,
    ``,
    `KEY TRANSIT ROUTES:`,
    `- KIX Airport -> Dorm (~75 min, ~¥1,400): Get ICOCA (Android) or Welcome Suica Mobile (iPhone) at KIX -> JR Kansai Airport Rapid (BOARD CARS 1-4 ONLY; Cars 5-8 split at Hineno to Wakayama) to Tennoji (~50 min) -> JR Osaka Loop Line via Tsuruhashi to Kyobashi (~15 min, total JR ~¥1,220) -> Keihan Main Line LOCAL (普通) ONLY (Express skips Noe!) 1 stop to Noe (3 min, ¥180) -> Exit 1 by Lawson, turn right 400m to brown brick/green roof building.`,
    `- Daily Commute Dorm -> Setsunan (~40-45 min, ~¥510-550 one-way / ¥1,020-1,100 roundtrip, NOT included in ¥85k fee): Leave dorm 08:10 for 09:20 class -> Keihan Noe northbound to Neyagawashi (~20 min, ¥280) -> West Exit (西口) Bus Stop #3 -> Keihan Bus Routes 3, 5, 10, 11, 12 or Direct Uni Bus (~15 min, ~¥230-270) -> Setsunan University (摂南大学).`,
    `Kansai Free-Time Routes from Noe:\n${routeLines}`,
    ``,
    `DEADLINES & PAYMENT FACTS:`,
    `- LINE Naoki Ito (ASAP), Visa Fee ₱5,700 to Destination Specialists (ASAP), Flights & mandatory Travel Insurance (ASAP), Japanese Pre-Survey (Jan 8), Flywire Program Fee ¥85,000 (extended to Jan 9, invoice code WINTER2027, screenshot receipt to Ms. Jessa), Flight Itinerary submission (extended to Jan 12), Visit Japan Web + PH eTravel + 15-day Japan eSIM (Jan 13-15), Final Pack ≤20kg check-in / ≤7kg carry-on (Jan 16).`,
    `- Student's Open Tasks (${openTasks.length}): ${openTasks.length ? openTasks.map((t) => `${t.title} [${t.dueLabel}]`).join('; ') : 'ALL 8 COMPLETE!'}`,
    `- Student's Completed Tasks (${doneTasks.length}): ${doneTasks.length ? doneTasks.map((t) => t.title).join('; ') : 'None yet.'}`,
    ``,
    `STUDENT FLIGHTS:`,
    `- Arrival Jan 17: ${profile.arrivalFlight || 'Not entered yet'} at ${profile.arrivalTime || '15:30'} JST (allow ~2h from landing to dorm check-in).`,
    `- Departure Jan 29: ${profile.departureFlight || 'Not entered yet'} at ${profile.departureTime || '16:45'} JST (leave dorm at least 4 hours before takeoff).`,
    ``,
    `BUDGET & SPENDING:`,
    `- Estimated Total (${includeUsj ? 'including USJ' : 'without USJ'}): ~₱${plannedPhp.toLocaleString()} | Logged so far: ¥${totalLoggedJpy.toLocaleString()} (~₱${totalLoggedPhp.toLocaleString()}) | Remaining est.: ~₱${remainingPhp.toLocaleString()}.`,
    `- Recent Logged Expenses:\n${recentExpenseLines}`,
    `- Money tips: Bring ¥15,000-¥20,000 starter cash; withdraw more at 7-Bank ATMs (7-Eleven) using GCash/GoTyme/Maya/Wise; Tax-Free 10% off requires ≥¥5,500 purchase + physical passport; zero tipping in Japan.`,
    ``,
    `PACKING STATUS:`,
    `- Packed ${packedCount}/${packingItems.length} items | Check-in bag est. ${checkInKg} / 20.00 kg | Carry-on est. ${carryOnKg} / 7.00 kg.`,
    `- Unpacked must-haves: ${unpackedEssentials.length ? unpackedEssentials.join(', ') : 'All must-haves packed!'}`,
    `- Strict rules: Power banks MUST be in carry-on only; Japan uses Type-A 100V 2-flat-prong plugs; avoid pseudoephedrine/codeine cold meds.`,
    ``,
    `13-DAY OFFICIAL TIMETABLE & FREE-TIME PLAN:\n${timetableLines}`,
    ``,
    `JAN 24 GROUP POLL: ${pollSummary}`,
    `LIVE CLASSMATE MAP CHECK-INS (${activeCheckins.length} active):\n${activeCheckinLines}`,
    `12-STUDENT GROUP SPLITWISE & GCASH SETTLE-UP: ${groupSplitSummary}`,
    `STUDENT'S CUSTOM DAY NOTES:\n${dayNoteLines}`,
    `NIGHTLY VOICE JOURNAL RECAPS (${journalEntries.length}/13 days, ${visitedSpotsCount} afternoon spots checked off):\n${journalLines}`,
  ].join('\n');
}
