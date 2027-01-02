//==============================================================================================
//  1) DESCRIPTION
//    pipelineHelp — the one copy of the data update instructions:
//      PIPELINE_HELP_PAGE  — the sections of the /owner/pipeline/help page, in order
//      UPDATE_STEPS        — the Scrape tab's step titles and one-line summaries, with the full text for Help
//    All are put together from the same line lists below, so they can't disagree.
//
//  2) NOTES
//    Plain data, no 'use client': the help page is a server component and the Scrape tab a
//    client one. Day, session and delay numbers come from the constants so the text follows them.
//    COPY_LINES describes rs7-dbadmin's "Bridge Tracker → Prod" tab; its table list is
//    BRIDGE_TRACKER_PROMOTE_TABLES in that project. Update both together.
//
//  3) CHANGE HISTORY
//    2026-12-24 — new: text moved here from PipelineTable's TAB_HELP; the copy to prod names the
//                 dbadmin tab; bookmark setup and running are numbered separately
//    2026-12-24 — UPDATE_STEPS / UPDATE_COPY_TEXT for the new Update tab; the routine is built
//                 from UPDATE_STEPS and points to that tab
//    2026-12-29 — bookmark setup sections removed (the bookmarks are installed; Claude recreates
//                 one from /api/build/bookmark-loader); no Overview text
//    2026-12-29 — UPDATE_STEPS: one-line summaries, no Check step, the copy to prod included
//                 (UPDATE_COPY_TEXT removed); TAB_HELP has no Update text; bookmark names
//                 without 1e / 2e; copy to prod without the Check button
//    2026-12-29 — new wording for loading AKBC and tracked players; no AKBC "How to" and no text
//                 for rows 1a–1d, which were removed; steps 2 and 3 titled "Scrape … from nzbridge",
//                 step 4 "Rebuild statistics (Players & Partners)"
//    2026-12-29 — TAB_HELP and the "What to ignore" section removed with the AKBC, Tracked
//                 Players and Finish tabs; the text points to the History tab
//    2026-12-29 — the Update tab is called "Scrape"; no delay setting; "Gap from" is in AKBC days;
//                 step 4 has no summary line
//    2026-12-29 — "If AKBC days were missed" removed with the gap fill
//==============================================================================================

import {
  NZB_ORIGIN, AKBC_BOOKMARKLET_MAX_DAYS, NZB_BOOKMARKLET_DELAY_MS, TRACKED_BOOKMARKLET_MAX_SESSIONS
} from '@/src/lib/constants'

export type HelpSection = { title: string; text: string }

//
//  The user's own bookmark names and the bookmarks folder they are in
//
const BOOKMARK_FOLDER = 'Bridgeschool/NZB Scraping'
const AKBC_BOOKMARK = 'AKBC scrape'
const TRACKED_BOOKMARK = 'Players scrape'

//
//  UPDATE_STEPS — the steps of the Scrape tab: summary is the one line shown there, text the full
//  instruction in the Help page's routine
//
const AKBC_TEXT = `Whilst on nzbridge tab, in your bookmarks open ${BOOKMARK_FOLDER} and click "${AKBC_BOOKMARK}" until the box says "up to date".`
const TRACKED_TEXT = `Whilst on nzbridge tab, in your bookmarks open ${BOOKMARK_FOLDER} and click "${TRACKED_BOOKMARK}" until the box says "all players checked".`

export const UPDATE_STEPS = {
  start: {
    title: 'Start',
    summary: 'Starts a new run and clears the staging tables.',
    text: 'Click Start Run. This starts a new run, so "Pipeline runs" on the History tab groups today\'s work together. It also clears the staging tables (ts1/ts2), which are already built.',
  },
  akbc: { title: 'Scrape AKBC from nzbridge', summary: AKBC_TEXT, text: AKBC_TEXT },
  tracked: { title: 'Scrape tracked players from nzbridge', summary: TRACKED_TEXT, text: TRACKED_TEXT },
  finish: {
    title: 'Rebuild statistics (Players & Partners)',
    text: 'Click Run All, once both loads are caught up.',
  },
  copy: {
    title: 'Copy to production',
    summary: 'In rs7-dbadmin, "Bridge Tracker → Prod" tab.',
    text: 'In rs7-dbadmin, "Bridge Tracker → Prod" tab, click Copy to Prod.',
  },
}

const ROUTINE_LINES = [
  ...Object.values(UPDATE_STEPS).map((s, i) => `${i + 1}. ${s.title}: ${s.text}`),
  '',
  'The figures on the Scrape tab refresh when you come back from the nzbridge tab.',
]

const AKBC_RUN_LINES = [
  ...bookmarkRunSteps(AKBC_BOOKMARK),
  `3. A box opens at the top right: this is the scrape. It lists up to ${AKBC_BOOKMARKLET_MAX_DAYS} days and updates each one as it goes, ${NZB_BOOKMARKLET_DELAY_MS / 1000} s apart. It starts with the last day already searched, in case that day was not finished. Busy days (100+ rows) are loaded from the master-points list, one session at a time.`,
  '4. When the box says "Done … click the bookmark again to continue", click the bookmark again. Stop when it says "up to date".',
  '5. If it says "Stopped", read the reason, then click the bookmark again; it carries on from where it stopped.',
  'Each imported day is listed in "AKBC days" and "Pipeline runs" on the History tab.',
]

const TRACKED_RUN_LINES = [
  ...bookmarkRunSteps(TRACKED_BOOKMARK),
  `3. A box opens at the top right: this is the scrape. It lists every tracked player and checks each one in turn, updating that player's club, rank, grade, rating and points. Under each player it fetches that player's missing sessions, up to ${TRACKED_BOOKMARKLET_MAX_SESSIONS} per click.`,
  `4. When the box says "limit of ${TRACKED_BOOKMARKLET_MAX_SESSIONS} reached, click the bookmark again to continue", click the bookmark again. A full click takes a while (about 5 s per session) — leave the nzbridge tab open until it finishes; if it is closed early, what was already imported is kept. Stop when it says "all players checked".`,
  '5. If it says "Stopped", read the reason, then click the bookmark again; it carries on from where it stopped.',
]

const FINISH_LINES = [
  'Run this only after AKBC and Tracked are caught up.',
  'Run All runs Partners, then Player Stats, then Partner Stats. The stats are rebuilt in full each time, so run it once at the end, not after every click.',
]

const COPY_LINES = [
  '1. Open rs7-dbadmin and go to the "Bridge Tracker → Prod" tab.',
  '2. Click Copy to Prod and confirm. Each prod table is dropped and created again from local, so anything that exists only on prod is removed.',
  '3. It then compares both sides and shows any table that failed. That table may be missing or incomplete on prod: fix the problem, then copy it again.',
  '',
  'Copied: tpl_players, tse_sessions, tre_results, tpa_partners, ta1_player_stats, ta2_partner_stats, tcl_clubs, tgr_grades, trk_ranks, tet_event_types, tpip_pipelinelog.',
  'Not copied: wk_s1_sessions and wk_s2_results (staging) and xlg_logging (logs). Prod does not need them.',
]

//
//  PIPELINE_HELP_PAGE — the /owner/pipeline/help sections: the routine first, then each part in
//  the order it is done, then the rarely needed parts
//
export const PIPELINE_HELP_PAGE: HelpSection[] = [
  { title: 'The routine — every time', text: ['Do steps 1–4 on locallocal, from the Scrape tab on the Pipeline page.', '', ...ROUTINE_LINES].join('\n') },
  { title: 'Step 2 — Scrape AKBC from nzbridge', text: AKBC_RUN_LINES.join('\n') },
  { title: 'Step 3 — Scrape tracked players from nzbridge', text: TRACKED_RUN_LINES.join('\n') },
  { title: 'Step 4 — Rebuild statistics (Players & Partners)', text: FINISH_LINES.join('\n') },
  { title: 'Step 5 — Copy to prod', text: COPY_LINES.join('\n') },
]

//----------------------------------------------------------------------------------
//  bookmarkRunSteps — steps 1–2 of running either bookmark: open nzbridge, click it there
//  Params:  bookmark — the bookmark's name
//  Returns: the two step lines
//----------------------------------------------------------------------------------
function bookmarkRunSteps(bookmark: string): string[] {
  const steps = [
    `1. Open a new tab and go to ${NZB_ORIGIN}.`,
    `2. From that tab, open ${BOOKMARK_FOLDER} in your bookmarks, click "${bookmark}", and accept if the browser asks.`,
  ]
  return steps
}
