// Daily check of recent releases against the WA DOC incarcerated search.
// A "match" is shown on the site as a possible match, never as a confirmed
// transfer: it means DOC lists exactly one person with the same name and a
// fitting age, at a prison intake unit, within 14 days of the release.
//
// Writes one field per checked entry in data/change_log.json:
//   docCheck: { checkedAt, result, match? }
// (see judge() in scrapers/doc.js for the results). Nothing else is changed.
// A failed lookup writes nothing, so that person is tried again next run.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { searchDOC, splitName, judge } from './scrapers/doc.js';
import { nowStamp, parseStamp } from './timestamps.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_FILE = path.join(process.env.STORAGE_DIR || path.join(__dirname, 'data'), 'change_log.json');

const LOOKBACK_DAYS = 14;    // check people released within this window
const RECHECK_HOURS = 20;    // once a day, with room for a late scheduled run
const DELAY_MS = 1500;       // between DOC requests
const MAX_FAILURES = 10;     // stop early if DOC is down instead of hammering it
const DAY = 24 * 60 * 60 * 1000;

const sleep = ms => new Promise(r => setTimeout(r, ms));

function writeJSON(file, data) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

// Who gets looked up this run. `now` is on parseStamp's scale.
export function dueForCheck(log, now) {
  return log.filter(e => {
    if (e.status !== 'released') return false;
    const released = parseStamp(e.releasedAt);
    if (released == null || now - released > LOOKBACK_DAYS * DAY || released > now) return false;
    const c = e.docCheck;
    if (!c) return true;
    if (c.result === 'match') return false;
    if (['bad_name', 'no_age'].includes(c.result)) return false;  // won't change
    const last = parseStamp(c.checkedAt);
    return last == null || now - last >= RECHECK_HOURS * 60 * 60 * 1000;
  });
}

async function run() {
  const log = JSON.parse(fs.readFileSync(LOG_FILE, 'utf-8'));
  const rowsBefore = log.length;
  const now = parseStamp(nowStamp());
  const due = dueForCheck(log, now);
  console.log(`DOC check: ${due.length} released in the last ${LOOKBACK_DAYS} days are due.`);

  const counts = {};
  let failures = 0;
  for (const entry of due) {
    const name = splitName(entry.name);
    const yearsSinceBooking = (now - (parseStamp(entry.firstSeen) ?? now)) / (365.25 * DAY);
    let verdict;
    if (!name) {
      verdict = judge(entry, []);
    } else {
      try {
        const rows = await searchDOC(name.last, name.first);
        verdict = judge({ name: entry.name, age: entry.age, yearsSinceBooking }, rows);
      } catch (err) {
        failures++;
        console.warn(`  Lookup failed for ${entry.bookingNumber}: ${err.message}`);
        if (failures >= MAX_FAILURES) { console.warn('  Too many failures; stopping this run.'); break; }
        await sleep(DELAY_MS);
        continue;
      }
      await sleep(DELAY_MS);
    }

    entry.docCheck = { checkedAt: nowStamp(), result: verdict.result, ...(verdict.match ? { match: verdict.match } : {}) };
    counts[verdict.result] = (counts[verdict.result] || 0) + 1;
    if (verdict.match) {
      console.log(`  Possible match: ${entry.bookingNumber} ${entry.name} -> DOC ${verdict.match.docNumber}, ${verdict.match.location}`);
    }
  }

  if (log.length !== rowsBefore) throw new Error('row count changed; not writing');
  writeJSON(LOG_FILE, log);
  console.log(`DOC check done: ${JSON.stringify(counts)}, ${failures} failed. Rows ${rowsBefore} -> ${log.length}.`);
  if (failures >= MAX_FAILURES) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch(err => { console.error('Fatal:', err); process.exit(1); });
}
