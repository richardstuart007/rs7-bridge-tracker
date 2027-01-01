# PLAN_remove-json-export — rs7-bridge-tracker

## Title
Remove the JSON export

The /owner Snapshot Export tab writes the same data twice for rs7-bridge-tracker-native: a SQLite `.db` file and a
JSON file. The JSON was temporary, until the app reads the `.db`. After this, only the `.db` is written.

The `.db` file itself does not change: same name, tables, columns and version (2), and it already holds the data codes.

## Plan
- [x] 1. User confirms the released native app works from the `.db` file. An app that still needs the JSON could get no
  new data after this
- [x] 2. `src/lib/actions/exportSnapshot.ts`: stop building and writing the JSON
  - remove `texp_export`, `data_codes`, `json`, the `writeFile` call and the imports only they use
  - remove `file_path` and `file_bytes` from the result. `db_file_path` and `db_file_bytes` keep their names
  - the `.db` is still built under a temporary name and renamed when complete, so a failed export leaves the last one as it was
  - correct the header, its change history and the comments
- [x] 3. `src/lib/constants.ts`: remove `SNAPSHOT_EXPORT_FILENAME`, `SNAPSHOT_EXPORT_VERSION` and
  `SNAPSHOT_EXPORT_DATA_CODES`; correct the comments above them and above `DATA_CODE_REASONS`
- [x] 4. `src/ui/owner/snapshotExport/SnapshotExport.tsx`: show one file in the result; the help text and header describe one file
- [x] 5. `src/ui/owner/ConstantsPage.tsx`: remove the first two constants' imports and lines (the third is not listed);
  correct the descriptions that mention two files or the JSON, and the consumers of `DATA_CODE_REASONS`
- [x] 6. `.claude/CLAUDE.md`: remove the Outstanding item, and the JSON from the `/owner` row
- [x] 7. Check that nothing in `src` still refers to the JSON export, then `npx tsc --noEmit`

The JSON file in `exported_data/` was already deleted on 2027-01-02, at the user's request.

## Changes
Step 1: the user sent `#code` after being told that it would be taken as the confirmation (2027-01-02).

### src/lib/actions/exportSnapshot.ts
- No longer builds or writes the JSON file. `file_path` and `file_bytes` removed from the result; header and comments corrected
- The `.db` is written exactly as before

### src/lib/constants.ts
- `SNAPSHOT_EXPORT_FILENAME`, `SNAPSHOT_EXPORT_VERSION` and `SNAPSHOT_EXPORT_DATA_CODES` removed; comments corrected

### src/ui/owner/snapshotExport/SnapshotExport.tsx
- The result shows one file; help text and header describe one file

### src/ui/owner/ConstantsPage.tsx
- The lines for the removed constants are gone; descriptions no longer mention the JSON or two files
- `DATA_CODE_REASONS` no longer lists `exportSnapshot.ts` as a user

### .claude/CLAUDE.md (not in git)
- Outstanding item removed; the `/owner` row names only the `.db`

Checked: `npx tsc --noEmit` passes; only change history notes in `src` still mention the JSON file.

## Testing
- [ ] `/owner`, Snapshot Export tab: Help describes one SQLite `.db` file and does not mention JSON
- [ ] Same tab: Export finishes without an error and shows one File line, ending in `rs7-bridge-tracker-snapshot.db`, with its size and the rows per table
- [ ] The `exported_data` folder holds only the new `.db` file, with no `.json` and no `.tmp`
- [ ] `/owner`, Constants tab, Snapshot Export section: four constants (folder, `.db` name, `.db` version, tables)
- [ ] The native app opens the new `.db` file
