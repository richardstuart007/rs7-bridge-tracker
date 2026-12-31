# PLAN_cleanup-2027-01-01 — rs7-bridge-tracker

## Title
Remove redundant code

## Plan
- [x] Audit and agree the list (items 1–19 approved 2027-01-01)
- [x] Delete items 1–19
- [x] Agree and delete items 20–24 (old server-side nzbridge fetching; approved 2027-01-01)
- [x] Repeat the audit until nothing new is found
- [x] Type-check and build

Follow-ups decided by the user 2027-01-01:
- [x] 25. Delete `populateRanks`, `populateGrades`, `populateEventTypes` (there will be no new ranks, grades or event types)
- [x] 26. Players tab: show "Loading…" in place of "N found" while a page loads, as the Sessions tab does
- [x] 27. Delete the `/api/players/merge` route (uncalled, unprotected, and fails partway when only the deleted player has an NZ number)
- [x] 28. Remove the unused `step` parameter of `resolvePipRunId` and from every call
- [x] 29. `sections.tsx`: one shared `SessionsBuildDetails` for the text repeated in `TseSessionsSection` and `BuildSessionsSection`
- [x] Type-check, build and repeat audit after 25–29
- [x] 30. Uninstall `playwright` here; not installed globally (user, 2027-01-01)
- [x] 31. `nuqs`: rs7-shared 2.1.105 re-exports `NuqsAdapter`; `layout.tsx` imports it from `rs7-shared/NuqsAdapter`
- [ ] 32. Refresh player details (rank, grade, club, rating, points, NZ number) occasionally — wanted; needs its own plan. Agreed 2027-01-01:
  - every player with an NZ number, not only tracked ones
  - players with no NZ number are looked up by name, and filled in only when exactly one player matches
  - "status" means club, rank, grade, rating and A/B/C points; not whether a player is still active
  - counted on locallocal 2027-01-01: 13,205 players, 10,885 with an NZ number, 2,319 with none; 9,287 and 855 of them played in the last 12 months of data
  - open: whether nzbridge's points page can list many players at once (by club or surname); one page each would take over 3 hours
- [ ] 33. Rankings: the "Members only" switch from the Home > Players tab, on by default (user, 2027-01-01). Players with no NZ
  number stay in the database with 0. Waiting for a yes on:
  - Partnerships tab: on = both players must have a number
  - the switch becomes one shared component (`MembersOnlyToggle`: MyToggle, label and help text), used by Home and Rankings
  - display only: averages and stored ranks still count everyone
- [x] 34. Players stored twice because of extra spaces in the name: moved to PLAN_fix-duplicate-players.md, to be done before 32. Example: "Rob  Davies"
  (NZ 3089, 406 sessions) and "Rob Davies" (no number, 372 sessions). Locallocal: 218 players, each exactly one numbered and one
  unnumbered copy, never both in one session; 3,466 results on the unnumbered copies; no tracked players affected.
  - cause: `getOrCreatePlayer` (`pipelineScrape.ts`) cleans the spaces in the imported name but compares it with the stored name as is
  - data: move the copy's results to the numbered player, delete the copy, clean the spaces in the 289 stored names, rebuild the statistics
  - code: compare names with spaces cleaned on both sides

## Changes

### Proposed

Line counts include each function's header, and imports that become unused.

**src/lib/actions/partnerships.ts**
1. whole file — only an unused import — 3 lines

**src/lib/actions/players.ts**
2. `players.ts:78` — `searchPlayers` — 29 lines. Includes `PLAYER_SEARCH_LIMIT` (`constants.ts:242`), its
   entries on the Constants page (`ConstantsPage.tsx:55`, `:152`, `:251`), and rewording two comments that
   mention them (`constants.ts` "two player-search server actions", `searchAllPlayers` "like searchPlayers")
3. `players.ts:142` — `getPlayersWithoutPlayerNzb` — 17 lines
4. `players.ts:159` — `playerCount` — 15 lines
5. `players.ts:175` — `getPlayerCounts` — 22 lines (with the `table_count` import, if 4 also goes)
6. `players.ts:326` — `getOrCreatePartnerRow` — 32 lines. Includes `PARTNERS_TABLE`, the `table_upsert`
   import, and its two mentions on the dataflow page (`sections.tsx:277`, `:281`: the pa_plid1/pa_plid2
   ordering note would describe only the remaining write path)

**src/lib/actions/sessions.ts**
7. `sessions.ts:147` — `getRecentSessions` — 19 lines. Includes its mention on the dataflow page (`sections.tsx:185`)
8. `sessions.ts:305` — `sessionExistsByRunId` — 16 lines
9. `sessions.ts:322` — `getSkippedRunIds` — 20 lines
10. `sessions.ts:342` — `getImportedRunIds` — 19 lines
11. `sessions.ts:360` — `getSessionByRunId` — 16 lines
12. `sessions.ts:380` — `fixUnknownDays` — 34 lines (with `DAY_NAMES` and the `table_update` import)
13. `sessions.ts:410` — `sessionCount` — 13 lines (with the `table_count` import, if 8 also goes)
14. `sessions.ts:433` — `getSessionCatalogueForYear` — 29 lines (with type `SessionCatalogueEntry`)

**src/ui/home/HomePageClient.tsx**
15. `HomePageClient.tsx:55` — import `MyInput` — 1 line
16. `HomePageClient.tsx:78` — `INPUT_CLS` — 1 line
17. `HomePageClient.tsx:79` — `NUM_CLS` — 1 line

**package.json** (by `npm uninstall`)
18. `dotenv` — not imported, and no installed package needs it
19. `zod` — not imported, and no installed package needs it

### Flagged (not proposed)

- `lookup.ts:49`, `:85`, `:128` — `populateRanks`, `populateGrades`, `populateEventTypes` (about 100 lines).
  Never called, but they are the only code that adds new values to `trk_ranks`, `tgr_grades` and
  `tet_event_types`. A pipeline step may be missing the call: without it, a new rank, grade or event type
  never reaches those lookup tables. A comment in `api/admin/players/route.ts:110` also refers to `populateRanks`.
- `HomePageClient.tsx:114` — `loadingPlayers` is set but never shown. The Sessions tab shows "Loading…" from
  its own `loadingSessions` (line 474); the Players tab may be missing the same.
- `pipelineLog.ts:33` — unused parameter `step` of `resolvePipRunId`; removing it changes every call.
- `@heroicons/react`, `@neondatabase/serverless`, `pg` — needed by rs7-shared.
- `@types/pg` — rs7-shared's `db.ts` is type-checked here and imports `pg`.
- `tsx`, `playwright` — command-line tools; nothing in the project uses `playwright`.
- `nuqs` — the reverse case: `layout.tsx:17` imports it but `package.json` does not list it; it arrives through rs7-shared.

### Reported only

Uncalled API routes (may be run by hand):
- `/api/admin/backfill-finals` (139 lines) and `/api/admin/backfill-finals/test` (103 lines) — both fetch
  nzbridge from the server, which its bot check blocks
- `/api/players/correct` (56 lines) and `/api/players/lookup` (37 lines) — also fetch nzbridge from the server;
  the only users of `src/lib/scrape/nzbridge.ts`, and `correct` is the only user of `upsertPlayer`
- `/api/players/merge` (154 lines) — database only

Copy-pasted block:
- `src/ui/dataflow/sections.tsx` — 18 lines repeated, at lines 164 and 465

### Applied

- Items 1–17: 297 lines removed, 8 added (reworded comments, imports and dataflow text), type-check passed after each file
- Items 18–19: `npm uninstall dotenv zod`. It also brought the version in `package-lock.json` into line with `package.json` (0.1.29 → 0.1.31)
- After these: repeat audit found nothing new; `npx tsc --noEmit` and `npm run build` passed

### Proposed — second round (raised by the user: is the old AKBC scrape code redundant?)

The bulk server scrape was already deleted on 2026-12-29 (last in `cef2adb`). What is left of server-side
nzbridge fetching, all reached only from uncalled routes and stopped by nzbridge's bot check:

20. `api/admin/backfill-finals/route.ts` and its `test/route.ts` — 242 lines
21. `api/players/correct/route.ts` and `api/players/lookup/route.ts` — 93 lines
22. `src/lib/scrape/nzbridge.ts` and `src/lib/scrape/fetchHtml.ts` — 170 lines, with `FETCH_TIMEOUT_MS` and its
    entries on the Constants page (needs 21)
23. `src/lib/scrape/parseHtml.ts` — the player-table parsing, about 170 lines; `cleanClubLabel` and
    `parseClubOptions` stay (needs 21, 22)
24. `players.ts` — `upsertPlayer`, `getPlayerByName`, `getPlayerByPlayerNzb`, about 110 lines (needs 21). This is the
    only code that updates a player's rank, grade, rating and points. Also the stale mention in `src/lib/Data flow.md:59`

Kept: everything else named AKBC or scrape is used by the two bookmarks or the Build Data Viewer.

### Applied — second round

- Items 20–24 deleted, type-check passed after each file. With them went the imports they left unused in
  `players.ts`, the `getPlayerByName` mention on the Constants page, and the stale line in `src/lib/Data flow.md`
  (it now names `getOrCreatePlayer`, which is what the import uses)
- Both rounds together: 1,098 lines removed and 11 added in `src`; 2 packages removed
- Repeat audit: nothing new, only the flagged items. `npx tsc --noEmit` and `npm run build` passed
- No code now updates a player's rank, grade, rating or points

### Applied — follow-ups 25–29

- 25: three functions deleted, with the imports they left unused in `lookup.ts`; the comment in
  `api/admin/players/route.ts` that named `populateRanks` reworded
- 26: the Players heading shows "Loading…" while `loadingPlayers` is true
- 27: `/api/players/merge` deleted
- 28: `resolvePipRunId(forceNewRun)`; calls updated in 8 files, and the unused `step` in `import-akbc-page` removed
- 29: `SessionsBuildDetails` added to `sections.tsx`; the two copies were identical apart from line breaks
- 30: `npm uninstall playwright`; build and type-check passed
- 31: `#reinstall` run (rs7-shared 2.1.105, commit 0a5405dc), then the import in `layout.tsx` changed; build and type-check passed
- Type-check, unused check and build passed; the audit finds no unused code and no repeated blocks

### Noted for rs7-bridge-tracker-native (not part of this cleanup)

- Possible bug, not checked here: `snapshotStore.ts` line 122 calls `newFile.move(held)` without `await`, but `move`
  is asynchronous in that app's version of expo-file-system, so the next line could attach the file before the
  move has finished. To be fixed in a session open in that project.

## Testing

- [x] Type-check and build pass (all items)
- [ ] `/` — Home, Players and Sessions tabs load and filter
- [ ] A player page and a session page open
- [ ] `/owner` — the Constants page no longer lists PLAYER_SEARCH_LIMIT or FETCH_TIMEOUT_MS
- [ ] `/` — switching tabs still updates `?tab=` in the address, and a refresh stays on the same tab
- [ ] Players tab: the heading shows "Loading…" while a filter or page change loads, then "N found"
- [ ] Rankings tab: the player search still finds players
- [ ] `/owner/pipeline`, Scrape tab: at the next data update, both bookmarks still import
- [ ] The dataflow page shows the reworded tse_sessions and tpa_partners sections

## Declined
