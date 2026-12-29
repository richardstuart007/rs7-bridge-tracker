# PLAN_import-saved-akbc-page — rs7-bridge-tracker

## Title
Import saved AKBC results page — load AKBC sessions from a page saved in the browser, since nzbridge.co.nz now blocks server fetches with Cloudflare

## Background
- Since about 2026-08-31, every server-side fetch to nzbridge.co.nz gets 403 from Cloudflare ("Just a moment...", `server: cloudflare`, a cf-ray header). This happens from Vercel and from the user's own PC. The user's browser loads the same pages normally.
- Production data stops at 2026-10-07.
- The user does not want to redesign the pipeline. Running something by hand on localprod is fine.
- Out of scope:
  - tracked players' sessions at other clubs (one page per player, then one page per session — too many to save by hand);
  - any change to the crons;
  - any attempt to get past Cloudflare.

## Design
The import reuses the code the AKBC cron route (`/api/build/scrape-akbc-day`) runs after its fetch. Only the input changes: a file instead of a fetch.

1. The user opens the AKBC search page in the browser:
   https://www.nzbridge.co.nz/results.html?mp_filter_club=106&date_start=<from>&date_end=<to>&mp_results=Search
   then saves it with Ctrl+S as "Webpage, HTML only".
2. On `/owner/pipeline`, an **Import saved page** control lets the user pick that file. The browser reads the file as text and POSTs it to a new route.
3. The new route `/api/build/import-akbc-page` does what `scrape-akbc-day` does after its fetch:
   - `parsePage(html)`;
   - `persistSessionsFromPage(rowsByRunId)`, which writes `ts1_sessions` + `ts2_results`;
   - `buildSessionsFromStaging(false, from, to, 'akbc', true)`;
   - `buildResultsFromStaging(false, from, to, 'akbc', true)`.
   `from` and `to` are the earliest and latest session dates found in the page.
4. The route logs one `pip_step 1` row with `resolvePipRunId(1, false)` and `logPipelineStep`, the same as the cron route. The step name is `Import AKBC <from>–<to>`. It also writes cronStart/cronEnd/cronFail lines.
5. Staging is not truncated. This matches `scrape-akbc-day`, and both build steps are limited to the date range.
6. The user then runs Partners, Player Stats and Partner Stats with the existing buttons.

## Open points (to agree before #code)
- **Can one saved page cover several days?** The user is checking this in the browser with the date range 2026-10-08 to 2026-12-10. If it can't, the user saves one page per day; the design doesn't change.
- **New export:** `parsePage` is currently private to `pipelineScrape.ts`. Either export it, or add one exported wrapper, `importAkbcPage(html)`, in `pipelineScrape.ts` that returns parsePage + persist plus the date range. The wrapper is preferred: the route stays thin, like `scrapeAkbcDay`.
- **Where the control goes:** a file input plus a button in its own small section on `/owner/pipeline`. Before writing it, check `PipelineTable.tsx` and rs7-shared for an existing upload or input component.
- **CRON_SECRET:** the route checks nothing beyond the existing `/owner` gating, the same as start-run, partners and the stats routes.

## Plan
- [x] Agree the open points above. The user sent `#code` "for a test" (2026-12-11) without answering them, so my recommendations were used:
  - wrapper `importAkbcPage`;
  - the control on the AKBC tab;
  - no CRON_SECRET check;
  - a multi-day page is handled by building from–to.

  No rs7-shared file-input component exists, so the control uses a native `<input type='file'>`. That is a candidate for a shared component if a second upload appears.
- [x] `pipelineScrape.ts`: add `importAkbcPage(html)` → `{ from_date, to_date, run_ids, pairs_total, players_created }` (parsePage + persistSessionsFromPage, with trace lines). If the page has no sessions, return zeros and a clear message; if the page is the Cloudflare challenge page (title "Just a moment..."), say so.
- [x] New route `src/app/api/build/import-akbc-page/route.ts` (POST, HTML text body): importAkbcPage → Build Sessions + Build Results for from–to (skipLog) → one `pip_step 1` log row → summary JSON. Returns 500 on failure, with cronFail.
- [x] `/owner/pipeline`: an Import saved page control (file picker + Import button + result line showing sessions, pairs, built sessions, built results and new players)
- [x] **Connection error logging (user request 2026-12-11).** Write a `write_logging` line with severity `'I'` for every nzbridge fetch that fails. Add one helper in `pipelineScrape.ts`, `logFetchError(functionName, label, url, resOrError)`, and call it from every fetch site:
  - `scrapeRunId` (line 384);
  - `scrapeAkbcDay` (line 518);
  - the `scrapeClubSessions` day loop (line 561, which currently `continue`s silently);
  - the tracked online-points fetch (line 628).

  It covers two cases:
  - **Non-200 response:** the status, the `server` header, whether a `cf-ray` header is present, the page `<title>`, and the URL.
  - **Thrown error** (timeout, DNS, connection refused): the error name and message, and the URL. The `catch {}` blocks currently drop these.

  The existing `trace()` lines stay.
  - **Severity 'I'** (user decision, 2026-12-11). Note: `write_logging` drops 'I' lines only when `NEXT_PUBLIC_APPENV_LOG_I === 'false'`; `NEXT_PUBLIC_APPENV_ISDEV` doesn't affect it. `.env.locallocal` and `.env.localprod` both have LOG_I=true (localprod changed by the user on 2026-12-11), so the lines appear in both. Production's value has not been checked.
  - `src/lib/scrape/fetchHtml.ts` is left out: it is used only by the unlinked manual routes and already throws with the status (my recommendation; not answered by the user).
- [x] `npx tsc --noEmit` + `npm run build`. tsc passes; the build is left to `#commit`, so a running dev server's `.next` folder isn't disturbed.
- [x] **Picker fix (user test 2026-12-11, DuckDuckGo browser):** clicking the native file input's "Choose File" does nothing. The user asked for MyButton instead.
  - Hide the `<input type='file'>` (`className='hidden'`, with a `useRef`).
  - Add a MyButton "Choose file…" whose onClick calls `inputRef.current?.click()`.
  - Show the chosen file name next to it.
  - Drop the `accept='.html,.htm'` filter, so a file saved in another format still shows and gets the "No sessions found" message.
- [x] (closed, see Closed) **Standard components everywhere (user request 2026-12-11: "ALWAYS use existing components. Change the code if not using them").** Audit of `src/` found 11 raw `<button>`s and 5 raw checkboxes (the hidden file input behind MyButton is allowed by the new rule).
  - **Buttons → `MyButton`**, keeping each one's current look through `overrideClass`, including `bg-*`, `h-auto`, `px-*` and `text-*` to cancel MyButton's defaults:
    - `PipelineHelp.tsx` ×2 (Help toggle, close ×);
    - `ConstantsViewer.tsx` ×2 (same pair);
    - `PipelineTable.tsx` ×2 (▶/▼ expander, "clear" link);
    - `PerformanceChart.tsx` ×1 (series toggle pills);
    - `PartnersChart.tsx` ×2 (group pills, partner pills);
    - `RankingsPageClient.tsx` ×1 (group pills);
    - `ScoringTypeSelects.tsx` ×1 (scoring-type pills).
  - **Checkboxes**: the single-boolean ones are `PlayersAdmin.tsx` (tracked), `HomePageClient.tsx` (Excl. 0) and `FilterTracked.tsx`. `FilterPlid.tsx` ×2 is a player list plus "All".
    - rs7-shared has `MyToggle` (single boolean, drawn as a switch) and `MyCheckbox` (a multi-option list with search).
    - **Agreed (user, 2026-12-11): "use existing components"**:
      - `MyToggle` for the 3 single booleans (PlayersAdmin tracked, Home "Excl. 0", FilterTracked). This changes their look from a tick box to a switch.
      - `MyCheckbox` for the FilterPlid list. Its "All" behaviour has to be mapped onto MyCheckbox (e.g. all selected = "All").
    - **Done:** the 11 buttons → MyButton, and the 3 single booleans → MyToggle.
    - **FilterPlid NOT done; needs the user.**
      - On reading it, FilterPlid is a *dropdown* multi-select. rs7-shared's closer existing match is `MySelectMulti`: a dropdown with the same "all selected = All; clicking one item from All narrows to it" behaviour. `MyCheckbox` is an always-open inline list.
      - Either one drops FilterPlid's extras: the green colour for tracked players and the "● Select tracked (N)" shortcut. The counts can stay in each label.
      - Choice pending: MySelectMulti (recommended) or MyCheckbox, and whether the "Select tracked" shortcut is kept as a MyButton next to it.
- [x] **AKBC tab: import not shown the way the other steps are (user test 2026-12-11).** "The summary looks wrong ... they should be using the same component, so the output should be the same."
  - Found: the Summary *is* the shared `PipelineSummary`/`JobsTable`, used by every tab.
  - But the import is a bespoke box (`ImportSavedPage`) outside the AKBC `StepTable`. It doesn't bump `refreshKey`, so the Summary stayed stale and the Import row never appeared.
  - It also logged into the existing run 26 as step 1 **batch 1**, the same key as "Scrape AKBC batch 1".
  - Proposed:
    - (a) make Import a `StepRow` in the AKBC StepTable (e.g. "1d. Import saved page"), with the Choose file… MyButton in its cell and its result in the Result column like every other step;
    - (b) refresh the Summary after an import;
    - (c) log it under its own batch number. Pending user choice.
  - The user says the Tracked Players tab has the same problem ("similarly on the tracked players tab", 2026-12-11).
  - **Agreed (user, 2026-12-11):**
    - (a) yes, row 1d;
    - (b) refresh the Summary;
    - (c) the next free batch number in the current run;
    - the date column shows the "run date": Last Run stays the time the job ran. The wrong-looking Summary was the stale refresh, fixed by (b).
- [x] **Tracked players: date-driven by each player's own data, no To date (user decision 2026-12-11).**
  - The user's words: "there does not need to be a to-date for players, but there should be for akbc. Players needs to look at the actual last date on the data and then only take scraped results after that date."
  - **AKBC:** keeps the To date cap, unchanged.
  - **Tracked:**
    - Drop the To date from the tracked scrape (the `toDateOverride` / `to_date` param on `scrape-tracked-batch` and `scrapeTrackedPlayerSessions`).
    - For each player, read their last date from the data: `MAX(se_date)` over their sessions (`tre_results` → `tse_sessions` for that `pl_plid`). Only take sessions dated after it.
    - No new column is needed, because the date comes from the data.
  - **Answered (user pasted online-points for 38456, 2026-12-11):**
    - The "Recent Events" table has a **Date** column on every row (e.g. "6 Dec 2026", a 4-digit year that `parseDate` already handles).
    - It covers about **1 year** (12 Dec 2025 – 6 Dec 2026 here).
    - So the date filter can run *before* fetching. The online-points parse (`extractRunIds`) must return each run_id with its row date, and only run_ids dated after the player's last date get fetched.
  - **Agreed (user, 2026-12-11):**
    - Compare **on or after** the player's last date (`>=`). `batchCheckMissing` drops the run_ids that are already stored.
    - A player with no sessions yet takes everything on their page (about the last year).
  - Agreed: show each player's last date in the Tracked per-player rows of the Summary.
  - **Risk found while testing the query (to discuss):** a player's last date comes from *any* of their stored sessions, including AKBC ones.
    - When AKBC moves ahead of the tracked scrape, the player's last date jumps forward. This happens now through the 1d import; normally the AKBC cron runs before the tracked batches on the same day.
    - Sessions they played at *other* clubs between their real last tracked capture and that new date are then skipped for good.
    - Example on locallocal: after the 2026-09-01 import, Carol Joseph, Dave Garrett and 6 others show 2026-09-01. Any 2026-08-30/31 session of theirs at another club would never be fetched.
    - In the normal daily run, AKBC (13:05) and the tracked batches (14:00) cover the same day, so the gap is a day at most and `>=` covers the same day. After a long gap or an import, it isn't covered.
    - Options to agree:
      - take the last date from non-AKBC sessions only (`se_club_nzb <> 106`);
      - take it from the last *tracked* run instead;
      - accept the risk.
- [x] **Register `~/.claude/hooks/shared-components-guard.js`.** The user agreed on 2026-12-11, asking for an override.
  - The decision is `ask`, not `deny`: the user gets a permission prompt and can approve a deliberate exception.
  - Registered in `~/.claude/shared/settings.json` (PreToolUse Edit|Write). The JSON was validated and the file copied to `~/.claude/settings.json`.
  - It is active after Claude Code restarts.
- [x] (closed, see Closed) User test on locallocal with a saved page for 2026-09-01, then on localprod for the gap since 2026-10-08, then runs Partners and both Stats steps

## Closed
Closed 2026-12-29 at the user's request:
- Importing a saved file was replaced by the AKBC bookmark, which posts each page itself; the import control is gone, so
  its user test no longer applies.
- Standard components: all done, FilterPlid included (PLAN_shared-components, with MyToggle).
- The tracked "last date" risk no longer applies: missing sessions are found by run_id, not by date.

## Changes
### src/lib/actions/pipelineScrape.ts
- New helper `logFetchError(where, label, url, failure)`. It writes one `'I'` `xlg_logging` line (caller `pipelineScrape/fetch`) per failed nzbridge fetch:
  - for a non-OK response: status, `server` header, cf-ray yes/no, page `<title>`, URL;
  - for a thrown error: error name and message, Node's `err.cause` code and message (e.g. ECONNRESET), URL. An AbortError means the fetch timed out.
- Called at all four fetch sites, for both the thrown-error and the non-OK cases:
  - `scrapeRunId`;
  - `scrapeAkbcDay`;
  - the `scrapeClubSessions` day loop, which previously `continue`d with no log;
  - the `scrapeTrackedPlayerSessions` online-points fetch.

  The `catch {}` blocks now capture `err`. The existing `trace()` lines are unchanged.
- `npx tsc --noEmit` passes. `npm run build` was not run, so the `.next` folder of a running dev server isn't disturbed; `#commit` runs it.
- New exported `importAkbcPage(html)`: the saved-page counterpart of `scrapeAkbcDay`.
  - It rejects the Cloudflare "Just a moment..." page and a page with no sessions, each with a clear message.
  - Otherwise it runs `parsePage` + `persistSessionsFromPage` and returns the from/to dates found on the page, plus the counts.
  - It writes trace lines with function `importAkbcPage`.

### src/app/api/build/import-akbc-page/route.ts (new)
- POST, with the HTML as a text body. Steps: importAkbcPage → Build Sessions + Build Results for from–to (skipLog) → one `pip_step 1` row, `Import AKBC <from>–<to>`, under `resolvePipRunId(1, false)` → summary JSON.
- Returns 400 when nothing was imported and 500 on an error. Writes cronStart/cronEnd/cronFail lines.

### src/ui/admin/ImportSavedPage.tsx (new)
- File picker (.html/.htm), an Import button, and a green summary line or a red error line.

- Picker fix: the native file input is now hidden behind a ref. A MyButton "Choose file…" opens it, and the chosen file's name shows next to it.
  - The `accept` filter is removed.
  - The input is cleared after each pick, so the same file can be picked again for the re-import test.
  - A CHANGE HISTORY entry was added.

### src/ui/admin/PipelineTable.tsx
- Imports `ImportSavedPage` and renders it under the AKBC tab's panel.

### 2026-12-11 #code — import as step 1d, standard components, date-driven tracked scrape

#### src/ui/admin/PipelineTable.tsx
- `runStep(url, body?)` and `run(key, url, afterRefresh, body?)` take an optional text body. The import goes through the same `run()` flow as every step: result/error in the row, `refreshKey` bump so the Summary reloads.
- New **1d. Import saved page — AKBC** `StepRow`, with help text. Its Run (MyButton) opens a hidden file input (`importInputRef`), and `handleImportFileChange` posts the page via `run('import-akbc', …, doRefreshAll, html)`. The Processed cell shows from–to, sessions, pairs, built sessions and built results.
- Removed the separate `ImportSavedPage` box.
- Raw buttons → MyButton:
  - ▶/▼ expander (icon computed above the JSX);
  - To-date "clear" (`showClearToDate` / `handleClearToDate`).
- Tracked handlers no longer send `to_date`. 2a help text rewritten. The To-date label now reads "caps AKBC — tracked players go by each player's last date".

#### src/ui/admin/ImportSavedPage.tsx — deleted (replaced by row 1d)

#### src/lib/actions/pipelineLog.ts
- New `nextPipBatch(run_id, step)`: `MAX(pip_batch)+1`, with skipCache.

#### src/app/api/build/import-akbc-page/route.ts
- Logs under `nextPipBatch(run_id, 1)` and returns `batch`.

#### src/ui/admin/PipelineHelp.tsx, src/ui/owner/ConstantsViewer.tsx
- Help/popover toggle and × → MyButton, with `LINK_BUTTON_CLASS` / `CLOSE_BUTTON_CLASS` overrides that keep the old look. Handlers are named functions.

#### src/ui/player/PartnersChart.tsx, PerformanceChart.tsx, src/ui/rankings/RankingsPageClient.tsx, src/ui/shared/ScoringTypeSelects.tsx
- Pill/chip buttons → MyButton. Classes, labels and styles are computed into arrays above the JSX (`grpButtons`, `partnerChips`, `groupPills`, `pills`). `togglePartner` was added in PartnersChart.

#### src/ui/shared/FilterTracked.tsx, src/ui/admin/PlayersAdmin.tsx, src/ui/home/HomePageClient.tsx
- Raw checkboxes → MyToggle. FilterTracked uses `useId()` for a unique `inputName`; PlayersAdmin uses `pl_tracked_<plid>`.

#### src/lib/scrapeUtils.ts
- `extractRunIds` also returns `runDates` (run_id → its row's Date, ISO, or null).
- `parseDate` (and `MONTH`) moved here from `pipelineScrape.ts` and exported, so one copy serves both. The 5 legacy routes keep their own old copies, untouched.

#### src/lib/actions/pipelineScrape.ts
- `scrapeTrackedPlayerSessions(fetchTimeoutMs?, batch?)` no longer takes a To date.
  - The tracked-player query adds `pl_plid` and `se_date_max` (`MAX(se_date)` over the player's partnerships' results, `tpa_partners` → `tre_results` → `tse_sessions`).
  - Only online-points run_ids dated ≥ that date are kept (no date = kept; no last date = all), then `batchCheckMissing` runs.
  - The per-player log row's step_name is `<name> — last <date|none>`, so the Summary shows it.
  - Checked read-only on locallocal: 27 tracked players, 441 ms.

#### src/app/api/build/scrape-tracked-batch/route.ts, scrape-tracked/route.ts, src/app/api/cron/update-sessions/route.ts
- The To date is dropped from the tracked scrape; `?to_date=` is ignored for tracked.
- update-sessions' tracked builds no longer cap at the To date.

## Testing (1d import, standard components, tracked scrape)
- [ ] /owner/pipeline → AKBC tab: the AKBC — Pipeline table has a **1d. Import saved page — AKBC** row and the separate import box is gone
- [ ] Click 1d's **Run**: the file dialog opens. Pick a saved page for a day not yet loaded (e.g. 2026-09-02); its Processed cell shows the date range and counts
- [ ] The AKBC Summary refreshes by itself and shows an `Import AKBC 2026-09-02–2026-09-02` row under its own batch (3 or higher), not merged with batch 1
- [ ] Re-import the same file: built sessions/results 0
- [ ] To-date "clear" link, the ▶/▼ expander on a tracked batch, the Pipeline **Help** button and its ×, and the /owner Constants popovers all work and look as before
- [ ] Player page: the group pills (All/A/B/C), the scoring pills (MP/VP/XIMP) and the partner chips in both charts toggle and look as before
- [ ] Rankings: the group toggle works
- [ ] Home "Excl. 0", every "tracked only" filter, and /owner/players tracked are now switches, and they toggle correctly
- [ ] Tracked last-date filter and the `<name> — last <date>` Summary rows: these can't be checked while Cloudflare blocks the online-points page, because a blocked player logs no row. Re-check once requests get through. Until then, Run 2a only shows the 403 lines as before.

## Testing (connection error logging)
- [ ] On locallocal, run Run All Cron on /owner/pipeline with to_date 2026-09-01
- [ ] In /owner → Logging, filter caller `pipelineScrape/fetch`. Each blocked request should show an 'I' line like `nzbridge fetch failed: AKBC day 2026-09-01 — HTTP 403 · server cloudflare · cf-ray yes · title "Just a moment..." · <url>`
- [ ] Check there is one line per tracked player for the online-points fetches
- [ ] If nzbridge lets the requests through, there are no `pipelineScrape/fetch` lines and the trace shows `parsed N session(s)`

## Testing (import saved page)
- [ ] In the browser, open https://www.nzbridge.co.nz/results.html?mp_filter_club=106&date_start=2026-09-01&date_end=2026-09-01&mp_results=Search, wait for the results, then save with Ctrl+S as "Webpage, HTML only"
- [ ] On locallocal, go to /owner/pipeline → AKBC tab → Import saved page. Click **Choose file…**, check the file name shows, then click Import. The green line should show 2026-09-01–2026-09-01 with 4 sessions (RBB OPEN 1PM, RBB OPEN 7PM, TUESDAY EVENING, TUESDAY JUNIORS), about 56 pairs, and built sessions/results above 0
- [ ] Overview: MAX(se_date) for AKBC now reads 2026-09-01, and the pipeline log has an `Import AKBC 2026-09-01–2026-09-01` step 1 row
- [ ] Open a player from that day (e.g. John Buckleton) and check the 1 Sep session appears
- [ ] Import the same file again: nothing is duplicated (built sessions/results 0)
- [ ] Pick a file that isn't a results page: a red "No sessions found" message, and no rows written
- [ ] Run Partners, Player Stats and Partner Stats (Finish tab)
- [ ] Optional: a multi-day page (e.g. 2026-09-02 to 2026-09-07) imports with the right from–to range
