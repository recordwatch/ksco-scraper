// Stored timestamps come in two shapes:
//   old (before B8):  "12/24/2026, 04:23:36"       Pacific wall time, no offset
//   new (B8 onward):  "2026-12-24T04:23:36-08:00"  ISO 8601 with the Pacific offset
// Old values are never rewritten, so every reader has to accept both. Booking and
// scheduled-release dates stay date-only ("12/24/2026"), as the county gives them.

const PT = 'America/Los_Angeles';

const wallFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: PT,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23',
  timeZoneName: 'longOffset',
});

function pacificParts(date) {
  const p = Object.fromEntries(wallFormat.formatToParts(date).map(x => [x.type, x.value]));
  const offset = p.timeZoneName === 'GMT' ? '+00:00' : p.timeZoneName.slice(3); // "GMT-08:00" -> "-08:00"
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second, offset };
}

const pad = n => String(n).padStart(2, '0');

// A moment -> "2026-12-24T04:23:36-08:00".
export function toPacificISO(date) {
  const p = pacificParts(date);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}${p.offset}`;
}

export function nowStamp() {
  return toPacificISO(new Date());
}

// A Pacific wall time (the release feed's times) -> ISO with the offset in force at
// that time, or null if the wall time doesn't exist (the skipped hour when clocks
// spring forward). In the repeated hour when clocks fall back the time is
// ambiguous; daylight time (-07:00, the first of the two) is used.
export function pacificWallToISO(y, mo, d, h, mi, s = 0) {
  const wall = Date.UTC(y, mo - 1, d, h, mi, s);
  for (const hoursBehind of [7, 8]) {
    const p = pacificParts(new Date(wall + hoursBehind * 3_600_000));
    if (p.y === y && p.mo === mo && p.d === d && p.h === h && p.mi === mi && p.s === s) {
      return toPacificISO(new Date(wall + hoursBehind * 3_600_000));
    }
  }
  return null;
}

const OLD = /^(\d{2})\/(\d{2})\/(\d{4})(?:, (\d{2}):(\d{2}):(\d{2}))?$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

// Any stored timestamp or date -> its Pacific wall time as sortable ms (wall time
// read as UTC), or null if it doesn't parse. Both shapes land on the same scale,
// so an old firstSeen and a new releasedAt can be subtracted. Hour 24 in old
// values is the old formatter's midnight: 00 of the same date. Durations across a
// daylight-saving change are off by that hour, as they always have been.
export function parseStamp(s) {
  if (typeof s !== 'string') return null;
  s = s.trim();
  let m = OLD.exec(s);
  if (m) {
    const [y, mo, d] = [+m[3], +m[1], +m[2]];
    const [h, mi, se] = m[4] ? [+m[4], +m[5], +m[6]] : [0, 0, 0];
    if (h > 24 || mi > 59 || se > 59) return null;
    const t = Date.UTC(y, mo - 1, d, h % 24, mi, se);
    const day = new Date(t);
    if (day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== d) return null;
    return t;
  }
  if (ISO.test(s)) {
    const instant = new Date(s);
    if (isNaN(instant)) return null;
    // Rolled-over fields ("2026-02-30") parse in some engines; reject them.
    const [y, mo, d] = s.slice(0, 10).split('-').map(Number);
    const check = new Date(Date.UTC(y, mo - 1, d));
    if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
    const p = pacificParts(instant);
    return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  }
  return null;
}
