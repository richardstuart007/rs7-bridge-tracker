# rs7-bridge-tracker — Data Flow Reference

> **Last updated:** 2026-12-12 (data dictionary redesign)
> How data gets from nzbridge.co.nz into the database, which tables each step reads and writes,
> and SQL to check each step. The live, step-by-step view is the `/owner/dataflow` page
> (`src/ui/dataflow/sections.tsx`); the steps run from `/owner/pipeline`.

---

## Data dictionary rules

- Every table is `t<id>_<name>` and every column is `<id>_<element>`. The same element has the
  same `<element>` name in every table (e.g. `s1_score_type` → `se_score_type` → `a1_score_type`).
- The `_nzb` suffix means nzbridge's own number for a thing: `cl_club_nzb`, `pl_player_nzb`,
  `se_club_nzb`, `s1_club_nzb`.
- `run_id` is nzbridge's own session number (`results.html?run_id=N`): `s1_run_id`, `s2_run_id`,
  `se_run_id`. `pip_run_id` is our pipeline run number.
- Our own ids use the `<id>` form: `plid`, `seid`, `paid`, `reid`, `pipid`, `s1id`, `s2id`.
- A club name is stored only in `tcl_clubs.cl_club`; every other table holds the club number and
  joins `tcl_clubs` for the name.

---

## How data arrives

nzbridge.co.nz blocks server-side fetches (Cloudflare bot check), so pages are fetched in the
user's own browser and posted to the local app (locallocal) by bookmarklets:

| Bookmark | Group | What it posts |
|---|---|---|
| AKBC scrape | `akbc` | One day of the AKBC club search (`results.html?mp_filter_club=106&date_start=&date_end=`), then each session's results page |
| Players scrape | `tracked` | Each tracked player's history (`online-points.html?mp_user=<player_nzb>`), then each missing session's results page. The history page also updates that player's club, rank, grade, rating and points in `tpl_players` (tracked players only) |

The installed bookmark is only a loader: each click fetches the current script from
`GET /api/build/bookmark-script`. An AKBC click starts with the last day searched, so a day that
stopped part-way is completed.

Each posted page goes to `POST /api/build/import-akbc-page` → `importAkbcPage(html, onlyRunId, group)`.

After loading, the statistics steps (Build Partners, Player Stats, Partner Stats) run on locallocal,
then dbadmin copies locallocal → prod.

---

## Step 1 — Import a page (staging)

**Code:** `pipelineScrape.ts` `importAkbcPage` → `persistSessionsFromPage`; `clubs.ts`.

1. **Refresh clubs** — `refreshClubsFromPage` reads the page's club dropdown
   (`select[name="mp_filter_club"]`: every club number with its current name) and upserts
   `tcl_clubs` by `cl_club_nzb`. It never deletes, and never touches the local rows
   `NO_CLUB_NZB` (0, "No club") and `ARCHIVE_CLUB_NZB` (997, "Archive").
2. **Parse** the header row (date, club label, event name, score type, tournament) and each
   pair's score.
3. **Club number** — `s1_club_nzb`:
   - AKBC group → `AKBC_CLUB_NZB` (106).
   - Tracked group → the row's club label matched against `tcl_clubs` names; no match →
     `NO_CLUB_NZB`. The label itself is kept in `s1_club`.
4. **Players** — `getOrCreatePlayer` finds each `tpl_players` row by the letters of its name
   (spaces, hyphens, apostrophes and capitals ignored), or creates one with `pl_player_nzb` 0. Names
   are stored in one style (`playerName.ts`): O'brien → Obrien, McLeod → Mcleod.
5. **Write staging** — `wk_s1_sessions` (one row per run_id) and `wk_s2_results` (one row per pair).

**Writes:** `tcl_clubs`, `tpl_players`, `wk_s1_sessions`, `wk_s2_results`.

```sql
SELECT s1_run_id, s1_date, s1_club, s1_club_nzb, s1_event_name, s1_score_type
FROM wk_s1_sessions ORDER BY s1_date DESC LIMIT 20;

SELECT s2_run_id, s2_plid1, s2_plid2, s2_score_value
FROM wk_s2_results WHERE s2_run_id = <run_id>;
```

---

## Step 2 — Build Sessions

**Code:** `buildSteps.ts` `buildSessionsFromStaging`.

1. Inserts one `tse_sessions` row per `wk_s1_sessions` row not already present: day of week from
   the date, `se_score_type` from `s1_score_type`, `se_event_name` from `s1_event_name`,
   `se_club_nzb` from `s1_club_nzb`.
2. **Club fix-up** — an existing session stored as `NO_CLUB_NZB` takes the club number from a
   later import that knows it (`s1_club_nzb <> NO_CLUB_NZB`).
3. Logs a warning for each club label among newly built `NO_CLUB_NZB` sessions.

**Reads:** `wk_s1_sessions`. **Writes:** `tse_sessions`.

```sql
SELECT se_seid, se_run_id, se_date, se_club_nzb, cl_club, se_event_name, se_score_type
FROM tse_sessions
LEFT JOIN tcl_clubs ON cl_club_nzb = se_club_nzb
ORDER BY se_date DESC LIMIT 20;

-- Sessions with no known club
SELECT COUNT(*) FROM tse_sessions WHERE se_club_nzb = 0;
```

---

## Step 3 — Build Results

**Code:** `buildSteps.ts` `buildResultsFromStaging`.

1. Upserts a `tpa_partners` row for each pair (`pa_plid1` / `pa_plid2`).
2. Inserts one `tre_results` row per (session, partnership): `re_score_value` from
   `s2_score_value`, cut off at `SCORE_LIMIT_MIN` / `SCORE_LIMIT_MAX` (constants.ts). Its meaning comes from the session's
   `se_score_type`.
3. `flagBadData.ts` checks every session whose `se_data_code` is NULL and records the reason (a code, see `DATA_CODE_REASONS` in constants.ts) its
   scores can't be trusted, or `0` when they are good. Flagged sessions are shown but left
   out of the stats. Set `se_data_code` to `0` after a manual fix; it is not flagged again.

**Reads:** `wk_s2_results`, `tse_sessions`, `tpl_players`. **Writes:** `tpa_partners`, `tre_results`, `tse_sessions` (`se_data_code`).

```sql
SELECT re_reid, re_seid, re_paid, re_score_value
FROM tre_results WHERE re_seid = <seid>;
```

---

## Step 4 — Build Partners

**Code:** `/api/build/partners`. Status only: reports the `tpa_partners` row count, writes nothing.

---

## Steps 5 and 6 — Player Stats and Partner Stats

**Code:** `stats.ts` `rebuildPlayerStats` / `rebuildPartnerStats` (`statsCompute.ts`).

For each tournament group (A, B, C, All) and score type present, computes session count,
`score_avg`, `score_stddev` and ranks, skipping summary sessions (`se_is_summary`) and
sessions flagged as bad data (`se_data_code`).

**Reads:** `tre_results`, `tse_sessions`, `tpa_partners`.
**Writes:** `ta1_player_stats` (one row per player, group, score type),
`ta2_partner_stats` (one row per partnership, group, score type).

```sql
SELECT a1_plid, a1_group, a1_score_type, a1_sessions, a1_score_avg, a1_score_stddev, a1_avg_rank
FROM ta1_player_stats WHERE a1_plid = <plid>;

SELECT a2_paid, a2_group, a2_score_type, a2_sessions, a2_score_avg, a2_score_stddev, a2_avg_rank
FROM ta2_partner_stats WHERE a2_paid = <paid>;
```

---

## Tables

| Table | Holds |
|---|---|
| `tcl_clubs` | `cl_club_nzb` (key), `cl_club` — the only place a club name is stored |
| `tpl_players` | `pl_plid`, `pl_name`, `pl_player_nzb`, `pl_club_nzb`, `pl_rank`, `pl_grade`, `pl_rating`, `pl_a/b/c_points`, `pl_tracked` |
| `wk_s1_sessions` | Staging sessions: `s1_run_id`, `s1_date`, `s1_club` (label as scraped), `s1_club_nzb`, `s1_event_name`, `s1_score_type`, `s1_event_type`, `s1_tournament`, `s1_is_summary` |
| `wk_s2_results` | Staging pair scores: `s2_run_id`, `s2_plid1`, `s2_plid2`, `s2_score_value` |
| `tse_sessions` | `se_seid`, `se_run_id`, `se_date`, `se_day_of_week`, `se_club_nzb`, `se_event_name`, `se_score_type`, `se_event_type`, `se_tournament`, `se_is_summary`, `se_data_code` |
| `tpa_partners` | `pa_paid`, `pa_plid1`, `pa_plid2` |
| `tre_results` | `re_reid`, `re_seid`, `re_paid`, `re_score_value` |
| `ta1_player_stats` | Per player / group / score type stats |
| `ta2_partner_stats` | Per partnership / group / score type stats |
| `tpip_pipelinelog` | One row per pipeline step run (`pip_run_id`, `pip_step`, record counts, duration) |
| `tet_event_types`, `tgr_grades`, `trk_ranks` | Lookup lists (stored as names) |
