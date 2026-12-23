# PLAN_pipeline-update-tab — rs7-bridge-tracker

## Title
Update tab on the Pipeline page — everything that needs running for a data update, in one place

## Background
- User, 2026-12-24: wants "a totally new tab which has everything on it which needs running in one place (i know it is duplication)".
- **Out of scope (user, 2026-12-24): anything to do with dbadmin.** That is a later exercise. The tab ends with a text-only reminder to copy local to production (user, 2026-12-24: "there can still be some text"). It has no copy button, link or stored address.
- The bookmarks can't be started from the tab: a web page can't run code in another site's tab. The user still clicks them on nzbridge.
- The existing Overview, AKBC, Tracked Players and Finish tabs stay as they are, for detail and fixing problems.
- Overlaps `PLAN_pipeline-redesign` (its D1 status-card Overview, and the Open nzbridge button). That plan is not changed here; review what is left of it after this tab is in use.

## Plan
- [x] New **Update** tab on `/owner/pipeline`, first in the tab bar and the one that opens by default. It has six numbered steps, each with its short instructions beside it:
  1. **Start:** Start Run button
  2. **AKBC:** Open nzbridge button (new browser tab), latest AKBC date stored, number of days not searched
  3. **Tracked players:** Open nzbridge button, result of the last completed click in the current run
  4. **Finish:** one Run All button, with progress for Partners, Player Stats and Partner Stats
  5. **Check:** links to the Home and Rankings pages
  6. **Copy to production:** text only, "Now copy local to production." Nothing on the tab does it
- [x] Reuse the existing code, no second copy: Start Run calls `handleStartRun`, Run All calls `runFinishPipeline`, and the figures come from `getPipelineMaxDates`, `getAkbcDays` and `getPipelineRunStatus`. Buttons are disabled while anything is running, and errors show beside their step, as on the other tabs.
- [x] Put the tab in its own component file, not inside `PipelineTable.tsx` (already about 1,400 lines). One step component is used for all six steps. Shared components only (`MyBox`, `MyButton`, `MyLink`).
- [x] Refresh the figures when the window regains focus (coming back from nzbridge), as `BookmarkStepRow` already does, and after Start Run and Run All.
- [x] Before coding, check on locallocal:
  - whether "days not searched" counts today, which the bookmark never loads; if so, leave today out of the figure on this tab. **Found:** it already stops at yesterday, so no change
  - what the Tracked step can show when a click was cut off, since that click has no totals row. **Found:** run 26 batch 8 on locallocal is one (1 player row, no totals). The tab says the last click is still running or cut off
- [x] `src/ui/admin/pipelineHelp.ts`: add the Update tab's How to text and the per-step instructions, built from the existing lines. Change the routine's steps 1 and 4 to point to the Update tab, so the help page and popups match. Leave the existing copy-to-prod text alone.
- [x] npx tsc --noEmit
- [x] **Bookmark names (user, 2026-12-24):** the bookmarks are really called "1e AKBC scrape" and "2e Players scrape", in the bookmarks folder "Bridgeschool/NZB Scraping". The text must say so, first.
  - `src/ui/admin/pipelineHelp.ts`: change AKBC_BOOKMARK and TRACKED_BOOKMARK to the real names, and add the folder as one more constant beside them.
  - Update tab steps 2 and 3 start with where the bookmark is: "In your bookmarks, open Bridgeschool/NZB Scraping. On an nzbridge tab, click 1e AKBC scrape until the box says up to date" (2e Players scrape for tracked players). The help page, How to popups and bookmark setup steps use the same constants.
- [x] **Copy bookmark on the Update tab (agreed 2026-12-24):** a Copy bookmark button in steps 2 and 3 with a "first time only" note, sharing the code behind the 1e / 2e buttons.
- [x] npx tsc --noEmit after these two

## Changes
### src/ui/admin/PipelineUpdateTab.tsx (new)
- The Update tab: six steps through one UpdateStep component (MyBox). Buttons call the handlers passed in by PipelineTable; it has no pipeline logic of its own.
- Figures (current run, latest AKBC date, days not searched, last tracked click, Finish progress) are re-read on window focus and after every step.
- Finish progress comes from the current run's log, so it survives a page reload.
- Check: Rankings is a tab on Home, so its link opens /?tab=rankings.
- Copy to production is text only.

### src/ui/admin/pipelineFormat.ts (new)
- formatPipDate moved here from PipelineTable, because both files use it (importing it from PipelineTable would be circular).

### src/ui/admin/PipelineTable.tsx
- Update tab added first and opened by default; passes the handlers and Finish step states. The other tabs are unchanged.

### src/ui/admin/pipelineHelp.ts
- UPDATE_STEPS holds the step text for the Update tab, and the routine on the help page and in the Overview How to is built from it. UPDATE_COPY_TEXT is the reminder. New How to text for the Update tab.
- The "what to ignore" text names the Update tab's Run All. The existing copy-to-prod text is unchanged.

### Bookmark names and Copy bookmark (second #code, 2026-12-24)
- src/ui/admin/pipelineHelp.ts: real names "1e AKBC scrape" and "2e Players scrape", and the folder "Bridgeschool/NZB Scraping" as BOOKMARK_FOLDER. Update tab steps 2 and 3 start with the folder; the run, gap and setup steps name the bookmark and folder too.
- src/ui/admin/CopyBookmarkButton.tsx (new): the button and its copy code, moved out of BookmarkStepRow so rows 1e / 2e and the Update tab share it.
- src/ui/admin/PipelineTable.tsx: rows 1e / 2e use CopyBookmarkButton; same look and behaviour.
- src/ui/admin/PipelineUpdateTab.tsx: steps 2 and 3 share BookmarkControls (Open nzbridge, and Copy bookmark marked "First time only").
- Not changed: the title of the box on nzbridge ("RS7 AKBC" / "RS7 Tracked").

### Checks
- npx tsc --noEmit clean. No existing component had this step layout; it is one component used six times. Not viewed in a browser.

## Testing
- [ ] http://localhost:4040/owner/pipeline opens on the new Update tab, with six numbered steps
- [ ] Update tab, step 2: the latest AKBC date and days not searched match the Overview tab's AKBC date and the AKBC tab's "AKBC days" table
- [ ] Update tab, step 1: Start Run shows Running…, then the new run number and time (this clears the staging tables, as it does on the Overview tab)
- [ ] Update tab, steps 2 and 3: Open nzbridge opens a new browser tab. Click each bookmark there, then come back: the figures have changed without a page reload
- [ ] Update tab, step 4: Run All shows Partners, Player Stats and Partner Stats each running, then done with a time
- [ ] Update tab, step 5: Open Home and Open Rankings each open in a new browser tab, on the right tab
- [ ] Update tab, step 6: only the text "Now copy local to production.", with no button or link
- [ ] The Overview, AKBC, Tracked Players and Finish tabs look and work as before
- [ ] http://localhost:4040/owner/pipeline/help: the routine's steps match the Update tab
- [ ] Update tab, steps 2 and 3: the text starts with the Bridgeschool/NZB Scraping folder and names 1e AKBC scrape / 2e Players scrape
- [ ] Update tab, steps 2 and 3: Copy bookmark changes to "Copied", and the pasted text starts with javascript:
- [ ] AKBC tab row 1e and Tracked Players tab row 2e: Copy bookmark looks and works as before
- [ ] http://localhost:4040/owner/pipeline/help and the How to popups use the same bookmark names and folder
