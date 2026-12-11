# PLAN_akbc-bookmarklet — rs7-bridge-tracker

## Title
AKBC bookmarklet — scrape AKBC one day at a time from the user's own browser tab on nzbridge.co.nz, posting each day's page to the local import route

## Background
- Server-side fetches to nzbridge.co.nz get 403 from Cloudflare. Saved pages (row 1d) work, but every search and the Excel export stop at 100 rows (about 3 days), so saving by hand can't cover the gap from 2026-10-08.
- The user prefers to work around nzbridge rather than ask them.
- **Browser test (user, 2026-12-11, DuckDuckGo, console on an nzbridge tab):**
  - `fetch('/results.html?mp_filter_club=106&date_start=2026-10-08&date_end=2026-10-08&mp_results=Search')` → `200 96203 false`: a same-origin fetch from the user's tab gets the full page, with no challenge.
  - `fetch('http://localhost:4040/api/build/import-akbc-page', { method: 'OPTIONS' })` → blocked by CORS only ("No 'Access-Control-Allow-Origin' header"). There was no CSP or private-network error, so adding CORS headers on our routes is enough.

## Decisions — to agree before #code (my proposals; not yet answered)
1. Pause between days in catch-up: **5 s** (proposed) → constant `AKBC_BOOKMARKLET_DELAY_MS`
2. Most days per click: **14** (proposed) → constant `AKBC_BOOKMARKLET_MAX_DAYS`
3. Local vs prod: **two bookmarks**, "RS7 AKBC → local" (port 4040) and "RS7 AKBC → prod" (port 4042) (proposed)
4. Tracked players: **AKBC first**, tracked as a later phase in this plan once AKBC works (proposed)
5. Truncation guard: a day's page with **100** rows is refused as possibly cut off (proposed; 100 is nzbridge's cap) → constant `NZB_SEARCH_ROW_CAP`
6. Allowed origin: `https://www.nzbridge.co.nz` only, and only on the bookmarklet's routes → constant `NZB_ORIGIN`

## Plan
- [x] Agree decisions 1–6 above. The user sent `#code` (2026-12-11) without changing them, so the proposals were used as given: 5 s, 14 days, two bookmarks, AKBC first, a 100-row cap, nzbridge origin only.
- [x] `src/lib/constants.ts`: add the agreed constants (delay, max days, row cap, origin)
- [x] CORS for the bookmarklet routes: an `OPTIONS` handler plus `Access-Control-Allow-Origin: NZB_ORIGIN` (and `-Methods` / `-Headers`) on `/api/build/import-akbc-page`. No CORS helper exists in rs7-shared (grep), so one small local helper is used by both routes.
- [x] `importAkbcPage`: refuse a page whose result rows reach `NZB_SEARCH_ROW_CAP`, with a clear message. This also protects row 1d.
- [x] New route `/api/build/akbc-next-day` (GET, CORS as above): returns `{ next_date, cap }` from `getNextScrapeDay(cap)`, with cap = yesterday (UTC); next_date is null when up to date.
- [x] Bookmarklet source, built by `buildAkbcBookmarklet(base)` in a new `src/lib/akbcBookmarklet.ts`
- [x] `/owner/pipeline` AKBC tab: a new StepRow "1e. Browser bookmarklet — AKBC". **Changed from the plan:** one Run button instead of two "Copy (local) / Copy (prod)" buttons. Run copies the bookmark for the server you're on, built server-side from the request's origin (a new `/api/build/akbc-bookmarklet` route), so a bookmark always loads the database it was copied from. You still end up with two bookmarks: copy once on locallocal and once on localprod. This avoids hardcoding ports 4040/4042 and avoids `window.location`.
- [x] `npx tsc --noEmit` — clean
- [x] User test on locallocal: install the local bookmark, click it on an nzbridge tab, check the days import and the Summary shows one step 1 row per day. Done 2026-12-11/12: AKBC loaded 2026-09-01 → 2026-12-10 on locallocal. Superseded: no localprod run (the user copies locallocal → prod with dbadmin instead). Partners + both Stats run after the tracked catch-up.
- [x] **Bookmarklet box (user request 2026-12-11, after the first successful run on locallocal):**
  - At the start, list every day this click will process (next_date … up to 14, never past cap), each marked "waiting".
  - Update each day's line in place as it goes: "fetching…" → its result (sessions / pairs / built), "no sessions" (grey) or the error (red, and the remaining days are marked "not run").
  - A bigger box: at least 480 px wide, up to 90% of the window high, 13 px text.
  - A summary line at the end.
  - A × close button. This is a plain button on nzbridge's page; rs7-shared can't run there.
  - The user then re-copies the bookmark from 1e.
- [x] **A single day can exceed the 100-row cap (user test 2026-12-11, locallocal).**
  - 2026-09-02 → 09-09 imported fine (09-05/06 had no sessions).
  - 2026-09-10 returned 100 rows, so it was refused and the run stopped. Every later click will stop on that day.
  - Need a way to get the full day. Options are under investigation; the user is checking the nzbridge pages first.
  - **Investigated (user, 2026-12-11):**
    - The full 10 Sep search shows 96 rows of the "8B September Teams" (6 sessions × 16 teams), then INTJUNIOR cut off after 4 rows. RBB OPEN THU 7PM and THURSDAY 10 SEPT are missing.
    - The same search with **Exclude 0 Masterpoints** ticked has 66 rows and lists all 9 sessions.
    - Clicking an event opens that one session's page (run_id), complete.
    - Walking run_ids was rejected: they are national (~115/day vs AKBC's 3–4) and issued out of date order (late uploads, e.g. 244498 = 8 Sep).
- [x] **Busy-day path (user: "#plan and #code", 2026-12-11):**
  - `importAkbcPage` / import route return a `capped` flag when the row cap is reached.
  - On `capped`, the bookmarklet:
    - adds `mp_exclude_zero=y` to the search (the setting name the user sent from the address bar);
    - runs that day's search with it ticked;
    - collects every `run_id` link;
    - fetches each session page (`/results.html?run_id=N`) and posts it to the same import route.
  - If the Exclude-0 search is itself capped, or lists no sessions, it stops with a clear message.
  - Each session is logged as its own step 1 row (as in 1d).
  - **Known risk:** if a busy day fails partway, its sessions so far are written and MAX(se_date) moves to that day, so the next click starts the day after. The box says "<day> is only partly loaded (s of n sessions)". The remaining sessions would need 1d, or a "re-run this day" option (not built).
- [x] **Bookmarklet box rework**, done with the busy-day path (the request above). Also, the pause now applies between every nzbridge fetch, not only between days.
- [x] 1e help text updated (busy day). `npx tsc --noEmit` clean; the generated script was checked to parse as JavaScript.
- [x] **Tracked players phase (user, 2026-12-11: "You need to solve the players part of this too!")**. Done (#code 2026-12-11), see Changes. As built: the import route writes **no** log row for `?group=tracked`. The per-player rows come from tracked-missing, and the click's combined step 2 row comes from a new POST `/api/build/tracked-done`. This mirrors the cron, where the batch route logs the combined row. Mirrors `scrapeTrackedPlayerSessions`, step for step, with the fetches moved into the browser.
  - **Server: new GET `/api/build/tracked-players`** (CORS) returns the tracked list: `pl_plid, pl_name, pl_nzb`, plus the last date as decided in T1. It is the same query as `scrapeTrackedPlayerSessions`, factored into one shared function so both use it.
  - **Server: new POST `/api/build/tracked-missing?plid=N`** (CORS). The body is the player's online-points page HTML. It runs `extractRunIds` → keeps run_ids dated ≥ the last date → `batchCheckMissing`, and returns `{ run_ids_on_page, in_range, missing: [...] }`. It logs the per-player step 2 row exactly as the cron did (`<name> — last <date>`, output_recs = missing).
  - **Server: import route takes `?group=tracked`**: the same parse/persist, builds with group 'tracked', and logs step 2 instead of step 1. With no group it behaves as today (akbc).
  - **Bookmarklet (new bookmark):** gets the player list and shows one line per player ("waiting"). For each player:
    - fetch `/online-points.html?mpsr=1&mp_user=<nzb>` → POST it to tracked-missing;
    - for each missing run_id: fetch `/results.html?run_id=N` → POST it to the import route with `?group=tracked`, adding indented lines like the busy days;
    - update the player's line ("last 2026-08-31 — 3 new sessions, 61 pairs" / "up to date").
    - Same delay, box and × as the AKBC bookmark.
  - **1e row's twin: "2e. Browser bookmarklet — Tracked"** on the Tracked tab, with its own Run that copies the tracked bookmark.
  - **Decisions to agree before #code:**
    - T1. **AGREED (user, 2026-12-11): no date filter at all.** "It simply checks that the runids are not duplicated." Every run_id on the player's online-points page goes to `batchCheckMissing`, and only the ones not already stored are fetched.
      - This applies to the shared function, so the cron/manual `scrapeTrackedPlayerSessions` drops its date filter too. It replaces the date-driven change in PLAN_import-saved-akbc-page.
      - The per-player step_name becomes `<name>` + counts (`N on page, M missing`) instead of `— last <date>`. The `se_date_max` subquery is no longer needed and is removed (a quicker query).
      - The first run fetches every session on the page (about a year) that isn't stored. That includes older sessions from before a player was tracked. The per-click cap (T2) spreads this over several clicks.
    - (Superseded) T1 as proposed — **Last-date rule.** Today it counts every stored session, including AKBC. Now that locallocal has AKBC to 10-07, most tracked players would show 10-07, and their other-club sessions from 1 Sep to 7 Oct would be skipped for good. Proposed: last date from **non-AKBC sessions only** (`se_club_nzb IS DISTINCT FROM BRIDGE_CLUB_ID`), for both the cron function and the bookmarklet. The other options: no date filter at all (rely only on `batchCheckMissing`; the first run fetches up to a year per player), or keep it as is.
    - T2–T4 **AGREED (user, 2026-12-11: "2. yes 3 yes 4. yes")**.
    - T2 later raised to **200** (user, 2026-12-11, see the step above).
    - T2. **Session fetches per click:** at most **60** per click (proposed, constant `TRACKED_BOOKMARKLET_MAX_SESSIONS`). The next click resumes naturally, because stored run_ids drop out. Online-points fetches are not capped: all 27 players are checked each click (~2¼ min at 5 s).
    - T3. **Separate bookmark** ("RS7 Tracked → local") rather than one combined bookmark (proposed). Combined would make one click take a long time.
    - T4. **Delay:** the same `AKBC_BOOKMARKLET_DELAY_MS` (5 s), shared. Proposed: rename it to `NZB_BOOKMARKLET_DELAY_MS`, since it now serves both. This is a rename, so it needs agreement. Tracked players via the same bookmarklet: the online-points page per player, then each new session page → a tracked import route

- [x] **"How to" help on each /owner/pipeline tab (user request 2026-12-11).** Done (#code 2026-12-11). The wording was agreed as drafted, and the page-level Help was removed (my recommendation, taken with #code). Proposed:
  - a `MyHelp` button labelled "How to" (rs7-shared, existing component) at the top of each tab (Overview, AKBC, Tracked Players, Finish);
  - the text lives in one local `TAB_HELP: Record<Tab, string>` in PipelineTable.tsx, with numbers taken from the constants (14 days, 60 sessions, 5 s), never typed in;
  - draft wording in chat, to be agreed;
  - open: whether the page-level "Help" (PipelineHelp.tsx) is updated or removed. It still describes the old 5-step server scrape.

- [x] **"How to" help must be explicit (user, 2026-12-11).** Done (#code 2026-12-11), as drafted. The user's wording: "1) Click on the run against line xxx 2) Save the link created against the bridge-tracker bookmark 3) in a new tab go to www.nzbridge 4) from that tab go to the bookmark just edited and accept. This opens a window which is the scrape." Rewrite the AKBC and Tracked help (and the Overview routine) as numbered click-by-click steps. Draft in chat, to be agreed.

- [x] **The box footer says "click again" without saying what to click (user, 2026-12-11, first tracked run: "Done: 1 players, 60 sessions fetched, 2011 pairs — limit of 60 reached, click again to continue... click what?").** Proposed: "click the bookmark again to continue" in both bookmarks (AKBC "Done … click again to continue" and Tracked "limit of 60 reached, click again to continue"), plus the matching help text quotes. Note: the first tracked pass takes several clicks, because there is no date filter (about a year per player); one player can use up the 60 on their own.

- [x] **Raise `TRACKED_BOOKMARKLET_MAX_SESSIONS` from 60 to 200 (user, 2026-12-11: "increase sessions to 200").** The first tracked pass is slow: Aaron Starr alone had 194 missing (rounds of national events, about 85 pairs each), at about 15–20 s per session. The help text and box wording follow the constant automatically. Re-copy 2e afterwards (the number is built into the bookmark).

- [x] **BUG: nzbridge renamed AKBC's club label to "RBB Auckland" (from 2026-11-20), so the AKBC bookmark loops (user test 2026-12-12, second click: 21 Nov – 4 Dec all "built 0").**
  - Cause: buildSessionsFromStaging maps only 'Auckland' → 'Remuera Bowls & Bridge Inc'. "RBB Auckland" has no tcl_clubs row, so se_club_nzb is NULL (47 sessions on locallocal, 20 Nov – 5 Dec). getNextScrapeDay counts only se_club_nzb = 106, so it keeps returning 21 Nov.
  - The data is otherwise fine (sessions + results built). prod (to 6 Oct) is not affected yet.
  - Proposed:
    1. move the label mapping to a named constant `NZB_CLUB_NAME_ALIASES` in constants.ts (`'Auckland'` and `'RBB Auckland'` → `'Remuera Bowls & Bridge Inc'`); buildSteps builds its CASE from it; add it to the Constants page;
    2. the user runs on locallocal:
       UPDATE tse_sessions SET se_club = 'Remuera Bowls & Bridge Inc', se_club_nzb = 106 WHERE se_club = 'RBB Auckland';
    3. then re-click the AKBC bookmark (it should start 6 Dec).
  - Not proposed: a second tcl_clubs row (it would split the club under two names, and cl_nzb is UNIQUE anyway).
  - **Superseded: the user prefers renaming the club to "RBB Auckland" in the database with SQL ("once scraped I will not be reloading the database").** No code change.
    - Checked: nzbridge keeps the name from when each session was uploaded. Older sessions still come as "Remuera Bowls & Bridge Inc" (ts1 shows both labels; 20 Nov has one of each). That's fine, since there is no reloading.
    - SQL given to the user for locallocal (prod gets it through the dbadmin copy):
      UPDATE tcl_clubs SET cl_club = 'RBB Auckland' WHERE cl_nzb = 106;
      UPDATE tse_sessions SET se_club = 'RBB Auckland', se_club_nzb = 106 WHERE se_club IN ('Remuera Bowls & Bridge Inc', 'RBB Auckland');
      UPDATE tpl_players SET pl_club = 'RBB Auckland' WHERE pl_club = 'Remuera Bowls & Bridge Inc';
      UPDATE ts1_sessions SET s1_club = 'RBB Auckland' WHERE s1_club IN ('Remuera Bowls & Bridge Inc', 'Auckland');
    - [x] User confirms the SQL was run on locallocal (2026-12-12). Verified on locallocal:
      - tcl_clubs 106 = "RBB Auckland";
      - tse_sessions: 2,836 rows "RBB Auckland" / 106, none with a NULL club number;
      - tpl_players: 418 rows; ts1_sessions: 158 rows;
      - the AKBC max is now 2026-12-05, so the bookmark starts at 6 Dec.
    - Optional follow-up (the stale 'Auckland' CASE): moved to PLAN_pipeline-redesign.

- [x] **Moved to PLAN_pipeline-redesign (2026-12-12):** the possible double-click guard, the hidden cut-off tracked batch, the one-button run (loader bookmarks + Open nzbridge), and the pipeline page redesign (D1–D4 agreed). The user starts them after the #commit of this work.

- [x] **BUG 1: AKBC is missing 8 Oct – 19 Nov on locallocal (found 2026-12-12).** Done (#code 2026-12-12) with the three recommendations: a partly-loaded day is re-fetched; the place is kept in the nzbridge tab's localStorage; a separate gap bookmark. AKBC sessions per week: Sep 19–22, Oct 5: 13, Oct 12: 13, Oct 19: 2, Oct 26: 2, Nov 2: 0, Nov 9: 0, Nov 16: 5, then 20–26.
  - The AKBC bookmark loaded up to 7 Oct; its next click started at 20 Nov.
  - Cause: the tracked bookmark imported an AKBC session dated 19 Nov (played by a tracked player), so MAX(se_date) for club 106 became 19 Nov. getNextScrapeDay always starts at MAX + 1, so the gap was jumped. "Latest + 1" assumes AKBC days arrive in order; tracked imports break that.
  - Proposed: row 1e takes a **From** date (the AKBC tab already has a From input), built into the copied bookmark. next-day then starts at From instead of MAX + 1. Already-stored sessions are skipped as now. Load 8 Oct – 19 Nov, then re-copy with an empty From for normal running.
  - To agree: a day that already has some AKBC sessions (from tracked players) is re-fetched (recommended: yes, so its missing sessions arrive).
- [x] **BUG 2: tracked imports of older AKBC sessions get no club number (found 2026-12-12).** Done (#code 2026-12-12); the SQL below is still to be run and confirmed: nzbridge gives sessions uploaded before ~20 Nov the old label "Remuera Bowls & Bridge Inc". After the rename SQL that label isn't in tcl_clubs, so se_club_nzb is NULL: 19 sessions, 9–30 Oct, and the running tracked catch-up adds more. The "no reloading" assumption was wrong, because a catch-up fetches old pages.
  - Proposed: a named constant `NZB_CLUB_NAME_ALIASES` (`'Remuera Bowls & Bridge Inc'` and `'Auckland'` → `'RBB Auckland'`) replaces buildSteps' single CASE; shown on the Constants page; the Dataflow mentions updated. Do this before filling the BUG 1 gap.
  - Then the user runs on locallocal (after the tracked catch-up):
    UPDATE tse_sessions SET se_club = 'RBB Auckland', se_club_nzb = 106 WHERE se_club IN ('Remuera Bowls & Bridge Inc', 'Auckland');
  - This replaces the "optional follow-up" moved to PLAN_pipeline-redesign (the stale 'Auckland' CASE).
  - [x] User confirms the UPDATE above was run on locallocal (2026-12-12; verified: no tse_sessions row left with an old club name)

## Changes
### src/lib/constants.ts
- New `NZB_ORIGIN` ('https://www.nzbridge.co.nz'), `NZB_SEARCH_ROW_CAP` (100), `AKBC_BOOKMARKLET_DELAY_MS` (5000), `AKBC_BOOKMARKLET_MAX_DAYS` (14).

### src/ui/owner/ConstantsPage.tsx
- The four new constants are listed in the Scrape / Club section.

### src/lib/actions/pipelineScrape.ts
- `NZB_BASE` now takes its value from `NZB_ORIGIN` (same value, no second copy of the URL; name kept).
- `importAkbcPage`:
  - refuses a page with ≥ `NZB_SEARCH_ROW_CAP` parsed rows ("may be cut off — use a shorter date range"), writing nothing;
  - returns a new `empty` flag, true only for a real page with no sessions (a day AKBC didn't play).

### src/lib/nzbCors.ts (new)
- `nzbCorsHeaders()` (Allow-Origin NZB_ORIGIN, Methods, Headers, Allow-Private-Network, Vary) and `nzbCorsPreflight()` (204).

### src/app/api/build/import-akbc-page/route.ts
- `OPTIONS` handler. Every reply carries the CORS headers. The 400 reply also carries `empty`.

### src/app/api/build/akbc-next-day/route.ts (new)
- GET → `{ next_date, cap }`, where cap = yesterday (UTC; in NZ that is always yesterday or the day before) and next_date = `getNextScrapeDay(cap)`. Has an `OPTIONS` handler and the CORS headers.

### src/lib/akbcBookmarklet.ts (new)
- `buildAkbcBookmarklet(base)` returns the `javascript:` bookmark. When clicked on an nzbridge page, it:
  - checks it is on NZB_ORIGIN;
  - asks for next-day;
  - then for up to 14 days (never past cap), with a 5 s pause between them: fetches that day's search same-origin → POSTs it to import-akbc-page → writes a line in a fixed box at the top right;
  - skips a day with no sessions, and stops on any other error.
- The bookmark walks the days with its own cursor, so days with no sessions don't stall it within one click.

### src/app/api/build/akbc-bookmarklet/route.ts (new)
- POST → `{ base, bookmarklet, length }`, built for `request.nextUrl.origin`.

### src/ui/admin/PipelineTable.tsx
- New StepRow **1e. Browser bookmarklet — AKBC**, with help (install + use).
  - Its Run calls `handleCopyBookmarklet`: the shared `run()` flow to the route, then `navigator.clipboard.writeText`. A clipboard failure is shown in the row's Error cell.
  - Processed shows "Copied — bookmark for <base> (N chars)".
- Shared components only (StepRow / MyButton / MyHelpStep). This reuses the existing StepRow shape, so no new table structure.

### 2026-12-11 #code — busy-day path and box rework
#### src/lib/actions/pipelineScrape.ts
- `importAkbcPage` returns `capped` (true when the row cap refused the page).
#### src/app/api/build/import-akbc-page/route.ts
- The 400 reply carries `capped`. Header updated.
#### src/lib/akbcBookmarklet.ts
- Rewritten script:
  - all days listed up front ("waiting") and updated in place (fetching… → result / no sessions / failed / not run);
  - a box at least 480 px wide, up to 90vh, 13 px text, with a × close and a summary footer ("Done: N days, S sessions, P pairs — click again / up to date");
  - a pause before every nzbridge fetch after the first;
  - busy day: an `mp_exclude_zero=y` search → unique `run_id` links → each `/results.html?run_id=N` posted to the import route, with one indented line per session;
  - stops if the prize-winners search also hits 100 rows.
- A second click removes the previous box.
#### src/ui/admin/PipelineTable.tsx
- 1e help text describes the busy-day path and the per-fetch pause.

### 2026-12-11 #code — tracked players (T1 no date filter, T2 60/click, T3 separate bookmark, T4 rename)
#### src/lib/constants.ts / src/ui/owner/ConstantsPage.tsx
- `AKBC_BOOKMARKLET_DELAY_MS` renamed to `NZB_BOOKMARKLET_DELAY_MS` (5000, shared by both bookmarks). New `TRACKED_BOOKMARKLET_MAX_SESSIONS` = 60. Both are listed on the Constants page.
#### src/lib/actions/pipelineScrape.ts
- New `getTrackedPlayers(batch?)`: tracked players with `pl_nzb > 0`, by `pl_name`, optional batch slice, skipCache. The `se_date_max` subquery is removed.
- New `findMissingTrackedRunIds(html)` → `{ on_page, missing }` (extractRunIds + batchCheckMissing, no date filter).
- New `checkTrackedPlayerPage(plid, html, batch, sub_sub)`: one player's check, logging the per-player step 2 row.
- `scrapeTrackedPlayerSessions` uses the same two functions, so the cron/manual path also has no date filter. Per-player step_name is now `<name> — N on page, M missing` (private `trackedPlayerStepName`, because a 'use server' file can export only async functions).
- `importAkbcPage(html, onlyRunId?)`: with a run_id, only that session's rows are kept and the row-cap check is skipped.
#### src/app/api/build/import-akbc-page/route.ts
- Optional `?run_id=` and `?group=tracked` (tracked build, no log row).
#### src/app/api/build/tracked-players/route.ts (new)
- GET (+ CORS) → `{ run_id, batch: nextPipBatch(run_id, 2), players: [{ plid, name, nzb, sub_sub }] }`.
#### src/app/api/build/tracked-missing/route.ts (new)
- POST `?plid&batch&sub_sub` (+ CORS), body = online-points HTML → `checkTrackedPlayerPage` → `{ name, on_page, missing }`.
#### src/app/api/build/tracked-done/route.ts (new)
- POST JSON totals (+ CORS) → the click's combined step 2 row: `Tracked bookmarklet batch B — P players, S sessions`.
#### src/lib/akbcBookmarklet.ts
- Shared `bookmarkletPrelude(base, heading)`, used by both bookmarks. It holds the box (id `rs7-nzb-box`), the line helpers, the paused nzbridge fetch, postPage, failAt and the origin check.
- AKBC: uses `NZB_BOOKMARKLET_DELAY_MS`. Busy-day sessions are posted with `?run_id=N`.
- New `buildTrackedBookmarklet(base)`:
  - one line per player; checks each player's online-points page, then fetches each missing session, with indented lines;
  - stops fetching at 60 sessions (remaining players show "next click");
  - always POSTs the totals to tracked-done at the end, including after an error.
- Both generated scripts were checked to parse (`new Function`).
#### src/app/api/build/tracked-bookmarklet/route.ts (new)
- POST → `{ base, bookmarklet, length }` (twin of akbc-bookmarklet).
#### src/ui/admin/PipelineTable.tsx
- New row **2e. Browser bookmarklet — Tracked** with help.
- `handleCopyBookmarklet(key, path)` is shared by 1e and 2e (one function, not a copy). It reuses the StepRow shape.
- The 2a help and the To-date label no longer describe a date-driven scrape. Constants import updated.
#### Comments only
- `scrape-tracked/route.ts`, `scrape-tracked-batch/route.ts`, `cron/update-sessions/route.ts`: "date-driven by last stored session" → "no date filter".
- `scrapeUtils.ts`: `runDates` is now noted as unused.

### 2026-12-11 #code — "How to" help per tab
#### src/ui/admin/PipelineTable.tsx
- New `TAB_HELP: Record<Tab, string>`: the routine (Overview) and what to do on AKBC / Tracked Players / Finish. Day, session and delay numbers come from the constants.
- One `MyHelp` ("How to", titled with the tab name) under the tab bar shows the active tab's text. `TAB_HELP_PANEL_CLASS` widens the panel to max-w-2xl.
- It is keyed on the tab, so switching tabs closes it.
#### src/app/owner/pipeline/page.tsx
- The `PipelineHelp` button is removed from the heading.
#### src/ui/admin/PipelineHelp.tsx
- Deleted. It described the old 5-step server scrape, and nothing else used it.

### 2026-12-11 #code — explicit "How to" steps
#### src/ui/admin/PipelineTable.tsx
- The AKBC and Tracked help are now numbered click-by-click steps: Run in row 1e/2e → paste into the bookmark ("RS7 AKBC → local" / "RS7 Tracked → local") → open nzbridge in a new tab → click the bookmark and accept → the box is the scrape → click again until done.
- Steps 1–4 come from one helper, `bookmarkSetupSteps(num, label, bookmark)`, so the two tabs can't drift apart.
- Overview steps 2–3 now say to follow each tab's How to.

### 2026-12-11 #code — 200 sessions per click; "click the bookmark again"
#### src/lib/constants.ts
- `TRACKED_BOOKMARKLET_MAX_SESSIONS` changed from 60 to 200 (the Constants page and the 2e help follow it).
#### src/lib/akbcBookmarklet.ts
- Both footers now say "click the bookmark again to continue".
#### src/ui/admin/PipelineTable.tsx
- The AKBC and Tracked How to step 6 quotes the new wording. The Tracked help also says a full click takes about 15–20 s per session and to leave the tab open.
- Investigation (no code): a re-check showed no tracked session fetched twice and none fetched that was already processed (all 62 built new sessions). The per-player online-points page is fetched every click by design.

### 2026-12-12 #code — BUG 1 (AKBC gap fill) and BUG 2 (old club names)
#### src/lib/constants.ts / src/ui/owner/ConstantsPage.tsx
- New `NZB_CLUB_NAME_ALIASES` ('Auckland' and 'Remuera Bowls & Bridge Inc' → 'RBB Auckland'), listed on the Constants page.
#### src/lib/actions/buildSteps.ts
- New private `clubNameCaseSql(column)` builds the CASE from the constant (names SQL-quoted). It replaces the single inline `'Auckland' → 'Remuera Bowls & Bridge Inc'` CASE in buildSessionsFromStaging.
#### src/ui/dataflow/sections.tsx
- The two "translates legacy club-name variants" mentions now name the constant and the new mapping.
#### src/lib/akbcBookmarklet.ts
- `buildAkbcBookmarklet(base, from?)`. With `from`, the gap-fill script starts at `from`, or where the last click got to (localStorage key `rs7-akbc-gap <base> <from>`, advanced after each completed day). It stops before the normal start day (next-day's next_date, or past cap).
- At the end it removes the key and says "gap filled — re-copy 1e with an empty From". A failed day is retried next click. The heading says "RS7 AKBC gap from <date>". Normal mode is unchanged (its loop now compares with `stop` = cap + 1, the same thing).
#### src/app/api/build/akbc-bookmarklet/route.ts
- Optional `?from=YYYY-MM-DD` (400 if malformed); the reply includes `from`.
#### src/ui/admin/PipelineTable.tsx
- StepRow gets an optional `extra` slot after the label (the shared renderer; every other row passes nothing).
- Row 1e has a "Gap from" date (`bookmarkFromDate`, separate from the 1a From). Run copies the gap bookmark when it is set. Processed says "Copied — gap-fill bookmark from <date> …".
- The 1e help and the AKBC How to explain the gap fill (steps a–c).
- tsc clean. All three generated scripts parse (normal, gap with FROM built in, tracked).
#### ~/.claude/hooks/permission-exceptions.sh (user config, #noprompt)
- New exception: `npx tsc --noEmit; "EXIT=$LASTEXITCODE"; npx tsx …` runs without a prompt. Pipe-tested; other npx / npm install still ask.

## Testing (gap fill + club names)
- [ ] AKBC tab: row 1e shows "Gap from"; set 08/10/2026, click Run → Processed "Copied — gap-fill bookmark from 2026-10-08 …"; save as a new bookmark "RS7 AKBC gap → local"
- [ ] On nzbridge, click it: the box title says "RS7 AKBC gap from 2026-10-08" and lists 14 days from 8 Oct; partly-loaded days import their missing sessions
- [ ] Click again: it continues from 22 Oct (not 8 Oct)
- [ ] The newly built Oct–Nov AKBC sessions have se_club "RBB Auckland" / se_club_nzb 106 (none NULL)
- [ ] Clear "Gap from", Run 1e → Processed says plain "bookmark"; the normal AKBC bookmark still says "Up to date"
- [ ] After the UPDATE: no tse_sessions row with se_club "Remuera Bowls & Bridge Inc"

## Testing (200 per click + wording)
- [ ] Re-copy 2e (and 1e) and paste each over its bookmark's URL
- [ ] Tracked click: it fetches up to 200 sessions, and the footer reads "limit of 200 reached, click the bookmark again to continue"
- [ ] The Tracked How to says 200

## Testing ("How to" help)
- [ ] AKBC and Tracked Players: How to shows the numbered steps 1–7 with the right row (1e / 2e) and bookmark name
- [ ] Overview: steps 2–3 point to each tab's How to
- [ ] /owner/pipeline: the heading no longer has a Help button
- [ ] Under the tabs there is a "How to" button. On each tab it opens that tab's text (title "How to — AKBC" etc.), wide enough to read
- [ ] × or a click outside closes it. Switching tabs closes it

## Testing (tracked players + rename)
- [ ] locallocal → /owner/pipeline → AKBC tab: Run **1e** again and paste the new text over the URL of "RS7 AKBC → local" (the script changed)
- [ ] Click it on nzbridge: AKBC carries on from 2026-10-08 as before, 5 s between fetches. On a busy day, each session line imports normally
- [ ] Tracked tab: row **2e** is there and its Help reads correctly. 2a's Help no longer mentions a last date
- [ ] Click 2e's **Run**, then add a bookmark "RS7 Tracked → local" and paste the copied text as its URL
- [ ] On nzbridge, click it:
  - the box lists every tracked player ("waiting");
  - each player shows "checking…" and then either "up to date (N on page)" or "M missing of N", with indented run_id lines that import one by one;
  - it stops at 60 sessions; the remaining players show "next click"; the footer says "limit of 60 reached, click again"
- [ ] /owner/pipeline → Tracked Summary:
  - a new batch with one row per player checked (`<name> — N on page, M missing`);
  - a combined row `Tracked bookmarklet batch B — P players, S sessions`
- [ ] Click it again: the players already loaded now show fewer missing. Keep clicking until the footer says "all players checked" with nothing missing
- [ ] Then run the Finish tab (Partners, Player Stats, Partner Stats) and check one tracked player's page shows their September–December other-club sessions

## Testing (busy day + box)
- [ ] Run 1e again (new bookmark text) and paste it over the URL of "RS7 AKBC → local"
- [ ] On nzbridge, click it: the box lists 14 days starting 2026-09-10, all "waiting", then each updates in turn
- [ ] 2026-09-10 shows "busy day — 9 sessions" with 9 run_id lines under it, each importing in turn (about 5 s apart)
- [ ] /owner/pipeline: the 10 Sep sessions are there: 8B September Teams ×6, RBB INTJUNIOR THU 7.15PM, RBB OPEN THU 7PM, THURSDAY 10 SEPT
- [ ] The × closes the box; the footer shows the totals

## Testing
- [ ] locallocal → /owner/pipeline → AKBC tab: row **1e** is there; its Help explains install/use
- [ ] Click 1e's **Run**: Processed shows "Copied — bookmark for http://localhost:4040 (… chars)"
- [ ] In DuckDuckGo: right-click the bookmarks bar → add a bookmark named "RS7 AKBC → local" and paste the copied text as its URL
- [ ] Open https://www.nzbridge.co.nz, click the bookmark: a box at the top right lists days one by one, 5 s apart (e.g. "2026-09-02: 4 sessions, 57 pairs, built 4 sessions / 57 results", or "no sessions"), ending in "Did 14 days — click again" or "Up to date"
- [ ] Back on /owner/pipeline: the AKBC Summary shows one `Import AKBC <day>–<day>` step 1 row per imported day; Overview's AKBC MAX(se_date) has moved forward
- [ ] Click the bookmark again: it continues from the next day; nothing is duplicated
- [ ] Click the bookmark on a non-nzbridge page: the box says to open nzbridge first
- [ ] With the local app stopped, click it on nzbridge: the box shows "Error: Failed to fetch — is the app running at http://localhost:4040?"
- [ ] Row 1d: importing the old 8 Oct–10 Dec saved page (100 rows) is now refused with the "may be cut off" message
- [ ] Then on localprod: Run 1e there (copies a :4042 bookmark → "RS7 AKBC → prod"), catch up from 2026-10-08, then the Finish tab: Partners, Player Stats, Partner Stats
