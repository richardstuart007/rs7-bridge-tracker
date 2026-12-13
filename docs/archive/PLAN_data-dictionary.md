# PLAN_data-dictionary — rs7-bridge-tracker

## Title
Data dictionary redesign: one explicit name per element across every table; club numbers (club_nzb) replace club names outside tcl_clubs

## Background
- The rule (user, 2026-12-12): "Every element must be named the same on each table if they represent the same thing, not differently." The user then asked for "a total redesign to make things explicit".
- Club: nzbridge keeps the club label from upload time (AKBC: "Auckland" → "Remuera Bowls & Bridge Inc" → "RBB Auckland"), so matching by name breaks whenever a club is renamed.
  - Investigated 2026-12-12 (pages pasted by the user): results rows and player history rows show the club as **plain text only**. A club number appears only in the Club filter dropdown (`<select name="mp_filter_club">`, every club number with its **current** name) and in the AKBC search URL (`mp_filter_club=106`).
  - The user's ruling: "it should not use the club name at all".
- **No tables are renamed** (user, 2026-12-12). Only columns are renamed.
- Out of scope: `xlg_logging` (owned by rs7-shared). `ts0_scraped` is in schema.sql but not in the locallocal database, and nothing in src uses it (to confirm: remove it from schema.sql?).

## Data dictionary rules
- The `_nzb` suffix means "nzbridge's own number for this thing": `club_nzb`, `player_nzb`.
- **`run_id`** is nzbridge's own name for a session number (`results.html?run_id=N`), so it stays `run_id` (user, 2026-12-12: "session is a new made up name").
- Our own ids keep the `<id>` form: `plid`, `seid`, `paid`, `reid`, `pipid`, …
- An element has one name in every table, behind that table's prefix.

## Decisions
1. **AGREED:** primary key of `tcl_clubs` moves to `cl_club_nzb`; `cl_club` stops being unique (160 "Waiheke" and 173 "2020 Waiheke" are different clubs).
2. **AGREED:** constant `BRIDGE_CLUB_ID` → `AKBC_CLUB_NZB`.
3. **AGREED:** a "no club" row in `tcl_clubs`, held in constants; every player (and session) with no club gets its number.
   - **CHANGED during #code (2026-12-12): value 0.** 998 is already taken on locallocal (998 = "Taranaki Bridge Congress", 26 sessions; 999 = "Kawerau", 3 sessions; both numbered locally, not in nzbridge's dropdown). The user chose **0**. Originally agreed: value **998** (mirrors the existing pseudo-club "Archive" = 997, 1,015 players), name **"No club"**, constant **`NO_CLUB_NZB`**. Also a constant `ARCHIVE_CLUB_NZB = 997` replacing the `'Archive'` literal in players.ts.
4. **AGREED:** `pl_nzb` → `pl_player_nzb` (explicit).
5. **AGREED:** grade, rank and event type stay stored as names.
6. **AGREED:** all DD renames are in this plan.

## Open questions (to agree before #code)
- Q1. **AGREED (2026-12-12): store `NO_CLUB_NZB`; `se_club_nzb` NOT NULL.** A tracked session whose club label doesn't match the dropdown (renamed non-AKBC club): store `NO_CLUB_NZB` (proposed; `se_club_nzb` becomes NOT NULL) or NULL.
- Q2. **AGREED (2026-12-12): yes.** When the AKBC search sees a session stored as `NO_CLUB_NZB`, set it to `AKBC_CLUB_NZB` (proposed: yes).
- Q3. **AGREED (2026-12-12): append at the end for now** (plain ADD COLUMN). Column position for replaced columns (e.g. `pl_club_nzb` in `pl_club`'s place: backup / drop / recreate / copy-back SQL) or appended at the end (plain ADD COLUMN). Renames keep their position either way.
- Q4. **AGREED (2026-12-12): yes.** Rename the stale index/constraint names (`ts10_nzb_missing_sessions_*`, `ts9_nzb_results_*`, `tcl_clubs_cl_nzb_key`, `uq_pl_nzb`) to match (proposed: yes).
- Q5. **AGREED (2026-12-12):** every column in the table below is agreed.
- Q6. **AGREED (2026-12-12): drop both, and remove the cleanup route.** `re_percentage` (only used by the cleanup route) and `re_vp` (unused) look like leftovers from before `re_score`: drop them (proposed)? The cleanup route also deletes rows in code (`DELETE FROM tre_results WHERE re_percentage < 0`), which the project rules don't allow; it would go with them.
- Q8. **AGREED (2026-12-12): keep `pip_run_id`.**
- Q7. **AGREED (2026-12-12): update both to be correct** — `src/lib/Data flow.md` rewritten to the new columns; `ts0_scraped` removed from schema.sql (it isn't in the database). `src/lib/Data flow.md` is an old document describing columns that no longer exist (`re_imp_score`, `re_plid`, `re_partner_plid`). Delete or update it? (Documentation: needs its own agreement.)

## Every column (locallocal, 2026-12-12) → new name
Status: **A** = agreed, **P** = proposed (to agree), blank = unchanged.

| Table | Column now | New | Status | Note |
|---|---|---|---|---|
| tcl_clubs | cl_nzb | cl_club_nzb | A | primary key, NOT NULL |
| tcl_clubs | cl_club | cl_club | | the only place a club name is stored |
| tpl_players | pl_plid | | | |
| tpl_players | pl_name | | | |
| tpl_players | pl_nzb | pl_player_nzb | A | 84 uses in 23 files |
| tpl_players | pl_club (name) | pl_club_nzb (integer) | A | blank → NO_CLUB_NZB |
| tpl_players | pl_rank, pl_grade | | A (stay names) | |
| tpl_players | pl_rating, pl_a_points, pl_b_points, pl_c_points, pl_tracked | | | |
| tse_sessions | se_seid, se_date, se_day_of_week, se_tournament, se_event_type, se_is_summary | | | |
| tse_sessions | se_run_id | | A (stays) | nzbridge's own name |
| tse_sessions | se_name | se_event_name | A | matches s1_event_name (user "yes", 2026-12-12) |
| tse_sessions | se_scoring | se_score_type | A | user, 2026-12-12: "s1_score_type is good, change tse and ta1" (38 uses in 12 files) |
| tse_sessions | se_club | dropped | A | the name comes from tcl_clubs by se_club_nzb |
| tse_sessions | se_club_nzb | | | |
| tre_results | re_reid, re_seid, re_paid | | | |
| tre_results | re_score | re_score_value | A | user, 2026-12-12: "s2_score_value is good, change the other tables to match" (24 uses in 10 files) |
| tre_results | re_percentage, re_vp | dropped | A | user, 2026-12-12: "yes". The cleanup route (/api/build/cleanup, DELETE in code) is removed with them |
| tpa_partners | pa_paid, pa_plid1, pa_plid2 | | | |
| ta1_player_stats | a1_a1id, a1_plid, a1_group, a1_sessions, a1_avg_rank, a1_group_total, a1_pct_rank | | | |
| ta1_player_stats | a1_scoring | a1_score_type | A | |
| ta1_player_stats | a1_avg, a1_stddev | a1_score_avg, a1_score_stddev | A | user, 2026-12-12: "Says what is averaged...ok" |
| ta2_partner_stats | a2_a2id, a2_paid, a2_group, a2_sessions, a2_avg_rank, a2_group_total | | | |
| ta2_partner_stats | a2_scoring | a2_score_type | A | user "yes", 2026-12-12 |
| ta2_partner_stats | a2_avg, a2_stddev | a2_score_avg, a2_score_stddev | A | as a1 |
| ts1_sessions | s1_s1id, s1_date, s1_is_summary, s1_event_name, s1_event_type, s1_tournament | | | |
| ts1_sessions | s1_run_id | | A (stays) | |
| ts1_sessions | s1_score_type | | A (stays) | the DD name for MP/VP |
| ts1_sessions | s1_club | | | the label as scraped (staging only) |
| ts1_sessions | – | s1_club_nzb (new) | A | AKBC search → 106; tracked → dropdown match |
| ts2_results | s2_s2id, s2_plid1, s2_plid2 | | | |
| ts2_results | s2_run_id | | A (stays) | |
| ts2_results | s2_score_value | | A (stays) | the DD name for a score |
| tpip_pipelinelog | pip_run_id | | A (stays) | our pipeline run number; kept (user, 2026-12-12) |
| tpip_pipelinelog | pip_pipid, pip_step, pip_batch, pip_sub_step, pip_sub_sub, pip_step_name, pip_input_table, pip_input_recs, pip_output_table, pip_output_recs, pip_duration_ms, pip_created, pip_to_date | | | |
| tet_event_types / tgr_grades / trk_ranks | et_etid, et_event_type / gr_grid, gr_grade / rk_rkid, rk_rank | | | |

## Code follows the DD
- Every variable, prop, JSON field, URL param and SQL alias holding one of the renamed values takes the new DD name (e.g. the bookmark/route JSON field `nzb` → `player_nzb`, ). That includes the bookmarklet scripts, so 1e / 2e must be re-copied afterwards.
- Constants: `BRIDGE_CLUB_ID` → `AKBC_CLUB_NZB`; new `NO_CLUB_NZB`, `ARCHIVE_CLUB_NZB`; `NZB_CLUB_NAME_ALIASES` and `CLUB_TRANSLATIONS` removed.
- Before #code, the full code rename list (old → new identifier, per file) is shown in chat for agreement, then applied.

## Code rename list (2026-12-12, to agree)
### Tier 1: database column names in code (every reference changes with the column)
| Old | New | Files |
|---|---|---|
| cl_nzb | cl_club_nzb | buildSteps, pipelineScrape, schema.sql |
| cl_club (as key / join by name) | join by cl_club_nzb | buildSteps, lookup, pipelineScrape, LookupSelects, ConstantsPage |
| pl_nzb | pl_player_nzb | 23 files (admin/players, tracked-players, players/correct, players/merge, players/[id]/results, rankings, scrape/* (5), sessions/[id]/results, pipelineScrape, players, BuildDataViewer, PlayersAdmin, HomePageClient, ConstantsPage, PlayerPageClient, RankingsPageClient, SessionPageClient, NumberFilterInput) |
| pl_club (name) | pl_club_nzb + join tcl_clubs for the name | admin/players, rankings, lookup, players, BuildDataViewer, PlayersAdmin, HomePageClient, ConstantsPage, PlayerPageClient, RankingsPageClient |
| se_scoring | se_score_type | players/[id]/results, buildSteps, sessions, statsCompute, constants (TOURNAMENT/score SQL), BuildDataViewer, PipelineTable, sections, HomePageClient, ConstantsPage, SessionPageClient |
| se_name | se_event_name | backfill-finals/test, players/[id]/results, buildSteps, sessions, BuildDataViewer, HomePageClient, ConstantsPage, FilterName |
| se_club | removed; name by join on se_club_nzb | players/[id]/results, buildSteps, sessions, BuildDataViewer, HomePageClient, ConstantsPage |
| re_score | re_score_value | players/[id]/results, sessions/[id]/results, build-viewer, buildSteps, statsCompute, constants, BuildDataViewer, sections, ConstantsPage, SessionPageClient |
| re_percentage | removed with /api/build/cleanup | cleanup route |
| a1_scoring / a2_scoring | a1_score_type / a2_score_type | admin/players, rankings, build-viewer, players, statsCompute, BuildDataViewer, PipelineTable, sections, PlayerPageClient |
| a1_avg, a1_stddev / a2_avg, a2_stddev | a1_score_avg, a1_score_stddev / a2_score_avg, a2_score_stddev | admin/players, rankings, build-viewer, players, statsCompute, BuildDataViewer, PipelineTable, PlayerPageClient, RankingsPageClient |
| BRIDGE_CLUB_ID | AKBC_CLUB_NZB | nzb-by-date (discover + raw), pipelineScrape, akbcBookmarklet, constants, PipelineTable, ConstantsPage |
| NZB_CLUB_NAME_ALIASES, clubNameCaseSql | removed | buildSteps, constants, sections, ConstantsPage |
| CLUB_TRANSLATIONS, normaliseClub | removed (replaced by the dropdown parser) | parseHtml |

### Tier 2: derived names (variables, props, JSON fields, URL params) — AGREED in this plan (user, 2026-12-12: "add tier 2 changes to the plan")
| Old | New | Where |
|---|---|---|
| `nzb` (a player number field: ParsedPlayer.nzb, upsertPlayer data.nzb, tracked-players JSON, bookmarklet) | `player_nzb` | ~20 files (parseHtml 11, players 9, players/correct 8, …) |
| `scoring` (variables, props, `?scoring=` URL param, ScoringTypeSelects) | `score_type` | ~17 files, ~150 uses (RankingsPageClient 34, PlayerPageClient 20, PartnersChart 19, PerformanceChart 17, …) |
| `ScoringTypeSelects` (component file + exports) | `ScoreTypeSelects` | ui/shared + its importers |
| `club` (a club **name** that becomes a number) | `club_nzb` where it now holds the number; `club` only where it is the name read from tcl_clubs | parseHtml, players, lookup, filters |

## Plan
- [x] Agree Decision 3's value/name, Q1–Q8, and every column name (2026-12-12)
- [x] Code rename list (identifiers per file) shown in chat and agreed (Tier 1 + Tier 2, 2026-12-12)
- [x] Schema SQL in chat; the user runs it on **locallocal** only and confirms: column renames, the tcl_clubs key change + "No club" row, `pl_club` → `pl_club_nzb` (filled from tcl_clubs by name, blank → NO_CLUB_NZB), drop `se_club` (and Q6 columns), add `s1_club_nzb`, index renames (Q4)
- [x] `scripts/schema.sql` updated to match
- [x] `constants.ts` + Constants page: the constant changes above
- [x] `parseHtml.ts`: new parser for the `mp_filter_club` dropdown → `[{ club_nzb, club }]` (names trimmed); `CLUB_TRANSLATIONS` / `normaliseClub` removed
- [x] Every page import refreshes `tcl_clubs` from the dropdown (upsert by `cl_club_nzb`; never deletes; never touches NO_CLUB_NZB / ARCHIVE_CLUB_NZB)
- [x] Import sets `s1_club_nzb`: AKBC search → `AKBC_CLUB_NZB`; tracked → match the row's label against **tcl_clubs** (refreshed from the dropdown first, so it holds every current name plus the locally numbered clubs 997–999; user choice 2026-12-12); no match → `NO_CLUB_NZB`
- [x] Build Sessions: `se_club_nzb` from `s1_club_nzb`; the AKBC fix-up per Q2; `clubNameCaseSql` removed
- [x] Players: `pl_club_nzb` from the dropdown match (`upsertPlayer`); `populateClubs` / `mergeClubs` (lookup.ts) made number-based or removed
- [x] Tier 2: `nzb` → `player_nzb`, `scoring` → `score_type` (incl. the `?scoring=` URL param, which breaks old saved links), `ScoringTypeSelects` → `ScoreTypeSelects`, `club` → `club_nzb` where it holds the number
- [x] Every page and route updated to the new column names; club shown by joining `tcl_clubs` on the number; club filters keyed by the number, labelled with the name
- [x] Dataflow text (sections.tsx) updated; `src/lib/Data flow.md` rewritten to the current columns; `ts0_scraped` removed from schema.sql
- [x] `npx tsc --noEmit` and the build clean
- [x] Delete unused components (user, 2026-12-12: "any component which is not used should be deleted"). Found by grepping every `.tsx` outside `src/app` for importers:
  - `src/ui/admin/TrackedPlayers.tsx` (whole file; nothing imports it)
  - `src/ui/player/PartnersChart.tsx` (whole file; nothing imports it)
  - `src/ui/shared/FilterSeid.tsx` (whole file; nothing imports it), plus the `WIDTH_SEID` constant only it used (constants.ts + its Constants page import/entry)
  - `MyBarChart` in `src/ui/graphs/graph_charts.tsx` (exported, never used; `MyLineChart` in the same file stays)
  - Constants page: remove the `PartnersChart` / `FilterSeid` consumer-description entries and the `PartnersChart.tsx: PartnersChart` items in the BACK_KEY and CHART_TOP_N_PRESELECTED consumer lists
  - Kept: the routes `TrackedPlayers` called (`/api/admin/players`, `/api/scrape/discover/nzb-by-flagged`) are used elsewhere, or are the manual curl routes kept on purpose
- [x] 1e bookmark, very busy days (user, 2026-12-13: "the database does not have to be absolutely complete… just processes the ones with master points"). Found on 2026-10-15: the `mp_exclude_zero=y` search also returned 100 rows, so the click stopped
  - `akbcBookmarklet.ts`: when the master-points search reaches `NZB_SEARCH_ROW_CAP`, no longer stop. Load every session it lists (each from its own page, as now) and carry on to the next day, as for any other busy day. No "incomplete" marking (user, 2026-12-13)
  - Update the busy-day help text in `PipelineTable.tsx` and the header NOTES / CHANGE HISTORY
  - The bookmark must be re-copied afterwards; the same "Gap from" date (2026-10-08) carries on from 2026-10-15
- [x] 1e: skip stored sessions quickly (user, 2026-12-13: "the sessions which have been already processed are taking too long"). Proposed, awaiting #code. Measured: a stored session costs 5–8 s of import plus the 5 s pause and fetch
  - Busy day: post the day's run_ids to the app first, via new `getStoredRunIds` (stricter than `batchCheckMissing`: built, with results and a known club); fetch only the missing ones; show the rest as "already stored"
  - Normal day: the day's search is still fetched; `importAkbcPage` skips the staging writes for run_ids already stored
  - Sessions stored with `se_club_nzb = NO_CLUB_NZB` are not skipped, so the club fix-up still works
- [x] Bug (user, 2026-12-13): the tcl_clubs refresh fails on every import — `column reference "cl_club" is ambiguous`. Proposed, awaiting #code: in `src/lib/clubs.ts` `refreshClubsFromPage`, `WHERE cl_club IS DISTINCT FROM …` → `WHERE tcl_clubs.cl_club IS DISTINCT FROM …` (Postgres needs the table name here, because EXCLUDED has the same column). Fix before running 2e, which matches club labels against tcl_clubs
- [x] Bookmark delay set on the page (user, 2026-12-13: "on the page it can be overridden to what i want for testing"). Proposed, awaiting #code
  - `/owner/pipeline` rows 1e and 2e: a "Delay (s)" box (`MyInput`, StepRow's `extra` slot, one shared component), pre-filled from `NZB_BOOKMARKLET_DELAY_MS` (stays 5 s); the value goes into the copied bookmark via `?delay_ms=` on the two bookmarklet routes
  - Minimum 1 s (agreed, user 2026-12-13): `NZB_BOOKMARKLET_DELAY_MIN_MS = 1_000`, a new constant; a lower value is raised to it; blank or invalid → the default
  - The delay is fixed in a bookmark when copied, so a new value means copying again
- [x] 1e: check the database before searching nzbridge, and skip days already done, with an override (user, 2026-12-13). Proposed, awaiting #code
  - Which days to skip: A agreed (user, 2026-12-13). (A) days 1e has already searched, from the step 1 "Import AKBC <day>" log rows; or (B) any day with at least one AKBC session stored. B misses sessions on days where 2e stored only some (2026-10-14 had 1 of 3)
  - The first day of each click is always searched, so a busy day that failed part-way is completed
  - Override: a "Re-check done days" tick box in row 1e, off by default, fixed in the bookmark when copied
  - Only the gap-fill bookmark gains: the normal one starts after the latest stored day
- [x] AKBC Summary: missing days are hard to find (user, 2026-12-13: "not in date order, it is in batch order"). Proposed, awaiting #code
  - JobsTable: sort step 1 rows by the day in `pip_step_name`, newest first, then batch; other steps unchanged
  - AKBC tab: an "AKBC days" table, one row per calendar day newest first (day, weekday, sessions stored, last searched by 1e), from tse_sessions and the step 1 log rows, with days never searched and with no sessions highlighted. The log alone can't show them: a day with no sessions, or never searched, has no log row
- [x] Bookmarks that never need re-copying (user, 2026-12-13: "update the bookmark when i do the click of run?"). A web page cannot edit browser bookmarks. Proposed, awaiting #code
  - The 1e / 2e bookmarks become short loaders: each click fetches the current script from the app and runs it, so code changes apply at once
  - Run in row 1e / 2e saves that row's settings (delay, gap from, re-check) in the app; the next click uses them. A copy button remains for the first install
  - A finished gap fill clears "Gap from", so the next click is the normal catch-up
  - Checked (user, 2026-12-13): eval works on nzbridge (test bookmark showed "RS7 test: 2"), so the full loader version. Was: nzbridge's page must allow running fetched code (`eval`). If not: the bookmark keeps its code and fetches only the settings, so it is re-copied only when the code changes
  - Proposed table `tbm_bookmarks`: `bm_bookmark` (akbc / tracked, primary key), `bm_delay_ms`, `bm_from`, `bm_recheck`. Agreed (user, 2026-12-13): the table. Was: where the settings are kept (a small DB table, or server memory, which resets to the defaults on restart)
- [x] Default bookmark delay 1 s (user, 2026-12-13: "it seems to work fine"): `NZB_BOOKMARKLET_DELAY_MS` 5_000 → 1_000 in constants.ts; the minimum stays 1 s. A row already saved in tbm_bookmarks keeps its own delay. Approved (user, 2026-12-13); to be made once the running 2e has finished, as a constants change recompiles the running app
- [x] Re-copy the 1e / 2e bookmarks one last time, with "Copy bookmark"
- [x] Prod is not changed by this plan (user, 2026-12-12: "Prod will be copied and replaced from local when local is correct. Forget about prod")
- [x] **Commit together with the user-screens work (user, 2026-12-13: "I want to roll them into one plan and commit together").** Replaces the earlier decision to commit this plan on its own: nothing has to be undone or rebuilt, and #commit stages everything as usual. The finished part of PLAN_user-screens-and-native is now in this plan (steps below, Changes, Testing); what was left is in PLAN_native-data-and-follow-ups, which stays open. At #commit, choose PLAN_data-dictionary.
- [x] User screens (from the other session, 2026-12-13):
  - partnership page: scoring toggle, and averages over every tournament type
  - session page: event name, club and tournament type; XIMP not shown as a percentage
  - Partners tab: one row per partner, replacing All Partners History
  - My players: a star kept in the browser; Tracked is now owner-only
  - Home tab: player search, My players and the 10 latest sessions; the other tabs load when opened
  - session dates no longer show one day early on the local PC; `se_date` stays a DATE holding the NZ calendar date
  - dropped by the user: protecting the open API routes, and a coverage note on Rankings
- [x] **13 sessions on club 0 (found 2026-12-13; user: yes to 106 and to recognising the name; done on locallocal):** interclub sessions, March to August 2026, loaded by 2e with the label "Remuera Bowls & Bridge Inc", which matches no tcl_clubs name. Probably RBB Auckland (106): confirm, then set them to 106 on locallocal, and decide whether the label should map to 106 in code for future sessions
- [x] **Stored weekdays: run on locallocal by Claude at the user's request (2026-12-13), 7,451 rows, 0 left.** 7,451 rows (checked 2026-12-13) hold the day before `se_date`; the dates are right. #commit gate: confirm it has been run.
  UPDATE tse_sessions SET se_day_of_week = TO_CHAR(se_date, 'FMDay') WHERE se_day_of_week <> TO_CHAR(se_date, 'FMDay');
- [x] **#commit gate — confirmed 2026-12-14: prod replaced from locallocal and checked identical (14 tables, incl. tbm_bookmarks); weekday correction run first (user, 2026-12-12; also needs the new table `tbm_bookmarks` on prod):** before any #commit of this plan, ask the user to confirm the prod database has been updated (copied from locallocal), because the commit's push deploys code that needs the new schema. Do not commit until that is confirmed.

## Changes
### scripts/schema.sql
- tcl_clubs: `cl_nzb` → `cl_club_nzb` (NOT NULL, primary key `tcl_clubs_pkey`); `cl_club` is a plain name column; `tcl_clubs_cl_nzb_key` removed; seed row `(0, 'No club')`; a comment notes the local rows 0 and 997.
- tpl_players: `pl_nzb` → `pl_player_nzb` (index `uq_pl_player_nzb`); `pl_club` removed; `pl_club_nzb integer DEFAULT 0 NOT NULL` appended.
- tse_sessions: `se_scoring` → `se_score_type`, `se_name` → `se_event_name`, `se_club` removed, `se_club_nzb` NOT NULL; unique key renamed `tse_sessions_se_run_id_key`.
- tre_results: `re_score` → `re_score_value`; `re_percentage` and `re_vp` removed.
- ta1/ta2: `_scoring` → `_score_type`, `_avg` → `_score_avg`, `_stddev` → `_score_stddev`; unique keys renamed to match.
- ts1_sessions: `s1_club_nzb integer DEFAULT 0 NOT NULL` appended; `ts10_nzb_missing_sessions_*` → `ts1_sessions_pkey` / `ts1_sessions_s1_run_id_key`.
- ts2_results: `ts9_nzb_results_*` → `ts2_results_pkey` / `ts2_results_s2_run_id_s2_plid1_s2_plid2_key`.
- `ts0_scraped` block removed (not in the database, unused).

### src/lib/constants.ts, src/ui/owner/ConstantsPage.tsx
- `BRIDGE_CLUB_ID` → `AKBC_CLUB_NZB`; new `NO_CLUB_NZB = 0` and `ARCHIVE_CLUB_NZB = 997`; `NZB_CLUB_NAME_ALIASES` removed. Constants page entries, descriptions and consumer lists updated (ScoringType → ScoreType names).
- Not renamed (outside the agreed list): `SCORING_TYPES`, `WIDTH_SCORING`, `WIDTH_NZB`.

### src/lib/scrape/parseHtml.ts
- `CLUB_TRANSLATIONS` / `normaliseClub` removed. New `cleanClubLabel` (collapse whitespace, trim) and `parseClubOptions(html)` reading `select[name="mp_filter_club"]` into `{ cl_club_nzb, cl_club }[]` (numeric values only).
- `ParsedPlayer.nzb` → `player_nzb`.

### src/lib/clubs.ts (new)
- `refreshClubsFromPage` upserts tcl_clubs from the page's club dropdown (UNNEST upsert by `cl_club_nzb`, skips NO_CLUB_NZB / ARCHIVE_CLUB_NZB, never deletes) and clears the tcl_clubs cache.
- `getClubNzbByLabel` (lowercased name → number, skipCache) and `matchClubNzb` (no match → NO_CLUB_NZB).

### src/lib/actions/pipelineScrape.ts, src/app/api/build/import-akbc-page/route.ts
- Every page import refreshes tcl_clubs first. `persistSessionsFromPage` / `scrapeRunId(s)` take an optional `club_nzb`: AKBC searches pass `AKBC_CLUB_NZB`, tracked pages match each label against tcl_clubs. `s1_club_nzb` is written to ts1_sessions.
- `importAkbcPage` takes `group` ('akbc' | 'tracked'); the route passes it.

### src/lib/actions/buildSteps.ts
- Build Sessions copies `s1_club_nzb` → `se_club_nzb` (no club-name CTE; `clubNameCaseSql` removed), then fixes up sessions stored as NO_CLUB_NZB when ts1 now knows the club, and logs a 'W' per unmatched club label.

### src/lib/actions/lookup.ts
- `populateClubs` / `mergeClubs` removed (no callers; name-based).

### src/lib/actions/players.ts
- `upsertPlayer` writes `pl_club_nzb` from the label match; `data.nzb` → `data.player_nzb`. `getPlayerByName` orders Archive last by `ARCHIVE_CLUB_NZB`.
- `getPlayerById` / `searchAllPlayers` now `table_query` with `LEFT JOIN tcl_clubs` so `cl_club` comes back for display.
- Renamed: `getPlayerByNzb` → `getPlayerByPlayerNzb`, `getPlayersWithoutNzb` → `getPlayersWithoutPlayerNzb`, `byNzb` → `byPlayerNzb`.

### src/lib/actions/sessions.ts
- Filters `score_type` / `club_nzb` (on `se_club_nzb`); rows carry `se_club_nzb` plus `cl_club` from a tcl_clubs lookup.

### src/lib/scrape/nzbridge.ts, src/app/api/players/correct/route.ts, src/app/api/build/tracked-players/route.ts, src/lib/akbcBookmarklet.ts
- `nzb` → `player_nzb` (incl. the correct route's POST body and the tracked-players JSON read by the 2e bookmarklet — re-copy 1e / 2e).

### API routes (admin/players, rankings, players/[id]/results, sessions/[id]/results, scrape/ts1, scrape/*, players/merge, backfill-finals/test)
- New column names throughout; club name via `LEFT JOIN tcl_clubs ON cl_club_nzb = …`; URL params `?score_type=`, `?player_nzb=`, `?club_nzb=` (numbers), `?player_nzb1/2=`. CHANGE HISTORY entries added.

### src/app/api/build/cleanup/route.ts
- Deleted (only user of `re_percentage`; deleted rows in code).

### src/ui/shared/ScoringTypeSelects.tsx → ScoreTypeSelects.tsx, src/ui/shared/LookupSelects.tsx
- File and exports renamed (ScoreTypeSelect / ScoreTypeToggle / ScoreTypeMultiSelect / formatScoreValue / scoreTypeAvgLabel).
- `ClubSelect` options are `{ value: String(cl_club_nzb), label: cl_club }`, so club filters hold numbers.

### UI pages (HomePageClient, RankingsPageClient, PlayerPageClient, PartnersTable, PartnersChart, PerformanceChart, SessionPageClient, PlayersAdmin, BuildDataViewer, Ts1Table, FilterName, NumberFilterInput)
- `scoring` → `score_type` (state, props, `?scoring=` → `?score_type=`); club filters keyed by number (`filter_club_nzb`, `filter_pl_club_nzb`, `filter_se_club_nzb`) and displayed via `cl_club`; `filter_nzb` → `filter_player_nzb`; `filter_se_name` → `filter_se_event_name`; Ts1Table gains an `s1_club_nzb` filter column.

### src/ui/admin/PipelineTable.tsx, src/ui/dataflow/sections.tsx
- Build Sessions text describes the `s1_club_nzb` copy and the NO_CLUB fix-up instead of the club-name aliases.

### src/lib/Data flow.md
- Rewritten for the current flow (bookmarklet imports, staging → build → stats) and the new column names.

### Checks
- `npx tsc --noEmit` and `npm run build` clean (the build regenerated `.next/types`, which still listed the deleted cleanup route).

### Unused components deleted (user, 2026-12-12)
- `src/ui/admin/TrackedPlayers.tsx`, `src/ui/player/PartnersChart.tsx`, `src/ui/shared/FilterSeid.tsx` deleted (`git rm`; nothing imported them).
- `src/ui/graphs/graph_charts.tsx`: `MyBarChart` removed, with the imports only it used (`useRef`, `Bar`, `BarElement`). `MyLineChart` stays.
- `src/lib/constants.ts`: `WIDTH_SEID` removed (only FilterSeid used it).
- `src/ui/owner/ConstantsPage.tsx`: `WIDTH_SEID` import/entry, the `PartnersChart` / `FilterSeid` descriptions, and the `PartnersChart` consumers of BACK_KEY / CHART_TOP_N_PRESELECTED removed.
- `src/ui/shared/FilterRunId.tsx`: header no longer refers to FilterSeid.
- `npx tsc --noEmit` and `npm run build` clean.

### locallocal database (2026-12-12)
- Schema SQL run by Claude at the user's request ("run it yourself on local"), in one transaction, with backups `bk1_tcl_clubs`, `bk1_tpl_players`, `bk1_tse_sessions`, `bk1_tre_results`, `bk1_ta1_player_stats`, `bk1_ta2_partner_stats`, `bk1_ts1_sessions`, `bk1_ts2_results` created first. Verified: columns and key names match schema.sql; 4,277 players on club 0 = the 4,277 with a blank pl_club before; every pl_club_nzb / se_club_nzb exists in tcl_clubs; tre_results and ta1 row counts unchanged.

### 1e bookmark, very busy days (2026-12-13)
- src/lib/akbcBookmarklet.ts: removed the check that stopped the click when the master-points search also returned 100 rows; its sessions are now loaded and the click carries on. Unused `ROW_CAP` and the NZB_SEARCH_ROW_CAP import removed; header updated.
- src/ui/admin/PipelineTable.tsx: 1e help and How to text say the same.

### Club refresh fix, stored-session skipping, delay box (2026-12-13)
- src/lib/clubs.ts: `tcl_clubs.cl_club` in the refresh's WHERE.
- src/lib/actions/pipelineScrape.ts: new `getStoredRunIds`; `importAkbcPage` skips an AKBC day page's stored sessions and returns `stored`.
- src/app/api/build/akbc-missing/route.ts: new — busy-day run_ids → `{ missing, stored }`.
- src/app/api/build/import-akbc-page/route.ts: reply adds `stored`.
- src/lib/akbcBookmarklet.ts: busy day fetches only missing sessions, stored ones show "already stored"; `delayMs` parameter; `bookmarkletDelayMs`.
- src/app/api/build/akbc-bookmarklet, tracked-bookmarklet: optional `?delay_ms=`, returned as `delay_ms`.
- src/lib/constants.ts, src/ui/owner/ConstantsPage.tsx: `NZB_BOOKMARKLET_DELAY_MIN_MS`.
- src/ui/admin/PipelineTable.tsx: `BookmarkDelayInput` (`MyInputNumeric`) in rows 1e and 2e, one shared value; help text.

### AKBC days table, Summary order, skipping done days (2026-12-13)
- src/lib/actions/pipelineScrape.ts: new `getAkbcDays` (calendar days from the first day 1d/1e searched to yesterday UTC) and `logAkbcDaySearched`; a page without sessions counts as "no sessions" only when it is a real results page (has the club dropdown).
- src/app/api/build/akbc-next-day: reply adds `done_days`. akbc-missing: takes `day`, logs the day when nothing is missing. import-akbc-page: optional `?day=`, logs a day with no sessions. akbc-bookmarklet: optional `?recheck=1`.
- src/lib/akbcBookmarklet.ts: gap fill skips done days (not the first of a click) unless `recheck`.
- src/ui/admin/PipelineTable.tsx: `AkbcDaysTable` on the AKBC tab; AKBC Summary rows newest day first; "Re-check done days" (`MyToggle`) shown when "Gap from" is set; help text.

### Bookmarks as loaders, settings in tbm_bookmarks (2026-12-13)
- locallocal: table `tbm_bookmarks` created; scripts/schema.sql has it.
- src/lib/actions/bookmarks.ts: new — read, save and advance the settings.
- src/app/api/build/bookmark-script, bookmark-loader, bookmark-gap: new routes. akbc-bookmarklet and tracked-bookmarklet deleted (replaced).
- src/lib/akbcBookmarklet.ts: `buildAkbcScript` / `buildTrackedScript` (were `build…Bookmarklet`) return the script; new `buildBookmarkLoader`; gap progress kept in the table, not the browser; `bookmarkletDelayMs` removed.
- src/ui/admin/PipelineTable.tsx: `BookmarkStepRow` for rows 1e and 2e (replaces `BookmarkDelayInput`); each has its own delay; help text.
- src/ui/owner/ConstantsPage.tsx, src/lib/constants.ts, src/lib/Data flow.md: descriptions updated.

### User screens and session dates (from the other session, 2026-12-13)
#### src/ui/shared/useMyPlayers.ts (new)
- The My players list: pl_plids kept in this browser's localStorage, shared by every component on the page.
#### src/ui/shared/MyPlayerStar.tsx (new)
- The star button that adds or removes a player.
#### src/ui/home/HomeStart.tsx (new)
- The new Home tab: player search, My players and latest sessions. The two lists are one component, LinkPanel.
#### src/ui/home/HomePageClient.tsx
- Home tab added and opened first; Players, Sessions and Rankings load when first opened.
- Tracked column, filter and green rows replaced by the star.
- Saved rank, grade and club filters are kept when their tab hasn't been opened.
#### src/ui/player/PlayerPageClient.tsx
- Partnership view: scoring toggle, starting on the type the pair plays most; averages at or below zero are no longer hidden.
- "All Partners History" is now "Partners"; the Tracked badge is now the star.
#### src/app/player/[id]/page.tsx
- Each player and partnership gets its own page state, so the partnership page shows its Back link.
#### src/ui/player/PartnersTable.tsx
- Rewritten: one sortable row per partner, worked out from results already loaded (no requests). Its filters, graph and CSV export are gone; Player History has the same rows.
#### src/ui/session/SessionPageClient.tsx
- Heading shows event name, club and tournament type; XIMP is no longer shown as a percentage.
#### src/ui/rankings/RankingsPageClient.tsx
- Tracked column, filters and dots removed. HeaderTypeahead is exported and reused as the home page search.
#### src/ui/shared/FilterPlid.tsx
- "Select tracked" is now "Select my players".
#### src/ui/shared/ScoreTypeSelects.tsx
- mostPlayedScoreType added.
#### src/lib/actions/players.ts
- getPartnerStats reads the 'all' group, so A and B events are counted.
#### src/lib/actions/sessions.ts
- getSessionById also returns the club name.
#### src/app/api/admin/players/route.ts
- ?plids= filter added, for My players.
#### src/lib/constants.ts, src/ui/owner/ConstantsPage.tsx
- MY_PLAYERS_STORAGE_KEY and HOME_LATEST_SESSIONS_LIMIT (10) added; WIDTH_TRACKED renamed WIDTH_MY_PLAYER; consumer lists updated.

#### Session dates (A9)
- src/lib/actions/sessions.ts: getSessionsPaged, getSessionById, getSessionsByYear and getRecentSessions return se_date as text (withDateText / toDateText). fixUnknownDays (not called anywhere) takes the day from the local date, not UTC.
- src/app/api/scrape/ts1/route.ts: s1_date returned as text.
- HomePageClient, HomeStart, SessionPageClient: show se_date as received.

### Default bookmark delay 1 s (2026-12-13)
- src/lib/constants.ts: `NZB_BOOKMARKLET_DELAY_MS` 5_000 → 1_000 (minimum stays 1 s)
- src/ui/admin/PipelineTable.tsx: tracked help says about 5 s per session (measured from the 2e run at 1 s), was 15–20 s
- 2e catch-up finished (batch 11, all 27 players). locallocal: 18,849 sessions, 384,450 results, no duplicates, none without results; 13 sessions on club 0, label "Remuera Bowls & Bridge Inc"

### Former club name, weekday and club data fixes (2026-12-13)
- src/lib/constants.ts: new `FORMER_CLUB_LABELS` ("Remuera Bowls & Bridge Inc" = 106); src/lib/clubs.ts: `getClubNzbByLabel` includes it; src/ui/owner/ConstantsPage.tsx lists it
- locallocal data: backups `bk2_tse_sessions` and `bk2_ts1_sessions`; 7,451 `se_day_of_week` corrected; 13 sessions (tse and ts1) set from club 0 to 106

## Testing
- [ ] Row 1e: Copy bookmark → install → click on nzbridge: the box opens and runs. Same for 2e
- [ ] Change the delay in row 1e, click Run: Processed says "Next click: normal catch-up, N s delay"; row 2e's delay is unchanged; the same bookmark uses the new delay; the setting survives a page reload
- [ ] Set "Gap from", Run, click the bookmark: back on the page "Gap from" has moved on; when the gap is filled it is empty
- [ ] AKBC tab: the "AKBC days" table lists every day from 2026-09-01, newest first; days not searched are red; the count of days not searched shows at the top
- [ ] AKBC Summary rows are in session-day order, newest first
- [ ] New 1e bookmark with "Gap from" 2026-09-05: the box says how many days were skipped; after the last click only days after the latest stored day are red, and days with no sessions are yellow
- [ ] "Re-check done days" on: the copied bookmark searches done days again
- [ ] /owner/pipeline: rows 1e and 2e show "Delay (s)" = 1; set 2 and Run → Processed says "2 s delay"; typing 0 changes to 1 on leaving the box
- [ ] Click the new 1e gap bookmark over stored days: day lines show "(N already stored)" and finish faster; a busy day lists stored sessions as "already stored" without fetching them
- [ ] The server log no longer shows `column reference "cl_club" is ambiguous`
- [ ] Copy the 1e bookmark again with "Gap from" 2026-10-08 (replace the old one) and click it on the nzbridge tab: it starts at 2026-10-15, loads that day's sessions from the master-points list, and carries on to 2026-10-16
- [ ] Back up the locallocal tables (CopyTable), then run the schema SQL from chat on **locallocal** in pgAdmin4; it must end with COMMIT and no error
- [ ] Re-copy the 1e and 2e bookmarks from /owner/pipeline (the old ones send `nzb`, the route now reads `player_nzb`)
- [ ] Home page: the Club column shows club names; the Club filter lists names and filters correctly (players and sessions tables)
- [ ] Rankings: the Club column and filter work; the player number filters (single and partnership 1/2) work; switching MP/VP updates the URL to `?score_type=`
- [ ] Player page: the header shows the player's club; the results Club filter and the Partners table club filter work
- [ ] Session page and the Players admin: player numbers show; the player-number filter works
- [ ] /owner/builddata: tpl shows `pl_club_nzb`, tse shows `se_club_nzb`, ts1 shows `s1_club_nzb`, each with a working filter
- [ ] Run 1e for one AKBC day: new ts1 rows have `s1_club_nzb = 106`; after Build Sessions the tse rows have `se_club_nzb = 106`
- [ ] Run 2e for a tracked player: a non-AKBC session gets its club number (or 0 if the label matches no tcl_clubs name, with a 'W' log naming the label); tcl_clubs gains/renames clubs from the dropdown, and rows 0 and 997 are untouched
- [ ] Run Finish (Partners, Player Stats, Partner Stats); ta1/ta2 rows fill and the Player/Rankings averages show
- [ ] Owner → Constants: AKBC_CLUB_NZB, NO_CLUB_NZB and ARCHIVE_CLUB_NZB are listed with their consumers
- [ ] Check players whose club now reads "No club" (expected for old labels such as "2020 Waiheke Bridge Club"): SELECT COUNT(*) FROM tpl_players WHERE pl_club_nzb = 0
- [ ] Player page: the Partners table and Performance chart still work; Owner → Constants opens with no FilterSeid / PartnersChart / WIDTH_SEID entries

### User screens and session dates
- [ ] Sessions tab and Latest sessions: "RBB OPEN FRI 11 DEC 1PM" shows 2026-12-11; /session/26782 shows Saturday 2026-12-12
- [ ] Home page: opens on the Home tab. Search for a player and pick one; their page opens
- [ ] Player page: click "Add to My players", go Home; the player is listed. Click the star there; they disappear
- [ ] Reload the browser: My players is still there
- [ ] Players tab: the Mine column shows stars, and clicking one doesn't open the player. Set a club filter, open a player, click Back: the filter is kept
- [ ] Sessions and Rankings tabs: load when opened, and filters and paging work; Rankings has no Tracked column
- [ ] Player page → Partners: one row per partner; MP/VP/XIMP switches the figures; clicking a heading sorts; clicking a row opens the partnership
- [ ] /player/11501?partner=11718 (a pair with only VP results): the chart opens on VP
- [ ] /player/11216?partner=11892: the heading says 157 sessions together
- [ ] /session/26782 (XIMP): event name and club in the heading, and no % on the scores
- [ ] Player History → partner filter: "Select my players" appears when a starred player is one of the partners
- [ ] /owner/players: Tracked still works as before
- [ ] After the weekday SQL: Sessions tab, Day = Friday lists "FRIDAY 1 MAY 2026" (run id 230922)
