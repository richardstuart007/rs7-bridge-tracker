# PLAN_export-snapshot-sqlite — rs7-bridge-tracker

## Title
Export the snapshot as a SQLite .db file

## Goal
rs7-bridge-tracker-native is moving from the JSON snapshot to a ready-made SQLite file, which it
downloads and opens as it is. The /owner Snapshot Export tab writes that file as well as the JSON.

The JSON export is **temporary** (user, 2026-12-30): only this one app reads it, so it is removed in a
later plan, once the app works from the .db. It is kept apart in the code so it can be deleted cleanly.

Not in this plan: removing the JSON export, any change to the app, any database change.

## Decisions (agreed by the user, 2026-12-30)
- **D1. Writer:** `node:sqlite` (`DatabaseSync`), built into Node 26, no install. Not `better-sqlite3`
- **D2. Version:** a new constant `SNAPSHOT_EXPORT_DB_VERSION = 2`. `SNAPSHOT_EXPORT_VERSION` stays 1 for
  the JSON, which the released app checks for exactly 1
- **D3. Reasons table, in the .db file only:** `tdc_data_codes` (`dc_code` TEXT PRIMARY KEY, `dc_reason`
  TEXT). Postgres gets no such table
- **D4. STRICT tables:** yes, so a value of the wrong type makes the export fail

## File format (version 2)
- Tables and columns: those of SNAPSHOT_EXPORT_TABLES, same names, plus `texp_export` (one row:
  `exp_version` INTEGER, `exp_exported_at` TEXT, `exp_results_to` TEXT) and D3's table
- Types: `::float8` columns REAL; text, including `se_date` as YYYY-MM-DD, TEXT; everything else
  INTEGER. True/false is 1/0, NULL stays NULL
- INTEGER PRIMARY KEY: pl_plid, se_seid, re_reid, pa_paid, cl_club_nzb, gr_grid, rk_rkid, et_etid.
  None on ta1_player_stats, ta2_partner_stats
- Indexes, named like the existing `idx_ta1_player_stats_plid`:

| Index | On |
|---|---|
| idx_tre_results_seid | tre_results (re_seid) |
| idx_tre_results_paid | tre_results (re_paid) |
| idx_tpa_partners_plid1 | tpa_partners (pa_plid1) |
| idx_tpa_partners_plid2 | tpa_partners (pa_plid2) |
| idx_ta1_player_stats_plid | ta1_player_stats (a1_plid) |
| idx_ta2_partner_stats_paid | ta2_partner_stats (a2_paid) |
| idx_tse_sessions_date | tse_sessions (se_date) |

## Checked while planning (2026-12-30)
A trial outside the project converted the existing JSON (exported 2026-12-25, 767,158 rows) with
`node:sqlite`, with the indexes above and VACUUM. It is an approximation: that JSON predates
`se_data_code` and the trial had no extra tables and no STRICT.
- About 3.4 seconds, integrity check ok, one file with no -wal beside it, no duplicate primary keys

| File | Plain | gzip | brotli |
|---|---|---|---|
| JSON | 28.3 MB | 7.2 MB | 7.0 MB |
| .db | 37.7 MB | 14.1 MB | 11.9 MB |

- R2 does not compress today: the app downloads from an r2.dev address, which sent the JSON as the full
  28,341,814 bytes even when asked for gzip or brotli. Expect the .db to be sent at full size too
- The user copies the JSON to R2 by hand, into the bucket's `rs7-bridge-tracker/` folder; the .db goes
  into the same folder the same way
- Next's build compiles the writer's `node:sqlite` to a plain `require`, so step 5's fallback was not needed.
  Running it inside Next is first tested by step 7. (The "Cannot find module 'node:sqlite'" text also in the
  build output is undici's own optional check, not this code)

## Plan
- [x] 1. `src/lib/constants.ts`:
  - add `SNAPSHOT_EXPORT_DB_FILENAME = 'rs7-bridge-tracker-snapshot.db'` and the D2 constant
  - SNAPSHOT_EXPORT_TABLES: add to each table its primary key, its TEXT columns and its indexed
    columns, so one list drives both files. The JSON's content does not change
  - update the comment, saying the JSON is temporary
- [x] 2. New `src/lib/actions/writeSnapshotDb.ts`, not a server action (no 'use server', so it can't be
  called from a browser):
  - load the writer only when called, so nothing loads it on Vercel
  - delete any leftover temporary file, then write to `<name>.db.tmp` in the same folder
  - `journal_mode = DELETE`; one transaction with prepared inserts; then the indexes, VACUUM, close
  - on failure, close and delete the temporary file, then throw
- [x] 3. `src/lib/actions/exportSnapshot.ts`:
  - keep the NEXT_PUBLIC_APPENV_ISDEV guard; read the tables once and use the same rows for both files
  - order: read everything, build the temporary .db, write the JSON, rename the .db over the old one.
    A failed read or .db build leaves both old files as they were
  - return the .db path and size too; update the header
- [x] 4. `src/ui/owner/snapshotExport/SnapshotExport.tsx`: show the path and size of both files above the
  same row counts; update the Help. `src/ui/owner/ConstantsPage.tsx`: add the new constants and
  correct the descriptions
- [x] 5. Run npx tsc --noEmit and npm run build. If the bundler rejects `node:sqlite`, load it with
  `process.getBuiltinModule('node:sqlite')`, which the bundler does not see
- [x] 6. `.claude/CLAUDE.md`: the Snapshot Export row names both files; add "remove the JSON export once
  the app reads the .db" to Outstanding items
- [x] 7. User clicks Export on locallocal. Claude then checks the .db: tables, columns, types, keys,
  indexes, integrity check, no -wal or .tmp file, and row counts and values equal to the JSON
- [x] 8. Report the final sizes of both files, plain and compressed

## Changes
### src/lib/constants.ts
- SNAPSHOT_EXPORT_DB_FILENAME and SNAPSHOT_EXPORT_DB_VERSION (2). SNAPSHOT_EXPORT_TABLES also gives each
  table's text columns, primary key and indexed columns, with a new type SnapshotExportTable
### src/lib/actions/writeSnapshotDb.ts (new)
- Writes the rows to a new SQLite file with node:sqlite: STRICT tables, primary keys, texp_export,
  tdc_data_codes, then indexes and VACUUM. Deletes the unfinished file on any failure
### src/lib/actions/exportSnapshot.ts
- Builds the .db under a temporary name, writes the JSON, then renames the .db over the old one. Returns
  the .db path and size too. The JSON format is unchanged
### src/ui/owner/snapshotExport/SnapshotExport.tsx, src/ui/owner/ConstantsPage.tsx
- The tab shows the path and size of both files, and its Help describes both; new constants listed
### .claude/CLAUDE.md (not in git)
- Snapshot Export row names both files; removing the JSON export is an Outstanding item

### Checks (2026-12-30)
- npx tsc --noEmit and npm run build pass
- The writer, run on the rows of the 25 December JSON: all 767,158 rows equal, columns, types, keys and
  indexes as planned, integrity check ok. Text put in a number column made it fail, leaving no file

### Check of the real export (step 7 and 8, 2026-12-30, local database)
- All 767,569 rows and the 8 data codes equal the JSON; types, keys, STRICT and the 7 indexes as planned;
  integrity check ok; only the two files in the folder. exp_version 2 in the .db, 1 in the JSON

| File | Plain | gzip | brotli |
|---|---|---|---|
| JSON | 28.4 MB | 7.3 MB | 7.0 MB |
| .db | 37.7 MB | 14.2 MB | 11.9 MB |

### R2 (2026-12-30)
- The user uploaded both files; the published .db and JSON are byte-for-byte the local ones. The .db is
  sent as application/octet-stream at its full 37.7 MB, uncompressed

## Testing
- [ ] On locallocal, open http://localhost:4040/owner, Snapshot Export tab, and click Export. The result
  shows the local database, two files (.db about 38 MB, JSON about 28 MB), the newest session date and the
  rows for each of 10 tables
- [ ] exported_data holds the .db and .json only: no .tmp, -wal or -journal file
- [ ] Click Export again: it succeeds and replaces both files
- [ ] Tell Claude once exported, to check the .db against the JSON and report the final sizes (steps 7, 8)
