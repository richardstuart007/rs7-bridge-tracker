# PLAN_user-screen-improvements — rs7-bridge-tracker

## Title
Improve the existing user screens (desktop web app)

## Background
Created 2026-12-13 from what was left in PLAN_user-screens-and-native. Its finished work was committed with PLAN_data-dictionary (commit 64cc2d6).

### Decisions already made (user)
- The audience is friends first. (2026-12-13)
- Each person picks their own My players, saved on their device. (2026-12-13)
- This web app is desktop only; it is not being made phone friendly. (2026-12-13)
- **The native app is out of scope for this session (2026-12-14).** The new native project will investigate its own data and screens. The earlier notes (data-file options N1–N3, measured sizes 4.7 MB compressed JSON / 12.3 MB SQLite, query times) are in the git history of this file if that project wants them.

## Plan
Every item below was agreed one by one with the user (2026-12-14), and #code ran 2026-12-14.

### Earlier items
- [x] C1. "Results up to <date>" on the user pages.
  - Agreed (user, 2026-12-14): a small grey "Results up to Sat 12 Dec 2026" (MAX(se_date) from tse_sessions, R21 formatter) under the Home heading and in the R18 shared header on player and session pages.
- [x] C2. Plainer wording, and one Score column in place of %, VP and XIMP (player history).
  - Agreed (user, 2026-12-14): Player History's %, VP and XIMP columns become one **Score** column using formatScoreValue as the session page does (MP "54.20%", VP and XIMP a plain "12.50"; the Scoring column beside it names the type); the Scoring column and filter stay; the R6 CSV has one Score column plus Scoring. The wording part is covered by R16 / R17.
- [x] C3. Side margins on player and session pages, and router navigation in place of `window.location.href` (PlayerPageClient, SessionPageClient).
  - Agreed (user, 2026-12-14): player and session pages get the same outer padding as Home (`px-4 py-6`, as src/app/page.tsx); Player History's row click uses `router.push` in place of `window.location.href` (the session page's row click goes with R12).
- [x] C4. Latest sessions can be filled by one event, because each round is its own session: 7 of the 10 on 2026-12-13. Group by event?
  - Agreed (user, 2026-12-14): Home "Latest sessions" lists the newest HOME_LATEST_SESSIONS_LIMIT (10) **events**, grouping rounds by se_date + se_club_nzb + se_event_name (the R10 rule); a multi-round event shows "N rounds". Clicking goes to the event's summary session when one exists, otherwise round 1 (lowest se_run_id).
- [x] C5. Rankings: offer a recent period as well as all data. Needs new stats, so agree it with the pipeline session.
  - Agreed (user, 2026-12-14): a **Period** choice (All time | Last 12 months) beside the Tournament Type toggle on Home → Rankings, both sub-tabs. Option 1: the pipeline's stats steps (4 Player Stats, 5 Partner Stats) also store 12-month figures in ta1_player_stats / ta2_partner_stats. **12 months counted back from MAX(se_date)**, not from the run date. Length in a new constant (proposed `RANKING_RECENT_MONTHS = 12`).
  - Backfill: after the code change, run steps 4 and 5 once on locallocal, then copy ta1 / ta2 to prod with rs7-dbadmin; no scraping or rebuild.
    - [x] User runs stats steps 4 (Player Stats) and 5 (Partner Stats) on locallocal at http://localhost:4040/owner/pipeline (fills the '12m' rows and applies C6's new partner minimum). Done 2026-12-14 (Finish → Run All); confirmed on locallocal: ta1 33,506 '12m' rows, ta2 61,524 '12m' rows; ranked MP / VP partnerships now start at 10 sessions.
    - [ ] After the prod SQL and the #commit deploy: copy ta1_player_stats and ta2_partner_stats locallocal → prod with rs7-dbadmin
  - Agreed (user, 2026-12-14): **choice 2, a new period column**: `a1_period` / `a2_period` varchar(3) NOT NULL DEFAULT 'all', values 'all' | '12m'; the unique keys become (a1_plid, a1_group, a1_period, a1_score_type) and (a2_paid, a2_group, a2_period, a2_score_type); every existing ta1 / ta2 read adds period = 'all' (about 50 places in 12 files); Rankings filter on group + period (8 combinations). Rows roughly double (ta1 ~48k → ~95k, ta2 ~140k → ~280k).
  - Manual SQL (given to the user 2026-12-14; scripts/schema.sql updated to match at #code). Run on locallocal **after #code, before testing**; on prod **before #commit deploys**, and copy ta1 / ta2 to prod only after the deploy. Running it earlier breaks the current stats steps, whose `ON CONFLICT (a1_plid, a1_group, a1_score_type)` needs the old key.
    - [x] User runs on locallocal (2026-12-14; confirmed: both columns default 'all', new unique keys, 48,495 ta1 rows all 'all')
    - [x] User runs on prod (2026-12-15; confirmed read-only on prod: both columns default 'all' NOT NULL, new unique keys present)
    ```
    ALTER TABLE ta1_player_stats ADD COLUMN a1_period character varying(3) DEFAULT 'all' NOT NULL;
    ALTER TABLE ta1_player_stats DROP CONSTRAINT ta1_player_stats_a1_plid_a1_group_a1_score_type_key;
    ALTER TABLE ta1_player_stats ADD CONSTRAINT ta1_player_stats_a1_plid_a1_group_a1_period_a1_score_type_key UNIQUE (a1_plid, a1_group, a1_period, a1_score_type);

    ALTER TABLE ta2_partner_stats ADD COLUMN a2_period character varying(3) DEFAULT 'all' NOT NULL;
    ALTER TABLE ta2_partner_stats DROP CONSTRAINT ta2_partner_stats_a2_paid_a2_group_a2_score_type_key;
    ALTER TABLE ta2_partner_stats ADD CONSTRAINT ta2_partner_stats_a2_paid_a2_group_a2_period_a2_score_type_key UNIQUE (a2_paid, a2_group, a2_period, a2_score_type);
    ```
  - Agreed (user, 2026-12-14): the new columns go **at the end** of each table (plain ADD COLUMN; no backup / recreate).
- [x] C6. Partnership rankings: the minimum is 5 sessions for MP and VP, and the top five pairs have 5 to 8. Raise it?
  - Agreed (user, 2026-12-14): option 1, `MIN_RANKING_SESSIONS_PARTNER_MP` and `MIN_RANKING_SESSIONS_PARTNER_VP` go from 5 to **10** (XIMP unchanged). The Partnerships "≥ N" dropdown becomes 10, 20, 50 (PARTNER_SESSIONS_MIN_OPTIONS_STANDARD drops its now-duplicate 10). Afterwards run stats steps 4 and 5 once on locallocal and copy ta2 to prod (can be the same run as C5's backfill).
- [x] C7. `FilterTracked.tsx` is no longer used. Delete it?
  - Agreed (user, 2026-12-14): delete `src/ui/shared/FilterTracked.tsx` (and any Constants-page reference to it).

### Review 2026-12-14 — player page
- [x] R1. Tab order becomes Player History, Partners, Player Stats. Player History stays the default (user, 2026-12-14: stats change little, so opening on them is not useful). Agreed (user, 2026-12-14): club, grade and rank go in the page heading, shown on every tab.
- [x] R2. "Recent form": average of the last 20 sessions next to the all-time average, per scoring type, summaries left out, ▲/▼ against the all-time average. Worked out from the results already loaded; no pipeline change.
  - Agreed (user, 2026-12-14): last **20** sessions, held in constants. No existing constant covers it; new one proposed: `RECENT_FORM_SESSIONS = 20` in `src/lib/constants.ts` (and listed on the Constants page).
  - Agreed (user, 2026-12-14): shows in **two places**:
    - the player page heading, under the name: one line per scoring type the player plays ("MP: 51.8% all-time · 54.2% last 20 ▲"), from the results already loaded;
    - the Home "My players" list, which needs a new query for the last 20 sessions of each starred player (window function over tre_results / tse_sessions).
- [x] R3. History: show the pair's position in each session ("3rd of 14"). Needs a window function in the player-results query.
  - Agreed (user, 2026-12-14): yes, as a **new column** in the Player History table.
  - Agreed (user, 2026-12-14): heading **"Place"**, shown as **"3 / 14"**; ties shared with RANK() (two equal top scores are both 1, the next is 3); one list across the whole session, since tre_results holds no N-S / E-W direction (accepted limitation for two-winner Mitchell fields). R9 (session page) uses the same ranking.
- [x] R4. History: hide internal columns.
  - Agreed (user, 2026-12-14): (1) the Run ID column and its filter show **only when `NEXT_PUBLIC_APPENV_ISDEV === 'true'`** (local), hidden on production (the run id stays on the session page heading); (2) Summary column shows the amber "Summary" badge on summary rows only, blank otherwise (no "Session" / "?" text); the Summary filter stays.
  - Rejected: a "date to" filter.
- [x] R5. Graph: add an "All partners" line (overall form), not only one line per partner.
  - Agreed (user, 2026-12-14): one extra line through every session in date order, smoothed by the same Smooth setting; thick and dark; ticked at the start; has its own chip so it can be switched off. Not shown on the partnership page (it would equal the single partner line).
- [x] R23. Graph Smooth default changes from 10 to **20** (user, 2026-12-14), taken from `RECENT_FORM_SESSIONS` (R2) so the heading figure and the graph always match; today it is an inline `useState(10)` in PerformanceChart. The dropdown choices stay Off / 5 / 10 / 20 / 50, moved from inline `<option>`s into a named constant (proposed `CHART_SMOOTHING_OPTIONS = [0, 5, 10, 20, 50]`).
- [x] R6. Graph view shows two export buttons ("Export Graph CSV" and the chart's own "Export CSV"). Keep one.
  - Revised (user, 2026-12-14): a CSV export always gives **all the data**, and the user filters the CSV themselves. So there is **one button, "Export all data"**, the same on the Data and Graph views. It exports every result of the player (every partner, every scoring type, summaries included) with **all columns**, including those hidden on screen (Run ID) and the new Place. On the partnership page it exports every session of that pair.
  - Removed: the Data view's filtered "Export CSV", "Export Graph CSV" (`exportGraphCSV`), and the graph's own "Export CSV" (ticked partners plus smoothed values, `exportCSV` in PerformanceChart).
  - Agreed (user, 2026-12-14): the on-screen filters are ignored; the export is always every row.
- [x] R7. Partnership page: list the sessions played together (today only the chart and averages).
  - Agreed (user, 2026-12-14): same page and address as today (`/player/<id>?partner=<id>`), with a **Data / Graph** switch under the heading, **opening on Data**. Data lists the pair's sessions; Graph is today's chart with its MP / VP / XIMP toggle, unchanged.
  - Agreed: Player History's table becomes **one shared component** used by both pages (columns, R3's Place and filters the same). On the partnership page the partner column and partner filter are hidden, as every row has the same partner.
- [x] R8. Consistency shows only at 10+ sessions; the 10 is typed inline. Move to a named constant.
  - Agreed (user, 2026-12-14): new `CONSISTENCY_MIN_SESSIONS = 10` in `src/lib/constants.ts` (no existing constant covers it), listed on the Constants page; value unchanged.

- [x] R26. (Raised in testing, user 2026-12-14.) Player page heading: the club · grade · rank line and the recent-form lines go in their own collapsible rs7-shared MyBox (`collapsible`), separate from the name / NZ# / star box. Title, starting open or closed, and whether the open state is remembered: to agree.
  - Agreed (user, 2026-12-14): title **"Player summary"**; starts **open**; the open / closed state **is remembered**. MyBox has no way to remember it (only `defaultOpen`, no change callback), so this needs an rs7-shared amendment or a local approach: to agree.
  - Agreed (user, 2026-12-14): rs7-shared MyBox gains an optional `storageKey` prop (localStorage), changed in an rs7-shared session (rs7-shared 2.1.100, commit 234aeae5, installed by #reinstall). Key `rs7_br_player_summary_open`, held in a new constant PLAYER_SUMMARY_OPEN_STORAGE_KEY.
- [x] R27. (Raised in testing, user 2026-12-14.) Default rows per page 20 → **10** (`ROWS_PER_PAGE` in src/lib/constants.ts, used by every paged table). Revised from 15 (user, 2026-12-14): 10 is already in the shared page-size dropdown (10 / 20 / 50 / 100), so only the constant changes. Saved page sizes in sessionStorage keep their old value until that state is cleared.

### Review 2026-12-14 — session page
- [x] R9. "#" is just the row number; tied scores get different numbers. Show a position with ties shared. Agreed (user, 2026-12-14): same RANK() ranking as R3, so both pages agree.
- [x] R10. Link to the other sessions of the same event (rounds and the summary), and to the original nzbridge page.
  - Agreed (user, 2026-12-14): under the session heading, "Rounds in this event: 1 · 2 · **3** · … · Summary". An event's rounds are the sessions with the same se_date, se_club_nzb and se_event_name (checked on locallocal: e.g. Mt Albert Ryman 5A Swiss Pairs on 2026-12-12 is 7 sessions, run_id 251148–251163), numbered by se_run_id; the current round in bold; "Summary" only when a se_is_summary row exists; nothing shown for a single-round session.
  - Agreed (user, 2026-12-14): a "View on nzbridge ↗" link (`https://www.nzbridge.co.nz/results.html?run_id=<se_run_id>`, new tab), as the Sessions tab already uses, on every session page.
  - Noted: se_tournament holds values like "5A" and "40C"; code reads the last letter as the A/B/C type.
- [x] R11. Highlight the pair you came from.
  - Agreed (user, 2026-12-14): the row of the pair you came from is highlighted light yellow, and the results open at the page holding that row. Only when arriving from a player or partnership page.
  - Mechanism (as built): links from Player History / the partnership list add `?plid=<pl_plid>` to `/session/<se_seid>`; the session page highlights the row containing that player.
- [x] R12. Clicking a row opens the partnership page, clicking a name opens the player; nothing tells you that. Make it visible, or pick one.
  - Agreed (user, 2026-12-14): session page Results table: the two names stay links to the player pages; a visible "Pair ›" link at the end of each row opens the partnership page; the row itself is no longer clickable (removes the `window.location.href` row click).

### Review 2026-12-14 — home, players, sessions, rankings
- [x] R13. Rankings filters are not remembered when you go to a player and come Back (Players and Sessions tabs are).
  - Agreed (user, 2026-12-14): RankingsPageClient saves and restores its state in sessionStorage the same way HomePageClient does (key `${SESSION_STORAGE_PREFIX}rankings_state`, i.e. `rs7_br_rankings_state`): sub-tab, scoring type, tournament group, both sessions-min, both Top N, all filters, page and page size of both sub-tabs. Multi-selects restore inside their onOptionsLoaded, as on the other tabs.
- [x] R14. Partnership rankings: hide the internal partnership ID column; make each row open the partnership page.
  - Agreed (user, 2026-12-14): the ID column (pa_paid) and its filter show **only when `NEXT_PUBLIC_APPENV_ISDEV === 'true'`** (true in .env.locallocal and .env.localprod, unset on Vercel), for local debugging; hidden on production. Each row gets a "Pair ›" link to the partnership page, as R12.
  - Agreed (user, 2026-12-14): the same dev-only rule applies to R4's Run ID column (see R4).
- [x] R15. Rankings: "Top N" and paging do the same job. Keep paging only?
  - Agreed (user, 2026-12-14): remove the Top N dropdown (TopNSelect, TOP_OPTS, topN / partnerTopN state, and the playersTopN / partnersTopN params in /api/rankings) from both sub-tabs. Paging (server-side) and the "≥ N sessions" minimum stay.
- [x] R16. Players tab: page-size options are [15, 20, 50, 100]; every other table uses the shared default. "Excl. 0" toggle needs a plainer label.
  - Agreed (user, 2026-12-14): (1) remove `rowsOptions={[15, 20, 50, 100]}` from the Players tab's MyPaginationFooter so it uses the shared default (10, 20, 50, 100); (2) relabel the "Excl. 0" toggle "Members only" (still on by default, same behaviour), with a MyHelpField tip: "Hides players with no NZ Bridge number (visitors and guests)."
- [x] R17. Sessions tab: "ID" is the nzbridge run id and links off-site; "Tournament Name" is the event name. Rename the headings.
  - Agreed (user, 2026-12-14), Home → Sessions tab (`/?tab=sessions`): (1) the ID column and its filter show only when `NEXT_PUBLIC_APPENV_ISDEV === 'true'`, as R4 / R14; (2) "Type" → "Tournament"; (3) "Tournament Name" → "Event". Player History's "Session" heading → "Event" as well (it holds se_event_name).

### Review 2026-12-14 — whole app
- [x] R18. Player and session pages have no search box and no app heading; only Back / Home. Add a small shared header with the player search.
  - Agreed (user, 2026-12-14): one new shared header component used by `/player/<id>` and `/session/<id>` (not Home): "Bridge Results Tracker" (link to Home), the Find a player search (reusing HeaderTypeahead as on Home, picking opens `/player/<plid>`), and a Home link. The Back link stays under it.
- [x] R19. Browser tab title is always "Bridge Results Tracker", and the description says "Auckland Bridge Club". Put the player or event name in the title.
  - Agreed (user, 2026-12-14): the title starts with the common part **"RS7_Bridge_Tracker"**, then the page: Home "RS7_Bridge_Tracker"; player page "RS7_Bridge_Tracker Martin Reid"; session page "RS7_Bridge_Tracker <event name> <date>". The common part held in one constant (proposed `APP_TITLE = 'RS7_Bridge_Tracker'`).
  - Agreed (user, 2026-12-14): the on-page headings (Home h1 and the R18 header) also show APP_TITLE, "RS7_Bridge_Tracker".
  - Agreed (user, 2026-12-14): description (layout.tsx metadata) becomes "NZ bridge club results, player rankings and partnership history".
- [x] R20. Three different tab styles (home, player, rankings). Use one.
  - Revised and agreed (user, 2026-12-14): the three looks stay (boxed main tabs, underlined sub-tabs, pill view switch); no visible change. Today the boxed classes are typed out at each of 7 tabs. Each style is defined once and every tab uses it, including R7's new Data / Graph switch. Proposed: one local component `src/ui/shared/AppTab.tsx` wrapping rs7-shared's MyTab with a `kind` prop ('main' | 'sub' | 'pill'); to confirm at #code.
- [x] R22. Browser storage keys all start with `rs7_` (user, 2026-12-14, so they can be found easily). The one key here without it: `PIPELINE_TO_DATE_STORAGE_KEY = 'pipeline_to_date'` in `src/ui/admin/PipelineTable.tsx` (localStorage, owner Pipeline page) becomes `${SESSION_STORAGE_PREFIX}pipeline_to_date`, i.e. `rs7_br_pipeline_to_date`. The saved To-date is lost once (the field starts empty the first time). Every other key already has the prefix: `rs7_br_my_players`, the page-state keys `rs7_br_…`, and rs7-shared's back-link keys `rs7_shr_…`.
- [x] R24. CRON_SECRET removed (user, 2026-12-14: crons are no longer used in production).
  - [x] User deletes the CRON_SECRET line from .env.locallocal and .env.localprod. (Done by the user 2026-12-14; confirmed both files no longer have it.)
  - [x] User deletes the CRON_SECRET environment variable in Vercel (project rs7-bridge-tracker → Settings → Environment Variables). (User reported removed, 2026-12-14.)
  - The checkCronAuth code in the three routes is still present (checked 2026-12-14) and stays unless the user asks for it to go.
  - [x] Remove the CRON_SECRET row from the Constants page (ConstantsPage.tsx) and update the Production / Cron notes in .claude/CLAUDE.md. The checkCronAuth functions stay: with no secret set they let every call through, and re-enabling crons would need the secret added back.
- [x] R25. Table rows are too tall (user, 2026-12-14). Today each `<td>` sets its own padding: 70 cells `py-1.5` (6 px, ~33 px rows), 76 `py-1`, 4 `py-0.5`, 1 `py-4` (empty-state), across 10 files.
  - Agreed (user, 2026-12-14): **option 1**: define one utility in `src/app/globals.css`, `@utility row-cell { padding-top: 0.25rem; padding-bottom: 0.25rem; }` (**4 px**, ~29 px rows), next to the existing `text-xxs`; every **data-row** cell in **all tables** (user and owner pages) uses `row-cell` in place of its own `py-*`. Changing the height later is a one-line edit.
  - Left as they are: header rows, filter rows (`align-top` rows of inputs) and the empty-state cell.
- [x] R21. (Agreed format, user 2026-12-14: **"Sat 12 Dec 2026"**, from one shared formatter, on Player History, Partners "Last played", Home → Sessions, Home Latest sessions and the session page heading. CSV export keeps YYYY-MM-DD; date filters keep the browser date picker. Agreed (user, 2026-12-14): tables that have a **Day** column (Player History, Home → Sessions) **keep it**, since its filter is needed, and their Date column shows **"12 Dec 2026"** without the weekday; places with no Day column (Partners "Last played", Latest sessions, session page heading) show "Sat 12 Dec 2026". The shared formatter takes an option for with / without the weekday.) Dates show as 2026-12-12 everywhere. Use one NZ-style format (Sat 12 Dec 2026) through one formatter.

## Changes

### src/lib/constants.ts
- New constants: APP_TITLE, RECENT_FORM_SESSIONS (20), CHART_SMOOTHING_OPTIONS ([0, 5, 10, 20, 50]), CONSISTENCY_MIN_SESSIONS (10), STATS_PERIOD_ALL ('all'), STATS_PERIOD_RECENT ('12m'), RANKING_RECENT_MONTHS (12). MIN_RANKING_SESSIONS_PARTNER_MP / _VP 5 → 10 (C6). TABLE_ROW_HEIGHT_PX 33 → 29 to match row-cell (R25). HOME_LATEST_SESSIONS_LIMIT now counts events (C4).

### scripts/schema.sql
- ta1_player_stats.a1_period and ta2_partner_stats.a2_period (varchar(3) NOT NULL DEFAULT 'all', at the end); unique keys now include the period (C5).

### src/lib/actions/statsCompute.ts
- Each group run computes both periods ('all' and '12m', the last RANKING_RECENT_MONTHS months back from MAX(se_date)); the '12m' rows of the group are zeroed first; upserts and rank queries carry the period (C5). Pipeline logging (sub-steps a–d) unchanged.

### src/app/api/rankings/route.ts
- Takes ?period= ('all' | '12m') and filters ta1 / ta2 on it; playersTopN / partnersTopN removed (C5, R15).

### src/app/api/admin/players/route.ts, src/lib/actions/players.ts, src/lib/actions/build-viewer.ts
- Every ta1 / ta2 read outside Rankings asks for period 'all'; build viewer shows and orders by the period (C5).
- players.ts: new getRecentForm(plids) — all-time and last-RECENT_FORM_SESSIONS averages per player and scoring type (R2).

### src/ui/admin/BuildDataViewer.tsx
- ta1 / ta2 tabs: period column filter (C5).

### src/ui/admin/PipelineTable.tsx
- Step 4 / 5 SQL previews and text mention the period; localStorage key now rs7_br_pipeline_to_date (R22); data-row cells use row-cell (R25).

### src/lib/actions/sessions.ts
- New getLatestSessionDate (C1), getLatestEvents (C4) and getEventRounds (R10).

### src/lib/formatSessionDate.ts (new)
- One date formatter: "Sat 12 Dec 2026", or "12 Dec 2026" without the weekday (R21).

### src/lib/formatRecentForm.ts (new)
- One recent-form line ("MP: 51.80% all-time · 54.20% last 20 ▲"), shared by the player heading and Home My players (R2).

### src/app/globals.css
- `@utility row-cell` (4 px top / bottom padding) for data-row cells (R25).

### src/ui/shared/AppTab.tsx (new)
- AppTab (kind 'main' boxed / 'sub' underlined) and AppViewSwitch (pill Data / Graph), each style defined once (R20).

### src/ui/shared/AppHeader.tsx (new)
- Header on player and session pages: APP_TITLE link to Home, "Results up to", Find a player, Home link (R18, C1). ResultsUpTo also used on Home.

### src/app/layout.tsx
- Default title APP_TITLE; description "NZ bridge club results, player rankings and partnership history" (R19).

### src/app/player/[id]/page.tsx, src/app/session/[id]/page.tsx
- Home's margins (px-4 py-6), AppHeader, and generateMetadata titles: "RS7_Bridge_Tracker <player>" (partnership page adds " with <partner>") and "RS7_Bridge_Tracker <event> <Sat 12 Dec 2026>" (C3, R18, R19). Session page wraps the client in Suspense (it reads ?plid=).

### src/ui/home/HomePageClient.tsx
- Heading APP_TITLE with "Results up to" (R19, C1); tabs via AppTab (R20); Players: shared page sizes, "Excl. 0" → "Members only" with help tip (R16); Sessions: Run ID column and filter only when ISDEV, "Tournament" / "Event" headings, dates "12 Dec 2026" (R17, R21); data rows row-cell (R25).

### src/ui/home/HomeStart.tsx
- Latest sessions lists events ("N rounds"), opening the summary else round 1 (C4); My players show one recent-form line per scoring type (R2); dates "Sat 12 Dec 2026" (R21).

### src/app/api/players/[id]/results/route.ts
- Rows carry place (RANK in the session, ties shared) and pairs (R3).

### src/app/api/sessions/[id]/results/route.ts
- Rows carry place (RANK, ties shared) (R9).

### src/ui/player/ResultsHistory.tsx (new)
- The Player History table moved out of PlayerPageClient and shared with the partnership page (R7): filter hook (saved per player / per pair), table, "Export all data" button. One Score column (C2), Place "3 / 14" (R3), "Event" heading (R17), Run ID only when ISDEV, Summary badge only on summary rows (R4), dates "12 Dec 2026" (R21), row click via router with ?plid= (C3, R11), Partner column hidden on the partnership page, row-cell rows (R25). The CSV has every row and every column, including Run ID, Place and Pairs, dates YYYY-MM-DD (R6).

### src/ui/player/PlayerPageClient.tsx
- Tabs Player History / Partners / Player Stats via AppTab (R1, R20); heading shows club, grade, rank and recent-form lines (R1, R2); uses ResultsHistory (R7); one "Export all data" on Data and Graph (R6); partnership page gets a Data / Graph switch opening on Data (R7); Consistency from CONSISTENCY_MIN_SESSIONS (R8); Player Stats rows row-cell.

### src/ui/player/PerformanceChart.tsx, src/ui/graphs/graph_types.ts, src/ui/graphs/graph_charts.tsx
- "All partners" line (thick, dark, own chip, ticked at the start, player page only) (R5); Smooth starts at RECENT_FORM_SESSIONS, choices from CHART_SMOOTHING_OPTIONS (R23); the chart's own Export CSV removed (R6). Datasets take an optional borderWidth.

### src/ui/player/PartnersTable.tsx
- "Last played" as "Sat 12 Dec 2026" (R21); rows row-cell (R25).

### src/ui/session/SessionPageClient.tsx
- Place column (RANK, ties shared) (R9); "Rounds in this event" and "View on nzbridge ↗" (R10); ?plid= highlights the pair light yellow and opens its page (R11); names stay links, "Pair ›" link, row not clickable (R12); heading date "Sat 12 Dec 2026" (R21); rows row-cell (R25).

### src/ui/rankings/RankingsPageClient.tsx
- State saved under rs7_br_rankings_state and restored (R13); Top N removed (R15); Period toggle (C5); partnership minimum choices 10 / 20 / 50 (C6); partnership ID column and filter only when ISDEV, "Pair ›" link per row (R14); sub-tabs via AppTab (R20); rows row-cell (R25). HeaderTypeahead takes an optional initialValue (restored name filters).

### src/ui/admin/DataTableShared.tsx, src/ui/admin/PlayersAdmin.tsx, src/ui/owner/ConstantsViewer.tsx
- Data-row cells use row-cell (R25).

### src/ui/owner/ConstantsPage.tsx
- New constants and their functions listed; NEXT_PUBLIC_APPENV_ISDEV consumers updated; CRON_SECRET row removed (R24).

### src/ui/shared/FilterTracked.tsx
- Deleted (unused) (C7).

### .claude/CLAUDE.md
- CRON_SECRET removal noted; ISDEV's ID-column role; ta1 / ta2 period column; stats steps compute both periods.

### R26 / R27 (2026-12-15)
#### src/lib/constants.ts
- New PLAYER_SUMMARY_OPEN_STORAGE_KEY (`rs7_br_player_summary_open`) (R26); ROWS_PER_PAGE 20 → 10 (R27).
#### src/ui/player/PlayerPageClient.tsx
- The club · grade · rank line and recent-form lines moved out of the name box into a collapsible rs7-shared MyBox titled "Player summary", starting open, open / closed remembered via storageKey (R26).
#### src/ui/owner/ConstantsPage.tsx
- PLAYER_SUMMARY_OPEN_STORAGE_KEY listed.

## Testing
- [ ] Run stats steps 4 (Player Stats) and 5 (Partner Stats) on locallocal at http://localhost:4040/owner/pipeline first, so the 12-month figures and the new partner minimum exist
- [ ] http://localhost:4040/ (Home tab): heading "RS7_Bridge_Tracker" with "Results up to Sat 12 Dec 2026" under it; browser tab title "RS7_Bridge_Tracker"
- [ ] Home tab, Latest sessions: one row per event, multi-round events say "N rounds", dates "Sat 12 Dec 2026"; clicking an event opens its summary (or round 1)
- [ ] Home tab, My players: each starred player shows one line per scoring type, e.g. "MP: 53.45% all-time · 54.20% last 20 ▲"
- [ ] http://localhost:4040/?tab=players: toggle reads "Members only" with a ? tip; page-size choices are the shared 10 / 20 / 50 / 100; rows are shorter
- [ ] http://localhost:4040/?tab=sessions: headings "Tournament" and "Event"; Date shows "12 Dec 2026"; ID column shows locally (ISDEV) — and should not show on production
- [ ] http://localhost:4040/?tab=rankings: no Top N box; Period toggle (All time | Last 12 months) changes the figures; Partnerships minimum offers ≥ 10 / 20 / 50; partnership ID column shows locally; "Pair ›" opens the partnership page
- [ ] Rankings: change sub-tab, scoring, group, period, a filter and the page, open a player, press Back — everything comes back as it was
- [ ] Open a player (e.g. http://localhost:4040/player/11216): header with app name, "Results up to", Find a player and Home; margins as Home; tab title "RS7_Bridge_Tracker <name>"; heading shows club · grade · rank and the recent-form lines; tabs in order Player History, Partners, Player Stats, opening on Player History
- [ ] Player History, Data: one Score column (MP "54.20%", VP / XIMP a plain number), a Place column ("3 / 14"), "Event" heading, Summary badge only on summary rows, Run ID only locally, Date "12 Dec 2026"
- [ ] Player History: "Export all data" (Data and Graph views) downloads every result with every column (Run ID, Place, Pairs, Score, dates YYYY-MM-DD), ignoring the filters
- [ ] Player History, Graph: thick dark "All partners" line and chip (click toggles it); Smooth starts at "20 sessions"; no separate Export CSV
- [ ] Partners tab: "Last played" shows "Sat 12 Dec 2026"
- [ ] Player Stats tab: Consistency still shows only from 10 sessions
- [ ] Partnership page (click a partner): Data / Graph switch, opening on Data; table has no Partner column; Graph has no "All partners" line; "Export all data" gives the pair's sessions; tab title includes " with <partner>"
- [ ] Click a Player History row: the session page opens with that pair highlighted light yellow, on the page holding it; Place column replaces "#", tied scores share a place
- [ ] Session page: date "Sat 12 Dec 2026"; "View on nzbridge ↗" opens nzbridge in a new tab; for a multi-round event "Rounds in this event: 1 · 2 · 3 … · Summary" with the current one bold (the highlight stays when switching rounds); single-round sessions show no rounds line; names open players, "Pair ›" opens the partnership; rows are not clickable; tab title "RS7_Bridge_Tracker <event> <date>"
- [ ] http://localhost:4040/owner (Constants tab): new constants listed, no CRON_SECRET row
- [ ] http://localhost:4040/owner/pipeline: the To-date box is empty once (new storage key), then remembered; tables have shorter rows
- [ ] Before the #commit deploy: run the C5 SQL on prod; after the deploy, copy ta1 / ta2 to prod with rs7-dbadmin
- [ ] Player page (e.g. http://localhost:4040/player/11216): under the name box, a "Player summary" box with a chevron holds club · grade · rank and the MP / VP / XIMP form lines; it starts open
- [ ] Close "Player summary", open another player or reload: it stays closed; open it again: it stays open
- [ ] Every paged table (Home Players / Sessions, Rankings, Player History, Partners, Session results) starts at 10 rows per page; a table whose page size you changed earlier keeps your choice until the browser session ends
