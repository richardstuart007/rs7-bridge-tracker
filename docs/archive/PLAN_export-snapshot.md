# PLAN_export-snapshot — rs7-bridge-tracker

## Title
Export snapshot for rs7-bridge-tracker-native (mobile app)

## Goal
A "Snapshot Export" tab on /owner (first built as pipeline step 6, moved by step 8a). It writes one
file, `rs7-bridge-tracker-snapshot.json`, on the PC, and that is where this app's part ends. The
mobile app rejects anything not in "import format v1" (below).

## Decisions (agreed: the user sent #code with these proposals in place)

- **D1. Folder on the PC:** `exported_data\`, i.e.
  C:\claude\rs7\rs7-bridge-tracker\exported_data\rs7-bridge-tracker-snapshot.json
  Same parent folder name as bridgeschool, and git-ignored. Each export overwrites the file.
- **D2. R2: AGREED, not part of this app.** The user copies the file to R2 and tells the native
  app where to import it from. No R2 steps, text or settings here.
- **D3. Finish "Run All":** includes the export as its last step, so the file always matches the
  stats just built. If an earlier step fails, Run All skips the export and says so on row 6.
- **D4. Pipeline log:** one step 6 row per export, with the total rows of all 10 tables as its
  output count. The count for each table is shown in the step's Processed cell, not stored.
- **D5. Local only:** the route refuses to run unless NEXT_PUBLIC_APPENV_ISDEV is 'true'. The
  other build routes have no such check, but on Vercel this one would let anyone trigger a read
  of all 10 tables, and it can't write the file there anyway.

## Import format v1 (fixed, given by the user)
UTF-8 JSON, compact, one object:

```
{
  "texp_export": { "exp_version": 1, "exp_exported_at": "<ISO UTC>", "exp_results_to": "<MAX(se_date) YYYY-MM-DD>" },
  "tpl_players": { "columns": [...], "rows": [[...], ...] },
  ...one entry per table...
}
```

All rows, these columns, database names exactly, no aliases. Every table is present even with no
rows. Row order doesn't matter.

| Table | Columns | Left out |
|---|---|---|
| tpl_players | pl_plid, pl_name, pl_player_nzb, pl_rank, pl_grade, pl_rating, pl_a_points, pl_b_points, pl_c_points, pl_club_nzb | pl_tracked |
| tse_sessions | se_seid, se_date, se_day_of_week, se_score_type, se_run_id, se_event_name, se_tournament, se_event_type, se_is_summary, se_club_nzb | |
| tre_results | re_reid, re_seid, re_paid, re_score_value | |
| tpa_partners | pa_paid, pa_plid1, pa_plid2 | |
| ta1_player_stats | a1_plid, a1_group, a1_period, a1_score_type, a1_sessions, a1_score_avg, a1_score_stddev, a1_avg_rank, a1_group_total, a1_pct_rank | a1_a1id |
| ta2_partner_stats | a2_paid, a2_group, a2_period, a2_score_type, a2_sessions, a2_score_avg, a2_score_stddev, a2_avg_rank, a2_group_total | a2_a2id |
| tcl_clubs | cl_club_nzb, cl_club | |
| tgr_grades | gr_grid, gr_grade | |
| trk_ranks | rk_rkid, rk_rank | |
| tet_event_types | et_etid, et_event_type | |

Checked against scripts/schema.sql: every column exists, and the three left-out columns are the
only ones in these tables not exported.

Values as stored, NULL as null, booleans as true/false. Two conversions, both done as casts in the
SELECT (a cast keeps the column's name, so no alias):
- `::float8` on the 10 numeric columns, so the driver returns numbers, not strings: pl_rating,
  pl_a_points, pl_b_points, pl_c_points, re_score_value, a1_score_avg, a1_score_stddev,
  a1_pct_rank, a2_score_avg, a2_score_stddev
- `::text` on se_date and MAX(se_date), so there is no time zone shift

## Compared with bridgeschool's Quiz Export
| Bridgeschool | Here |
|---|---|
| Written locally; the R2 copy is made by hand | Same, and not mentioned in this app |
| Everything built in memory first; a failed read writes nothing | Same |
| Database and absolute folder shown after the export | Same, in the Processed cell |
| Server action with its own /owner tab | Pipeline step with its own API route and Run button |
| Several set files plus a list file | One file, no list file |
| Pretty-printed | Compact |
| Removes other .json files from the folder | No: only this file is written |
| 3 MB limit per file | No limit (about 27 MB expected) |
| Bad-data warnings | No: a plain copy |
| File text shown on the page | No: too big |

## Plan
- [x] 1. `src/lib/constants.ts`: SNAPSHOT_EXPORT_FOLDER (D1), SNAPSHOT_EXPORT_FILENAME,
  SNAPSHOT_EXPORT_VERSION = 1, and SNAPSHOT_EXPORT_TABLES (each table with its columns and any
  cast). None of these exist yet. Add them to `src/ui/owner/ConstantsPage.tsx`
- [x] 2. `.gitignore`: add /exported_data/
- [x] 3. New `src/lib/actions/exportSnapshot.ts`, `exportSnapshot()`:
  - one table_query per table, with `table:` set and `skipCache: true`
  - any failed read, or no sessions at all (no exp_results_to), throws before the file is touched
  - rows built as arrays in `columns` order, then compact JSON written as UTF-8
  - logs one step 6 row under the current run_id (D4): step name "Export snapshot", output table =
    the file name, output recs = total rows
  - returns the absolute file path, size, database (POSTGRES_DATABASE_LOCATION), exp_results_to,
    total rows and rows per table
- [x] 4. New route `src/app/api/build/export-snapshot/route.ts`, same shape as stats-partner
  (cronStart / cronEnd / cronFail, GET and POST, maxDuration 300), plus the local-only check (D5)
- [x] 5. `src/ui/admin/PipelineTable.tsx`:
  - step 6 in STEP_LABELS and SINGLE_ROW_STEPS, and in the Finish Summary's steps
  - row "6. Export snapshot" after 5d, with help, Processed (database, path, size, results to,
    rows per table), error and Run
  - added to the end of runFinishPipeline (D3) and to finishSteps, so the Update tab shows its
    progress
- [x] 6. Update tab and `src/ui/admin/pipelineHelp.ts`:
  - Finish text says Run All also writes the snapshot file
  - the same in the routine, Finish and help page text, with a note not to export while a bookmark
    is still loading, because the tables are read one after another
- [x] 7. `.claude/CLAUDE.md`: add step 6 to the Pipeline section
- [x] 8. Run npx tsc --noEmit
- [x] 8a. (User, 2026-12-25: "The export should be a separate tab within Owner and not part of the
  pipeline." Replaces D3, D4 and the pipeline parts of steps 3-7.)
  - New "Snapshot Export" tab on /owner, after Data: `src/ui/owner/snapshotExport/SnapshotExport.tsx`,
    modelled on bridgeschool's QuizExport: Help, an Export button, then the result (database, file
    path, size, results to, a table of rows per table) or the error
  - The button calls exportSnapshot() as a server action, like bridgeschool. The local-only check
    (D5) moves into it; the api/build/export-snapshot route is deleted
  - No tpip_pipelinelog row and no run_id
  - Take row 6, step 6 and the Run All export out of PipelineTable.tsx and pipelineHelp.ts, putting
    both back as they were; the same in .claude/CLAUDE.md, which gets the new tab instead
  - Cut from bridgeschool's version: list file, removed files, bad data, file text on the page
  - Update the Constants page entries, then npx tsc --noEmit
- [x] 9. User runs the export (after 8a, from the Owner tab) on locallocal. Claude then checks the written file against the format:
  all 10 tables, exact columns, every row the right length, numeric values as numbers, dates as
  YYYY-MM-DD, row counts equal to those shown on the page

No database changes and no new packages.

## Changes
Final state, after step 8a; the pipeline files are unchanged from the last commit.
### src/lib/constants.ts, src/ui/owner/ConstantsPage.tsx
- SNAPSHOT_EXPORT_FOLDER, _FILENAME, _VERSION and _TABLES (columns with their casts), listed on the
  Constants page in their own section
### .gitignore
- /exported_data/ ignored
### src/lib/actions/exportSnapshot.ts (new)
- exportSnapshot(): local-only server action; reads the 10 tables, builds the JSON in memory, writes
  the file, and returns what was written or the error
### src/ui/owner/snapshotExport/SnapshotExport.tsx (new)
- The tab: Help, Export button, result or error
### src/app/owner/page.tsx
- "Snapshot Export" tab, after Data

### Step 9 check (2026-12-25)
- The file matches import format v1, and its row counts match the locallocal database. 33
  tpa_partners rows and 86 ta1_player_stats rows point at players not in tpl_players: that is in
  the database itself, not caused by the export

## Testing
- [ ] On locallocal, open /owner, Snapshot Export tab, and click Export. The result shows the local
  database, the file path, about 27 MB, the newest session date and rows for each of 10 tables
- [ ] /owner/pipeline has no Export snapshot row; Finish ends at 5d as before
- [ ] Claude checks the written file against import format v1 (step 9)
- [ ] The native app imports the file without rejecting it
