//==============================================================================================
//  1) DESCRIPTION
//    pipelineHelp — the one copy of the data update instructions, used by both:
//      TAB_HELP            — the "How to" popover text for each /owner/pipeline tab
//      PIPELINE_HELP_PAGE  — the sections of the /owner/pipeline/help page, in order
//      UPDATE_STEPS        — the Update tab's step titles and instructions
//    All are put together from the same line lists below, so they can't disagree.
//
//  2) NOTES
//    Plain data, no 'use client': the help page is a server component and PipelineTable a client
//    one. Day, session and delay numbers come from the constants so the text follows them.
//    COPY_LINES describes rs7-dbadmin's "Bridge Tracker → Prod" tab; its table list is
//    BRIDGE_TRACKER_PROMOTE_TABLES in that project. Update both together.
//
//  3) CHANGE HISTORY
//    2026-12-24 — new: text moved here from PipelineTable's TAB_HELP; the copy to prod names the
//                 dbadmin tab; bookmark setup and running are numbered separately
//    2026-12-24 — UPDATE_STEPS / UPDATE_COPY_TEXT for the new Update tab; the routine is built
//                 from UPDATE_STEPS and points to that tab
//==============================================================================================

import {
  NZB_ORIGIN, AKBC_BOOKMARKLET_MAX_DAYS, NZB_BOOKMARKLET_DELAY_MS, TRACKED_BOOKMARKLET_MAX_SESSIONS
} from '@/src/lib/constants'

export type Tab = 'update' | 'overview' | 'akbc' | 'tracked' | 'finish'

export type HelpSection = { title: string; text: string }

//
//  The user's own bookmark names and the bookmarks folder they are in
//
const BOOKMARK_FOLDER = 'Bridgeschool/NZB Scraping'
const AKBC_BOOKMARK = '1e AKBC scrape'
const TRACKED_BOOKMARK = '2e Players scrape'

//
//  UPDATE_STEPS — the steps of the Update tab, whose text is also the routine below
//
export const UPDATE_STEPS = {
  start: {
    title: 'Start',
    text: 'Click Start Run. This starts a new run, so the Summaries group today\'s work together. It also clears the staging tables (ts1/ts2), which are already built.',
  },
  akbc: {
    title: 'Load AKBC',
    text: `In your bookmarks, open ${BOOKMARK_FOLDER}. On an nzbridge tab, click "${AKBC_BOOKMARK}" until the box says "up to date".`,
  },
  tracked: {
    title: 'Load tracked players',
    text: `In your bookmarks, open ${BOOKMARK_FOLDER}. On the nzbridge tab, click "${TRACKED_BOOKMARK}" until the box says "all players checked".`,
  },
  finish: {
    title: 'Finish',
    text: 'Click Run All, once both loads are caught up.',
  },
  check: {
    title: 'Check',
    text: 'Check the results in the local app, e.g. the latest sessions and the rankings.',
  },
}

//
//  UPDATE_COPY_TEXT — the Update tab's last step: a reminder only, nothing there does the copy
//
export const UPDATE_COPY_TEXT = 'Now copy local to production.'

const ROUTINE_LINES = [
  ...Object.values(UPDATE_STEPS).map((s, i) => `${i + 1}. ${s.title}: ${s.text}`),
  '6. Copy to prod: in rs7-dbadmin, "Bridge Tracker → Prod" tab, click Check, then Copy to Prod.',
]

const AKBC_RUN_LINES = [
  ...bookmarkRunSteps(AKBC_BOOKMARK),
  `3. A box opens at the top right: this is the scrape. It lists up to ${AKBC_BOOKMARKLET_MAX_DAYS} days and updates each one as it goes, ${NZB_BOOKMARKLET_DELAY_MS / 1000} s apart unless you set another "Delay (s)". Busy days (100+ rows) are loaded from the master-points list, one session at a time.`,
  '4. When the box says "Done … click the bookmark again to continue", click the bookmark again. Stop when it says "up to date".',
  '5. If it says "Stopped", read the reason, then click the bookmark again; it carries on from where it stopped. If it says a day is "only partly loaded", use "Gap from" with that day.',
]

const TRACKED_RUN_LINES = [
  ...bookmarkRunSteps(TRACKED_BOOKMARK),
  `3. A box opens at the top right: this is the scrape. It lists every tracked player and checks each one in turn. Under each player it fetches that player's missing sessions, up to ${TRACKED_BOOKMARKLET_MAX_SESSIONS} per click.`,
  `4. When the box says "limit of ${TRACKED_BOOKMARKLET_MAX_SESSIONS} reached, click the bookmark again to continue", click the bookmark again. A full click takes a while (about 5 s per session at the normal delay) — leave the nzbridge tab open until it finishes; if it is closed early, what was already imported is kept. Stop when it says "all players checked".`,
  '5. If it says "Stopped", read the reason, then click the bookmark again; it carries on from where it stopped.',
]

const GAP_LINES = [
  'The normal bookmark only goes forward from the latest stored day, so a missed stretch needs a gap fill. On the AKBC tab, the "AKBC days" table shows every day: red = not searched yet, yellow = searched, no sessions.',
  'a. In row 1e set "Gap from" to the first missing day and click Run.',
  `b. On the nzbridge tab click "${AKBC_BOOKMARK}"; click again after each "Done" until it says "gap filled". "Gap from" moves on by itself and clears at the end, so the next click is the normal catch-up.`,
  'A gap fill skips days already searched. Turn on "Re-check done days" before clicking Run to search them again, e.g. for results posted late.',
]

const FINISH_LINES = [
  'Run this only after AKBC and Tracked are caught up.',
  'Run All runs Partners, then Player Stats, then Partner Stats. The stats are rebuilt in full each time, so run it once at the end, not after every click.',
]

const COPY_LINES = [
  '1. Open rs7-dbadmin and go to the "Bridge Tracker → Prod" tab.',
  '2. Click Check. It compares the tables on both sides and shows the row counts and the latest session date for local and prod. If any table definition differs, the copy is blocked until they match.',
  '3. Click Copy to Prod and confirm. Each prod table is emptied and refilled from local, so anything that exists only on prod is removed.',
  '4. Every table should show OK. If it stops at a table, that table may be empty or incomplete on prod: fix the problem, then Check and Copy to Prod again.',
  '',
  'Copied: tpl_players, tse_sessions, tre_results, tpa_partners, ta1_player_stats, ta2_partner_stats, tcl_clubs, tgr_grades, trk_ranks, tet_event_types, tpip_pipelinelog.',
  'Not copied: ts1_sessions and ts2_results (staging) and xlg_logging (logs). Prod does not need them.',
]

const IGNORE_LINES = [
  'AKBC tab: steps 1a–1c, and its Run All.',
  'Tracked Players tab: steps 2a–2c, and its Run All.',
  'These are the old server scrape, which Cloudflare blocks. The only Run All to use is the one on the Update tab (the Finish tab\'s is the same).',
  '1d (import a saved page) is only a fallback, for pages under 100 rows.',
]

//
//  TAB_HELP — the "How to" popover text for each tab (what to do there, in order)
//
export const TAB_HELP: Record<Tab, string> = {
  update: [
    'Work down the steps on this tab. The figures refresh when you come back from the nzbridge tab.',
    'The Help button at the top opens the full instructions in a new browser tab, including the one-time bookmark setup.',
    'The other tabs show the detail and are for fixing problems, e.g. filling missed AKBC days on the AKBC tab.',
  ].join('\n'),
  overview: [
    'The routine (all on the Update tab):',
    ...ROUTINE_LINES,
    '',
    'The Help button at the top opens the full instructions in a new browser tab.',
    '',
    'The AKBC / Tracked dates show the latest session stored for each. The To date only limits the server AKBC steps 1a–1c; the bookmark always stops at yesterday.',
  ].join('\n'),
  akbc: [
    ...bookmarkSetupSteps('1e', 'Browser bookmarklet — AKBC', AKBC_BOOKMARK),
    '',
    'Running it:',
    ...AKBC_RUN_LINES,
    '',
    'Filling a missed stretch of days:',
    ...GAP_LINES,
    '',
    'Each imported day adds a step 1 row to the Summary on this tab.',
    '',
    'What to ignore:',
    ...IGNORE_LINES,
  ].join('\n'),
  tracked: [
    ...bookmarkSetupSteps('2e', 'Browser bookmarklet — Tracked', TRACKED_BOOKMARK),
    '',
    'Running it:',
    ...TRACKED_RUN_LINES,
    '',
    'The Summary shows one row per player ("N on page, M missing") and a totals row for each click. Tracked players are added or removed at /owner/players. 2a–2c are blocked by Cloudflare.',
  ].join('\n'),
  finish: [
    ...FINISH_LINES,
    '',
    'Then copy to prod:',
    ...COPY_LINES,
  ].join('\n'),
}

//
//  PIPELINE_HELP_PAGE — the /owner/pipeline/help sections: the routine first, then each part in
//  the order it is done, then the rarely needed parts
//
export const PIPELINE_HELP_PAGE: HelpSection[] = [
  { title: 'The routine — every time', text: ['Do steps 1–5 on locallocal, from the Update tab on the Pipeline page.', '', ...ROUTINE_LINES].join('\n') },
  { title: 'Step 2 — Load AKBC', text: AKBC_RUN_LINES.join('\n') },
  { title: 'Step 3 — Load tracked players', text: TRACKED_RUN_LINES.join('\n') },
  { title: 'Step 4 — Finish', text: FINISH_LINES.join('\n') },
  { title: 'Step 6 — Copy to prod', text: COPY_LINES.join('\n') },
  { title: 'If AKBC days were missed', text: GAP_LINES.join('\n') },
  { title: 'What to ignore on the Pipeline page', text: IGNORE_LINES.join('\n') },
  { title: 'Bookmark setup, once only — AKBC (AKBC tab)', text: bookmarkSetupSteps('1e', 'Browser bookmarklet — AKBC', AKBC_BOOKMARK).join('\n') },
  { title: 'Bookmark setup, once only — Tracked (Tracked Players tab)', text: bookmarkSetupSteps('2e', 'Browser bookmarklet — Tracked', TRACKED_BOOKMARK).join('\n') },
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

//----------------------------------------------------------------------------------
//  bookmarkSetupSteps — installing one bookmark (once only) and changing its settings
//  Params:
//    num      — the row number, e.g. '1e'
//    label    — the row label, e.g. 'Browser bookmarklet — AKBC'
//    bookmark — the browser bookmark's name, e.g. '1e AKBC scrape'
//  Returns: the setup lines
//----------------------------------------------------------------------------------
function bookmarkSetupSteps(num: string, label: string, bookmark: string): string[] {
  const steps = [
    'Setting up the bookmark (once only):',
    `1. In row ${num} (${label}), or on the Update tab, click Copy bookmark.`,
    `2. In the ${BOOKMARK_FOLDER} bookmarks folder, add a bookmark named "${bookmark}" (or right-click → Edit the existing one), paste the copied text as its URL, and Save.`,
    '',
    `Settings: change "Delay (s)" in row ${num} and click Run; your next click on the bookmark uses it. Otherwise there is no need to click Run.`,
  ]
  return steps
}
