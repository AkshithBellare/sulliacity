/**
 * "Add to calendar" helpers, shared by the page (Google Calendar links) and
 * vite.config.js (static .ics files). Keep this file free of browser globals.
 */

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const compact = (iso) => iso.replaceAll('-', '');

function nextDay(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function utcStamp(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function eventTiming(e) {
  const lastDay = e.end_date && e.end_date > e.date ? e.end_date : e.date;
  const hasTime = TIME_RE.test(e.start_time || '');
  if (hasTime && lastDay === e.date) {
    return { allDay: false, start: utcStamp(new Date(`${e.date}T${e.start_time}:00+05:30`)) };
  }
  return {
    allDay: true,
    start: compact(e.date),
    end: compact(nextDay(lastDay)),
    startTime: hasTime ? e.start_time : '',
  };
}

function eventNotes(e, { pageUrl, startsLabel }) {
  const { startTime } = eventTiming(e);
  return [startTime ? `${startsLabel}: ${startTime} IST` : '', e.url, pageUrl].filter(Boolean).join('\n');
}

export function eventPageUrl(id, siteUrl, lang = 'en', localLang = 'hi') {
  const prefix = lang === localLang ? `/${localLang}` : '/';
  return `${siteUrl}${prefix}?event=${encodeURIComponent(id)}#events`;
}

export function icsPath(id, lang = 'en', localLang = 'hi') {
  const prefix = lang === localLang ? `${localLang}/` : '';
  return `/calendar/${prefix}${encodeURIComponent(id)}.ics`;
}

export function googleCalendarUrl(e, { pageUrl, startsLabel = 'Starts' }) {
  const timing = eventTiming(e);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${timing.start}/${timing.end || timing.start}`,
    details: eventNotes(e, { pageUrl, startsLabel }),
    location: e.venue || '',
    ctz: 'Asia/Kolkata',
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

function escapeText(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

function foldLine(line) {
  const encoder = new TextEncoder();
  let out = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      out += '\r\n ';
      bytes = 1;
    }
    out += char;
    bytes += size;
  }
  return out;
}

export function buildIcs(
  e,
  { pageUrl, startsLabel = 'Starts', updatedAt, siteName = 'City Portal', domain = 'cityportal.example' }
) {
  const timing = eventTiming(e);
  const updated = new Date(updatedAt || '');
  const stamp = utcStamp(Number.isNaN(updated.getTime()) ? new Date() : updated);
  const safeDomain = String(domain || 'cityportal.example').replace(/[^a-z0-9.-]/gi, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${escapeText(siteName)}//Events//EN`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.id}@events.${safeDomain}`,
    `DTSTAMP:${stamp}`,
    ...(timing.allDay
      ? [`DTSTART;VALUE=DATE:${timing.start}`, `DTEND;VALUE=DATE:${timing.end}`]
      : [`DTSTART:${timing.start}`]),
    `SUMMARY:${escapeText(e.title)}`,
    e.venue ? `LOCATION:${escapeText(e.venue)}` : '',
    `DESCRIPTION:${escapeText(eventNotes(e, { pageUrl, startsLabel }))}`,
    `URL:${pageUrl}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
