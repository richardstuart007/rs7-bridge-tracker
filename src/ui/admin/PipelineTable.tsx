'use client'

//==============================================================================================
//  1) DESCRIPTION
//    PipelineTable — the /owner/pipeline page. Built from ONE summary component + ONE step-runner
//    and composed per scope, so every tab renders identically:
//      PipelineSummary(steps)  — run-id picker + JobsTable (tpip_pipelinelog), any step range
//      StepTable / StepRow     — the manual per-step Run-button table shell + one row renderer
//      renderPanel(scope)      — PipelineSummary + StepTable for one scope (akbc / tracked / finish)
//    The AKBC / Tracked / Finish tabs are each one renderPanel(); Overview is the Start Run
//    control + max-date strip, then the three panels stacked — no bespoke layout.
//
//  2) NOTES
//    Top-level function order is kept helpers-first, main-component-last (against the usual
//    convention): the module-level STATS_SUB_ROWS constant calls playerStatsSql/partnerStatsSql
//    at init time, so a clean main-first reorder is entangled with const-initialisation order.
//    All declarations hoist, so the arrangement is cosmetic. Flagged for a separate review.
//
//  3) CHANGE HISTORY
//    2026-12-11 — "Run All Cron" removed with its Fetch timeout input, run-in-progress strip and
//                 poll timer: the Vercel crons are disabled (nzbridge's Cloudflare check blocks
//                 their scrapes, locally too). The cron list is kept in vercel.old.json
//    2026-12-11 — row 2e "Browser bookmarklet — Tracked"; handleCopyBookmarklet takes the
//                 results key and route, shared by 1e and 2e; 2a help no longer date-driven
//    2026-12-11 — "How to" MyHelp under the tab bar, text per tab from TAB_HELP (replaces
//                 the page-level PipelineHelp popover, which was removed)
//    2026-12-12 — row 1e "Gap from" date (StepRow's new optional `extra` slot) copies a
//                 gap-fill AKBC bookmark; help and How to explain it
//    2026-12-13 — 1e help: a busy day loads the sessions on the master-points list, even when
//                 that list also reaches 100 rows
//    2026-12-13 — "Delay (s)" box (BookmarkDelayInput) in rows 1e and 2e, one shared value, sent
//                 as ?delay_ms= when the bookmark is copied
//    2026-12-13 — AKBC tab: AkbcDaysTable (one row per calendar day, gaps highlighted); AKBC
//                 Summary rows in session-day order, newest first; 1e "Re-check done days"
//    2026-12-13 — rows 1e / 2e are BookmarkStepRow: Run saves the bookmark's settings
//                 (tbm_bookmarks), "Copy bookmark" copies the one-time loader bookmark
//    2026-12-14 — stats SQL previews and step text show the a1_period / a2_period ('all' /
//                 '12m'); the saved To-date's localStorage key is rs7_br_pipeline_to_date
//                 (was pipeline_to_date); table data rows use the row-cell height
//==============================================================================================

import { useState, useEffect, useRef, Fragment } from 'react'
import MyBox from 'rs7-shared/MyBox'
import { MyButton } from 'rs7-shared/MyButton'
import { MyInput } from 'rs7-shared/MyInput'
import { MyInputNumeric } from 'rs7-shared/MyInputNumeric'
import MySelect from 'rs7-shared/MySelect'
import { MyTab } from 'rs7-shared/MyTab'
import { MyToggle } from 'rs7-shared/MyToggle'
import { MyHelp } from 'rs7-shared/MyHelp'
import { MyHelpStep } from 'rs7-shared/MyHelpStep'
import { getRecentRunIds, getPipelineRunStatus, type PipelineStatus } from '@/src/lib/actions/pipelineLog'
import { getScrapeFromDate, getPipelineMaxDates, getAkbcDays, type AkbcDay } from '@/src/lib/actions/pipelineScrape'
import { getBookmarkSettings, saveBookmarkSettings, type BookmarkName, type BookmarkSettings } from '@/src/lib/actions/bookmarks'
import {
  refreshSessionsStatus, refreshResultsStatus, refreshPartnersStatus,
  type StepStatus
} from '@/src/lib/actions/pipelineStatus'
import { TOURNAMENT_GROUP_SQL_EXPR, STATS_PERIOD_ALL, STATS_PERIOD_RECENT, RANKING_RECENT_MONTHS, SESSION_STORAGE_PREFIX, AKBC_CLUB_NZB, NZB_ORIGIN, AKBC_BOOKMARKLET_MAX_DAYS, NZB_BOOKMARKLET_DELAY_MS, NZB_BOOKMARKLET_DELAY_MIN_MS, TRACKED_BOOKMARKLET_MAX_SESSIONS } from '@/src/lib/constants'

type StepResult = { data: Record<string, unknown> | null; error: string | null }

//
//  localStorage key the shared To-date is persisted under (owner dev tool, per-browser)
//
const PIPELINE_TO_DATE_STORAGE_KEY = `${SESSION_STORAGE_PREFIX}pipeline_to_date`

type Tab = 'overview' | 'akbc' | 'tracked' | 'finish'

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'akbc',     label: 'AKBC' },
  { id: 'tracked',  label: 'Tracked Players' },
  { id: 'finish',   label: 'Finish' },
]

//
//  TAB_HELP — the "How to" popover text for each tab (what to do there, in order). Numbers come
//  from the constants so the text follows them. TAB_HELP_PANEL_CLASS widens MyHelp's default
//  max-w-md panel so the steps fit without wrapping every line.
//
const TAB_HELP: Record<Tab, string> = {
  overview: [
    'The routine:',
    '1. Click Start Run. This starts a new run, so the Summaries group today\'s work together. It also clears the staging tables (ts1/ts2), which are already built.',
    '2. Go to the AKBC tab and follow its How to until the box says "up to date".',
    '3. Go to the Tracked Players tab and follow its How to until the box says "all players checked".',
    '4. Go to the Finish tab and click Run All.',
    '5. Copy locallocal to prod with dbadmin.',
    '',
    'The AKBC / Tracked dates show the latest session stored for each. The To date only limits the server AKBC steps 1a–1c; the bookmark always stops at yesterday.',
  ].join('\n'),
  akbc: [
    ...bookmarkSetupSteps('1e', 'Browser bookmarklet — AKBC', 'RS7 AKBC → local'),
    `5. A box opens at the top right: this is the scrape. It lists up to ${AKBC_BOOKMARKLET_MAX_DAYS} days and updates each one as it goes, ${NZB_BOOKMARKLET_DELAY_MS / 1000} s apart unless you set another "Delay (s)". Busy days (100+ rows) are loaded from the master-points list, one session at a time.`,
    '6. When the box says "Done … click the bookmark again to continue", click the bookmark again. Stop when it says "up to date".',
    '7. If it says "Stopped", read the reason, then click the bookmark again; it carries on from where it stopped.',
    '',
    'Filling a missed stretch of days (the normal bookmark only goes forward from the latest stored day):',
    'a. In row 1e set "Gap from" to the first missing day and click Run.',
    'b. On the nzbridge tab click your AKBC bookmark; click again after each "Done" until it says "gap filled". "Gap from" moves on by itself and clears at the end, so the next click is the normal catch-up.',
    'A gap fill skips days already searched. Turn on "Re-check done days" before clicking Run to search them again, e.g. for results posted late.',
    'The "AKBC days" table shows every day: red = not searched yet, yellow = searched, no sessions.',
    '',
    'Each imported day adds a step 1 row to the Summary on this tab. 1a–1c (server scrape) are blocked by Cloudflare. 1d (import a saved page) is only a fallback, for pages under 100 rows.',
  ].join('\n'),
  tracked: [
    ...bookmarkSetupSteps('2e', 'Browser bookmarklet — Tracked', 'RS7 Tracked → local'),
    `5. A box opens at the top right: this is the scrape. It lists every tracked player and checks each one in turn. Under each player it fetches that player's missing sessions, up to ${TRACKED_BOOKMARKLET_MAX_SESSIONS} per click.`,
    `6. When the box says "limit of ${TRACKED_BOOKMARKLET_MAX_SESSIONS} reached, click the bookmark again to continue", click the bookmark again. A full click takes a while (about 5 s per session at the normal delay) — leave the nzbridge tab open until it finishes; if it is closed early, what was already imported is kept. Stop when it says "all players checked".`,
    '7. If it says "Stopped", read the reason, then click the bookmark again; it carries on from where it stopped.',
    '',
    'The Summary shows one row per player ("N on page, M missing") and a totals row for each click. Tracked players are added or removed at /owner/players. 2a–2c are blocked by Cloudflare.',
  ].join('\n'),
  finish: [
    'Run this only after AKBC and Tracked are caught up.',
    'Run All runs Partners, then Player Stats, then Partner Stats. The stats are rebuilt in full each time, so run it once at the end, not after every click.',
    'Then copy locallocal to prod with dbadmin.',
  ].join('\n'),
}
//----------------------------------------------------------------------------------
//  bookmarkSetupSteps — How to steps 1–4, shared by the AKBC and Tracked tabs:
//  install the bookmark once, save the row's settings with Run, open nzbridge in a new tab,
//  click the bookmark there
//  Params:
//    num      — the row number, e.g. '1e'
//    label    — the row label, e.g. 'Browser bookmarklet — AKBC'
//    bookmark — the browser bookmark's name, e.g. 'RS7 AKBC → local'
//  Returns: the four step lines
//----------------------------------------------------------------------------------
function bookmarkSetupSteps(num: string, label: string, bookmark: string): string[] {
  const steps = [
    'Setting up the bookmark (once only):',
    `1. In row ${num} (${label}), click Copy bookmark.`,
    `2. Add a browser bookmark named "${bookmark}" (or right-click → Edit an existing one), paste the copied text as its URL, and Save.`,
    '',
    `Settings: change "Delay (s)" in row ${num} and click Run; your next click on the bookmark uses it. Otherwise there is no need to click Run.`,
    '',
    'Running it:',
    `3. Open a new tab and go to ${NZB_ORIGIN}.`,
    '4. From that tab, click the bookmark, and accept if the browser asks.',
  ]
  return steps
}

const TAB_HELP_PANEL_CLASS ='absolute z-20 mt-1 p-3 bg-blue-50 border border-blue-200 rounded-md text-xs space-y-2 max-w-2xl shadow-md'

//
//  Panel-title prefix for each pipeline scope — used by renderScopeSummary / renderScopeSteps to
//  title the collapsible MyBox ("AKBC — Summary", "Finish — Pipeline", …)
//
const SCOPE_LABEL: Record<'akbc' | 'tracked' | 'finish', string> = {
  akbc:    'AKBC',
  tracked: 'Tracked Players',
  finish:  'Finish',
}

//
//  Pipeline steps written to tpip_pipelinelog (one shared run_id per day):
//    0 Start Run       — single marker row (pip_sub_step 'a') from /api/build/start-run
//    1 AKBC            — one row per /api/build/scrape-akbc-day slot; pip_sub_step is the
//                        slot number ('0','1'), pip_step_name = "Scrape AKBC <day>"
//    2 Tracked Players — one row per /api/build/scrape-tracked-batch; pip_sub_step is the
//                        batch number ('0'..'5'), pip_step_name = "Tracked batch <N>", with
//                        per-player child rows (pip_sub_sub '01'..'05', pip_step_name = name)
//    3 Build Partners  — single row (pip_sub_step 'a')
//    4 Player Stats    — pip_sub_step 'a'..'d' (Group A/B/C/All)
//    5 Partner Stats   — pip_sub_step 'a'..'d' (Group A/B/C/All)
//  JobsTable renders these data-driven from whatever rows a run actually has — it only
//  needs the per-step display label and which steps are single-row.
//
const STEP_LABELS: Record<number, string> = {
  0: 'Start Run', 1: 'AKBC', 2: 'Tracked Players', 3: 'Build Partners',
  4: 'Player Stats', 5: 'Partner Stats',
}

//
//  Steps that always log exactly one row (pip_sub_step NULL, pip_sub_sub NULL) — rendered as a
//  single bold line. Every other step logs multiple rows whose set varies per run — keyed by
//  pip_batch (AKBC batches 1/2, tracked batches 1–6) or pip_sub_step (stats groups a–d) — so
//  those render from the data.
//
const SINGLE_ROW_STEPS = new Set<number>([0, 3])

const GRP_EXPR_SQL = TOURNAMENT_GROUP_SQL_EXPR

//----------------------------------------------------------------------------------------------
//  playerStatsSql — the (abbreviated, display-only) ta1_player_stats upsert SQL for one group,
//  shown in the step's SQL popover. Run once per period: 'all', then '12m' with the extra
//  se_date condition shown as a comment
//----------------------------------------------------------------------------------------------
function playerStatsSql(grp: string): string {
  const isAll = grp === 'all'
  return `INSERT INTO ta1_player_stats
  (a1_plid, a1_group, a1_period, a1_score_type, a1_sessions, a1_score_avg, a1_score_stddev)
SELECT u.plid, ${isAll ? "'all'" : `'${grp}'`}, '${STATS_PERIOD_ALL}' | '${STATS_PERIOD_RECENT}', se_score_type, ...
FROM tre_results
JOIN tse_sessions ON se_seid = re_seid
JOIN tpa_partners ON pa_paid = re_paid
CROSS JOIN LATERAL unnest(ARRAY[pa_plid1, pa_plid2]) AS u(plid)
WHERE se_is_summary IS NOT TRUE
${isAll ? '' : `AND ${GRP_EXPR_SQL} = '${grp}'`}
-- '${STATS_PERIOD_RECENT}' only: AND se_date > (SELECT MAX(se_date) FROM tse_sessions) - INTERVAL '${RANKING_RECENT_MONTHS} months'
GROUP BY u.plid, se_score_type
ON CONFLICT (a1_plid, a1_group, a1_period, a1_score_type) DO UPDATE SET ...;`
}

//----------------------------------------------------------------------------------------------
//  partnerStatsSql — the (abbreviated, display-only) ta2_partner_stats upsert SQL for one
//  group, shown in the step's SQL popover. Run once per period, as playerStatsSql
//----------------------------------------------------------------------------------------------
function partnerStatsSql(grp: string): string {
  const isAll = grp === 'all'
  return `INSERT INTO ta2_partner_stats
  (a2_paid, a2_group, a2_period, a2_score_type, a2_sessions, a2_score_avg, a2_score_stddev)
SELECT re_paid, ${isAll ? "'all'" : `'${grp}'`}, '${STATS_PERIOD_ALL}' | '${STATS_PERIOD_RECENT}', se_score_type, ...
FROM tre_results
JOIN tse_sessions ON se_seid = re_seid
WHERE se_is_summary IS NOT TRUE
${isAll ? '' : `AND ${GRP_EXPR_SQL} = '${grp}'`}
-- '${STATS_PERIOD_RECENT}' only: AND se_date > (SELECT MAX(se_date) FROM tse_sessions) - INTERVAL '${RANKING_RECENT_MONTHS} months'
GROUP BY re_paid, se_score_type
ON CONFLICT (a2_paid, a2_group, a2_period, a2_score_type) DO UPDATE SET ...;`
}

const STATS_SUB_ROWS: { key: string; label: string; url: string; sql: string }[] = [
  { key: 'player-a',    label: 'Player Stats — Group A',  url: '/api/players/recalculate?mode=player_grp&grp=A',   sql: playerStatsSql('A') },
  { key: 'player-b',    label: 'Player Stats — Group B',  url: '/api/players/recalculate?mode=player_grp&grp=B',   sql: playerStatsSql('B') },
  { key: 'player-c',    label: 'Player Stats — Group C',  url: '/api/players/recalculate?mode=player_grp&grp=C',   sql: playerStatsSql('C') },
  { key: 'player-all',  label: 'Player Stats — All',      url: '/api/players/recalculate?mode=player_grp&grp=all', sql: playerStatsSql('all') },
  { key: 'partner-a',   label: 'Partner Stats — Group A', url: '/api/players/recalculate?mode=partner_grp&grp=A',   sql: partnerStatsSql('A') },
  { key: 'partner-b',   label: 'Partner Stats — Group B', url: '/api/players/recalculate?mode=partner_grp&grp=B',   sql: partnerStatsSql('B') },
  { key: 'partner-c',   label: 'Partner Stats — Group C', url: '/api/players/recalculate?mode=partner_grp&grp=C',   sql: partnerStatsSql('C') },
  { key: 'partner-all', label: 'Partner Stats — All',     url: '/api/players/recalculate?mode=partner_grp&grp=all', sql: partnerStatsSql('all') },
]

const SQL_STATUS_SESSIONS =
`SELECT COUNT(*) AS remaining FROM ts1_sessions
WHERE s1_date IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM tse_sessions WHERE se_run_id = s1_run_id);`

const SQL_STATUS_RESULTS =
`SELECT COUNT(*) AS remaining FROM tse_sessions
WHERE NOT EXISTS (SELECT 1 FROM tre_results WHERE re_seid = se_seid);`

const SQL_STATUS_PARTNERS =
`SELECT COUNT(*) AS remaining FROM (
  SELECT DISTINCT s2_plid1, s2_plid2 FROM ts2_results
) t
WHERE NOT EXISTS (
  SELECT 1 FROM tpa_partners WHERE pa_plid1 = t.s2_plid1 AND pa_plid2 = t.s2_plid2
);`

//----------------------------------------------------------------------------------------------
//  n — a number formatted with thousands separators, or an em-dash when undefined
//----------------------------------------------------------------------------------------------
function n(val: number | undefined): string {
  return val === undefined ? '—' : val.toLocaleString()
}

//----------------------------------------------------------------------------------------------
//  formatDuration — milliseconds as "NNNms" (< 1s) or "N.Ns"
//----------------------------------------------------------------------------------------------
function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

//----------------------------------------------------------------------------------------------
//  formatPipToDate — a pip_to_date value (the run's To-date cap, only on the step-0 row) as
//  "YYYY-MM-DD", or an em-dash when null. The pg driver hands a `date` column back as a Date at
//  *local* midnight, so read local components — .toISOString() (UTC) would shift it a day.
//----------------------------------------------------------------------------------------------
function formatPipToDate(v: string | Date | null): string {
  if (!v) return '—'
  if (v instanceof Date) {
    const y = v.getFullYear()
    const m = String(v.getMonth() + 1).padStart(2, '0')
    const d = String(v.getDate()).padStart(2, '0')
    const date = `${y}-${m}-${d}`
    return date
  }
  const date = String(v).slice(0, 10)
  return date
}


//----------------------------------------------------------------------------------------------
//  formatPipDate — a pip_created timestamp as "YYYY/MM/DD HH:MM:SS" (24-hour, local time),
//  replacing the locale-dependent toLocaleString() format
//----------------------------------------------------------------------------------------------
function formatPipDate(value: string): string {
  const d = new Date(value)
  function pad(num: number): string {
    const padded = String(num).padStart(2, '0')
    return padded
  }
  const formatted = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  return formatted
}

//----------------------------------------------------------------------------------------------
//  runStep — POSTs to a pipeline step URL and returns its JSON, throwing on a non-OK response.
//  `body` (optional) is sent as text/plain — only the 1d Import saved page step uses it.
//----------------------------------------------------------------------------------------------
async function runStep(url: string, body?: string): Promise<Record<string, unknown>> {
  const init: RequestInit = body !== undefined
    ? { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body }
    : { method: 'POST' }
  const res = await fetch(url, init)
  const json = await res.json()
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`)
  return json
}

//----------------------------------------------------------------------------------------------
//  StatusBadge — a green "Completed" / red "Incomplete" pill, or an em-dash when `complete` is
//  null (unknown)
//----------------------------------------------------------------------------------------------
function StatusBadge({ complete }: { complete: boolean | null }) {
  if (complete === null) return <span className='text-gray-300'>—</span>
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${complete ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
      {complete ? 'Completed' : 'Incomplete'}
    </span>
  )
}

//----------------------------------------------------------------------------------------------
//  akbcJobDay — the session day in an AKBC (step 1) row's name, e.g. "Import AKBC
//  2026-10-15–2026-10-15" → "2026-10-15"; '' for any other row, which leaves other steps in
//  batch order
//----------------------------------------------------------------------------------------------
function akbcJobDay(run: PipelineStatus): string {
  const match = run.pip_step === 1 ? run.pip_step_name.match(/\d{4}-\d{2}-\d{2}/) : null
  const day = match ? match[0] : ''
  return day
}

//----------------------------------------------------------------------------------------------
//  JobsTable — the table body for one or more steps, joined against already-fetched `runs`.
//  Pure presentational, no run-id fetching of its own — the body of PipelineSummary, which is
//  the one summary component used by every panel (Overview stacks all three panels).
//  Renders each step data-driven from the run's actual rows — SINGLE_ROW_STEPS as one bold
//  line, the rest as a header plus one row per pip_sub_step present (▶ expands a tracked
//  batch's per-player pip_sub_sub children).
//----------------------------------------------------------------------------------------------
function JobsTable({ steps, runs }: { steps: number[]; runs: PipelineStatus[] }) {
  //
  //  Which multi-sub-step rows are expanded to show their per-player children, keyed
  //  "<step>-<pip_sub_step>" (e.g. "2-0"). Only tracked-batch rows ever have children.
  //
  const [expandedSubs, setExpandedSubs] = useState<Record<string, boolean>>({})

  //----------------------------------------------------------------------------------------------
  //  dataCells — the 8 value cells shared by every row shape (bold single-row, sub-step row),
  //  rendered from one PipelineStatus or left as em-dashes when the row hasn't run
  //----------------------------------------------------------------------------------------------
  function dataCells(run: PipelineStatus | undefined) {
    return (
      <>
        <td className='px-2 row-cell text-gray-500'>{run ? formatPipDate(run.pip_created) : '—'}</td>
        <td className='px-2 row-cell text-gray-500'>{run ? formatPipToDate(run.pip_to_date) : '—'}</td>
        <td className='px-2 row-cell text-gray-500'>{run ? run.pip_input_table : '—'}</td>
        <td className='px-2 row-cell text-right'>{run ? run.pip_input_recs.toLocaleString() : '—'}</td>
        <td className='px-2 row-cell text-gray-500'>{run ? run.pip_output_table : '—'}</td>
        <td className='px-2 row-cell text-right'>{run ? run.pip_output_recs.toLocaleString() : '—'}</td>
        <td className='px-2 row-cell text-right'>{run ? Math.round(run.pip_duration_ms / 1000).toLocaleString() : '—'}</td>
        <td className='px-2 row-cell text-center'><StatusBadge complete={run ? true : null} /></td>
      </>
    )
  }

  return (
      <table className='w-full text-xs'>
        <thead>
          <tr className='text-left text-gray-400'>
            <th className='font-medium px-2 py-1 text-center'>Step</th>
            <th className='font-medium px-2 py-1 text-center'>Sub</th>
            <th className='font-medium px-2 py-1'>Job</th>
            <th className='font-medium px-2 py-1'>Last Run</th>
            <th className='font-medium px-2 py-1'>To date</th>
            <th className='font-medium px-2 py-1'>Input Table</th>
            <th className='font-medium px-2 py-1 text-right'>Input Recs</th>
            <th className='font-medium px-2 py-1'>Output Table</th>
            <th className='font-medium px-2 py-1 text-right'>Output Recs</th>
            <th className='font-medium px-2 py-1 text-right'>Duration(s)</th>
            <th className='font-medium px-2 py-1 text-center'>Status</th>
          </tr>
        </thead>
        <tbody>
          {steps.map(step => {
            //
            //  Single-row steps (Start Run, Build Partners): one bold line — no sub_step,
            //  no per-player child. pip_batch is always ≥ 1 now, so it isn't part of the match.
            //
            if (SINGLE_ROW_STEPS.has(step)) {
              const run = runs.find(r => r.pip_step === step && r.pip_sub_step === null && r.pip_sub_sub === null)
              return (
                <tr key={step} className='border-t border-gray-100 font-bold'>
                  <td className='px-2 row-cell text-center text-gray-800'>{step}</td>
                  <td className='px-2 row-cell text-center text-gray-500'>—</td>
                  <td className='px-2 row-cell text-gray-800'>{STEP_LABELS[step]}</td>
                  {dataCells(run)}
                </tr>
              )
            }

            //
            //  Multi-row steps: a bold header, then one row per sub-unit present. Steps 1 & 2 are
            //  keyed by pip_batch (AKBC 1/2, Tracked 1–6, pip_sub_step NULL); steps 4 & 5 by
            //  pip_sub_step (the stats groups a–d, pip_batch always 1). A tracked batch's
            //  per-player pip_sub_sub rows hang off it under a ▶ toggle.
            //
            const subRuns = runs
              .filter(r => r.pip_step === step && r.pip_sub_sub === null)
              .sort((a, b) => akbcJobDay(b).localeCompare(akbcJobDay(a)) || a.pip_batch - b.pip_batch || (a.pip_sub_step ?? '').localeCompare(b.pip_sub_step ?? ''))
            return (
              <Fragment key={step}>
                <tr className='border-t border-gray-100 font-bold'>
                  <td className='px-2 row-cell text-center text-gray-800'>{step}</td>
                  <td className='px-2 row-cell' colSpan={10}>{STEP_LABELS[step]}</td>
                </tr>
                {subRuns.length === 0 && (
                  <tr className='border-t border-gray-50'>
                    <td className='px-2 row-cell'></td>
                    <td className='px-2 row-cell pl-4 text-gray-400' colSpan={10}>— not run —</td>
                  </tr>
                )}
                {subRuns.map(run => {
                  const key = `${step}-${run.pip_batch}-${run.pip_sub_step ?? ''}`
                  const childRuns = runs
                    .filter(r => r.pip_step === step && r.pip_batch === run.pip_batch && r.pip_sub_sub !== null)
                    .sort((a, b) => (a.pip_sub_sub ?? '').localeCompare(b.pip_sub_sub ?? ''))
                  const isOpen = expandedSubs[key] ?? false
                  const expandIcon = isOpen ? '▼' : '▶'
                  //
                  //  pip_sub_step (a–d) names the stats groups on steps 4/5; every other
                  //  multi-row step identifies its rows by pip_batch (always ≥ 1) instead.
                  //
                  const subLabel = run.pip_sub_step ?? `batch ${run.pip_batch}`
                  return (
                    <Fragment key={key}>
                      <tr className='border-t border-gray-50'>
                        <td className='px-2 row-cell text-center text-gray-400'>{step}</td>
                        <td className='px-2 row-cell text-center text-gray-700'>
                          {childRuns.length > 0 && (
                            <MyButton type='button' onClick={() => setExpandedSubs(p => ({ ...p, [key]: !isOpen }))}
                              overrideClass='inline-flex h-auto md:h-auto px-0 md:px-0 mr-1 text-xs text-gray-500 hover:text-gray-700 bg-transparent hover:bg-transparent'>
                              {expandIcon}
                            </MyButton>
                          )}
                          {subLabel}
                        </td>
                        <td className='px-2 row-cell pl-4 text-gray-800'>
                          {run.pip_step_name}{childRuns.length > 0 ? ` (${childRuns.length} players)` : ''}
                        </td>
                        {dataCells(run)}
                      </tr>
                      {isOpen && childRuns.map(child => (
                        <tr key={child.pip_sub_sub} className='border-t border-gray-50 bg-gray-50'>
                          <td className='px-2 row-cell text-center text-gray-300'>{step}</td>
                          <td className='px-2 row-cell text-center text-gray-400'>{run.pip_batch}·{child.pip_sub_sub}</td>
                          <td className='px-2 row-cell pl-8 text-gray-600'>{child.pip_step_name}</td>
                          <td className='px-2 row-cell text-gray-500'>{formatPipDate(child.pip_created)}</td>
                          <td className='px-2 row-cell text-gray-300'>—</td>
                          <td className='px-2 row-cell text-gray-300'>—</td>
                          <td className='px-2 row-cell text-gray-300'>—</td>
                          <td className='px-2 row-cell text-gray-300'>—</td>
                          <td className='px-2 row-cell text-right'>{child.pip_output_recs.toLocaleString()}</td>
                          <td className='px-2 row-cell text-right'>{Math.round(child.pip_duration_ms / 1000).toLocaleString()}</td>
                          <td className='px-2 row-cell text-center'><StatusBadge complete={true} /></td>
                        </tr>
                      ))}
                    </Fragment>
                  )
                })}
              </Fragment>
            )
          })}
        </tbody>
      </table>
  )
}

//----------------------------------------------------------------------------------------------
//  AkbcDaysTable — the AKBC tab's list of every calendar day, newest first: sessions stored and
//  when 1d / 1e last searched it, so a missed day stands out (the Summary can't show one — a day
//  never searched has no row). Red = never searched; yellow = searched, no sessions. Self-loads;
//  re-reads when `refreshKey` bumps or ↻ is clicked.
//----------------------------------------------------------------------------------------------
function AkbcDaysTable({ refreshKey }: { refreshKey: number }) {
  const [days, setDays] = useState<AkbcDay[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { loadDays() }, [refreshKey])

  //----------------------------------------------------------------------------------------------
  //  loadDays — re-reads the days
  //----------------------------------------------------------------------------------------------
  async function loadDays() {
    setLoading(true)
    setError('')
    try {
      const akbcDays = await getAkbcDays()
      setDays(akbcDays)
    } catch (err) {
      setError(String(err))
    }
    setLoading(false)
  }

  const missingCount = days.filter(d => d.searched === null).length
  const missingText = `${missingCount} of ${days.length} days not searched`
  const refreshLabel = loading ? '…' : '↻'
  const dayRows = days.map(d => {
    const isSearched = d.searched !== null
    const rowColour = !isSearched ? 'bg-red-50' : d.sessions === 0 ? 'bg-yellow-50' : ''
    const searchedText = d.searched !== null ? formatPipDate(d.searched) : '—'
    const row = { ...d, isSearched, searchedText, rowClass: `border-t border-gray-50 ${rowColour}` }
    return row
  })

  return (
    <MyBox title='AKBC days' collapsible>
      <div className='flex items-center gap-2 mb-2'>
        <MyButton onClick={loadDays} disabled={loading}
          overrideClass='h-auto md:h-auto bg-transparent hover:bg-transparent text-blue-600 hover:text-blue-800 border border-blue-300 px-1.5 py-0.5 leading-none'>
          {refreshLabel}
        </MyButton>
        <span className='text-xs text-gray-600'>{missingText}</span>
        {error && <p className='text-xs text-red-600'>{error}</p>}
      </div>
      <div className='max-h-96 overflow-y-auto'>
        <table className='text-xs'>
          <thead>
            <tr className='text-left text-gray-400'>
              <th className='font-medium px-2 py-1'>Date</th>
              <th className='font-medium px-2 py-1'>Day</th>
              <th className='font-medium px-2 py-1 text-right'>Sessions stored</th>
              <th className='font-medium px-2 py-1'>Last searched</th>
              <th className='font-medium px-2 py-1 text-center'>Status</th>
            </tr>
          </thead>
          <tbody>
            {dayRows.map(row => (
              <tr key={row.day} className={row.rowClass}>
                <td className='px-2 row-cell text-gray-800'>{row.day}</td>
                <td className='px-2 row-cell text-gray-500'>{row.day_of_week}</td>
                <td className='px-2 row-cell text-right'>{row.sessions}</td>
                <td className='px-2 row-cell text-gray-500'>{row.searchedText}</td>
                <td className='px-2 row-cell text-center'><StatusBadge complete={row.isSearched} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </MyBox>
  )
}

//----------------------------------------------------------------------------------------------
//  PipelineSummary — the one run-id picker + JobsTable, scoped to `steps`. Used identically by
//  the Overview (steps 0–5) and every per-scope panel (AKBC [1], Tracked [2], Finish [3,4,5]) —
//  there is no second implementation to drift from. Self-manages its own recent-run_id list and
//  selection; re-reads when `refreshKey` bumps. `title` is the collapsible MyBox heading.
//----------------------------------------------------------------------------------------------
function PipelineSummary({ title, refreshKey, steps }: { title: string; refreshKey: number; steps: number[] }) {
  const [recentRunIds, setRecentRunIds] = useState<number[]>([])
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null)
  const [runs, setRuns] = useState<PipelineStatus[]>([])
  const [runsLoading, setRunsLoading] = useState(false)

  useEffect(() => { doRefreshRuns() }, [refreshKey])

  //----------------------------------------------------------------------------------------------
  //  loadRunStatus — replaces `runs` with getPipelineRunStatus for one run_id
  //----------------------------------------------------------------------------------------------
  async function loadRunStatus(runId: number) {
    setRuns(await getPipelineRunStatus(runId))
  }

  //----------------------------------------------------------------------------------------------
  //  doRefreshRuns — reloads the recent-run_id list; shows the newest run if one just appeared,
  //  otherwise keeps the current selection (or falls back to the newest), then loads its rows
  //----------------------------------------------------------------------------------------------
  async function doRefreshRuns() {
    setRunsLoading(true)
    const ids = await getRecentRunIds()
    const isNewRun = ids[0] !== undefined && !recentRunIds.includes(ids[0])
    setRecentRunIds(ids)
    const stillPresent = selectedRunId !== null && ids.includes(selectedRunId)
    const idToShow = isNewRun ? ids[0] : (stillPresent ? selectedRunId : (ids[0] ?? null))
    setSelectedRunId(idToShow)
    if (idToShow !== null) await loadRunStatus(idToShow)
    setRunsLoading(false)
  }

  //----------------------------------------------------------------------------------------------
  //  handleSelectRunId — selects a run_id from the picker and loads its rows
  //----------------------------------------------------------------------------------------------
  async function handleSelectRunId(runId: number) {
    setSelectedRunId(runId)
    setRunsLoading(true)
    await loadRunStatus(runId)
    setRunsLoading(false)
  }

  if (recentRunIds.length === 0) return null

  return (
    <MyBox title={title} collapsible>
      <div className='flex items-center gap-2 mb-2'>
        <MySelect
          options={recentRunIds.map(String)}
          value={selectedRunId != null ? String(selectedRunId) : ''}
          onChange={e => handleSelectRunId(parseInt(e.target.value, 10))}
          overrideClass='w-20'
        />
        <MyButton onClick={doRefreshRuns} disabled={runsLoading}
          overrideClass='h-auto md:h-auto bg-transparent hover:bg-transparent text-blue-600 hover:text-blue-800 border border-blue-300 px-1.5 py-0.5 leading-none'>
          {runsLoading ? '…' : '↻'}
        </MyButton>
      </div>
      <JobsTable steps={steps} runs={runs} />
    </MyBox>
  )
}

//----------------------------------------------------------------------------------------------
//  dashCell — the "no value here" table cell used by StepRow for every column a given step
//  doesn't populate. One definition so the em-dash styling can't drift between rows.
//----------------------------------------------------------------------------------------------
function dashCell() {
  return <td className='row-cell pr-2 text-gray-300'>—</td>
}

//----------------------------------------------------------------------------------------------
//  StepRow — one row of the manual step-runner table. The single row renderer shared by every
//  panel (AKBC / Tracked / Finish); each column is `undefined` → dashCell(), or a node. `indent`
//  is the stats sub-row style (no bold, pl-4 label, smaller Run button). `extra` is an optional
//  control shown after the label (1e / 2e's bookmark settings).
//----------------------------------------------------------------------------------------------
function StepRow({
  num, label, indent = false, extra, help, processed, sql, refresh, remaining, statusNode, error, run,
}: {
  num: string
  label: string
  indent?: boolean
  extra?: React.ReactNode
  help?: React.ReactNode
  processed?: React.ReactNode
  sql?: React.ReactNode
  refresh?: { onClick: () => void; loading: boolean }
  remaining?: React.ReactNode
  statusNode?: React.ReactNode
  error?: string
  run?: { onClick: () => void; disabled: boolean; active: boolean }
}) {
  return (
    <tr className={`border-t ${indent ? 'border-gray-50' : 'border-gray-100'}`}>
      <td className={`row-cell pr-2 text-xs ${indent ? '' : 'font-bold'}`}>{num}</td>
      <td className={`row-cell pr-2 text-xs ${indent ? 'pl-4 text-gray-600' : 'font-bold'}`}>{label}{extra}</td>
      {help ? <td className='row-cell pr-2'>{help}</td> : dashCell()}
      {processed !== undefined ? <td className='row-cell pr-2 text-gray-600'>{processed}</td> : dashCell()}
      {sql ? <td className='row-cell pr-2'>{sql}</td> : dashCell()}
      {refresh
        ? <td className='row-cell pr-2'>
            <MyButton onClick={refresh.onClick} disabled={refresh.loading}
              overrideClass='h-auto md:h-auto bg-transparent hover:bg-transparent text-blue-600 hover:text-blue-800 border border-blue-300 px-1.5 py-0.5 leading-none'>
              {refresh.loading ? '…' : '↻'}
            </MyButton>
          </td>
        : dashCell()}
      {remaining !== undefined
        ? <td className='row-cell pr-2 text-gray-600'><strong className='text-gray-800'>{remaining}</strong></td>
        : dashCell()}
      {statusNode !== undefined ? <td className='row-cell pr-2'>{statusNode}</td> : dashCell()}
      <td className='row-cell pr-2'>{error && <p className='text-xs text-red-600'>{error}</p>}</td>
      {run
        ? <td className='row-cell'>
            <MyButton onClick={run.onClick} disabled={run.disabled}
              overrideClass={`h-auto md:h-auto px-1.5 py-0.5 leading-none ${indent ? 'text-xs ' : ''}${run.active ? 'bg-orange-300 hover:bg-orange-300' : ''}`}>
              {run.active ? 'Running...' : 'Run'}
            </MyButton>
          </td>
        : <td className='row-cell'></td>}
    </tr>
  )
}

//----------------------------------------------------------------------------------------------
//  BookmarkStepRow — rows 1e and 2e: one nzbridge bookmark's settings. Run saves them
//  (tbm_bookmarks) for the next click on the installed bookmark; "Copy bookmark" copies the
//  loader bookmark, installed once. Processed shows what the next click will do. The saved
//  settings are re-read when the window regains focus (a gap fill moves "Gap from" on while the
//  user is on the nzbridge tab); boxes changed but not yet saved are left alone.
//  Params:
//    bookmark — 'akbc' or 'tracked'
//    num, label, help — as StepRow
//    withGap  — show "Gap from" and "Re-check done days" (AKBC only)
//    disabled — another step is running
//----------------------------------------------------------------------------------------------
function BookmarkStepRow({ bookmark, num, label, help, withGap = false, disabled }: {
  bookmark: BookmarkName
  num: string
  label: string
  help: React.ReactNode
  withGap?: boolean
  disabled: boolean
}) {
  const [delay, setDelay] = useState<number | ''>(NZB_BOOKMARKLET_DELAY_MS / 1000)
  const [from, setFrom] = useState('')
  const [recheck, setRecheck] = useState(false)
  const [saved, setSaved] = useState<BookmarkSettings | null>(null)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  //
  //  isChanged — a box differs from what is saved. The ref gives the focus listener, set up
  //  once, the current value
  //
  const isChanged = saved !== null &&
    (delay !== saved.bm_delay_ms / 1000 || from !== (saved.bm_from ?? '') || (from !== '' && recheck !== saved.bm_recheck))
  const isChangedRef = useRef(false)

  useEffect(() => { isChangedRef.current = isChanged }, [isChanged])

  useEffect(() => {
    loadSettings()
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [])

  //----------------------------------------------------------------------------------------------
  //  handleFocus — back on this tab: re-read the saved settings unless a change is unsaved
  //----------------------------------------------------------------------------------------------
  function handleFocus() {
    if (!isChangedRef.current) loadSettings()
  }

  //----------------------------------------------------------------------------------------------
  //  showSettings — puts saved settings in the boxes
  //----------------------------------------------------------------------------------------------
  function showSettings(settings: BookmarkSettings) {
    setSaved(settings)
    setDelay(settings.bm_delay_ms / 1000)
    setFrom(settings.bm_from ?? '')
    setRecheck(settings.bm_recheck)
  }

  //----------------------------------------------------------------------------------------------
  //  loadSettings — reads the saved settings
  //----------------------------------------------------------------------------------------------
  async function loadSettings() {
    try {
      const settings = await getBookmarkSettings(bookmark)
      showSettings(settings)
      setError('')
    } catch (err) {
      setError(String(err))
    }
  }

  //----------------------------------------------------------------------------------------------
  //  handleSave — Run: saves the boxes; an empty delay saves the normal one
  //----------------------------------------------------------------------------------------------
  async function handleSave() {
    setSaving(true)
    setError('')
    try {
      const bm_delay_ms = delay === '' ? NZB_BOOKMARKLET_DELAY_MS : delay * 1000
      const settings = await saveBookmarkSettings(bookmark, { bm_delay_ms, bm_from: from || null, bm_recheck: recheck })
      showSettings(settings)
    } catch (err) {
      setError(String(err))
    }
    setSaving(false)
  }

  //----------------------------------------------------------------------------------------------
  //  handleCopy — copies the loader bookmark for this server to the clipboard
  //----------------------------------------------------------------------------------------------
  async function handleCopy() {
    setCopied(false)
    setError('')
    try {
      const response = await fetch(`/api/build/bookmark-loader?bookmark=${bookmark}`)
      const json = await response.json() as { bookmarklet?: string; error?: string }
      if (!response.ok || !json.bookmarklet) throw new Error(json.error ?? `HTTP ${response.status}`)
      await navigator.clipboard.writeText(json.bookmarklet)
      setCopied(true)
    } catch (err) {
      setError(`Could not copy the bookmark: ${String(err)}`)
    }
  }

  const showRecheck = withGap && from !== ''
  const copyLabel = copied ? 'Copied' : 'Copy bookmark'
  const recheckName = `bookmark_recheck_${bookmark}`
  const savedRecheck = saved?.bm_recheck ? ', re-checking done days' : ''
  const savedMode = saved?.bm_from ? `gap fill from ${saved.bm_from}${savedRecheck}` : withGap ? 'normal catch-up' : 'all players'
  const savedText = saved ? `Next click: ${savedMode}, ${saved.bm_delay_ms / 1000} s delay` : undefined
  const processed = (
    <>
      {savedText}
      {isChanged && <span className='ml-1 text-orange-600'>— changed, click Run to save</span>}
    </>
  )
  const extra = (
    <>
      {withGap && (
        <span className='ml-2 inline-flex items-center gap-1 font-normal'>
          <span className='text-gray-500'>Gap from:</span>
          <MyInput type='date' value={from} onChange={e => setFrom(e.target.value)}
            overrideClass='rounded border border-gray-300 px-1 py-0.5 text-xs h-auto md:h-auto' />
        </span>
      )}
      {showRecheck && (
        <span className='ml-2 inline-flex items-center gap-1 font-normal'>
          <span className='text-gray-500'>Re-check done days:</span>
          <MyToggle inputName={recheckName} inputValue={recheck} onChange={e => setRecheck(e.target.checked)} />
        </span>
      )}
      <span className='ml-2 inline-flex items-center gap-1 font-normal'>
        <span className='text-gray-500'>Delay (s):</span>
        <MyInputNumeric value={delay} onChange={v => setDelay(v ?? '')} min={NZB_BOOKMARKLET_DELAY_MIN_MS / 1000} clampOnBlur
          overrideClass='w-12 rounded border border-gray-300 px-1 py-0.5 text-xs h-auto md:h-auto' />
      </span>
      <MyButton onClick={handleCopy}
        overrideClass='ml-2 h-auto md:h-auto bg-transparent hover:bg-transparent text-blue-600 hover:text-blue-800 border border-blue-300 px-1.5 py-0.5 text-xs leading-none'>
        {copyLabel}
      </MyButton>
    </>
  )

  return (
    <StepRow
      num={num} label={label} extra={extra} help={help} processed={processed} error={error || undefined}
      run={{ onClick: handleSave, disabled: disabled || saving, active: saving }}
    />
  )
}

//----------------------------------------------------------------------------------------------
//  StepTable — the manual step-runner shell (collapsible MyBox titled `title` + the one <thead>
//  with its Refresh and Run All buttons). Shared by every panel; `headerExtra` is the only
//  bespoke slot (AKBC's "From" date input). Its <tbody> is a list of <StepRow>.
//----------------------------------------------------------------------------------------------
function StepTable({
  title, runAllLabel, onRunAll, runningAll, onRefreshAll, refreshingAll, headerExtra, children,
}: {
  title: string
  runAllLabel: string
  onRunAll: () => void
  runningAll: boolean
  onRefreshAll: () => void
  refreshingAll: boolean
  headerExtra?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <MyBox title={title} collapsible>
      {headerExtra && <div className='flex items-center gap-4 mb-2'>{headerExtra}</div>}
      <table className='w-full text-xs'>
        <thead>
          <tr className='text-left text-gray-400'>
            <th className='font-medium py-1 pr-2'>Step</th>
            <th className='font-medium py-1 pr-2'>Description</th>
            <th className='font-medium py-1 pr-2'>Help</th>
            <th className='font-medium py-1 pr-2'>Processed</th>
            <th className='font-medium py-1 pr-2'>SQL</th>
            <th className='font-medium py-1 pr-2'>
              <MyButton onClick={onRefreshAll} disabled={refreshingAll} overrideClass='h-auto md:h-auto px-1.5 py-0.5 leading-none font-medium'>
                {refreshingAll ? 'Refreshing…' : 'Refresh'}
              </MyButton>
            </th>
            <th className='font-medium py-1 pr-2'>Remaining</th>
            <th className='font-medium py-1 pr-2'>Status</th>
            <th className='font-medium py-1 pr-2'>Result</th>
            <th className='font-medium py-1'>
              <MyButton onClick={onRunAll} disabled={runningAll}
                overrideClass={`h-auto md:h-auto px-1.5 py-0.5 leading-none font-medium ${runningAll ? 'bg-red-700 hover:bg-red-700 animate-pulse' : 'bg-red-500 hover:bg-red-600'}`}>
                {runningAll ? 'Running…' : runAllLabel}
              </MyButton>
            </th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </MyBox>
  )
}

export default function PipelineTable() {
  const [activeTab, setActiveTab] = useState<Tab>('overview')
  const [refreshKey, setRefreshKey] = useState(0)
  const [results, setResults] = useState<Record<string, StepResult>>({})
  const [running, setRunning] = useState<string | null>(null)
  const [runningAll, setRunningAll] = useState<'akbc' | 'tracked' | 'finish' | null>(null)

  const [sessionsStatus, setSessionsStatus] = useState<StepStatus | null>(null)
  const [resultsStatus,  setResultsStatus]  = useState<StepStatus | null>(null)
  const [partnersStatus, setPartnersStatus] = useState<StepStatus | null>(null)
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const [resultsLoading,  setResultsLoading]  = useState(false)
  const [partnersLoading, setPartnersLoading] = useState(false)
  const [refreshAllLoading, setRefreshAllLoading] = useState(false)

  //
  //  pipelineToDate — one shared "process nothing past this date" cap for the whole page,
  //  rendered above the tab bar and threaded into every scrape/build action on every tab as
  //  ?to_date=. Opt-in — empty means "up to today", as before. scrapeFromDate stays
  //  AKBC-only (winds the discovery start point back for historical reprocessing).
  //
  const [scrapeFromDate, setScrapeFromDate] = useState('')
  const [pipelineToDate, setPipelineToDate] = useState('')

  //
  //  MAX(se_date) per pipeline — akbc = club 106, tracked = everything else — shown on the
  //  Overview so it's clear how far each side has caught up
  //
  const [maxDates, setMaxDates] = useState<{ akbc: string | null; tracked: string | null } | null>(null)

  //
  //  Hidden file input for step 1d Import saved page — opened by 1d's Run (MyButton)
  //
  const importInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { doRefreshAll() }, [])

  //
  //  Restore the shared To-date from localStorage on mount — done here rather than in the
  //  useState initializer, which also runs during SSR where localStorage is undefined.
  //
  useEffect(() => {
    try {
      const saved = localStorage.getItem(PIPELINE_TO_DATE_STORAGE_KEY)
      if (saved) setPipelineToDate(saved)
    } catch {
      //
      //  localStorage unavailable (private mode / disabled) — the field just starts empty
      //
    }
  }, [])

  //
  //  Persist the shared To-date back to localStorage whenever it changes (removed when cleared)
  //
  useEffect(() => {
    try {
      if (pipelineToDate) localStorage.setItem(PIPELINE_TO_DATE_STORAGE_KEY, pipelineToDate)
      else localStorage.removeItem(PIPELINE_TO_DATE_STORAGE_KEY)
    } catch {
      //
      //  localStorage write failed — non-fatal, the value just won't persist this session
      //
    }
  }, [pipelineToDate])

  //----------------------------------------------------------------------------------------------
  //  doRefreshSessions / doRefreshResults / doRefreshPartners — reload one step's "remaining"
  //  status count
  //----------------------------------------------------------------------------------------------
  async function doRefreshSessions() { setSessionsLoading(true); setSessionsStatus(await refreshSessionsStatus()); setSessionsLoading(false) }
  async function doRefreshResults()  { setResultsLoading(true);  setResultsStatus(await refreshResultsStatus());   setResultsLoading(false) }
  async function doRefreshPartners() { setPartnersLoading(true); setPartnersStatus(await refreshPartnersStatus()); setPartnersLoading(false) }

  //----------------------------------------------------------------------------------------------
  //  doRefreshAll — reloads all three status counts and the auto scrape "From" date in parallel,
  //  seeding the AKBC "From" input (only while still empty) for the catch-up workflow
  //----------------------------------------------------------------------------------------------
  async function doRefreshAll() {
    setRefreshAllLoading(true)
    setSessionsLoading(true); setResultsLoading(true); setPartnersLoading(true)
    const [rSessions, rResults, rPartners, rFromDate, rMaxDates] = await Promise.all([
      refreshSessionsStatus(), refreshResultsStatus(), refreshPartnersStatus(), getScrapeFromDate(),
      getPipelineMaxDates(),
    ])
    setSessionsStatus(rSessions); setResultsStatus(rResults); setPartnersStatus(rPartners)
    setMaxDates(rMaxDates)
    //
    //  Default the AKBC "From" to the automatic MAX(se_date). Only when empty, so this
    //  never clobbers a date you're actively overriding on a later refresh — e.g. winding
    //  "From" backwards to reprocess a historical backlog once tracked-player sessions
    //  have pushed the automatic value forward. The shared To-date is left empty (opt-in).
    //
    setScrapeFromDate(prev => prev || (rFromDate ?? ''))
    setSessionsLoading(false); setResultsLoading(false); setPartnersLoading(false)
    setRefreshAllLoading(false)
  }

  //----------------------------------------------------------------------------------------------
  //  run — POSTs one step URL via runStep, stores its result/error under `key`, then runs
  //  afterRefresh and bumps refreshKey so the Jobs summary reloads. Returns the step's data.
  //  `body` is passed through to runStep (the 1d import sends the saved page's HTML).
  //----------------------------------------------------------------------------------------------
  async function run(key: string, url: string, afterRefresh: () => Promise<void>, body?: string): Promise<Record<string, unknown> | null> {
    setRunning(key)
    let data: Record<string, unknown> | null = null
    try {
      data = await runStep(url, body)
      setResults(prev => ({ ...prev, [key]: { data, error: null } }))
    } catch (err) {
      setResults(prev => ({ ...prev, [key]: { data: null, error: String(err) } }))
    } finally {
      setRunning(null)
      await afterRefresh()
      setRefreshKey(k => k + 1)
    }
    return data
  }

  //----------------------------------------------------------------------------------------------
  //  handleScrapeClub — runs the AKBC scrape step, passing the AKBC "From" input and the shared
  //  pipelineToDate as query params when set
  //----------------------------------------------------------------------------------------------
  function handleScrapeClub() {
    const params = new URLSearchParams()
    if (scrapeFromDate) params.set('from_date', scrapeFromDate)
    if (pipelineToDate) params.set('to_date',   pipelineToDate)
    const query = params.toString()
    const url = query ? `/api/build/scrape?${query}` : '/api/build/scrape'
    return run('scrape-club', url, async () => {})
  }

  //----------------------------------------------------------------------------------------------
  //  handleChooseImportFile — 1d's Run button: opens the hidden file input's dialog
  //----------------------------------------------------------------------------------------------
  function handleChooseImportFile() {
    importInputRef.current?.click()
  }

  //----------------------------------------------------------------------------------------------
  //  handleImportFileChange — 1d: reads the picked saved page and runs it through the shared
  //  run() flow (result in the Result/Processed cells, Summary refresh), then refreshes the
  //  status counts and the max dates
  //  Params: e — the hidden file input's change event
  //----------------------------------------------------------------------------------------------
  async function handleImportFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null
    //
    //  Clear the input so picking the same file again (a re-import) still fires onChange
    //
    e.target.value = ''
    if (!picked) return
    const html = await picked.text()
    const data = await run('import-akbc', '/api/build/import-akbc-page', doRefreshAll, html)
    return data
  }

  //----------------------------------------------------------------------------------------------
  //  clubDateParams — the ?group=akbc[&from_date&to_date] query string for the AKBC build
  //  steps, taken from the passed scrape result or the last stored one
  //----------------------------------------------------------------------------------------------
  function clubDateParams(clubData?: Record<string, unknown> | null): string {
    const data = clubData ?? results['scrape-club']?.data ?? null
    if (data && data.from_date && data.to_date) return `?group=akbc&from_date=${data.from_date}&to_date=${data.to_date}`
    return '?group=akbc'
  }

  //----------------------------------------------------------------------------------------------
  //  handleSessionsClub / handleResultsClub — run the AKBC Build Sessions / Build Results steps,
  //  scoped to the AKBC scrape's date range
  //----------------------------------------------------------------------------------------------
  function handleSessionsClub(clubData?: Record<string, unknown> | null) {
    return run('sessions-club', `/api/build/sessions-nzb${clubDateParams(clubData)}`, doRefreshSessions)
  }
  function handleResultsClub(clubData?: Record<string, unknown> | null) {
    return run('results-club', `/api/build/results-nzb${clubDateParams(clubData)}`, doRefreshResults)
  }

  //----------------------------------------------------------------------------------------------
  //  handleScrapeTracked / handleSessionsTracked / handleResultsTracked — run the three
  //  tracked-player pipeline steps. No To date: tracked players have no date filter — only
  //  run_ids not already stored are fetched (user decision 2026-12-11).
  //----------------------------------------------------------------------------------------------
  function handleScrapeTracked() {
    return run('scrape-tracked', '/api/build/scrape-tracked', async () => {})
  }
  function handleSessionsTracked() {
    return run('sessions-tracked', '/api/build/sessions-nzb?group=tracked', doRefreshSessions)
  }
  function handleResultsTracked() {
    return run('results-tracked', '/api/build/results-nzb?group=tracked', doRefreshResults)
  }

  //----------------------------------------------------------------------------------------------
  //  handleStartRun — creates a new pipeline run_id (+ step-0 marker row) via /api/build/start-run,
  //  recording the shared To-date on that step-0 row when set
  //----------------------------------------------------------------------------------------------
  function handleStartRun() {
    const url = pipelineToDate ? `/api/build/start-run?to_date=${pipelineToDate}` : '/api/build/start-run'
    return run('start-run', url, async () => {})
  }

  //----------------------------------------------------------------------------------------------
  //  handlePartners — runs the Build Partners step
  //----------------------------------------------------------------------------------------------
  function handlePartners()    { return run('partners', '/api/build/partners', doRefreshPartners) }

  //----------------------------------------------------------------------------------------------
  //  fanGroupsToSubRows — fills the STATS_SUB_ROWS result cells from a stats route's
  //  per-group `groups` map (player-* or partner-* keys)
  //----------------------------------------------------------------------------------------------
  function fanGroupsToSubRows(groups: Record<string, number> | undefined) {
    if (!groups) return
    setResults(prev => {
      const next = { ...prev }
      for (const row of STATS_SUB_ROWS) {
        const updated = groups[row.key]
        if (updated !== undefined) next[row.key] = { data: { updated }, error: null }
      }
      return next
    })
  }

  //----------------------------------------------------------------------------------------------
  //  handlePlayerStats — runs the Player Stats step (/api/build/stats-player), then fans its
  //  per-group counts out into the 4a–4d STATS_SUB_ROWS result cells
  //----------------------------------------------------------------------------------------------
  async function handlePlayerStats() {
    const data = await run('stats-player', '/api/build/stats-player', async () => {})
    fanGroupsToSubRows(data?.groups as Record<string, number> | undefined)
    return data
  }

  //----------------------------------------------------------------------------------------------
  //  handlePartnerStats — runs the Partner Stats step (/api/build/stats-partner), then fans its
  //  per-group counts out into the 5a–5d STATS_SUB_ROWS result cells
  //----------------------------------------------------------------------------------------------
  async function handlePartnerStats() {
    const data = await run('stats-partner', '/api/build/stats-partner', async () => {})
    fanGroupsToSubRows(data?.groups as Record<string, number> | undefined)
    return data
  }

  //----------------------------------------------------------------------------------------------
  //  runAllAkbc / runAllTracked / runFinishPipeline — the per-tab "Run All" sequencers, each
  //  running its tab's steps in order
  //----------------------------------------------------------------------------------------------
  async function runAllAkbc() {
    setRunningAll('akbc')
    await handleStartRun()
    const clubData = await handleScrapeClub()
    await handleSessionsClub(clubData)
    await handleResultsClub(clubData)
    setRunningAll(null)
  }

  async function runAllTracked() {
    setRunningAll('tracked')
    await handleScrapeTracked()
    await handleSessionsTracked()
    await handleResultsTracked()
    setRunningAll(null)
  }

  async function runFinishPipeline() {
    setRunningAll('finish')
    await handlePartners()
    await handlePlayerStats()
    await handlePartnerStats()
    setRunningAll(null)
  }

  //----------------------------------------------------------------------------------------------
  //  akbcRows / trackedRows / finishRows — the <StepRow> list for each panel's manual runner.
  //  Content (help text, which result/status to read, which handler) is per-step data; the row
  //  and table structure lives in StepRow / StepTable, so all three render identically.
  //----------------------------------------------------------------------------------------------
  function akbcRows() {
    const rc = results['scrape-club'], sc = results['sessions-club'], rr = results['results-club'], imp = results['import-akbc']
    return (
      <>
        <StepRow
          num='1a.' label='Scrape AKBC'
          help={<MyHelpStep
            title='1a. Scrape AKBC'
            input={[`nzbridge.co.nz — club results search (club ${AKBC_CLUB_NZB}) for each day from the last built session date to today (or the To date, if set)`]}
            processing="Truncates ts1_sessions and ts2_results (start of a new coordinated run), then finds every AKBC run_id not yet in tse_sessions or ts1_sessions via the club-by-date search. For each missing run_id, fetches its results page and writes the session header to ts1_sessions and each pair's score to ts2_results, creating any new player by name as needed."
            output={[
              'ts1_sessions — one row per discovered session: date, club, event name, score type, tournament code',
              'ts2_results — one row per pair per session: raw score',
              'tpl_players — new player rows created on demand',
            ]}
            consumers={['Step 1b Build Sessions — ts1_sessions → tse_sessions', 'Step 1c Build Results — ts2_results → tre_results']}
          />}
          processed={rc?.data ? <span>{n(rc.data.run_ids_new as number)} sessions, {n(rc.data.pairs_total as number)} pairs</span> : undefined}
          error={rc?.error ?? undefined}
          run={{ onClick: () => handleScrapeClub(), disabled: anyRunning, active: running === 'scrape-club' }}
        />
        <StepRow
          num='1b.' label='Build Sessions — AKBC batch'
          help={<MyHelpStep
            title='1b. Build Sessions — AKBC batch'
            input={['ts1_sessions — rows with a date, not yet in tse_sessions, filtered to the AKBC scrape\'s date range']}
            processing='Inserts one tse_sessions row per ts1_sessions row (skipped if already present), deriving day-of-week from the date, MP/VP scoring type from the score type, and se_club_nzb from s1_club_nzb (a session already built with No club takes the club number a later import found). Scoped to the same from/to date range as the preceding Scrape AKBC step — an explicit safeguard.'
            output={['tse_sessions — one row per session']}
            consumers={['Step 1c Build Results — joins tse_sessions for date/scoring context', 'Home/Rankings pages — session listings']}
          />}
          processed={sc?.data ? <span>{n(sc.data.inserted as number)} inserted, {n(sc.data.skipped as number)} skipped</span> : undefined}
          sql={<MyHelp label='SQL' text={SQL_STATUS_SESSIONS} />}
          refresh={{ onClick: doRefreshSessions, loading: sessionsLoading }}
          remaining={n(sessionsStatus?.remaining)}
          statusNode={<StatusBadge complete={sessionsStatus === null ? null : sessionsStatus.remaining === 0} />}
          error={sc?.error ?? undefined}
          run={{ onClick: () => handleSessionsClub(), disabled: anyRunning, active: running === 'sessions-club' }}
        />
        <StepRow
          num='1c.' label='Build Results — AKBC batch'
          help={<MyHelpStep
            title='1c. Build Results — AKBC batch'
            input={['ts2_results joined to tse_sessions/ts1_sessions — sessions not yet in tre_results, filtered to the AKBC scrape\'s date range']}
            processing='Upserts tpa_partners for any new player pair, then inserts one tre_results row per session per partnership — percentage clamped to 25–75 for MP sessions, VP capped at 999 for VP sessions. Scoped to the same from/to date range as the preceding Scrape AKBC step.'
            output={['tpa_partners — new partnership rows', 'tre_results — one row per player pair per session']}
            consumers={['Step 3 Build Partners — status count reads tpa_partners', 'Step 4 Update Stats — aggregates from tre_results', 'Player/session detail pages']}
          />}
          processed={rr?.data ? <span>{n(rr.data.inserted as number)} inserted</span> : undefined}
          sql={<MyHelp label='SQL' text={SQL_STATUS_RESULTS} />}
          refresh={{ onClick: doRefreshResults, loading: resultsLoading }}
          remaining={n(resultsStatus?.remaining)}
          statusNode={<StatusBadge complete={resultsStatus === null ? null : resultsStatus.remaining === 0} />}
          error={rr?.error ?? undefined}
          run={{ onClick: () => handleResultsClub(), disabled: anyRunning, active: running === 'results-club' }}
        />
        <StepRow
          num='1d.' label='Import saved page — AKBC'
          help={<MyHelpStep
            title='1d. Import saved page — AKBC'
            input={['An AKBC club results search page saved from the browser (Ctrl+S, "Webpage, HTML only") — used while nzbridge\'s Cloudflare check blocks 1a\'s own fetch. Any date range: one page can cover several days.']}
            processing={`Run opens a file picker. The page is parsed exactly as 1a parses its fetched page and written to ts1_sessions / ts2_results, then Build Sessions + Build Results run for the page's from–to dates. Logged as step 1 under the current run, with the next free batch number. A Cloudflare "Just a moment..." page or a page with no sessions is rejected with a message.`}
            output={['ts1_sessions / ts2_results — as 1a', 'tse_sessions / tpa_partners / tre_results — as 1b and 1c']}
            consumers={['Steps 3–5 (Finish tab) — run them after an import']}
          />}
          processed={imp?.data ? <span>{String(imp.data.from_date)}–{String(imp.data.to_date)}: {n(imp.data.run_ids as number)} sessions, {n(imp.data.pairs as number)} pairs, {n(imp.data.sessions as number)} built sessions, {n(imp.data.results as number)} built results</span> : undefined}
          error={imp?.error ?? undefined}
          run={{ onClick: handleChooseImportFile, disabled: anyRunning, active: running === 'import-akbc' }}
        />
        <BookmarkStepRow
          bookmark='akbc' withGap disabled={anyRunning}
          num='1e.' label='Browser bookmarklet — AKBC'
          help={<MyHelpStep
            title='1e. Browser bookmarklet — AKBC'
            input={[`Your own browser tab on ${NZB_ORIGIN} (Cloudflare lets your browser through), one day's AKBC search at a time`]}
            processing={`INSTALL ONCE: "Copy bookmark" copies a bookmark for THIS server; add it to the bookmarks bar (right-click → Add page / Add bookmark) with the copied text as the URL. It never needs copying again: each click fetches its current code and settings from this server. Run saves the settings beside it for the next click. Use: open any ${NZB_ORIGIN} page, click the bookmark. It asks this server for the next missing AKBC day (last session date + 1, never past yesterday), fetches that day's search in your tab, and posts it to the same import as 1d — up to ${AKBC_BOOKMARKLET_MAX_DAYS} days per click, ${NZB_BOOKMARKLET_DELAY_MS / 1000} s between nzbridge fetches. The box at the top right of the nzbridge page lists the days up front and updates each as it goes. A day with no sessions is skipped. A busy day (the search hits nzbridge's 100-row limit) is searched again with "Exclude 0 Masterpoints", then each session on that list is imported from its own page, with all its pairs. If that list also reaches 100 rows, the sessions on it are loaded and the click carries on. Any other error stops it. Each import is logged as its own step 1 row. GAP FILL: the normal catch-up only goes forward from the latest stored AKBC day, so a missed stretch is never revisited. To load one, set "Gap from" to its first day and click Run. Each click then loads up to ${AKBC_BOOKMARKLET_MAX_DAYS} days, moving "Gap from" on, until it says "gap filled" and clears it; the next click is the normal catch-up. Sessions already stored are skipped, and so are days already searched, unless "Re-check done days" is on. DELAY: "Delay (s)" is the pause between nzbridge fetches (normal ${NZB_BOOKMARKLET_DELAY_MS / 1000}, least ${NZB_BOOKMARKLET_DELAY_MIN_MS / 1000}).`}
            output={['ts1_sessions / ts2_results / tse_sessions / tpa_partners / tre_results — as 1d, one day per import']}
            consumers={['Steps 3–5 (Finish tab) — run them after catching up']}
          />}
        />
      </>
    )
  }

  function trackedRows() {
    const st = results['scrape-tracked'], se = results['sessions-tracked'], re = results['results-tracked']
    return (
      <>
        <StepRow
          num='2a.' label='Scrape Tracked Players'
          help={<MyHelpStep
            title='2a. Scrape Tracked Players'
            input={["nzbridge.co.nz — each tracked player's online-points page (about the last year, a date on every row)"]}
            processing="For each flagged player (pl_tracked = TRUE), fetches their online-points page and every session on it whose run_id is not already in tse_sessions or ts1_sessions — no date filter, so a run_id is never fetched twice however many tracked players share it. Does not truncate ts1_sessions/ts2_results — adds to whatever's already staged. Writes exactly like Scrape AKBC otherwise. Each player's Summary row shows how many sessions were on the page and how many were missing. Blocked by Cloudflare from the server — use 2e."
            output={['ts1_sessions — one row per newly-discovered session', 'ts2_results — one row per pair per session', 'tpl_players — new player rows created on demand']}
            consumers={['Step 2b Build Sessions — ts1_sessions → tse_sessions', 'Step 2c Build Results — ts2_results → tre_results']}
          />}
          processed={st?.data ? <span>{n(st.data.run_ids_new as number)} sessions, {n(st.data.pairs_total as number)} pairs</span> : undefined}
          error={st?.error ?? undefined}
          run={{ onClick: () => handleScrapeTracked(), disabled: anyRunning, active: running === 'scrape-tracked' }}
        />
        <StepRow
          num='2b.' label='Build Sessions — Tracked batch'
          help={<MyHelpStep
            title='2b. Build Sessions — Tracked batch'
            input={['ts1_sessions — rows with a date, not yet in tse_sessions (unfiltered — tracked players aren\'t date-bound)']}
            processing='Same as the AKBC batch, but with no date filter — processes whatever is currently in ts1_sessions left over from Scrape Tracked Players.'
            output={['tse_sessions — one row per session']}
            consumers={['Step 2c Build Results — joins tse_sessions for date/scoring context', 'Home/Rankings pages — session listings']}
          />}
          processed={se?.data ? <span>{n(se.data.inserted as number)} inserted, {n(se.data.skipped as number)} skipped</span> : undefined}
          error={se?.error ?? undefined}
          run={{ onClick: () => handleSessionsTracked(), disabled: anyRunning, active: running === 'sessions-tracked' }}
        />
        <StepRow
          num='2c.' label='Build Results — Tracked batch'
          help={<MyHelpStep
            title='2c. Build Results — Tracked batch'
            input={['ts2_results joined to tse_sessions/ts1_sessions — sessions not yet in tre_results (unfiltered)']}
            processing='Same as the AKBC batch, but with no date filter.'
            output={['tpa_partners — new partnership rows', 'tre_results — one row per player pair per session']}
            consumers={['Step 3 Build Partners — status count reads tpa_partners', 'Step 4 Update Stats — aggregates from tre_results', 'Player/session detail pages']}
          />}
          processed={re?.data ? <span>{n(re.data.inserted as number)} inserted</span> : undefined}
          error={re?.error ?? undefined}
          run={{ onClick: () => handleResultsTracked(), disabled: anyRunning, active: running === 'results-tracked' }}
        />
        <BookmarkStepRow
          bookmark='tracked' disabled={anyRunning}
          num='2e.' label='Browser bookmarklet — Tracked'
          help={<MyHelpStep
            title='2e. Browser bookmarklet — Tracked'
            input={[`Your own browser tab on ${NZB_ORIGIN} (Cloudflare lets your browser through) — each tracked player's online-points page, then each missing session's page`]}
            processing={`Install once with "Copy bookmark" and use exactly like 1e; Run saves the delay for the next click. Each click is one batch: for every tracked player (by name) it fetches their online-points page, logs the player's Summary row (sessions on the page, how many missing — a run_id already in tse_sessions or ts1_sessions is skipped, no date filter), then fetches each missing session's page and imports it (built straight into tse_sessions / tre_results). At most ${TRACKED_BOOKMARKLET_MAX_SESSIONS} session pages per click, ${NZB_BOOKMARKLET_DELAY_MS / 1000} s between nzbridge fetches (or the "Delay (s)" saved here) — the remaining players show "next click"; click again and it carries on (stored sessions drop out). The click's totals are logged as the batch's step 2 row.`}
            output={['ts1_sessions / ts2_results / tse_sessions / tpa_partners / tre_results — one session per import', 'tpl_players — new player rows created on demand']}
            consumers={['Steps 3–5 (Finish tab) — run them after catching up']}
          />}
        />
      </>
    )
  }

  function finishRows() {
    const pa = results.partners, stp = results['stats-player'], stpa = results['stats-partner']
    return (
      <>
        <StepRow
          num='3.' label='Build Partners'
          help={<MyHelpStep
            title='3. Build Partners'
            input={['tpa_partners']}
            processing='Status-only — counts the current tpa_partners row total. The actual partnership upsert already happens inside Build Results; this step does not insert anything itself.'
            output={['(none — read-only status check)']}
            consumers={['Informational only — no downstream writer depends on this step running']}
          />}
          processed={pa?.data ? <span>{n(pa.data.pairs as number)} pairs</span> : undefined}
          sql={<MyHelp label='SQL' text={SQL_STATUS_PARTNERS} />}
          refresh={{ onClick: doRefreshPartners, loading: partnersLoading }}
          remaining={n(partnersStatus?.remaining)}
          statusNode={<StatusBadge complete={partnersStatus === null ? null : partnersStatus.remaining === 0} />}
          error={pa?.error ?? undefined}
          run={{ onClick: handlePartners, disabled: anyRunning, active: running === 'partners' }}
        />
        <StepRow
          num='4.' label='Player Stats'
          help={<MyHelpStep
            title='4. Player Stats'
            input={['tre_results joined to tse_sessions/tpa_partners']}
            processing="Upserts ta1_player_stats — MP/VP session counts, averages and standard deviations per player, per tournament group (A/B/C, from the last character of se_tournament) plus a combined 'all' group, each for all time and for the last 12 months up to the newest session (a1_period 'all' / '12m'). Logged as sub-steps 4a–4d. Full recompute every run — no incremental backlog, so no Remaining count. The Run button here calls /api/build/stats-player (step 4 only); step 5 Partner Stats is its own route/Run button. The 4a–4d rows below re-run a single group for manual correction."
            output={['ta1_player_stats — one row per player per group']}
            consumers={['Player profile page — group stats display', 'Rankings page — per-group averages']}
          />}
          processed={stp?.data ? <span>{n(stp.data.player_rows as number)} player rows</span> : undefined}
          error={stp?.error ?? undefined}
          run={{ onClick: handlePlayerStats, disabled: anyRunning, active: running === 'stats-player' }}
        />
        {STATS_SUB_ROWS.filter(r => r.key.startsWith('player-')).map((row, i) => (
          <StepRow
            key={row.key}
            num={`4${'abcd'[i]}.`} label={row.label} indent
            processed={results[row.key]?.data ? <span>{n(results[row.key].data!.updated as number)} rows</span> : undefined}
            sql={<MyHelp label='SQL' text={row.sql} />}
            statusNode={<StatusBadge complete={results[row.key]?.data ? true : null} />}
            error={results[row.key]?.error ?? undefined}
            run={{ onClick: () => run(row.key, row.url, async () => {}), disabled: anyRunning, active: running === row.key }}
          />
        ))}
        <StepRow
          num='5.' label='Partner Stats'
          help={<MyHelpStep
            title='5. Partner Stats'
            input={['tre_results joined to tse_sessions']}
            processing="Upserts ta2_partner_stats — the same per-group MP/VP session counts / averages / stddev, per partnership, for all time and the last 12 months (a2_period). Logged as sub-steps 5a–5d. The Run button here calls /api/build/stats-partner (step 5 only), a separate route/schedule from step 4 Player Stats; the 5a–5d rows re-run one group for manual correction."
            output={['ta2_partner_stats — one row per partnership per group']}
            consumers={['Player profile page — partnership stats', 'Partners / Rankings pages — per-group averages']}
          />}
          processed={stpa?.data ? <span>{n(stpa.data.partner_rows as number)} partner rows</span> : undefined}
          error={stpa?.error ?? undefined}
          run={{ onClick: handlePartnerStats, disabled: anyRunning, active: running === 'stats-partner' }}
        />
        {STATS_SUB_ROWS.filter(r => r.key.startsWith('partner-')).map((row, i) => (
          <StepRow
            key={row.key}
            num={`5${'abcd'[i]}.`} label={row.label} indent
            processed={results[row.key]?.data ? <span>{n(results[row.key].data!.updated as number)} rows</span> : undefined}
            sql={<MyHelp label='SQL' text={row.sql} />}
            statusNode={<StatusBadge complete={results[row.key]?.data ? true : null} />}
            error={results[row.key]?.error ?? undefined}
            run={{ onClick: () => run(row.key, row.url, async () => {}), disabled: anyRunning, active: running === row.key }}
          />
        ))}
      </>
    )
  }

  //----------------------------------------------------------------------------------------------
  //  renderScopeSummary — one pipeline scope's <PipelineSummary> (its run-id picker + JobsTable)
  //----------------------------------------------------------------------------------------------
  function renderScopeSummary(scope: 'akbc' | 'tracked' | 'finish') {
    const summarySteps = scope === 'akbc' ? [0, 1] : scope === 'tracked' ? [2] : [3, 4, 5]
    return <PipelineSummary title={`${SCOPE_LABEL[scope]} — Summary`} refreshKey={refreshKey} steps={summarySteps} />
  }

  //----------------------------------------------------------------------------------------------
  //  renderScopeSteps — one pipeline scope's <StepTable> (the manual per-step runner rows)
  //----------------------------------------------------------------------------------------------
  function renderScopeSteps(scope: 'akbc' | 'tracked' | 'finish') {
    const onRunAll = scope === 'akbc' ? runAllAkbc : scope === 'tracked' ? runAllTracked : runFinishPipeline
    const rows     = scope === 'akbc' ? akbcRows() : scope === 'tracked' ? trackedRows() : finishRows()
    return (
      <StepTable
        title={`${SCOPE_LABEL[scope]} — Pipeline`}
        runAllLabel='Run All'
        onRunAll={onRunAll}
        runningAll={runningAll === scope}
        onRefreshAll={doRefreshAll}
        refreshingAll={refreshAllLoading}
        headerExtra={scope === 'akbc' ? (
          <>
            <div className='flex items-center gap-1'>
              <span className='text-xs text-gray-500'>From:</span>
              <MyInput type='date' value={scrapeFromDate} onChange={e => setScrapeFromDate(e.target.value)}
                overrideClass='rounded border border-gray-300 px-1 py-0.5 text-xs h-auto md:h-auto' />
            </div>
            <span className='text-xs text-gray-400'>To: the shared "To date" above</span>
          </>
        ) : undefined}
      >
        {rows}
      </StepTable>
    )
  }

  //----------------------------------------------------------------------------------------------
  //  renderPanel — one pipeline scope = <PipelineSummary> + <StepTable>, in that order. Used by
  //  the AKBC / Tracked / Finish single-scope tabs. Overview composes renderScopeSummary /
  //  renderScopeSteps separately so all three summaries stack before all three step tables.
  //----------------------------------------------------------------------------------------------
  function renderPanel(scope: 'akbc' | 'tracked' | 'finish') {
    return (
      <>
        {renderScopeSummary(scope)}
        {renderScopeSteps(scope)}
      </>
    )
  }

  const anyRunning = running !== null || runningAll !== null
  const showClearToDate = pipelineToDate !== ''
  const tabHelpText = TAB_HELP[activeTab]
  const tabHelpTitle = `How to — ${TABS.find(t => t.id === activeTab)?.label ?? ''}`

  //----------------------------------------------------------------------------------------------
  //  handleClearToDate — empties the shared To date (the "clear" link next to it)
  //----------------------------------------------------------------------------------------------
  function handleClearToDate() {
    setPipelineToDate('')
  }

  return (
    <div className='space-y-4 relative'>
      <input ref={importInputRef} type='file' onChange={handleImportFileChange} className='hidden' />
      <div className='flex items-center gap-1'>
        <span className='text-xs text-gray-500'>To date (caps AKBC — tracked players have no date filter):</span>
        <MyInput type='date' value={pipelineToDate} onChange={e => setPipelineToDate(e.target.value)}
          overrideClass='rounded border border-gray-300 px-1 py-0.5 text-xs h-auto md:h-auto' />
        {showClearToDate && (
          <MyButton type='button' onClick={handleClearToDate}
            overrideClass='h-auto md:h-auto px-0 md:px-0 ml-1 text-xs text-blue-600 hover:text-blue-800 bg-transparent hover:bg-transparent'>clear</MyButton>
        )}
      </div>
      <div className='flex gap-0 border-b border-gray-200'>
        {TABS.map(t => (
          <MyTab key={t.id} active={activeTab === t.id} onClick={() => setActiveTab(t.id)}>
            {t.label}
          </MyTab>
        ))}
      </div>
      <MyHelp key={activeTab} label='How to' title={tabHelpTitle} text={tabHelpText} panelClass={TAB_HELP_PANEL_CLASS} />

      {activeTab === 'overview' && (
      <>
      <div className='flex items-center gap-2'>
        <MyButton onClick={handleStartRun} disabled={anyRunning} overrideClass={`h-auto md:h-auto px-1.5 py-0.5 leading-none font-medium ${running === 'start-run' ? 'bg-red-700 hover:bg-red-700 animate-pulse' : 'bg-red-500 hover:bg-red-600'}`}>
          {running === 'start-run' ? 'Running…' : 'Start Run'}
        </MyButton>
        {results['start-run']?.error && <p className='text-xs text-red-600'>{results['start-run'].error}</p>}
      </div>
      <div className='flex items-center gap-4'>
        {maxDates && (
          <div className='flex items-center gap-3 text-xs text-gray-600'>
            <span>MAX(se_date) — AKBC (106): <strong className='text-gray-800'>{maxDates.akbc ?? '—'}</strong></span>
            <span>Tracked: <strong className='text-gray-800'>{maxDates.tracked ?? '—'}</strong></span>
          </div>
        )}
      </div>
      {renderScopeSummary('akbc')}
      {renderScopeSummary('tracked')}
      {renderScopeSummary('finish')}
      {renderScopeSteps('akbc')}
      {renderScopeSteps('tracked')}
      {renderScopeSteps('finish')}
      </>
      )}

      {activeTab === 'akbc'    && <AkbcDaysTable refreshKey={refreshKey} />}
      {activeTab === 'akbc'    && renderPanel('akbc')}
      {activeTab === 'tracked' && renderPanel('tracked')}
      {activeTab === 'finish'  && renderPanel('finish')}

    </div>
  )
}
