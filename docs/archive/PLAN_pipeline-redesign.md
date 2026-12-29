# PLAN_pipeline-redesign — rs7-bridge-tracker

## Title
Pipeline page redesign — status-first Overview, Load / Last clicks / fallback layout per tab, loader bookmarks and Open nzbridge

## Background
Moved here on 2026-12-12 from PLAN_akbc-bookmarklet (the bookmarklets themselves are done and being committed). The user will start this after the current tracked run finishes and the #commit of the bookmarklet work: "Before we do a redesign i would like to wait for the current scrape to finish and to save the current status to github".

## Plan
- [x] (closed, see Closed) **Pipeline page clarity (user, 2026-12-12: "The pipeline pages need to be clearer ... how they can be improved to show the results and processes more elegantly. Maybe the panels need to be separate tabs?").**
  - Problems:
    - the action in use (1e / 2e) is the last row, below dead server steps (1a–1c, 2a–2c, Run All, To/From dates);
    - the Summary is a per-import log grouped by run number (87 AKBC rows in run 26);
    - Overview stacks everything;
    - nothing says what to do next.
  - Proposed:
    - **Overview = status cards**, in routine order, each with a "next" line. AKBC: latest day, days behind. Tracked: last click, missing left. Finish: stats vs data date. Prod: prod vs local latest date. Plus Start Run, Open nzbridge and How to; no tables.
    - **AKBC / Tracked tab = Load (bookmark row + Open nzbridge + status line) → Last clicks (Summary grouped by click, newest first, expandable to days/sessions/players) → Manual / fallback (MyBox, collapsed: 1a–1d or 2a–2c, Run All, dates).**
    - **Finish:** as now, plus a "stats older than data" line.
    - These are shared components given the scope (Load panel, by-click Summary, fallback box), not per-tab copies.
  - **Decisions (user, 2026-12-12: "D1 yes, D2 yes, D3 collapse, D4 yes"):**
    - D1 **Yes**: Overview as status cards, no tables.
    - D2 **Yes**: Summary grouped by click instead of run number.
    - D3 **Collapse**: the dead server steps stay, collapsed in a Manual / fallback box.
    - D4 **Yes**: a History tab for the full logs (with a scope picker).
  - Still to work out before #code: how a "click" is identified in tpip_pipelinelog (the AKBC imports have no click id today; tracked has its batch); what each card reads; the Prod card needs a read of the prod database from locallocal (how? .env.localprod is local-only).
  - Prod copy: the user is asking dbadmin for a one-click local → prod copy button (brief given in chat 2026-12-12). The Prod card only shows dates; it doesn't copy.

- [x] (closed, see Closed) **One-button run (user, 2026-12-12: "is there any way of having a button do everything: update the bookmark, create a new tab at nzbridge, run the bookmark?").**
  - Not possible as asked: a web page can't create or edit bookmarks, and can't run code in another site's tab. Only a clicked bookmark or a browser extension can. Extensions were not proposed (setup and upkeep, and DuckDuckGo may not support them).
  - Proposed instead:
    - **Loader bookmarks that never change.** Each bookmark becomes one short line that fetches the current script from the app and runs it (e.g. GET `/api/build/akbc-script` and `/api/build/tracked-script`, CORS like the other routes). Installed once and never re-copied. Code and constant changes (e.g. the 200 limit) take effect on the next click.
      - Rows 1e / 2e then copy the loader once; their help text and the How to steps 1–2 change to match.
    - **"Open nzbridge" button** on the AKBC and Tracked tabs (MyButton, opens NZB_ORIGIN in a new tab). Routine: click Open nzbridge, then click the bookmark.
  - **Prerequisite, user check:** the loader needs nzbridge to allow running fetched code (no CSP blocking eval). Test after the current tracked run has finished: on a fresh nzbridge tab, F12 → Console, with the app running on 4040:
    fetch('http://localhost:4040/api/build/akbc-next-day').then(r => r.json()).then(j => eval('console.log("eval ok", ' + JSON.stringify(j) + ')'))
    - If it prints "eval ok {…}", the loader works. If it shows a CSP / unsafe-eval error, keep the copy-the-bookmark way, and add only the Open nzbridge button.
  - Design points to agree before #code: route names; whether the loader also passes its own version so an old loader can say "re-copy needed"; whether the Open nzbridge button opens a plain nzbridge page or the AKBC search page.

- [x] (closed, see Closed) **Possible guard (observed 2026-12-12, not requested):** the AKBC Summary batches 62–83 interleave two day sequences, so two bookmark runs were running at once (a second click while the first was still working). It was harmless: ON CONFLICT means nothing was stored twice. A second click only replaces the box and doesn't stop the running one. Possible fix: the bookmark marks the page as running and refuses (or stops the old run on) a second click until Done/Stopped. To discuss, not agreed.

- [x] (closed, see Closed) **Observation (2026-12-12, not requested): a tracked click that is cut off (tab closed / reloaded) leaves its batch hidden in the Tracked Summary.** Batch 8 has only the per-player row "Aaron Starr — 664 on page, 134 missing" (2 sessions imported), and no combined row, because tracked-done never ran. The JobsTable shows a batch only through its combined row. Possible fixes: show a batch's children even without a combined row; or have tracked-missing / each import update the combined row as it goes. Fits D2 (group by click). To discuss, not agreed.

- [x] Superseded: now BUG 2 in PLAN_akbc-bookmarklet (2026-12-12). Was: optional follow-up, not agreed: buildSteps' CASE 'Auckland' → 'Remuera Bowls & Bridge Inc' now points at a name no longer in tcl_clubs (renamed to "RBB Auckland" by SQL, 2026-12-12). Change it to → 'RBB Auckland' (and the two Dataflow mentions).

## Closed
Closed 2026-12-29 at the user's request:
- Page clarity: replaced by the Scrape and History tabs (PLAN_bad-data-flag Part 2). The status-card layout was not built.
- One-button run: the loader bookmarks and "Open nzbridge" are built.
- Cut-off tracked click: the Scrape tab, step 3, now says so.
- Not built, never agreed: a guard against clicking a bookmark while its last click is still running. Harmless when it
  happened (nothing was stored twice).

## Changes
