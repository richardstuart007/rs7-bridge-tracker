# PLAN_native-data-and-follow-ups — rs7-bridge-tracker

## Title
Export a data file for the new native app, and finish the smaller user-screen items

## Background
Created 2026-12-13 from what was left in PLAN_user-screens-and-native. Its finished work moved into PLAN_data-dictionary and is committed there.

### Decisions already made (user, 2026-12-13)
- The audience is friends first.
- The native app is the phone version and a separate new project. This web app is not being made phone friendly.
- Each person picks their own My players, saved on their device.
- NZ Bridge will not be asked for permission before a store listing.

### Can the native app use static data?
Yes, if the data is a **downloaded file** and not only one built into the app.

| Data | Rows | JSON, compressed |
|---|---|---|
| Players | 13,202 | 247 KB |
| Clubs | 128 | 1 KB |
| Sessions | 18,764 | 230 KB |
| Partners | 63,206 | 457 KB |
| Results | 381,598 | 2,276 KB |
| Player stats | 47,730 | 466 KB |
| Partner stats | 140,240 | 1,035 KB |
| **Total** | | **about 4.7 MB** |

- The data only changes when the user runs a load and copies it to prod, so the web app is already showing a snapshot. A published file loses nothing.
- Bridge Quiz bundles `quiz.json`, so new data needs a new release. That suits questions that rarely change, but not results that change every week.

| Option | Data updates | Offline | Server work |
|---|---|---|---|
| N1. Bundled only (as Bridge Quiz) | New app release each time | Yes | None |
| **N2. Bundled, plus download a newer file (recommended)** | App checks a small version file when opened | Yes | One publish step |
| N3. Live API | Immediate | No | New public API, database load per user |

### What carries over to native
| Carries over | Needs rebuilding | Stays on the web |
|---|---|---|
| Data dictionary names and row types | Player, partner, session and ranking screens | Pipeline and owner pages |
| Score formatting, consistency bands, rolling average, ranking minimums | Performance chart (chart.js is web only) | Build Data viewer |
| Queries for rankings, player results and session results (if the phone uses SQLite; Postgres-only syntax needs adapting) | Filters: search and a few choices, not a filter per column | Player merge and correct |
| Release script and update banner from bridgequiz-native | | CSV export |

## Plan
Start after PLAN_data-dictionary is committed: both change the same files.

### Part A — data file for the native app (this project)
- [ ] A1. Agree the data option: N2 (a file in the app, plus downloading a newer one) is recommended.
- [ ] A2. Agree the file. Measured 2026-12-13 on the PC, all tables with indexes:
  - ready-made SQLite file: 47.6 MB on the phone, 12.3 MB to download (36.0 / 9.0 MB without partner stats)
  - compressed JSON: about 4.7 MB to download, then the app builds its own SQLite database, which makes the first open slower
  - query times on the PC from SQLite: player search 2 ms, one player's 624 results 82 ms, session result 1 ms, rankings page 2 ms. The phone will be slower.
- [ ] A3. Agree whether partner stats go in the file. Working out the partnership rankings live took about 1 second on the PC, so including them is recommended.
- [ ] A4. Agree where it is hosted. Cloudflare R2 is already used by Bridge School, but r2.dev addresses are rate-limited.
- [ ] A5. Build the owner export: writes the data file and a small version file, run after Finish.
- [ ] A6. Make one real file from locallocal for the trial on the phone.

### Part B — native app (new project, its own session and plan)
- [ ] B1. The user creates the project, mirroring bridgequiz-native (Expo, release script, update banner). Suggested name: rs7-bridge-tracker-native.
- [ ] B2. Trial on the user's Samsung with the A6 file before any screens: time the first open, a player search and one player's history.
- [ ] B3. First version: My players, player search, player summary with chart, partners, session result, rankings. Read-only, no login.
- [ ] B4. Android APK from GitHub first, as with Bridge Quiz.

### Part C — smaller user-screen items (each to agree before #code)
- [ ] C1. "Results up to <date>" on the user pages.
- [ ] C2. Plainer wording, and one Score column in place of %, VP and XIMP.
- [ ] C3. Side margins on player and session pages, and router navigation in place of `window.location.href` (PlayerPageClient, SessionPageClient).
- [ ] C4. Latest sessions can be filled by one event, because each round is its own session: 7 of the 10 on 2026-12-13. Group by event?
- [ ] C5. Rankings: offer a recent period as well as all data. Needs new stats, so agree it with the pipeline session.
- [ ] C6. Partnership rankings: the minimum is 5 sessions for MP and VP, and the top five pairs have 5 to 8. Raise it?
- [ ] C7. `FilterTracked.tsx` is no longer used. Delete it?

## Changes
