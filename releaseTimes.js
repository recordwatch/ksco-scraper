// Release times have two sources. The run that notices someone is gone stamps
// nowStamp() (when we noticed). The sheriff's released-in-last-24-hours feed has the
// county's own release time, but it is a file regenerated on the county's schedule,
// so a release usually isn't in it yet on the run that notices it. These helpers
// replace a noticed time with the feed's time once the feed lists the booking.

import { parseStamp } from './timestamps.js';
export { parseStamp };

// Every log entry for a booking. A booking number normally has one entry; all of
// them are updated so a duplicate never keeps the old time.
function logEntriesFor(log, bookingNumber) {
  return log.filter(e => e.bookingNumber === bookingNumber);
}

// feed: { bookingNumber: "YYYY-MM-DDTHH:MM:00-08:00" } from fetchRecentReleases().
// Only bookings already marked released are touched; one still in custody gets the
// feed time on the run that notices the release. A feed time is used only if it
// falls between first seen and the noticed time, since a release can't come before
// the booking was seen or after the run that found it gone.
export function upgradeFromFeed(roster, log, feed) {
  const result = { upgraded: [], skipped: [] };
  for (const [bookingNumber, feedTime] of Object.entries(feed ?? {})) {
    const r = roster[bookingNumber];
    if (!r || r.status !== 'released') continue;
    if (r.releasedAt === feedTime) continue;

    const feedT = parseStamp(feedTime), seenT = parseStamp(r.firstSeen), noticedT = parseStamp(r.releasedAt);
    // Already the feed's time, stored in the old format: leave the stored value as is.
    if (feedT != null && feedT === noticedT) continue;
    let reason = null;
    if (feedT == null) reason = 'feed time does not parse';
    else if (seenT == null || noticedT == null) reason = 'stored time does not parse';
    else if (feedT < seenT - 60_000) reason = 'feed time is before first seen';
    else if (feedT > noticedT) reason = 'feed time is after the release was noticed';
    if (reason) { result.skipped.push({ bookingNumber, feedTime, stored: r.releasedAt, reason }); continue; }

    const old = r.releasedAt;
    r.releasedAt = feedTime;
    for (const e of logEntriesFor(log, bookingNumber)) if (e.releasedAt === old) e.releasedAt = feedTime;
    result.upgraded.push({ bookingNumber, from: old, to: feedTime });
  }
  return result;
}

// corrections: [{ bookingNumber, from, to }]. A value is changed only while it still
// equals `from`, so running this every scrape is safe and never touches a value
// that has since been updated some other way.
export function applyCorrections(roster, log, corrections) {
  const result = { applied: 0, alreadyDone: 0, mismatched: [] };
  for (const { bookingNumber, from, to } of corrections) {
    const targets = [roster[bookingNumber], ...logEntriesFor(log, bookingNumber)].filter(Boolean);
    if (targets.length === 0) { result.mismatched.push({ bookingNumber, reason: 'not found' }); continue; }
    if (targets.every(t => t.releasedAt === to)) { result.alreadyDone++; continue; }
    const off = targets.find(t => t.releasedAt !== from && t.releasedAt !== to);
    if (off) { result.mismatched.push({ bookingNumber, reason: `stored value is ${off.releasedAt}` }); continue; }
    for (const t of targets) t.releasedAt = to;
    result.applied++;
  }
  return result;
}
