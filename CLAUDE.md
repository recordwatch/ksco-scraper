# Kitsap Jail Roster — Project Context

## Standing rules (read first, every session)
1. Always paste the full, real diff. Never a summary.
2. Never commit until Alexa replies "commit".
3. Any field claiming a county value (release time, reason, status) must be backed by a value that actually parses. Otherwise label it detected or unverified.
4. Test edge cases and list them: blank, unparseable, small populations, reappearance, rebuild/error pages.
5. Flag anything uncertain instead of deciding silently.
6. After any data backfill, wait for the next scrape run and confirm the counts survived.
7. Keep the "Pending verification" section below current and check it first every session.
8. Clallam, Pierce and Grays Harbor stay unlisted. Don't list them anywhere, and don't remove their existing links from the site.

Hard constraints: no deleting or rewriting stored data and no schema changes without approval. Row counts identical before and after. Before/after numbers for anything that changes a published stat. Report first, fix second, one or two steps at a time.

Fix once, check siblings: Clallam and Whatcom came from the same template. Grep them for the readJSON fallback, build-before-commit, firstSeen durations and repeatBookers names before closing those fixes.

## Pending verification
- **A3 backfill + feed every run (merged in PR #11, 2026-12-03):** 189 release times the old parser stored 7 h early are listed in `corrections/release-feed-utc-shift.json` and applied by `scrape.js` while the stored value still matches. They can't be checked at the source (the feed only covers 24 h; detail pages blank the released date), so they were picked from git history: each was first committed 7–24 h after its stated time, which a detection stamp can't be; the 39 other `:00` stamps were committed within 15 min and are left alone. The feed is now read every run and replaces a detected time once the county lists the booking. After merge: wait for the next scrape and confirm "Corrected 189" in the log, then 0 on the run after; `change_log.json` and `roster.json` row counts unchanged; `stay.count` goes up by 75 (56 `24:xx` and 19 release-before-booking stays that `stats.js` used to drop).
- **B6 reappearance + exact roster total (branch `fix/reappearance-and-exact-total`, not merged):** a load could skip one person while rows shifted between pages (2 of 198 runs, 11/28–12/03), and that person stayed "released" for good. Runs now reload until the parsed count equals "Total Candidates" (3 tries, then stop), and anyone marked released who is back on the county list returns to in custody, with the old time kept in a new `releaseReversals` field on the roster and log entry. Five were wrong on 2026-12-03: 2026005197, 2026003934, 2026002260, 2026002258, 2025004994. After merge: the next run should log "5 back in custody" (fewer if any were really released since), in custody should match the county total, and `change_log.json` row count must not change. Expected stat shifts, measured before PR #11's corrections apply: inCustody +5, released −5, stay.count −5.
- **Midnight "24:xx" dates (frontend fixed in PR #5, 2026-11-06; confirmed on iPhone):** the backfill rewrites 56 of the 59 `releasedAt` values. Still stored as hour 24: `releasedAt` on 2026002096, 2026001982, 2026001975 and `firstSeen` on 2026002109–2026002111 (04/29–05/07). All six are our own scrape-time stamps, not county values, so 00:xx of the same date is what they mean. `stats.js` still can't parse them.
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
- `utils.js` — `nowPST()` timestamp helper (uses hourCycle h23 to avoid midnight 24:xx bug)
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
- `firstSeen` format: "MM/DD/YYYY, HH:MM:SS" (PST)

## Related project
- **Mason County Jail Roster** — separate repo, still on Railway (~$0.87/mo), PDF-based scraper, much more complex. Repo: https://github.com/recordwatch/mason-jail-roster. Live at https://alexasroster.com
