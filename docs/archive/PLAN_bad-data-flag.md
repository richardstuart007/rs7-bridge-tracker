# PLAN_bad-data-flag — rs7-bridge-tracker

## Title
Flag bad data: still shown on sessions and results, left out of the stats until manually fixed

## Plan

Agreed (user, 2026-12-29):
- Exclude bad data rather than trying to repair it. Show it, flagged, and leave it out of the stats.
- The flag is per whole session, not per result.
- XIMP sessions on the 0–20 scale are flagged as bad.
- MP: keep the real percentage. A session is flagged when any percentage is below 20 or above 90.
- Summary (a correct event total) stays separate from bad data.

Rules and counts (local, 2026-12-29):

| Rule | Sessions |
|---|---|
| The 42 VP totals reset to 10 (stay marked as summaries too) | 42 |
| VP with a negative score (looks like IMPs) | 16 |
| VP totals cut off at the 999 cap: 204939, 204940, 217809 (already summaries) | 3 |
| Partly-10 interclub: 169751, 169758, 203093, 203098, 207311, 207315 | 6 |
| Unknown score type (UNK) | 7 |
| XIMP with no score over 20 (65 of the 82; every one averages 10.0) | 65 |
| MP below 20 or above 90 | 0 stored: the old import changed them to 50, 25 or 75 |

- VP over 20 stays a summary, as now. The "average is a multiple of 10" test is not usable for VP: 56 of
  the 228 fail it, and many of those are plainly real totals (e.g. NZ Open Teams, average 86.52).
- Past MP scores changed by the old import can't be told apart from real ones, so they stay.

Design (agreed 2026-12-29): the import only stores scores, one new function flags sessions, and the stats
only skip flagged sessions. The averaging itself does not change.

`tse_sessions.se_bad_data`, varchar(100), nullable, last column. Three states:
- NULL: not checked yet
- '' (empty): good, either passed the check or fixed by hand. Never flagged again
- text: bad, with the reason shown on screen

Steps:
- [x] 1. `scripts/schema.sql`: add `se_bad_data` to `tse_sessions`. No staging column is needed
- [x] 2. User runs the ALTER TABLE SQL (given in chat) on local, and on prod before the next dbadmin copy
- [x] 3. New function `flagBadData` (server action): checks only sessions where `se_bad_data` is NULL and
  that have results, and sets the reason or ''. Never changes a session already checked. Rules:
  - VP with a negative score
  - XIMP with every score from 0 to 20 (one with negative scores is a real cross-IMP session)
  - Unknown score type (UNK)
  - MP with any score below 20 or above 90
- [x] 4. Build Results calls `flagBadData` at its end, so it always runs before the stats
- [x] 5. Import (`pipelineScrape.ts`) and build (`buildSteps.ts`): store scores as shown
  - `parseScore` accepts negative scores. Today a row with a negative score is silently dropped
  - MP is no longer reset to 50; the MP 25–75 clamp and the VP 999 / XIMP 200 caps are removed at build.
    `tre_results.re_score_value` is numeric(5,2), at most 999.99, so it is widened to numeric(10,2) first,
    the same as `ts2_results.s2_score_value` (in the step 1 schema change and the step 2 SQL)
  - Marking event totals as summaries stays in the import, as now
- [x] 6. Constants: `MP_PERCENTAGE_MIN`/`MAX` change from 25/75 to 20/90 and become flag limits, not clamps.
  Reasons are named constants. Update the Constants and Dataflow wording
- [x] 7. Stats skip flagged sessions, using one shared SQL condition (not summary and not bad):
  `statsCompute.ts` (4 places), `players.ts` getRecentForm, the SQL text shown in `PipelineTable.tsx`
- [x] 8. Player page figures worked out in the browser skip them too, using one shared helper:
  `PartnersTable`, `PerformanceChart`, `PlayerPageClient`, `mostPlayedScoreType`, recent form
- [x] 9. Show a "Bad data" badge with the reason on the Home sessions list, the session page and player
  results. Build Data Viewer shows the raw column, with a filter
- [x] 10. `npx tsc --noEmit`
- [x] 11. User runs one-off SQL (given in chat) on local for sessions no rule can find, because the original
  scores are gone: the 42 reset totals, the 6 interclub sessions and the 3 cut off at 999
- [x] 12. List VP sessions that look like IMPs with their negative scores dropped (e.g. NZ Open Teams QF/SF
  2026, Monday Butler Pairs 2026) for the user to confirm, then SQL to flag them
- [x] 13. Done on local (2026-12-29, run by Claude at the user's request): 168 flagged, as expected. Run `flagBadData` once over the existing sessions on local, after steps 11 and 12; check the counts
  against the table above
- [ ] 14. Rebuilt and recounted on local (2026-12-29): 0 wrong, 0 leftover. Left: the user's copy to prod. User rebuilds Player Stats and Partner Stats on local; check against a recount; copy to prod

Correction (user, 2026-12-29): do NOT widen `re_score_value`; the import must still put a limit on really bad
data. This overrides the widening and the cap removal in step 5. The user was not asked about either first.
- [x] 15. `scripts/schema.sql`: `re_score_value` back to numeric(5,2). The ALTER for it is not to be run
- [x] 16. Agreed (user, 2026-12-29): limits 999 and -999 for every score type, as constants `SCORE_LIMIT_MAX` /
      `SCORE_LIMIT_MIN`; Build Results cuts a score off there, and a session with a score at a limit is flagged
      "A score was cut off at the limit". The snapshot includes `se_bad_data`

Agreed (user, 2026-12-29): the import keeps negative scores (already in the code), and 7 XIMP sessions are
flagged because their negative scores were dropped by the old import (averages 14 to 42; a full cross-IMP
field averages about 0). This leaves no counted XIMP sessions, so no XIMP stats, until good ones are imported.
- [x] 17. User runs the SQL (given in chat) on local to flag 164822, 192787, 225292, 225894, 226457, 227128,
      239373. Expected total of flagged sessions after steps 11, 12, 13 and 17: 168

Agreed (user, 2026-12-29): a one-character code replaces the text column `se_bad_data`. Where
the steps above say `se_bad_data`, read `se_data_code`.
- `tse_sessions.se_data_code` char(1): NULL = not checked, `0` = good, any other code = bad
- Codes: `0` Good; A cut off at the limit; B unknown score type; C negative
  VP; D XIMP on 0 to 20; E impossible percentage; F reset to 10 at import; H negative scores missing
- The code sets 0, A, B, C, D, E (constants `DATA_CODE_GOOD`, `BAD_DATA_CODES`); F and H are set by hand only
- [x] 18. Code, schema.sql, wording and snapshot export changed to match
- [x] 20. Changed (user, 2026-12-29): the codes and reasons are constants (`DATA_CODE_GOOD`, `BAD_DATA_CODES`,
      `DATA_CODE_REASONS`), not a table. `tdc_data_codes` is dropped from the design; the snapshot gets the
      reasons as `data_codes`, written from the constant
- [x] 19. Done and checked on local (2026-12-29): A 3, F 48, H 29, all on the right sessions. User runs the new SQL (given in chat) on local: replaces the column, and flags F 48, H 29 and A 3. This
      replaces the SQL of steps 2, 11, 12 and 17. No SQL on prod
      (user): the dbadmin copy recreates the tables from local, column included. Copy before deploying
- Not decided: whether the four old unlinked scrape routes with typed-in limits move to the constants

Manual fix (agreed: SQL on local for now): correct the scores or score type, set `se_data_code` to '0',
rebuild the stats, copy to prod. Setting it to NULL instead makes the function check the session again.

Step 12 candidates (local, 2026-12-29). VP sessions in knockouts, finals and Butlers, whole-number scores
only, whose scores do not balance around 10 or are all exactly 10 (over 20 was reset to 10, negatives dropped):
- 220239, 221021, 221315, 238753, 245697, 246403, 247610, 247761, 249070, 249071, 249072, 249073, 248732,
  248733, 248734, 248735
- all exactly 10: 219755, 219464, 221020, 221316, 221687, 245497
- unclear, left out unless the user says otherwise: 249511 (WBR Interclub 2026 Open), 210436 and 212488
  (Tuesday Open Butler Pairs 2025)

Snapshot for rs7-bridge-tracker-native (looked at with the user's permission): `se_data_code` and the reasons (`data_codes`) are included, and
the format stays version 1 because that app ignores extra tables and columns. The app works out recent form and partner
averages itself, so it needs its own change. The user asked for native changes to be tracked
(2026-12-29): the list is under "Outstanding items" in this project's Claude instructions.

### Part 2: make the pipeline page much smaller

Raised by the user (2026-12-29): "the pipeline is a mess", only the Update tab seems useful. Part of this plan
because it is the same data and pipeline work (user). PROPOSED, not agreed yet:
Way of working (user, 2026-12-29): review one tab at a time, starting with Update. Steps 21 to 26 wait for that.

Update tab:
- [x] 27. Agreed (user): step texts, with the full explanation in Help. The Check step is removed, so there are 5:
      1. Start: Starts a new run and clears the staging tables.
      2. Load AKBC: a) Open nzbridge (the link, on its own line)
         b) In your bookmarks, open Bridgeschool/NZB Scraping. On an nzbridge tab, click "AKBC scrape" until
         the box says "up to date".
      3. Load tracked players: the same two lines, with "Players scrape" and "all players checked"
      4. Finish: Rebuilds partners and stats, once both loads are done.
      5. Copy to production: In rs7-dbadmin, "Bridge Tracker → Prod" tab.
      Bookmark names lose the 1e / 2e (user): `AKBC_BOOKMARK` and `TRACKED_BOOKMARK` in pipelineHelp.ts, so Help
      changes with them
      The figures stay. The Help page's routine loses the Check step too and is renumbered
- [x] 28. Asked for (user): lower buttons, the Help button at the top included
- [x] 29. Agreed (user): remove the redundant "How to" button from the Update tab; the Help link and page stay. Help
      gains its one useful point: the figures refresh on coming back from the nzbridge tab
- [x] 30. Agreed (user): "First time only: Copy bookmark" moves from steps 2 and 3 to the bookmark setup section in Help
- [x] 31. Agreed (user): hide the "To date" box on the Update tab, with Start Run there no longer sending a
      remembered date. Hidden, not deleted: row 1a on the AKBC tab still uses it; delete it if that row goes
- [x] 32. Help corrections: copy-to-prod steps without the Check button rs7-dbadmin no longer has

Copy bookmark and Overview, both agreed (user, 2026-12-29):
- [x] 33. Copy bookmark button removed everywhere, and its Help sections. How to recreate a bookmark is in the
      project's Claude instructions and in the bookmark-loader route's header; the route stays
- [x] 34. Overview tab removed; the tracked players' latest date is now in step 3 of the Update tab

- [x] 35. New text for lines 2b and 3b (user), on the Update tab and in Help's routine (`AKBC_TEXT`, `TRACKED_TEXT`):
      Whilst on nzbridge tab, in your bookmarks open Bridgeschool/NZB Scraping and click "AKBC scrape" until the box
      says "up to date".
      Whilst on nzbridge tab, in your bookmarks open Bridgeschool/NZB Scraping and click "Players scrape" until the
      box says "all players checked".

AKBC tab (36 and 37 agreed by the user, 2026-12-29; 38 waiting):
- [x] 36. AGREED: remove rows 1a to 1c, their Run All, "From", "To date" (deleted completely) and "How to"
- [x] 37. AGREED: remove row 1d (import a saved page)
- [x] 38. Not part of Run All (user). A "Check for bad data" button on /owner/builddata, tse tab, checks every
      session with no code; every import keeps checking the sessions it loads (both agreed, user, 2026-12-29)

Update tab, raised by the user (2026-12-29), done:
- [x] 39. Title of step 2: "Scrape AKBC from nzbridge" instead of "Load AKBC", and of step 3:
      "Scrape tracked players from nzbridge" instead of "Load tracked players" (both user), on the Update tab and in Help
- [x] 40. "Days not searched" counts only the days after the last day searched (user, 2026-12-29); earlier gaps are
      ignored there. They stay red in the AKBC days table and can still be loaded with "Gap from"
- [x] 41. Agreed (user): the normal bookmark click starts the day after the last day searched, not the day after the latest
      session stored, so it loads exactly the days counted in 40 (otherwise 23 Dec 2026 is skipped). It still stops at
      yesterday (UTC), as now: today's results may not all be posted
- [x] 42. Clearer line for step 3 (agreed, user): "Last scraped 24 Dec 2026
      08:42: 27 of 27 players checked, 15 new sessions. Latest session: 22 Dec 2026"
- [x] 43. Update tab: the title of step 4 is "Rebuild statistics (Players & Partners)" instead of "Finish" (user,
      confirmed). Help shows the same title. The line under it stays as it is.

AKBC tab, second review (2026-12-29), replaced by the History tab (48), all agreed (user, 2026-12-29):
- [x] 44. Remove the Summary (run picker and log rows): the AKBC days table already shows each day's sessions and when
      it was last searched. The logged rows themselves stay
- [x] 45. Replace the one-row "AKBC — Pipeline" table with a small "Fill a gap" box: Gap from, Re-check done days,
      Delay, what the next click will do, and a Save button (now "Run", though it only saves the settings)
- [x] 46. AKBC days: say how the count fits the Update tab's, e.g. "5 days to scrape, 13 older days missed"
- [x] 47. AKBC days: list only the days not searched, with a switch to show all days
- [x] 48. User's idea (2026-12-29): one History tab instead of the AKBC and Tracked Players tabs. Layout to be chosen by
      the user: two panels, one combined history, or tabs within History. Proposed: two panels, AKBC by day (44, 46, 47)
      and tracked players by player (last checked, sessions on their page, missing then), plus one small "Bookmark
      settings" box (45, for both bookmarks). Rows 2a to 2c and their Run All go: Cloudflare blocks them
- [x] 49. User's idea (2026-12-29): no Finish tab, as step 4 on the Update tab runs the same Run All. Goes with it:
      running one step or one group on its own, the SQL previews and the run Summary. The page then has two tabs,
      Update and History. Help no longer mentions the Finish tab
- [x] 50. "Earlier runs" panel on the History tab, closed by default: every run, newest first, a page at a time with
      rs7-shared's standard pagination (user, 2026-12-29). Replaces the run picker and its last-10 limit
      (`PIPELINE_RECENT_RUN_IDS_LIMIT`). Agreed: called "Pipeline runs",
      one row per job, 10 rows a page to start (`ROWS_PER_PAGE`), players under a tracked players click
- No archive tab: the old tabs are in git, commit cef2adb

- [x] 21. Done differently: two tabs, Update and History (48 to 50). Was: one page, no tabs: the Update steps; "Fill a gap" (closed by default: AKBC days table and the bookmark
      settings Gap from, Re-check done days, Delay); "Run history" (closed by default: one summary, all steps).
      The Overview, AKBC, Tracked Players and Finish tabs go
- [x] 22. Done as 37
- [x] 23. Delete the old server scrape code. Listed for the user and agreed (2026-12-29), the separate choice included:
      A. Routes: `build/scrape`, `scrape-akbc-day`, `scrape-tracked`, `scrape-tracked-batch`, `sessions-nzb`,
         `results-nzb`; `cron/update-sessions`; `scrape/discover/nzb-by-date`, `nzb-by-flagged`, `nzb-by-player`;
         `scrape/raw/nzb-by-date`, `nzb-by-flagged`, `nzb-by-runid`, `nzb-from-ts1sessions`;
         `scrape/staging` (counts or empties the staging tables, nothing calls it)
      B. In `pipelineScrape.ts`, only used by A: `scrapeClubSessions`, `scrapeTrackedPlayerSessions`, `scrapeAkbcDay`,
         `scrapeRunId`, `scrapeRunIds`, `getDateRange`, `datesInRange`, `fetchWithTimeout`, `logFetchError`; plus
         `getScrapeFromDate` (unused) and the batch option of `getTrackedPlayers`
      C. `pipelineStatus.ts`, whole file (unused); constants only A to C use
      D. `vercel.old.json`, whose jobs would call deleted routes
      Separate choice: `build/stats` with `rebuildAllStats`, and `players/recalculate` (not scraping, no button)
      Keep: everything the bookmarks use, `getNextScrapeDay`, `scrape/ts1`, `scrape/ts2`
      Also `fetchPlayerResultsHistory` and `fetchNzSessionPage` in `nzbridge.ts` (unused; agreed 2026-12-29)
      Then the other unused functions in `src/lib/scrape` (agreed 2026-12-29), listed under Changes
- [x] 24. Dropped, see 38
- [x] 25. Help text: match the new page, and correct the copy-to-prod steps (rs7-dbadmin has no Check button now)
- [x] 26. Update the Constants and Dataflow pages, `Data flow.md` and the project notes; `npx tsc --noEmit`

Update tab, raised by the user while testing (2026-12-29), agreed:
- [x] 51. The tab is called "Scrape" instead of "Update" (user), also in Help and the notes
- [x] 52. Step 2's line (user): "Updated: 2026-12-29. Latest session: 2026-12-23. Days not searched: 0". "Latest date
      stored" was misleading. Updated = the last day the AKBC bookmark searched anything
- [x] 53. Step 3 has similar figures to step 2 (user). Proposed: "Updated: 2026-12-29. Latest session: 2026-12-22.
      Players not checked: 0", counted since the last Start Run. The warning for a scrape that was cut off stays; the
      number of new sessions goes from this line (still in History, Pipeline runs)
- [x] 54. Step 4: remove "Rebuilds partners and stats, once both loads are done." (user); Help keeps its explanation
- [x] 55. Step 4: Build Partners, Player Stats and Partner Stats each on their own line, under the button (user)

History tab, raised by the user while testing (2026-12-29), agreed:
- [x] 56. AKBC days: "Show all days" is on by default (user)
- [x] 57. User asks whether the Bookmark settings panel is needed. Proposed: remove the panel; "Gap from" and "Re-check
      done days" move into the AKBC days panel, next to the missed days they are for; the "Delay (s)" box goes and the
      delay stays at the constant, 1 second. Help follows

History tab, raised by the user (2026-12-29), agreed:
- [x] 58. Each panel is its own tab within History: AKBC days, Tracked players, Pipeline runs
- [x] 59. Every table is paginated, the same way as Pipeline runs, 10 rows per page (`ROWS_PER_PAGE`, agreed)

AKBC days, raised by the user (2026-12-29), agreed:
- [x] 60. Loading missed days is an update, not history (user), and the user wants the data fixed once and for all.
      a. Agreed (user): from 2026-06-01, so June to August are covered too; the search record starts 2026-09-01. 13 days since
         then were never searched, all weekends from 2026-09-05 to 2026-10-25. "Gap from" set to 2026-06-01 on local by Claude
         (2026-12-29); the user clicks "AKBC scrape" until "gap filled"; Claude then checks and rebuilds the stats.
         Done 2026-12-29 on local: every day from 2026-06-01 to 2026-12-28 searched, 14 sessions added (564 to 578);
         stats rebuilt by the user after the last import, a full recount matches every row
      b. Agreed, after a: remove the gap fill from the History tab and its code ("Gap from", Save, "Re-check done days",
         the "carries on" line, the Help section). The panel only shows what was searched
      c. Agreed, so no new gap can arise: a normal click starts with the last day searched instead of the day after.
         A busy day that stopped part-way counts as searched, so today the next click would skip its other sessions
- [x] 61. "Show all days" moves into the table, directly above the "Sessions stored" column (user); agreed, done with 60
- [x] 62. The table `tbm_bookmarks` is no longer used by the code: dropped on local, agreed by the user (2026-12-29)

## Changes
### scripts/schema.sql
- `tse_sessions.se_data_code` char(1) added; `re_score_value` stays numeric(5,2)
### src/lib/actions/flagBadData.ts (new)
- Checks sessions with `se_data_code` NULL and sets the code: `0` good, or why it is bad
### src/lib/isCountedResult.ts, src/ui/shared/BadDataBadge.tsx (new)
- Browser-side "counts in the stats" test; red "Bad data" badge with the reason
### src/lib/constants.ts
- MP limits 20/90, `DATA_CODE_GOOD`, `BAD_DATA_CODES`, `DATA_CODE_REASONS`, `COUNTED_SESSION_SQL`; `SCORE_LIMIT_MIN` / `SCORE_LIMIT_MAX` (-999 / 999, every type) replace the VP 999 and XIMP 200 caps;
  `se_data_code` added to the snapshot export
### src/lib/actions/exportSnapshot.ts
- Writes the reasons to the snapshot as `data_codes`
### src/lib/actions/pipelineScrape.ts
- Negative scores are read, not dropped; scores are no longer reset to 50 or 10
### src/lib/actions/buildSteps.ts
- Scores stored as staged, cut off at the score limits; `flagBadData` runs after the results are inserted
### src/lib/actions/statsCompute.ts, players.ts, sessions.ts, src/app/api/players/[id]/results/route.ts
- Stats and recent form use `COUNTED_SESSION_SQL`; player results and sessions return the flag
### src/ui/player (PartnersTable, PerformanceChart, PlayerPageClient, ResultsHistory), src/ui/shared/ScoreTypeSelects.tsx
- Browser-side figures skip flagged sessions; badge in player results, and a "Bad data" column in its CSV
### src/ui/session/SessionPageClient.tsx, src/ui/home/HomePageClient.tsx
- Badge on the session page (with reason) and the Home sessions list
### src/ui/admin (BuildDataViewer, PipelineTable), src/ui/owner/ConstantsPage.tsx, src/ui/dataflow/sections.tsx, src/lib/Data flow.md
- Raw column filter, SQL text and wording

### Update tab (Part 2)
- src/ui/admin/PipelineUpdateTab.tsx: five steps with one-line summaries, no Check step, lower buttons
- src/ui/admin/PipelineTable.tsx: no "To date" box or "How to" on the Update tab; Start Run there sends no date
- src/ui/admin/pipelineHelp.ts: summaries and full texts, new bookmark names, copy to prod without Check
- src/ui/admin/pipelineButtons.ts (new), pipeline/page.tsx, help/page.tsx: one low button size

### Overview tab and Copy bookmark (Part 2)
- src/ui/admin/PipelineTable.tsx, pipelineHelp.ts: Overview tab and its help removed; no Copy bookmark
- src/ui/admin/CopyBookmarkButton.tsx: deleted
- src/ui/admin/PipelineUpdateTab.tsx: step 3 shows the latest date stored
- src/app/api/build/bookmark-loader/route.ts: header says how to recreate a bookmark

### AKBC tab and the bad-data check (Part 2)
- src/ui/admin/PipelineTable.tsx: rows 1a–1d, the AKBC tab's Run All, Refresh, From and How to, and To date on every
  tab removed, with the code only they used
- src/ui/admin/pipelineHelp.ts: new texts for lines 2b and 3b; nothing about rows 1a–1d
- src/ui/admin/BuildDataViewer.tsx: "Check for bad data" button on the tse tab
- src/lib/actions/flagBadData.ts: also returns the error, so a failed check isn't shown as "0 checked"
- src/ui/owner/ConstantsPage.tsx, comments in import-akbc-page/route.ts, pipelineLog.ts, pipelineScrape.ts: match

### Days not searched, and the step titles (Part 2)
- src/lib/akbcDaysToSearch.ts (new): the days after the last one searched, used by the two below
- src/ui/admin/PipelineUpdateTab.tsx: "Days not searched" counts only those
- src/app/api/build/akbc-next-day/route.ts: a normal bookmark click starts at the first of them
- src/ui/admin/pipelineHelp.ts: steps 2 and 3 are "Scrape AKBC / tracked players from nzbridge"
- Help and comments in PipelineTable.tsx, akbcBookmarklet.ts: match

### Step 3's line on the Update tab (Part 2)
- src/ui/admin/PipelineUpdateTab.tsx: says when it was last scraped, players checked, new sessions and latest session

### Step 4's title (Part 2)
- src/ui/admin/pipelineHelp.ts: "Rebuild statistics (Players & Partners)" instead of "Finish", on the Update tab and in Help

### History tab (Part 2)
- src/ui/admin/PipelineHistoryTab.tsx (new): the four panels, re-read on coming back to the browser tab
- src/ui/admin/AkbcDaysPanel.tsx, TrackedPlayersPanel.tsx, BookmarkSettingsPanel.tsx, PipelineRunsPanel.tsx (new)
- src/lib/actions/pipelineHistory.ts (new): one page of the log, a click's players, each player's latest check
- src/ui/admin/PipelineTable.tsx: only the two tabs and the steps the Update tab starts
- src/ui/admin/pipelineHelp.ts: text for the History tab; "How to" texts and "What to ignore" removed
- src/ui/admin/pipelineFormat.ts: step names; src/ui/admin/PipelineUpdateTab.tsx: reads the current run directly
- src/lib/actions/pipelineLog.ts, src/lib/constants.ts: `getRecentRunIds` and its limit removed
- src/ui/owner/ConstantsPage.tsx, src/lib/Data flow.md and comments that named rows 1e / 2e: match

### Old server scrape code deleted (Part 2)
- src/app/api: the routes in step 23 A, plus `build/stats` and `players/recalculate`
- src/lib/actions/pipelineStatus.ts, vercel.old.json: deleted
- src/lib/actions/pipelineScrape.ts: the functions in step 23 B and the batch option of `getTrackedPlayers`
- src/lib/actions/stats.ts: `rebuildAllStats`
- src/lib/constants.ts: `TRACKED_SCRAPE_BATCH_SIZE`, `ROBOT_PLAYER_NAME`. `VP_SCORE_SANITY_RESET` stays, a bad-data
  reason shows it
- src/ui/owner/ConstantsPage.tsx, src/ui/dataflow/sections.tsx and comments: no longer name the deleted code
- src/lib/scrape/nzbridge.ts: `fetchPlayerResultsHistory`, `fetchNzSessionPage`, `lookupPlayerCandidates`
- src/lib/scrape/parseHtml.ts: `parsePlayerResultsHistory`, `parseNzSessionPage`, `parseAllPlayerMatches`,
  `parseAllPlayerMatchesFuzzy`; the types `ParsedPlayerResult`, `ParsedSessionPair`; helpers only these used:
  `toTitleCase`, `capitaliseWord`, `MONTH_MAP`, `parseDMY`, `parseNullablePoints`, `parseScore`, `parseEventFields`,
  `extractRunIdFromHref`
- src/lib/scrape/fetchHtml.ts: `web_cache_size`, `web_cache_clear`
- All of it is in git commit `cef2adb`. `npx tsc --noEmit` and the build pass

### Scrape tab and History tab changes from testing (Part 2)
- src/ui/admin/PipelineTable.tsx: the tab is called "Scrape"
- src/ui/admin/PipelineUpdateTab.tsx: steps 2 and 3 show Updated, Latest session and what is left to do; step 4 has no
  summary line and shows its three results one per line
- src/ui/admin/AkbcDaysPanel.tsx: all days shown by default; holds the gap fill settings
- src/ui/admin/AkbcGapFill.tsx (new), from BookmarkSettingsPanel.tsx (deleted): "Gap from" and "Re-check done days"
- src/lib/actions/bookmarks.ts, src/app/api/build/bookmark-script/route.ts: the pause is always
  `NZB_BOOKMARKLET_DELAY_MS`. The column `bm_delay_ms` stays but is no longer read
- src/lib/constants.ts: `NZB_BOOKMARKLET_DELAY_MIN_MS` removed, only the Delay box used it
- src/ui/admin/pipelineHelp.ts, ConstantsPage.tsx, Data flow.md, scripts/schema.sql (a comment): match

### History as tabs, every table paginated (Part 2)
- src/ui/admin/PipelineHistoryTab.tsx: tabs AKBC days, Tracked players and Pipeline runs
- src/ui/admin/AkbcDaysPanel.tsx, TrackedPlayersPanel.tsx: 10 rows a page with the shared footer. The pages are cut in the
  browser: both lists are short, and the AKBC counts need every day anyway
- src/ui/admin/PipelineRunsPanel.tsx: no longer in a closed box
- src/ui/owner/ConstantsPage.tsx: match

### Gap fill removed, AKBC clicks can't leave a gap (Part 2)
- src/ui/admin/AkbcGapFill.tsx, src/lib/actions/bookmarks.ts, src/app/api/build/bookmark-gap/route.ts: deleted
  (the last two are in git commit `cef2adb`)
- src/lib/akbcBookmarklet.ts, src/app/api/build/bookmark-script/route.ts: no gap fill
- src/app/api/build/akbc-next-day/route.ts: a click starts with the last day searched, so a day that stopped part-way is
  completed; no `done_days`
- src/ui/admin/AkbcDaysPanel.tsx: one count, "Days not searched"; "Show all days" above the Sessions stored column
- src/ui/admin/pipelineHelp.ts: "If AKBC days were missed" removed
- src/ui/owner/ConstantsPage.tsx, src/lib/Data flow.md, other comments: match
- scripts/schema.sql: `tbm_bookmarks` removed; the table is dropped on local

## Testing
http://localhost:4040/owner/pipeline
- [ ] Two tabs: Scrape and History
- [ ] Scrape, steps 2 and 3: "Updated", "Latest session", then "Days not searched" / "Players not checked"
- [ ] Scrape, step 4: no sentence above Run All; Build Partners, Player Stats and Partner Stats under it, one per line
- [ ] After Start Run, "Players not checked" is 27; after the two bookmarks both counts are 0; Run All shows new times
- [ ] "AKBC scrape" on nzbridge starts with the last day searched and ends with "up to date"
- [ ] History has three tabs: AKBC days, Tracked players, Pipeline runs. Each shows 10 rows, with the rows per page and
      page arrows below the table
- [ ] History, AKBC days: "Days not searched" at the top; newest day first; no "Gap from" or Save
- [ ] History, AKBC days: "Show all days" is above the Sessions stored column; off lists only the days not searched, or
      "Every day has been searched."
- [ ] History, Tracked players: 27 over three pages, with when each was last checked
- [ ] History: no Bookmark settings panel
- [ ] History, Pipeline runs: newest first; the arrows page through all runs; the
      arrow on a Tracked Players row shows its players
- [ ] Help opens the full text and mentions only the Scrape and History tabs

http://localhost:4040/owner/builddata, tse tab
- [ ] "Check for bad data" shows "0 checked, 0 flagged" when nothing new is waiting
- [ ] The se_data_code filter (e.g. F) finds flagged sessions

http://localhost:4040
- [ ] Sessions tab: a flagged session (e.g. NZ Open Teams QF 2026, November 2026) shows "Bad data", the reason on hover
- [ ] Open that session: its scores are shown, with the badge and the reason
- [ ] Open a player from it: the result has the badge, and is not in the averages, chart or partners
- [ ] Rankings tab with VP: no average above 20

After deleting the old scrape code
- [ ] The two bookmarks and Run All (above) work as before
- [ ] http://localhost:4040/owner: the Constants and Dataflow tabs open normally
- [ ] http://localhost:4040/owner/players: looking up a player on nzbridge behaves as it did before
