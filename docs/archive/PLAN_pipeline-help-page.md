# PLAN_pipeline-help-page — rs7-bridge-tracker

## Title
Pipeline help page — the whole data update routine on one page, opened in its own browser tab

## Background
- User, 2026-12-24: it is unclear how to update the data; wants a help screen in a separate browser tab to follow each time.
- Today the steps are split over four "How to" popups on `/owner/pipeline` (one per tab), and each closes on a click outside it. The `/owner` Dataflow tab describes the tables, not the routine.
- Separate from `PLAN_pipeline-redesign` (user's choice). That redesign changes the page layout, so the help text must be updated with it.

## Plan
- [x] Move the help text (`TAB_HELP`, `bookmarkSetupSteps`) out of `src/ui/admin/PipelineTable.tsx` into one new shared file, used by both the How to popups and the new page, so the two can't disagree. Numbers keep coming from `constants.ts`.
- [x] New page `/owner/pipeline/help` (`src/app/owner/pipeline/help/page.tsx`), with these sections in order:
  1. The routine: Start Run → AKBC bookmark → Tracked bookmark → Finish Run All → check locally → copy locallocal to prod with rs7-dbadmin
  2. What each bookmark's box says when it is done, when to click again, and what to do if it says "Stopped"
  3. Copying to prod: rs7-dbadmin, "Bridge Tracker → Prod" tab, Check then Copy to Prod, with the tables it copies and does not copy (corrected during #code; the first draft described the manual Copy Tables screen)
  4. Filling a missed AKBC gap ("Gap from", "Re-check done days", the red days in the AKBC days table)
  5. What to ignore: steps 1a–1c and 2a–2c, and Run All on the AKBC and Tracked tabs (server scrape, blocked by Cloudflare)
  6. One-time bookmark setup
- [x] Links on the help page to nzbridge (`NZB_ORIGIN`) and `/owner/pipeline`, each opening in a new tab. Linking straight to one Pipeline tab isn't possible today (the active tab is not in the URL), so the text names the tab.
- [x] **Help** button at the top of `/owner/pipeline` that opens the page in a new browser tab. Check `CONSUMING_PROJECTS.md` for the shared component to use; no raw button.
- [x] Confirm the copy wording. The user allowed reading rs7-dbadmin (2026-12-24): it now has a one-click "Bridge Tracker → Prod" tab, so the notes were out of date.
- [x] npx tsc --noEmit

## Changes
### src/ui/admin/pipelineHelp.ts (new)
- The one copy of the instructions: TAB_HELP (the How to popups) and PIPELINE_HELP_PAGE (the help page sections), built from the same line lists. Exports the Tab type.
- Text changes: the copy to prod names the dbadmin tab and its steps; bookmark setup and running are numbered separately; a partly loaded AKBC day points to "Gap from"; the routine gains "check the results locally".

### src/app/owner/pipeline/help/page.tsx (new)
- The help page. Shared components only (MyBox, MyLink). Links to Pipeline and nzbridge open in new tabs. Browser tab title "Pipeline help".

### src/app/owner/pipeline/page.tsx
- "Help" button (MyLink) beside the heading, opening the help page in a new browser tab.

### src/ui/admin/PipelineTable.tsx
- TAB_HELP, bookmarkSetupSteps and the Tab type moved out to pipelineHelp.ts and imported. No other change.

### Checks
- npx tsc --noEmit clean. Existing components checked first: MyBox is reused for the sections, so no new layout component.

## Testing
- [ ] http://localhost:4040/owner/pipeline: a Help button beside the Pipeline heading opens the help page in a new browser tab titled "Pipeline help"
- [ ] http://localhost:4040/owner/pipeline/help: the first box is the 6-step routine; the text is easy to read
- [ ] On the help page, Open Pipeline and Open nzbridge each open in a new tab
- [ ] http://localhost:4040/owner/pipeline, each of the four tabs: How to still opens, and its steps match the help page
- [ ] In rs7-dbadmin, the "Bridge Tracker → Prod" tab matches the "Copy to prod" box (Check, then Copy to Prod)
