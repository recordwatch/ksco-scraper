// The county posts a person on the roster before it assigns a booking date, then
// fills the date in later (checked 2026-12-27: of 197 people stored with no date,
// the live list showed one for 193; it was 0 days after we first saw them for
// 144, 1 day for 39, and 2 to 5 days for 10). The scraper used to save the date
// only the first time it saw someone, so those stayed blank forever.
//
// Fill blanks only: a date we already hold is never changed, and the county's
// value is stored exactly as published. Returns how many entries were filled.
export function fillBlankBookingDates(roster, log, inmates) {
  let filled = 0;
  for (const inmate of inmates) {
    const date = (inmate.bookingDate || '').trim();
    if (!date) continue;
    const entry = roster[inmate.bookingNumber];
    if (entry && entry.status === 'in_custody' && !entry.bookingDate) {
      entry.bookingDate = date;
      filled++;
      const logEntry = log.find(e => e.bookingNumber === inmate.bookingNumber && e.status === 'in_custody');
      if (logEntry && !logEntry.bookingDate) logEntry.bookingDate = date;
    }
  }
  // The log copy can lag the roster (9 April bookings had a dated roster entry
  // and a blank log entry on 2026-12-27): copy a held date into a blank log entry.
  for (const e of log) {
    if (e.status !== 'in_custody' || e.bookingDate) continue;
    const held = roster[e.bookingNumber]?.bookingDate;
    if (held) { e.bookingDate = held; filled++; }
  }
  return filled;
}
