import { ITINERARY_DAYS, KEY_LOCATIONS, PROGRAM_INFO } from '../data/tripData';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function foldIcsLine(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < line.length) {
    const chunkLen = cursor === 0 ? 74 : 73;
    const chunk = line.slice(cursor, cursor + chunkLen);
    parts.push(cursor === 0 ? chunk : ` ${chunk}`);
    cursor += chunkLen;
  }
  return parts.join('\r\n');
}

function toCompactDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function nextCompactDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

function formatUtcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function parseTimedRange(
  timeStr: string
): { startHHMM: string; endHHMM: string } | null {
  const rangeMatch = timeStr.match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/);
  if (rangeMatch) {
    const sh = rangeMatch[1].padStart(2, '0');
    const sm = rangeMatch[2];
    const eh = rangeMatch[3].padStart(2, '0');
    const em = rangeMatch[4];
    return { startHHMM: `${sh}${sm}`, endHHMM: `${eh}${em}` };
  }

  const plusMatch = timeStr.match(/^(\d{1,2}):(\d{2})\+$/);
  if (plusMatch) {
    const startHour = Number.parseInt(plusMatch[1], 10);
    const startMin = Number.parseInt(plusMatch[2], 10);
    const endTotal = startHour * 60 + startMin + 120;
    const eh = String(Math.floor(endTotal / 60) % 24).padStart(2, '0');
    const em = String(endTotal % 60).padStart(2, '0');
    return {
      startHHMM: `${String(startHour).padStart(2, '0')}${String(startMin).padStart(2, '0')}`,
      endHHMM: `${eh}${em}`,
    };
  }

  return null;
}

export function buildTripCalendarIcs(): string {
  const dtstamp = formatUtcStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Osaka Winter Trip 2027//Setsunan Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(PROGRAM_INFO.programName)}`,
    'X-WR-TIMEZONE:Asia/Tokyo',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Tokyo',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:JST',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const day of ITINERARY_DAYS) {
    const compactDate = toCompactDate(day.dateIso);

    if (day.dayType === 'arrival' || day.dayType === 'departure' || day.dayType === 'free-day') {
      const descParts = [
        day.title,
        day.freeTimePlan.summary,
        day.weatherTip ? `Tip: ${day.weatherTip}` : '',
        day.dayType === 'arrival'
          ? `Dorm: ${KEY_LOCATIONS.dorm.nameEn}, ${KEY_LOCATIONS.dorm.addressEn}`
          : '',
      ].filter(Boolean);

      lines.push(
        'BEGIN:VEVENT',
        `UID:osaka-2027-day-${day.dayNumber}@setsunan-winter-2027`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;VALUE=DATE:${compactDate}`,
        `DTEND;VALUE=DATE:${nextCompactDate(day.dateIso)}`,
        `SUMMARY:${escapeIcsText(`Day ${day.dayNumber}: ${day.title}`)}`,
        `LOCATION:${escapeIcsText(
          day.dayType === 'arrival'
            ? `${KEY_LOCATIONS.dorm.nameEn}, ${KEY_LOCATIONS.dorm.addressEn}`
            : day.dayType === 'departure'
              ? KEY_LOCATIONS.kix.nameEn
              : day.freeTimePlan.area
        )}`,
        `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
        'END:VEVENT'
      );
      continue;
    }

    day.officialSessions.forEach((session, sIdx) => {
      const lowerTitle = session.title.toLowerCase();
      if (
        session.kind === 'logistics' &&
        (lowerTitle.includes('free time') || lowerTitle.includes('late start'))
      ) {
        return;
      }

      const timed = parseTimedRange(session.time);
      const descriptionLines = [
        session.instructor ? `Instructor: ${session.instructor}` : '',
        day.leaveDormTime ? `Suggested leave dorm time: ${day.leaveDormTime}` : '',
        day.weatherTip ? `Note: ${day.weatherTip}` : '',
        `Afternoon idea: ${day.freeTimePlan.headline} (${day.freeTimePlan.area})`,
      ].filter(Boolean);

      const fullLocation = session.location.includes('Setsunan')
        ? `${KEY_LOCATIONS.campus.nameEn}, ${KEY_LOCATIONS.campus.addressEn}`
        : session.location;

      lines.push(
        'BEGIN:VEVENT',
        `UID:osaka-2027-d${day.dayNumber}-s${sIdx + 1}@setsunan-winter-2027`,
        `DTSTAMP:${dtstamp}`
      );

      if (timed) {
        lines.push(
          `DTSTART;TZID=Asia/Tokyo:${compactDate}T${timed.startHHMM}00`,
          `DTEND;TZID=Asia/Tokyo:${compactDate}T${timed.endHHMM}00`
        );
      } else {
        lines.push(
          `DTSTART;VALUE=DATE:${compactDate}`,
          `DTEND;VALUE=DATE:${nextCompactDate(day.dateIso)}`
        );
      }

      lines.push(
        `SUMMARY:${escapeIcsText(session.title)}`,
        `LOCATION:${escapeIcsText(fullLocation)}`,
        `DESCRIPTION:${escapeIcsText(descriptionLines.join('\n'))}`,
        'END:VEVENT'
      );
    });
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

export function downloadTripCalendarIcs(): void {
  const icsContent = buildTripCalendarIcs();
  const blob = new Blob([icsContent], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Osaka-Winter-2027-Schedule.ics';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
