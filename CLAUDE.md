# Kitsap Jail Roster — Project Context

## Standing rules (read first, every session)
1. Always paste the full, real diff. Never a summary.
2. Never commit until Alexa replies "commit", with one exception (added 2026-12-30 by the user): look and feel / theme changes to just the page, with no data change. For those, commit and push on your own, paste the full diff and a brief summary in the reply, and open a draft PR. Anything that touches data, scrapers, parsers or stored files still waits for "commit".
3. Any field claiming a county value (release time, reason, status) must be backed by a value that actually parses. Otherwise label it detected or unverified.
4. Test edge cases and list them: blank, unparseable, small populations, reappearance, rebuild/error pages.
5. Flag anything uncertain instead of deciding silently.
6. After any data backfill, wait for the next scrape run and confirm the counts survived.
7. Keep the "Pending verification" section below current and check it first every session.
8. Clallam, Pierce and Grays Harbor stay unlisted. Don't list them anywhere, and don't remove their existing links from the site.

Hard constraints: no deleting or rewriting stored data and no schema changes without approval. Row counts identical before and after. Before/after numbers for anything that changes a published stat. Report first, fix second, one or two steps at a time.

Fix once, check siblings: Clallam and Whatcom came from the same template. Grep them for the readJSON fallback, build-before-commit, firstSeen durations and repeatBookers names before closing those fixes.

## Pending verification
- **Blank booking dates filled later (branch `fix/fill-blank-booking-dates`, added 2026-12-27):** the county lists someone before it assigns a booking date, then fills it in; the scraper saved the date only at first sight, so 197 of 250 people in custody were blank. On 2026-12-27 the live list showed a date for 193 of those 197 (0 days after we first saw them for 144, 1 day for 39, 2 to 5 days for 10), and 9 April log entries were blank while their roster entry was dated. `bookingDates.js` `fillBlankBookingDates()` now fills blanks only, every run, in roster and log; a date we hold is never changed and the county's value is stored as published. A date can be later than first seen, since it is assigned when booking completes. After merge: the first run logs "Filled ~200 blank booking date(s)", blank in-custody roster entries go 197 to about 4 (this morning's undated bookings), the row count stays 4,138 log / 3,784 roster apart from new bookings, and the next run fills only newly dated people. Stats that use `bookingDate` (booking dates by month, day of week) change for these 193 people: check them before and after.
- **A3 backfill + feed every run (merged in PR #11, 2026-12-03): verified 2026-12-03.** Run at 11:23 UTC logged "Corrected 189"; the next run corrected 0; all 189 `to` values are in `change_log.json`; row count unchanged at 3,760; `stay.count` 3,457 → 3,527 (+75 from this, −5 from B6). Remove this item next session.
- **B6 reappearance + exact roster total (merged in PR #12, 2026-12-03): verified 2026-12-03.** First run after merge: "Roster: 228 people (county total 228)", "5 back in custody"; `releaseReversals` on 5 roster and 5 log entries; in custody 228 = county total; row count unchanged at 3,760. Stats: inCustody 222 → 227, released 3,538 → 3,533, stay.mean 21.7 → 21.6, bail on release 44.6% → 44.5%. Reload seen working 2026-12-05 23:23 PT: load 1 parsed 240 against a total of 239, load 2 matched 240/240. No run stopped after 3 loads in 236 runs 12/03–12/07. Remove this item next session.
- **Same-booking return after a long absence (decision pending):** 2026002205 (first seen 05/12, marked released 06/04, detected) was back on the county list on 2026-12-07 under the same booking number, about 6 months later, so the county reuses a booking number when someone returns on the same case. B6 reversed the June release as designed, so that release no longer counts in the stats, and the next release will measure the stay from May, including the months off the list. Treating a return after a long gap as a new stay is the alternative. One case so far.
- **A5 step 2, feed and detail fetch failures (branch `fix/retry-feed-and-detail`, not merged):** measured over 600 runs 12/08–12/21: detail pages 0 failures in 147,702 fetches; release feed failed 3 times (two 502s, one timeout). Reading the feed every run (PR #11) already repairs a missed feed when the county lists the release later (2026005405 got its county time that way). The feed, new-booking detail and final-at-release detail fetches now retry 3 times (2 s, 5 s backoff); the per-run refresh stays single-try so a down detail site can't stretch a run out by hours. After merge: runs stay green and about as long; watch for "Request failed (attempt n/3)" followed by success. Then A5 is closed.
- **B8 ISO timestamps, new writes only (branch `feat/iso-timestamps-new-writes`, not merged):** from the merge on, `firstSeen`, `releasedAt`, `reversedAt`, `lastUpdated` and feed times are written as `2026-12-24T04:23:36-08:00`; stored values are not rewritten, so the files hold both shapes. `timestamps.js` `parseStamp` (scraper, stats, `releaseTimes.js`) and `frontend/src/dates.js` read both as Pacific wall time; the site shows both as `12/24/2026, 04:23:36`. Stats change only through the six 24:xx values above: bookings 2026-05 442 → 445, all-time 4,094 → 4,097, stay.count 3,848 → 3,854, <1 day 1,335 → 1,339, 1–3 days 866 → 868, FTA stay 252 → 255 (avg 13.1 → 13.0, median 1.6 → 1.5); stay mean 21.8 and median 2 unchanged. After merge: the next run writes `lastUpdated` in the new shape and the site still reads "Last updated 12/24/2026, …"; the first new booking and release get the new shape; row count unchanged apart from new bookings; check on an iPhone. Then the DOC cross-reference port (`pierce-jail-roster/scrapers/doc.js`).
- **DOC possible matches (merged in PR #20, 2026-12-27): verified 2026-12-27.** `doc-check.js` runs daily (`.github/workflows/doc-check.yml`, same concurrency group as the scrape) and looks up everyone released in the last 14 days on the WA DOC incarcerated search, by last + first name, once a day until matched. A match needs exactly one DOC person with the same last, first and middle initial and a fitting age, at an intake unit (men's "Washington Corrections Center - RC", women's "…for Women - Receiving"). It writes `docCheck: { checkedAt, result, match? }` on the change_log entry (new field, nothing else changed). The card shows "Possible DOC match … Not confirmed to be the same person." Dry run on 2026-12-25 data: 227 checked in 8m53s, 7 match (all men at RC), 4 not_intake, 216 none, 0 failed, rows 4,106 → 4,106. No published stat changes. 6 of the 7 matches have COOP clearance codes, so COOP may mean a transfer; not confirmed. First run (started by hand 08:12 UTC, run 52079708354): 8m41s, 217 checked, 7 match (the same 7 as the dry run), 3 not_intake, 207 none, 0 failed, rows 4,134 → 4,134, pushed on the first try. The 08:23 scrape pushed without a rejection, rows still 4,134; the live site shows the label (checked on Dickerson, DOC #750348). Still to watch: the first scheduled run (15:17 UTC daily) actually starts. Pierce (`pierce-jail-roster/scrapers/doc.js`) still has the old bugs: it never matches men, last-name-only search hits the 100-row cap, and it matches on name alone.
- **stats inCustody is one below the roster** (227 vs 228 on 2026-12-03; 222 vs 223 before B6): `stats.js` counts from `change_log.json`, `status.json` from `roster.json`. Not investigated.
- **Midnight "24:xx" dates (frontend fixed in PR #5, 2026-11-06; confirmed on iPhone):** the backfill rewrites 56 of the 59 `releasedAt` values. Still stored as hour 24: `releasedAt` on 2026002096, 2026001982, 2026001975 and `firstSeen` on 2026002109–2026002111 (04/29–05/07). All six are our own scrape-time stamps, not county values, so 00:xx of the same date is what they mean. B8 (branch `feat/iso-timestamps-new-writes`) makes `stats.js` read them as 00:xx; they stay stored as is.
- **Detail pages after release: checked 2026-11-12.** The page still loads ("RELEASED as of …"), but booking number, inmate ID, booking date, released date and personal description come back blank. Only the charges survive (clearance, agency, case #).
- **Inmate IDs: checked 2026-11-12.** A live in-custody page shows a digits-only ID, and all stored IDs are digits. One booking (2026004794) has none; its page is blanked now, so that one can't be explained.
- **Release feed:** `ReleasedLast24Hours.aspx` shows the same `ReleasedLast24Hours.xml` the scraper reads. The XML is a file the county regenerates (`XMLFILEDATE`), not a live list; how often it is regenerated isn't known yet.
- **Pages source setting** must be gh-pages branch / GitHub Actions, never "main" (gh-pages as of 2026-11-12).

## What it is
A public jail roster monitor for Kitsap County, WA. Scrapes the sheriff's site every 30 minutes, tracks bookings and releases, and displays them on a public website.

## URLs
- **Live site:** https://kitsap.wajaildata.org (custom domain added 2026-11-28; the old github.io URL redirects here)
- **GitHub repo:** https://github.com/recordwatch/ksco-scraper
- **Source data:** Kitsap County Sheriff's Office public roster

## Architecture
- **Scraper:** `scrape.js` — standalone Node.js script, run by GitHub Actions. **cron-job.org** starts it through `workflow_dispatch` every 30 min (:23 and :53); there is no GitHub `schedule` (removed 2026-11, when GitHub's cron ran only every 5-9 hours)
- **Frontend:** React + Vite, served as static files on GitHub Pages (`gh-pages` branch)
- **Data storage:** JSON files committed to git in `data/` — no server, no database
- **Hosting cost:** $0 (moved off Railway May 2026)

## Key files
- `scrape.js` — scraper (extracted from server.js, also writes stats.json + status.json)
- `server.js` — old Express server (kept for reference, no longer running)
- `scrapers/kitsap.js` — actual scraping logic (Cheerio/axios, HTML not PDF)
- `stats.js` — all stat aggregation functions
- `utils.js` — `nowPST()`, now only for log lines (uses hourCycle h23 to avoid midnight 24:xx bug)
- `timestamps.js` — `nowStamp()` / `pacificWallToISO()` write stored times; `parseStamp()` reads both stored shapes
- `data/change_log.json` — full history of all bookings/releases since Mar 24 2026
- `data/roster.json` — current roster state
- `data/stats.json` — precomputed stats (regenerated each scrape)
- `data/status.json` — {inCustody, lastUpdated}
- `.github/workflows/scrape.yml` — GitHub Actions workflow (scrape + build + deploy)
- `frontend/src/App.jsx` — React app, HashRouter, fetches from ./data/*.json static files
- `frontend/vite.config.js` — base: './' for GitHub Pages compatibility

## Data format
- `change_log.json` is an array of booking entries, newest first
- Each entry has: bookingNumber, name, status (in_custody/released), firstSeen, releasedAt, charges[], age, sex, race, height, weight, etc.
- `firstSeen` / `releasedAt` format: "MM/DD/YYYY, HH:MM:SS" (Pacific, no offset) before B8; "YYYY-MM-DDTHH:MM:SS-08:00" (ISO with the Pacific offset) from B8 on. Old values are not rewritten; read them with `parseStamp`. `bookingDate` and `schedRelease` stay "MM/DD/YYYY".

## Related project
- **Mason County Jail Roster** — separate repo, still on Railway (~$0.87/mo), PDF-based scraper, much more complex. Repo: https://github.com/recordwatch/mason-jail-roster. Live at https://alexasroster.com
