# PLAN_disable-vercel-crons — rs7-bridge-tracker

## Title
Disable the Vercel crons — nzbridge's Cloudflare check blocks them; keep the full cron list in a renamed file

## Background
- Since about 2026-08-31, every server-side fetch to nzbridge.co.nz gets Cloudflare 403. In production the 12 daily crons only write 403 log lines and an empty daily run; the user calls this clutter (2026-12-11).
- AKBC is now loaded with the 1e bookmarklet on locallocal and copied to prod with dbadmin.
- JSON has no comments, and Vercel rejects unknown keys in vercel.json, so the list can't be commented out or renamed in place.

## Decisions
1. User (2026-12-11): delete the crons from vercel.json, and keep the whole current file as a renamed copy.
2. **Name of the copy — to agree:**
   - `vercel.old.json` (recommended): it ends in .json, so `PipelineTable.tsx` can still import it and **Run All Cron** keeps working locally. Vercel reads only `vercel.json`, so it ignores this file.
   - `vercel.json.old`: can't be imported as JSON, so Run All Cron would have nothing to run (remove the button, or keep a second copy).

3. **User (2026-12-11): name `vercel.old.json`.** Also remove **Run All Cron** from `/owner/pipeline`: the crons can't run locally either, because their scrapes are blocked too. "It can be copied to an old route?" Where to keep the removed code is still to agree:
   - (a) git history only (recommended): it stays recoverable from the last commit, and `vercel.old.json` keeps the list. No dead code in src/;
   - (b) a non-compiled archive copy, e.g. `docs/archive/run-all-cron.removed.tsx.txt`, holding the removed code verbatim.
4. **What goes with the button (only used by Run All Cron, checked by grep):**
   - `CRON_JOBS` and `fillCronParams` (and the `vercel.json` import);
   - the "Fetch timeout (s)" input (`cronFetchTimeoutSec`);
   - the in-progress strip (`cronProgress`, `fullCronStartedAt`);
   - the poll-while-running effect;
   - the per-job error lines.
   - `PIPELINE_RUN_POLL_MS` becomes unused: remove it from constants.ts + ConstantsPage (proposed), or keep it.
   - **Start Run** and the max-date strip stay.

## Plan
- [x] Agree decision 2 — `vercel.old.json`
- [x] Decisions 3 and 4: the user sent `#code` without choosing, so the recommendations were used: (a) git history only; PIPELINE_RUN_POLL_MS removed. Rows 1a/2a (also Cloudflare-blocked) left as they are.
- [x] Create `vercel.old.json`: the whole current vercel.json, unchanged (12 crons + git)
- [x] vercel.json: remove the `crons` key, leaving `{ "git": { "deploymentEnabled": true } }`
- [x] PipelineTable.tsx: remove Run All Cron and everything listed in decision 4; update the header and comments
- [x] .claude/CLAUDE.md: Production + Cron sections say the crons are disabled since 2026-12-11 and why, where the list now lives, and how to re-enable (copy the crons back into vercel.json + #commit)
- [x] npx tsc --noEmit — clean
- [x] (closed, see Closed) `#commit` (when the user types it) — the push deploys, and Vercel then drops the scheduled crons
- [x] (closed, see Closed) User checks Vercel → rs7-bridge-tracker → Settings → Cron Jobs shows none, and no cron runs on prod the next day (12:50–15:25 UTC)

## Closed
Closed 2026-12-29 at the user's request:
- Committed and pushed 2026-12-12 (`66bf6fe`); vercel.json has had no crons since. Vercel's Cron Jobs page was not
  looked at by Claude.
- `vercel.old.json` and the routes the crons called were deleted 2026-12-29 (PLAN_bad-data-flag step 23); they are in
  commit `cef2adb`.

## Changes
### vercel.old.json (new)
- A verbatim copy of the previous vercel.json (git + 12 crons), checked identical to HEAD. Vercel ignores it.

### vercel.json
- Now only `{ "git": { "deploymentEnabled": true } }`. The next deploy removes the scheduled crons.

### src/ui/admin/PipelineTable.tsx
- Removed, all only used by Run All Cron:
  - the `vercel.json` import, `CRON_JOBS`, `fillCronParams`, `handleRunFullCron`;
  - the Run All Cron button and its per-job error lines;
  - the "Fetch timeout (s)" input (`cronFetchTimeoutSec`);
  - the run-in-progress strip (`fullCronStartedAt`, `cronProgress`, `stagingCounts`, `formatElapsed`) and the poll-while-running effect.
- Start Run and the max-date strip are kept. Header updated, with a CHANGE HISTORY entry.
- Now unused but left in place: `getStagingCounts` in pipelineStatus.ts (not in the agreed list).

### src/lib/constants.ts, src/ui/owner/ConstantsPage.tsx
- `PIPELINE_RUN_POLL_MS` removed. FETCH_TIMEOUT_MS's description and consumers no longer mention the removed Pipeline input.

### .claude/CLAUDE.md
- Production: crons disabled since 2026-12-11, why, where the list is, the new bookmarklet → locallocal → dbadmin workflow, how to re-enable. The Run All Cron paragraph is marked as removed.

## Testing
- [ ] /owner/pipeline Overview: Start Run and the MAX(se_date) strip are there; there's no Run All Cron button and no Fetch timeout box; all tabs still work
- [ ] After `#commit` (deploys): Vercel → rs7-bridge-tracker → Settings → Cron Jobs lists none
- [ ] The next day after 15:25 UTC: no new run in the prod pipeline Summary and no 403 lines in prod logging
