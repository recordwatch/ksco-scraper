// Stored timestamps look like "MM/DD/YYYY, HH:MM:SS" (Pacific, before B8),
// "2026-12-24T04:23:36-08:00" (ISO with the Pacific offset, B8 onward) or
// "MM/DD/YYYY" (dates). Old values are never rewritten, so both shapes stay.
// Before the scraper switched to hourCycle h23, midnight was written as hour 24
// of the same date ("10/25/2026, 24:35:00" means 00:35 on 10/25). No browser
// parses hour 24, and Safari doesn't reliably parse this format at all, so read
// the fields directly instead of handing the string to new Date().
//
// Every value comes back as a Date whose local fields are the Pacific wall time,
// so old and new values show and subtract the same way for every visitor.
const STORED = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
const ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/

const pacificWall = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', second: 'numeric',
  hourCycle: 'h23',
})

function parseISO(m, str) {
  const instant = new Date(str)
  if (isNaN(instant)) return null
  const [y, mo, d] = [+m[1], +m[2], +m[3]]
  const check = new Date(Date.UTC(y, mo - 1, d))
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null
  const p = Object.fromEntries(pacificWall.formatToParts(instant).map(x => [x.type, +x.value]))
  return new Date(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second)
}

export function parseDate(str) {
  if (!str) return null
  const iso = ISO.exec(str.trim())
  if (iso) return parseISO(iso, str.trim())
  const m = STORED.exec(str.trim())
  if (!m) {
    const d = new Date(str)
    return isNaN(d) ? null : d
  }
  const [month, day, year] = [+m[1], +m[2], +m[3]]
  const hour = m[4] === '24' ? 0 : +(m[4] || 0)
  const min = +(m[5] || 0), sec = +(m[6] || 0)
  const d = new Date(year, month - 1, day, hour, min, sec)
  // new Date() rolls 13/45 over into a later date; treat out-of-range fields as unparseable
  if (d.getMonth() !== month - 1 || d.getDate() !== day || hour > 23 || min > 59 || sec > 59) return null
  return d
}

// For showing a stored timestamp as text, in the old look whichever shape it is
// stored in: "12/24/2026, 04:23:36". Hour 24 becomes 00. A value that doesn't
// parse shows as stored.
const pad = n => String(n).padStart(2, '0')
export function showStamp(str) {
  if (!str) return str
  if (!ISO.test(str.trim())) return str.replace(/, 24:/, ', 00:')
  const d = parseDate(str)
  if (!d) return str
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}, ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

// Page-wide look for dates, matching the dateline at the top ("Tuesday,
// December 29, 2026"): the month is spelled out and times are 12-hour with no
// seconds. A stored date with no time ("12/29/2026") shows without one.
const hasTime = str => ISO.test(str.trim()) || /,\s*\d{1,2}:\d{2}/.test(str)
const pretty = { month: 'short', day: 'numeric', year: 'numeric' }
const clock = { hour: 'numeric', minute: '2-digit' }
export function prettyStamp(str) {
  const d = parseDate(str)
  if (!d) return str || ''
  const day = d.toLocaleDateString('en-US', pretty)
  return hasTime(str) ? `${day}, ${d.toLocaleTimeString('en-US', clock)}` : day
}

// "Tuesday, December 29, 2026, 10:56 AM" for the last-updated line.
export function longStamp(str) {
  const d = parseDate(str)
  if (!d) return str || ''
  const day = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  return hasTime(str) ? `${day}, ${d.toLocaleTimeString('en-US', clock)}` : day
}

// The date part, "12/24/2026", for grouping by day.
export function stampDay(str) {
  return (showStamp(str) || '').split(',')[0].trim()
}

// Sort helper: newest first, unparseable values last.
export function newestFirst(a, b) {
  const ta = parseDate(a)?.getTime() ?? -Infinity
  const tb = parseDate(b)?.getTime() ?? -Infinity
  return tb - ta || 0
}
