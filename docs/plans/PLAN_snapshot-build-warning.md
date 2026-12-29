# PLAN_snapshot-build-warning — rs7-bridge-tracker

## Title
Stop the build warning from the snapshot export's file path

## Plan
- [x] 1. `src/lib/actions/exportSnapshot.ts`: add the turbopackIgnore comment to the path that starts
  at process.cwd(), so the build doesn't pack the whole project with the export
- [x] 2. Run npx tsc --noEmit and npm run build; the warning is gone

## Changes
### src/lib/actions/exportSnapshot.ts
- turbopackIgnore comment on process.cwd() in the export folder's path. The build passes with no
  warnings; the path itself is unchanged

## Testing
- [ ] On locallocal, /owner, Snapshot Export tab: click Export. It still writes
  exported_data\rs7-bridge-tracker-snapshot.json, with the same path shown as before
