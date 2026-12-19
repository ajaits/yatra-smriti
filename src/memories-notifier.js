/**
 * "On This Day / This Day That Year" Pilgrimage Memory Reminders.
 * - Matches today's calendar date (or any chosen date) against dated trips & daily itinerary stops
 * - Highlights upcoming pilgrimage anniversaries
 * - Generates yearly recurring .ics calendar reminders (zero PII)
 * - Delivers local Web Notifications via ServiceWorker or Notification API when permitted
 */

const MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const MONTH_NAMES_SHORT = [
  '', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Parse month, day (and optional range endDay + year) from ISO dates or itinerary labels
 * such as "Day 2 (Jan 26, 2020 · 05:00)" or "Aug 19–20, 2019".
 * @param {string} text
 * @param {number|null} fallbackYear
 */
export function parseMonthDayFromText(text, fallbackYear = null) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();

  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    return {
      year: Number.parseInt(iso[1], 10),
      month: Number.parseInt(iso[2], 10),
      day: Number.parseInt(iso[3], 10),
      endDay: Number.parseInt(iso[3], 10),
    };
  }

  const named = trimmed.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:\s*[–-]\s*(\d{1,2}))?(?:,?\s*(\d{4}))?/i,
  );
  if (named) {
    const month = MONTH_MAP[named[1].toLowerCase()];
    const day = Number.parseInt(named[2], 10);
    const endDay = named[3] ? Number.parseInt(named[3], 10) : day;
    const year = named[4] ? Number.parseInt(named[4], 10) : fallbackYear;
    if (month && day >= 1 && day <= 31) {
      return { month, day, endDay: Math.max(day, endDay), year };
    }
  }

  return null;
}

function getDateParts(refDate) {
  const d = refDate instanceof Date ? refDate : new Date(refDate);
  // Support both browser local time and explicit ISO UTC timestamps cleanly
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function formatShortDate(month, day, year = null) {
  const m = MONTH_NAMES_SHORT[month] || '';
  return year ? `${m} ${day}, ${year}` : `${m} ${day}`;
}

function computeDaysUntil(refParts, targetMonth, targetDay) {
  const todayUtc = Date.UTC(refParts.year, refParts.month - 1, refParts.day);
  let targetUtc = Date.UTC(refParts.year, targetMonth - 1, targetDay);
  if (targetUtc < todayUtc) {
    targetUtc = Date.UTC(refParts.year + 1, targetMonth - 1, targetDay);
  }
  return Math.round((targetUtc - todayUtc) / 86400000);
}

/**
 * Find exact "On This Day / This Day That Year" matches and upcoming trip anniversaries.
 * @param {Array} trips
 * @param {Array} places
 * @param {Date} referenceDate
 */
export function findOnThisDayMemories(trips = [], places = [], referenceDate = new Date()) {
  const ref = getDateParts(referenceDate);
  const referenceLabel = formatShortDate(ref.month, ref.day);
  const visitedPlaces = (places || []).filter((p) => p.visited !== false);
  const datedTrips = (trips || []).filter((t) => t.dated !== false && t.startDate);

  const exactMatches = [];
  const upcomingAnniversaries = [];

  for (const trip of datedTrips) {
    const startParsed = parseMonthDayFromText(trip.startDate);
    if (!startParsed) continue;
    const endParsed = parseMonthDayFromText(trip.endDate) || startParsed;
    const tripPlaces = visitedPlaces.filter((p) => p.yatraId === trip.id);
    if (tripPlaces.length === 0) continue;

    const tripYear = startParsed.year;
    const yearsAgo = Math.max(1, ref.year - tripYear);

    // Check place-level exact day matches inside this trip first
    const matchedPlacesForTrip = [];
    for (const p of tripPlaces) {
      const pDate = parseMonthDayFromText(p.dayLabel, tripYear);
      if (pDate && pDate.month === ref.month && ref.day >= pDate.day && ref.day <= pDate.endDay) {
        matchedPlacesForTrip.push(p);
      }
    }

    // Check whether today falls within trip's overall start..end calendar span
    const inTripSpan =
      (ref.month === startParsed.month &&
        ref.month === endParsed.month &&
        ref.day >= startParsed.day &&
        ref.day <= endParsed.day) ||
      (startParsed.month !== endParsed.month &&
        ((ref.month === startParsed.month && ref.day >= startParsed.day) ||
          (ref.month === endParsed.month && ref.day <= endParsed.endDay)));

    const daysUntilStart = computeDaysUntil(ref, startParsed.month, startParsed.day);
    const effectiveDaysUntil = matchedPlacesForTrip.length > 0 || inTripSpan ? 0 : daysUntilStart;

    const spotlightPlace =
      matchedPlacesForTrip.find((p) => p.isLandmark) ||
      matchedPlacesForTrip[0] ||
      tripPlaces.find((p) => p.isLandmark) ||
      tripPlaces[0];

    const shortTripTitle = String(trip.name || '').split('(')[0].trim();
    const shortPlaceName = String(spotlightPlace?.name || shortTripTitle).split('(')[0].trim();

    if (effectiveDaysUntil === 0) {
      const dateStr = formatShortDate(ref.month, ref.day, tripYear);
      const exactEntry = {
        kind: 'exact',
        daysUntil: 0,
        yearsAgo,
        month: ref.month,
        day: ref.day,
        dateLabel: dateStr,
        trip,
        place: spotlightPlace,
        matchedCount: Math.max(1, matchedPlacesForTrip.length),
        headline: `🕰 On This Day · ${yearsAgo} ${yearsAgo === 1 ? 'Year' : 'Years'} Ago (${dateStr})`,
        body:
          matchedPlacesForTrip.length > 0
            ? `You visited ${shortPlaceName} during ${shortTripTitle}. Tap to relive photos, tour guide & temple ambience.`
            : `Your ${shortTripTitle} pilgrimage was underway! Tap to revisit ${shortPlaceName}.`,
      };
      exactMatches.push(exactEntry);
      upcomingAnniversaries.push(exactEntry);
    } else {
      const startLabel = formatShortDate(startParsed.month, startParsed.day, tripYear);
      upcomingAnniversaries.push({
        kind: 'upcoming',
        daysUntil: effectiveDaysUntil,
        yearsAgo,
        month: startParsed.month,
        day: startParsed.day,
        dateLabel: startLabel,
        trip,
        place: spotlightPlace,
        matchedCount: tripPlaces.length,
        headline: `🔔 ${effectiveDaysUntil} ${effectiveDaysUntil === 1 ? 'Day' : 'Days'} Until ${yearsAgo}-Year Yatra Memory (${MONTH_NAMES_SHORT[startParsed.month]} ${startParsed.day})`,
        body: `On ${startLabel}, you began ${shortTripTitle} covering ${shortPlaceName} (${tripPlaces.length} stops).`,
      });
    }
  }

  upcomingAnniversaries.sort((a, b) => a.daysUntil - b.daysUntil);

  return {
    referenceLabel,
    exactMatches,
    upcomingAnniversaries,
    spotlight: exactMatches[0] || upcomingAnniversaries[0] || null,
  };
}

function escapeIcsText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Generate a recurring yearly RFC-5545 .ics calendar file for all dated yatras (zero PII).
 */
export function buildAnniversaryIcsCalendar(trips = [], places = [], appUrl = '') {
  const datedTrips = (trips || []).filter((t) => t.dated !== false && t.startDate);
  const visitedPlaces = (places || []).filter((p) => p.visited !== false);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Yatra Smriti//Pilgrimage Memory Reminders//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Yatra Smriti — Pilgrimage Anniversaries',
  ];

  for (const trip of datedTrips) {
    const start = parseMonthDayFromText(trip.startDate);
    if (!start) continue;
    const mm = String(start.month).padStart(2, '0');
    const dd = String(start.day).padStart(2, '0');
    const dtStart = `${start.year}${mm}${dd}`;
    const stops = visitedPlaces.filter((p) => p.yatraId === trip.id);
    const highlights = stops
      .filter((p) => p.isLandmark)
      .slice(0, 4)
      .map((p) => p.name.split('(')[0].trim())
      .join(', ');
    const leadPlaceId = (stops.find((p) => p.isLandmark) || stops[0])?.id || '';
    const linkLine = appUrl && leadPlaceId ? ` Open memory: ${appUrl}#view=feed&place=${leadPlaceId}` : '';

    lines.push(
      'BEGIN:VEVENT',
      `UID:yatra-smriti-${trip.id}@yatrasmriti.local`,
      `DTSTAMP:${dtStart}T080000Z`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      'RRULE:FREQ=YEARLY',
      `SUMMARY:${escapeIcsText(`🕰 Yatra Memory Anniversary: ${trip.name}`)}`,
      `DESCRIPTION:${escapeIcsText(`This day in ${start.year}: ${trip.region}. Highlights: ${highlights || trip.name}.${linkLine}`)}`,
      `LOCATION:${escapeIcsText(trip.region || 'India & Nepal')}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Relive your ${trip.name} memories in Yatra Smriti`)}`,
      'TRIGGER:-PT0M',
      'END:VALARM',
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function downloadAnniversaryIcs(trips = [], places = []) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const appUrl = `${window.location.origin}${window.location.pathname}`;
  const content = buildAnniversaryIcsCalendar(trips, places, appUrl);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'yatra-smriti-anniversaries.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/**
 * Request Web Notification permission (if needed) and deliver a rich pilgrimage memory notification.
 */
export async function requestAndDeliverMemoryNotification(memory, opts = {}) {
  const { requestPermission = false } = opts;
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { supported: false, permission: 'unsupported', delivered: false };
  }

  let permission = Notification.permission;
  if (permission === 'default' && requestPermission) {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }

  if (permission !== 'granted' || !memory) {
    return { supported: true, permission, delivered: false };
  }

  const title = memory.headline || '🕰 Yatra Smriti — On This Day';
  const body = memory.body || 'Relive a cherished pilgrimage memory today.';
  const options = {
    body,
    icon: './icons/icon-192.svg',
    badge: './icons/icon-192.svg',
    tag: `yatra-smriti-${memory.trip?.id || 'memory'}`,
    data: { placeId: memory.place?.id || '' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return { supported: true, permission, delivered: true };
      }
    }
    // Fallback directly via window.Notification
    new Notification(title, options);
    return { supported: true, permission, delivered: true };
  } catch {
    return { supported: true, permission, delivered: false };
  }
}
