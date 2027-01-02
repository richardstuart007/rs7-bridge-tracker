# PLAN_conventions-2027-01-02 — rs7-bridge-tracker

## Title
Code conventions — all

## Plan
- [x] types — `interface` → `type`
- [x] function-headers, await, sql, component-authoring — n/a, dropped from the skill 2027-01-02
- [x] logging — errors written only to the console → the log table
- [x] findings — nine checks, one numbered list (report-only)

Faults found during the audit, to fix (user, 2027-01-02):
- [x] 36 — Tracked players: when saving a tracked tick fails in the database, report the failure instead of showing it as saved
  (`api/admin/players/[id]/all-results/route.ts`: check the update result; also names the wrong table in its log entry, `tre_results` for `tpl_players`)
- [x] 37 — Player lists (Home > Players, `/owner/players`): when the server answers with an error, keep the previous list instead of
  breaking the page (`HomePageClient.tsx`, `PlayersAdmin.tsx`: check the answer before using its rows)

Findings chosen to fix (user, 2027-01-02; numbers are those in the findings list):
- [x] 9 — Tracked tick: mark the save as a write (`isupdate: true`) so a repeated change always reaches the database. Same file as the
  tracked-tick step above; do them together
- [x] 10 — `/owner/players` list: always read fresh (`api/admin/players/route.ts`, both reads)
- [x] 15 — Sessions tab year list: work it out from the year of `EARLIEST_DATA_DATE` to the current year instead of typing it
  (drops 2021–2023, which are before the first data date)
- [x] 1 — Delete the unused request that empties `ts2_results` (`api/scrape/ts2/route.ts`, DELETE)
- [x] 35 — `scripts/schema.sql`: bring `xlg_logging` into line with the real table. 
  Use local (user, 2027-01-02). Read there: 13 columns, and the file has 6. Missing, in table order: `lg_level` integer NOT NULL DEFAULT 1 and
  `lg_isupdate` boolean NOT NULL DEFAULT false (after `lg_severity`); `lg_dbkey` varchar and `lg_table` varchar DEFAULT '' (after
  `lg_functionname`); `lg_sql_raw` text, `lg_sql_params` jsonb, `lg_sql_readable` text (last). No SQL to run

Rename the staging tables to `wk_`, so Start Run may empty them (item 2; user, 2027-01-02). Do it between imports: the SQL and the
new code don't work without each other.

| Now | New | Columns |
|---|---|---|
| `ts1_sessions` | `wk_s1_sessions` | unchanged (`s1_…`) |
| `ts2_results` | `wk_s2_results` | unchanged (`s2_…`) |

- [x] 2a — Code: change the two names everywhere in `src` (16 files, including comments, help and dataflow text) and in `.claude/CLAUDE.md`.
  Table names only: the Build Data Viewer tabs, `Ts1Table` / `Ts2Table` and the `/api/scrape/ts1` and `ts2` addresses keep their names
- [x] 2b — `scripts/schema.sql`: both tables, with their sequences and constraints, in the same step as giving the SQL
- [x] 2c — User runs the rename SQL (given in the chat; renames only, no data lost) on local
- [x] 2d — No separate SQL on prod (user, 2027-01-02): the user replaces the live database when this code is committed
- [x] 2e — Check that no `ts1_sessions` / `ts2_results` is left in the project, then type-check and build

Decided (item 2; user, 2027-01-02):
- `/api/build/start-run` is not blocked on the live site
- rs7-dbadmin searched: no code uses the old table names, so the rename can't break it. They appear only as wording, in its "Copied / Not copied"
  message (`BridgeTrackerPromoteConn.tsx:72`) and a comment (`constants.ts:21`). To reword from a session open there, after the rename

Names inside the code (items 3–8; agreed by the user 2027-01-02, table below):
- [x] 3–8 — Make the renames in the table, in every file that uses them; type-check after each group, build at the end
- Stays as it is: wording on the screen and in the exported files, the page addresses `/player/…?partner=…` and `/session/…?plid=…`, and
  `filter_name` where it holds the player name
- Row 17 is more than a rename: the score arrives once instead of in three fields, and the page formats it by `se_score_type`

**A1. Tracked tick (item 3)**

| No. | Now | New |
|---|---|---|
| 1 | `all_results` (sent when saving the tick) | `pl_tracked` |
| 2 | `filter_all_results` (Build Data Viewer) | `filter_tracked` |
| 3 | address `/api/admin/players/[id]/all-results` | `/api/admin/players/[id]/tracked` |

**A2. Partnership count (item 4)**

| No. | Now | New |
|---|---|---|
| 4 | `buildAllPartnerStats` | `countPartners` |

**A3. Matchpoint average (item 5)**

| No. | Now | New |
|---|---|---|
| 5 | `a1_avg_pct` | `a1_score_avg` |

**A4. Player and session results (item 6)**

| No. | Now | New |
|---|---|---|
| 6 | `session_id` | `se_seid` |
| 7 | `run_id` | `se_run_id` |
| 8 | `date` | `se_date` |
| 9 | `day_of_week` | `se_day_of_week` |
| 10 | `score_type` | `se_score_type` |
| 11 | `session_name` | `se_event_name` |
| 12 | `club_nzb` | `se_club_nzb` |
| 13 | `club` | `cl_club` |
| 14 | `tournament` | `se_tournament` |
| 15 | `event_type` | `se_event_type` |
| 16 | `is_summary` | `se_is_summary` |
| 17 | `percentage`, `vp`, `ximp` (one score split into three) | `re_score_value` |
| 18 | `partner_id`, `partner_plid` | `plid2` |
| 19 | `partner_name` | `pl_name2` |
| 20 | `partner_player_nzb` | `pl_player_nzb2` |
| 21 | `partner_tracked` | `pl_tracked2` |
| 22 | `plid`, `pl_name`, `pl_player_nzb` (first player, session results) | `plid1`, `pl_name1`, `pl_player_nzb1` |

**A5. Filters (item 7)**

| No. | Now | New |
|---|---|---|
| 23 | `filter_name`, where it holds the event name | `filter_event_name` |
| 24 | `fTournamentTypes` | `filter_tournament` |
| 25 | `filter_avg` | `filter_score_avg` |
| 26 | `filter_stddev` | `filter_score_stddev` |

**A6. Player and session numbers (item 8)**

| No. | Now | New |
|---|---|---|
| 27 | `playerId`, `plId`, `plPlid` | `plid` |
| 28 | `filterPartnerId`, `partnerId` | `plid2` |
| 29 | `sessionId`, `seId` | `seid` |

Values and jobs written in several places (agreed by the user 2027-01-02):
- [x] 16 — A/B/C group list: every place uses `TOURNAMENT_GROUPS`; "all" is `TOURNAMENT_GROUP_ALL`
- [x] 18 — Rankings defaults: the route starts from the page's own (MP, all groups, the ranking floor for the scoring type)
- [x] 19 — Pipeline step numbers: one list, `PIPELINE_STEPS`, and one name for an AKBC import, `AKBC_IMPORT_STEP_NAME`
- [x] 20 — Small settings named in `constants.ts`, values unchanged, except the player search delay: 250 → 300 ms (`FILTER_DEBOUNCE_MS`, agreed)
- [x] 21 — Day names: use `DAYS_OF_WEEK`
- [x] 22 — "Running on my PC" check: one `IS_DEV`
- [x] 34 — nzbridge results link: built in one place, `nzbSessionUrl`
- [x] 39 — The page import and the tracked tick work only when `IS_DEV` (user, 2027-01-02); Start Run stays open (see item 2)

Later (user, 2027-01-02; a later run lists them again):
- 23 — remembering filters (belongs in rs7-shared)
- 24 — date formatting (when the Build Data Viewer is next changed)

## Changes

### types — proposed

Each item is `interface X {…}` → `type X = {…}`; the fields and comments stay as they are.

**src/ui/admin/PlayersAdmin.tsx**
1. `PlayersAdmin.tsx:23` — `interface PlayerRow {` → `type PlayerRow = {`

**src/ui/graphs/graph_charts.tsx**
2. `graph_charts.tsx:27` — `interface StackDataStructure {` → `type StackDataStructure = {`

**src/ui/graphs/graph_types.ts**
3. `graph_types.ts:1` — `export interface Datasets {` → `export type Datasets = {`
4. `graph_types.ts:14` — `export interface GraphStructure {` → `export type GraphStructure = {`

**src/ui/home/HomePageClient.tsx**
5. `HomePageClient.tsx:62` — `interface PlayerRow {` → `type PlayerRow = {`

**src/ui/player/PerformanceChart.tsx**
6. `PerformanceChart.tsx:34` — `interface ResultRow {` → `type ResultRow = {`
7. `PerformanceChart.tsx:49` — `interface Props {` → `type Props = {`

**src/ui/player/PlayerPageClient.tsx**
8. `PlayerPageClient.tsx:54` — `interface Player {` → `type Player = {`

**src/ui/player/ResultsHistory.tsx**
9. `ResultsHistory.tsx:61` — `export interface ResultRow {` → `export type ResultRow = {`

**src/ui/rankings/RankingsPageClient.tsx**
10. `RankingsPageClient.tsx:55` — `interface PlayerRow {` → `type PlayerRow = {`
11. `RankingsPageClient.tsx:67` — `interface PartnershipRow {` → `type PartnershipRow = {`
12. `RankingsPageClient.tsx:80` — `interface PlayerSearchRow {` → `type PlayerSearchRow = {`

**src/ui/session/SessionPageClient.tsx**
13. `SessionPageClient.tsx:41` — `interface SessionRow {` → `type SessionRow = {`
14. `SessionPageClient.tsx:54` — `interface ResultRow {` → `type ResultRow = {`

**src/ui/shared/LookupSelects.tsx**
15. `LookupSelects.tsx:37` — `interface LookupProps {` → `type LookupProps = {`

Flagged (not changed): none. No interface is extended, merged or implemented.

### types — applied

- src/ui/admin/PlayersAdmin.tsx — 1 edit
- src/ui/graphs/graph_charts.tsx — 1 edit
- src/ui/graphs/graph_types.ts — 2 edits
- src/ui/home/HomePageClient.tsx — 1 edit
- src/ui/player/PerformanceChart.tsx — 2 edits
- src/ui/player/PlayerPageClient.tsx — 1 edit
- src/ui/player/ResultsHistory.tsx — 1 edit
- src/ui/rankings/RankingsPageClient.tsx — 3 edits
- src/ui/session/SessionPageClient.tsx — 2 edits
- src/ui/shared/LookupSelects.tsx — 1 edit

All 15 items (10 files). `npx tsc --noEmit` passed after each file.

### function-headers — withdrawn

151 comment-only items were listed but never applied: the phase was dropped from the skill before an answer.

### logging — proposed

Each item replaces `console.error(err)` with `write_logging`, severity 'E', message as shown + the error text.

**src/ui/home/HomePageClient.tsx**
1. `HomePageClient.tsx:265` — Home, Players tab — 'Players list not loaded: …'
2. `HomePageClient.tsx:293` — Home, Sessions tab — 'Sessions list not loaded: …'

**src/ui/shared/LookupSelects.tsx**
3. `LookupSelects.tsx:81` — `ClubSelect` — 'Club filter options not loaded: …'
4. `LookupSelects.tsx:101` — `GradeSelect` — 'Grade filter options not loaded: …'
5. `LookupSelects.tsx:121` — `RankSelect` — 'Rank filter options not loaded: …'
6. `LookupSelects.tsx:142` — `EventTypeSelect` — 'Event type filter options not loaded: …'

What this adds: database errors behind all six are already logged on the server (by `table_query` / `table_fetch`
and the action itself). These catch what fails in the browser. If the server can't be reached at all, the
log call fails too, so that case still shows only in the browser console. rs7-shared's own browser components
already call `write_logging` this way.

Flagged (not changed):
- `PlayersAdmin.tsx:58`, `:80` and `RankingsPageClient.tsx:125` — errors dropped on purpose, with no console call to
  replace; their database errors are logged on the server
- Empty handlers around sessionStorage / localStorage (HomePageClient, PlayerPageClient, ResultsHistory,
  RankingsPageClient, useMyPlayers) — blocked browser storage, not worth a log row

Noticed while checking (separate faults, not part of this phase):
- `api/admin/players/[id]/all-results/route.ts:34` — the result of the update is not checked, so a failed change to a
  player's tracked tick still answers "ok" and the page shows it as saved
- `HomePageClient.tsx:262` and `PlayersAdmin.tsx:77` — the answer's status is not checked, so if the server reports an
  error there are no rows and the page breaks instead of keeping the previous list

### logging — applied

No changes: the user declined all six (2027-01-02).

### findings — proposed

Report-only. Found by reading the code; nothing was tried in the app. Nothing found for check 3 (direct database access)
or check 8 (one constants file, no second one). No code marked `ONE-OFF`. No stray `.sql` or migration files.
Fix types for checks 5 and 6: **shared** = use the shared one, **move** = move it to rs7-shared, **project** = one copy in this project.

**Check 1 — code that wipes data**
1. `api/scrape/ts2/route.ts:34` — a request that empties `ts2_results`. Nothing in the app uses it, and there is no login check on it —
   anyone who knows the address could empty that table on the live site — delete the request handler.
2. `pipelineLog.ts:151-152` (Start Run) — empties `ts1_sessions` and `ts2_results`. Deliberate, but the tables aren't named `wk_`, so the
   rule doesn't allow it; `/api/build/start-run` also has no login check and runs on simply opening the address — imported rows
   waiting to be built could be lost — either record these two tables as an agreed exception, or rename them (a separate project);
   and decide whether the route should work on the live site at all.

**Check 2 — names that don't show their source**
3. `BuildDataViewer.tsx:117`, `api/admin/players/[id]/all-results/route.ts` — `all_results` / `filter_all_results` hold `pl_tracked` —
   could be taken for something about results, and probably led to the wrong table name in the log — `tracked` / `filter_tracked`.
4. `players.ts:112` — `buildAllPartnerStats` only counts `tpa_partners`; it builds no statistics — could be taken for the step that does —
   a name saying it counts partners.
5. `api/admin/players/route.ts` — `a1_avg_pct` is the MP `a1_score_avg` under an invented name — looks like a column that doesn't exist — `a1_score_avg`.
6. `api/players/[id]/results`, `api/sessions/[id]/results` — nearly every column is renamed (`session_id` for `se_seid`, `session_name` for
   `se_event_name`, `partner_id`, …) and carried into `ResultsHistory`, `PartnersTable`, `PerformanceChart` — the same value has two names,
   so a change can miss one — use the database names. Large change.
7. Vague filter names: `filter_name` for `se_event_name` (`ResultsHistory`, `BuildDataViewer`), `fTournamentTypes` (`HomePageClient.tsx:101`),
   `filter_avg` / `filter_stddev` (`BuildDataViewer` stats tabs) — harder to follow, no fault — `filter_event_name`, `filter_tournament`,
   `filter_score_avg` / `filter_score_stddev`.
8. `plId`, `seId`, `plPlid`, `filterPartnerId`, `partnerId` in several files — same value, several spellings — `plid`, `seid`, numbered where there are two.

**Check 4 — stale reads**
9. `api/admin/players/[id]/all-results/route.ts:38` — the save of a tracked tick isn't marked as a write, so the shared code remembers its
   answer. Setting a player to a value already set once since the server started (on, off, on) never reaches the database, but shows as saved —
   the Players scrape uses the wrong list — mark it as a write; widen the tracked-tick step above.
10. `api/admin/players/route.ts:55,70` — the `/owner/players` list is remembered — reloading can show the old ticks — always read fresh.
11. `build-viewer.ts:11,36,61,84,105`, `sessions.ts:146`, `players.ts:61`, `api/scrape/ts1/route.ts:15`, `api/scrape/ts2/route.ts:11` — every
    Build Data Viewer tab can show old data after an import, though the page exists to check the data — always read fresh.
12. `statsCompute.ts:64,204`, `players.ts:113` — the counts written to the pipeline log can be from an earlier run — always read fresh.
13. `pipelineScrape.ts:199` — the second look-up after adding a player can return a remembered "not found" and stop the import. Very unlikely — always read fresh.
14. Cause behind 11, and wider: direct writes through `table_query` and `table_truncate` don't clear what rs7-shared remembers — ordinary pages
    (sessions, results, statistics) can also show old data after an import until a restart or a clear on the `/owner` Cache tab — change
    rs7-shared to clear the table's remembered reads on those writes, in a session open there.

**Check 5 — repeated and hard-coded values, and repeated functions**
15. `BuildDataViewer.tsx:52` — the year list is typed as 2026–2021, so 2027 is missing although the Sessions tab starts on it — you can't go
    back to this year after picking another, and it needs editing every January — work it out from the first data date to today. **project**
16. `HomePageClient.tsx:76`, `ResultsHistory.tsx:85`, `PlayerPageClient.tsx:348`, `RankingsPageClient.tsx` (GroupToggle) — A/B/C typed again though
    `TOURNAMENT_GROUPS` exists; `'all'` is typed in six files with no constant — lists can drift apart. **project**
17. Sessions' tournament filter looks only for a last letter of A, B or C, while the statistics count everything else as C — such sessions are in the
    C averages but not found by the C filter — use one rule for both. Which rule is your decision. **project**
18. `api/rankings/route.ts:38-43` — fallback values 5, 5, MP, C typed in, different from the page's own defaults — a call without them gives
    different rankings from the page — use the page's constants. **project**
19. Pipeline step numbers and names typed in `partners/route.ts:19`, `stats.ts`, `PipelineTable.tsx:36-39`, `pipelineScrape.ts:461,488,641`,
    `pipelineHistory.ts:70,95`, `tracked-players/route.ts:34`, `tracked-done/route.ts:40`, `import-akbc-page/route.ts:91`, `buildSteps.ts` — changing one breaks
    the History tab without an error — one list of steps. **project**
20. `RankingsPageClient.tsx:118-144,201-204`, `PerformanceChart.tsx:275`, sessions results route — search delay 250 (the constant is 300), 2 letters, 150 close delay,
    minimum-sessions choices, 24 chart labels, 2147483647 — invisible settings — name them in `constants.ts`, values unchanged. **project**
21. `BuildDataViewer.tsx:212` — day names typed again though `DAYS_OF_WEEK` exists — could drift apart. **project**
22. The `IS_DEV` check typed in `layout.tsx:42`, `exportSnapshot.ts:58`, `HomePageClient.tsx:79`, `ResultsHistory.tsx:84`, `RankingsPageClient.tsx:181` — could drift apart. **project**
23. Remembered-filter functions: `loadSaved` / `loadPlayerSaved` (`HomePageClient.tsx:85`, `PlayerPageClient.tsx:97`, `ResultsHistory.tsx:106`,
    `RankingsPageClient.tsx:253`) and the restoring of saved choices (`HomePageClient`, `ResultsHistory`, `RankingsPageClient.tsx:361`) — a fix must be made four times. **move**
24. Date text functions: `sessions.ts:86`, `DataTableShared.tsx:36,57`, `formatSessionDate.ts:25`, `pipelineFormat.ts:13`, `pipelineScrape.ts:414`, plus two month lists —
    the viewer shows 12/12/2026 where the app shows 12 Dec 2026. **move**
25. Page and rows-per-page reading in `api/admin/players/route.ts:31` and `api/rankings/route.ts:252` — could drift apart. **move**
26. The same `OPTIONS` answer in seven `api/build` routes, and the near-identical `stats-player` / `stats-partner` routes — a fix must be repeated. **project**

**Check 6 — copied screen parts**
27. `BuildDataViewer.tsx` — eight tabs each repeat the same heading, Load button, error and table — they can drift apart — one panel for all. Large. **project**
28. `LookupSelects.tsx` — Club, Grade, Rank and Event type dropdowns repeat the same loading code — one dropdown for all four. **project**
29. Two sets of filter boxes, `DataTableShared.tsx` and `src/ui/shared` — they look different already, and Summary exists as both a single and a multiple choice — keep one set. **move**
30. Pill buttons built four times: `GroupToggle`, `PeriodToggle` (`RankingsPageClient.tsx`), `ScoreTypeToggle`, `AppViewSwitch` — one toggle. **move**
31. Tab rows typed in `BuildDataViewer.tsx:37`, `ConstantsViewer.tsx:26`, `PipelineTable`, `PipelineHistoryTab`, `DataflowTabs` though `AppTab` exists — one tab row. **project**
32. `AkbcDaysPanel`, `TrackedPlayersPanel`, `PipelineRunsPanel` — three copies of one table shape — one table. **project**
33. Small copies: "Summary" badge (`HomePageClient.tsx:558`, `ResultsHistory.tsx:396`), "Clear filters" button (`HomePageClient.tsx:334`, `PlayerPageClient.tsx:83`), loading text
    and error box (`PlayerPageClient.tsx:189`, `SessionPageClient.tsx:127`) — one of each. **project**

**Check 7 — hardcoded lists and addresses**
34. `BuildDataViewer.tsx:296`, `HomePageClient.tsx:544`, `SessionPageClient.tsx:142` — the nzbridge results link typed three times though `NZB_ORIGIN` exists — if the site changes its
    address, links break one by one — one function for the link.

**Check 9 — schema**
35. `scripts/schema.sql`, `xlg_logging` — has 6 columns, but the shared logging writes 12 — a new database built from the file couldn't store log entries. The
    existing databases were not checked — bring the file into line with the real table.

### Items 3–8 (renames), 16, 18–22, 34 — applied
- **Results routes** (`api/players/[id]/results`, `api/sessions/[id]/results`) — send the database names; the score arrives once as `re_score_value`;
  `?partner_id=` is now `?plid2=`
- **Player and session pages** (`PlayerPageClient`, `ResultsHistory`, `PartnersTable`, `PerformanceChart`, `SessionPageClient`, both `page.tsx`),
  `isCountedResult`, `ScoreTypeSelects` — read those names; `plid`, `plid2`, `seid`
- **Tracked tick** — route moved from `all-results` to `tracked`, sends `pl_tracked`; `PlayersAdmin`, `BuildDataViewer` to match
- **`countPartners`** (was `buildAllPartnerStats`), **`a1_score_avg`** (was `a1_avg_pct`), filter names in `BuildDataViewer` and `HomePageClient`
- **`constants.ts`** — new: `IS_DEV`, `CHART_MAX_DATE_LABELS`, `TOURNAMENT_GROUP_ALL`, `PIPELINE_STEPS`, `AKBC_IMPORT_STEP_NAME`, `PLAYER_SEARCH_MIN_LETTERS`,
  `PLAYER_SEARCH_CLOSE_DELAY_MS`, `NO_PLAYER_NZB_SORT_VALUE`, `RANKING_SESSIONS_MIN_OPTIONS` (and `_XIMP`, `_PARTNER`, `_PARTNER_XIMP`), `RANKING_DEFAULT_SCORE_TYPE`; all
  listed on the `/owner` Constants tab
- **New files** — `nzbSessionUrl.ts`; `rankingDefaults.ts` (moved out of `RankingsPageClient`, so the route can use it too)
- **Pipeline files** — every step number comes from `PIPELINE_STEPS`; `START_STEP` removed
- **Checked on local** — old and new queries compared: 13,961 results of 27 tracked players and 6,757 results of 200 sessions. The same, except results with an
  unknown score type: the player page showed 0.00, now shows the stored score (still left out of the averages)

### Items 1, 2, 9, 10, 15, 35, 36, 37 — applied
- **`api/admin/players/[id]/tracked/route.ts`** (9, 36) — saves with the shared `table_update` instead of `table_query` + `isupdate`: always reaches the
  database and clears the remembered player reads; a failed save now answers with the error; the log names `tpl_players`
- **`PlayersAdmin.tsx`** (36, 37) — shows "Tracked tick not saved: …"; keeps the list when the server answers with an error. **`HomePageClient.tsx`** (37) — keeps the list
- **`api/admin/players/route.ts`** (10) — both reads always fresh
- **`BuildDataViewer.tsx`** (15) — years from this year back to the year of `EARLIEST_DATA_DATE`
- **`api/scrape/ts2/route.ts`** (1) — DELETE removed
- **`scripts/schema.sql`** (35, 2) — `xlg_logging` has all 13 columns; `wk_s1_sessions`, `wk_s2_results` with their sequences and constraints
- **Staging names** (2) — changed everywhere in `src`. Rows already in the pipeline log keep the old names in their input / output table columns

### Item 39 — applied
- **`api/build/import-akbc-page/route.ts`**, **`api/admin/players/[id]/tracked/route.ts`** — answer 403 and save nothing unless `IS_DEV`
- **`constants.ts`**, **`ConstantsPage.tsx`** — new `LOCAL_ONLY_MESSAGE`, the wording of that answer

### #reinstall
- **`package-lock.json`** — rs7-shared 2.1.105 → 2.1.108 (commit 4638698a)

## Testing
Items 3–8, 16, 18–22 and 34. Nothing should look different unless it says so.
- [ ] 5 — http://localhost:4040, Players tab: the average percentages show
- [ ] 6 — Open a player: Player History, Partners and the graph show dates, partners, events and scores; "Export all data" has every column filled
- [ ] 6 — Click a partner: the partnership page opens with the right results
- [ ] 6 — Open a session from Player History: the player's row is highlighted, both names and scores show
- [ ] 7 — Home > Sessions tab: the Tournament filter works; Player History: the Event filter works
- [ ] 16, 18 — Home > Rankings tab: opens on MP, All and "≥ 30"; the A / B / C / All buttons work
- [ ] 19 — http://localhost:4040/owner/pipeline, History tab: AKBC days, Tracked players and Pipeline runs all list as before
- [ ] 20 — Rankings: typing two letters in the player filter still suggests names
- [ ] 21 — http://localhost:4040/owner/builddata, Sessions tab: the day filter lists Monday to Sunday
- [ ] 22 — The Run ID column still shows locally on Home > Sessions tab
- [ ] 34 — Open a session: "View on nzbridge" opens the right page
- [ ] 2 — After the SQL has run on local: http://localhost:4040/owner/builddata, ts1 and ts2 tabs load (empty is fine after a Start Run)
- [ ] 2 — The next import: Start Run, then the AKBC bookmark, work as usual
- [ ] 9, 10 — http://localhost:4040/owner/players: turn one tick on, off and on again, reload the page: it shows the last setting
- [ ] 15 — http://localhost:4040/owner/builddata, Sessions tab: the year list shows 2027, 2026, 2025 and 2024
- [ ] 1, 35, 36, 37 — nothing to test: type-check and build only (36 and 37 show only when the server fails)
- [ ] 39 — On local, the tracked tick (test 9, 10) and the next bookmark import (test 2) still work

## Declined

- logging — src/ui/home/HomePageClient.tsx — `catch (err) { console.error(err) }` (Players list, Sessions list)
- logging — src/ui/shared/LookupSelects.tsx — `catch (err) { console.error(err) }` (ClubSelect, GradeSelect, RankSelect, EventTypeSelect)
- findings check 4 — pipelineScrape.ts — pipelineScrape/reselect without skipCache (item 13)
- findings check 5 — HomePageClient Sessions filter — RIGHT(se_tournament,1) differs from the statistics' default to C (item 17)
- findings check 5 — api/admin/players/route.ts, api/rankings/route.ts — page and rows-per-page reading (item 25)
- findings check 5 — api/build routes — OPTIONS answer; stats-player / stats-partner routes (item 26)
- findings check 6 — BuildDataViewer.tsx — eight tabs with the same panel (item 27)
- findings check 6 — LookupSelects.tsx — four dropdowns with the same loading code (item 28)
- findings check 6 — DataTableShared, src/ui/shared — two sets of filter boxes (item 29)
- findings check 6 — RankingsPageClient, ScoreTypeToggle, AppViewSwitch — pill buttons (item 30)
- findings check 6 — BuildDataViewer, ConstantsViewer, PipelineTable, PipelineHistoryTab, DataflowTabs — tab rows (item 31)
- findings check 6 — AkbcDaysPanel, TrackedPlayersPanel, PipelineRunsPanel — table shape (item 32)
- findings check 6 — HomePageClient, ResultsHistory, PlayerPageClient, SessionPageClient — Summary badge, Clear filters button, loading text, error box (item 33)
- findings check 4 — rs7-shared table_query / table_truncate — direct writes don't clear remembered reads; the database rarely changes (item 14)
- findings check 4 — build-viewer.ts, sessions.ts getSessionsByYear, players.ts getAllPlayers, api/scrape/ts1 and ts2 routes — Build Data Viewer reads without skipCache (item 11)
- findings check 4 — statsCompute.ts, players.ts countPartners — pipeline log counts without skipCache (item 12)
- 40 — src/app/api/build/tracked-missing/route.ts — same IS_DEV check as 39 (user, 2027-01-02: not concerned about strangers changing the data)
