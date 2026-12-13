'use server'

import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'
import { logPipelineStep, resolvePipRunId } from '@/src/lib/actions/pipelineLog'
import { MP_PERCENTAGE_MIN, MP_PERCENTAGE_MAX, VP_SCORE_HARD_CAP, UNKNOWN_SCORE_TYPE, XIMP_SCORE_HARD_CAP, NO_CLUB_NZB } from '@/src/lib/constants'

export type BuildSessionsResult = { inserted: number; skipped: number; total: number }
export type BuildResultsResult  = { inserted: number }

//----------------------------------------------------------------------------------
//  buildSessionsFromStaging — ts1_sessions → tse_sessions (skip existing). Optional
//  fromDate/toDate scopes it (e.g. matching the Scrape step that fed it) — an explicit
//  safeguard, not just relying on staging-truncate timing. Both given → BETWEEN; only
//  toDate → date <= toDate (the catch-up "cap"); only fromDate → date >= fromDate;
//  neither → every ts1_sessions row with a date, as before. `group` selects which
//  top-level pipeline step this run belongs to — step 1 (AKBC) or step 2 (Tracked
//  Players) — since this one function logs for both batches. `skipLog` suppresses the
//  tpip_pipelinelog row — the per-day / per-batch cron jobs log one combined row for
//  the whole job instead, so this build shouldn't add its own. se_club_nzb is copied
//  from s1_club_nzb (set at import: AKBC_CLUB_NZB for the AKBC search, else the club
//  label matched against tcl_clubs). A newly built session left at NO_CLUB_NZB although
//  its page showed a club label gets one 'W' log line per label. Fix-up: an already-built
//  session stored as NO_CLUB_NZB takes ts1's club number when a later import knows it
//  (e.g. the AKBC search sees a session the tracked import stored with no club).
//----------------------------------------------------------------------------------
export async function buildSessionsFromStaging(forceNewRun = false, fromDate?: string, toDate?: string, group: 'akbc' | 'tracked' = 'akbc', skipLog = false): Promise<BuildSessionsResult> {
  const t0 = Date.now()
  const step = group === 'akbc' ? 1 : 2
  const run_id = await resolvePipRunId(step, forceNewRun)

  const { dateFilter, dateParams } = dateRangeFilter('s1_date', fromDate, toDate)

  const insertResult = await table_query({
    caller: 'buildSteps/sessions/insert',
    table: 'tse_sessions',
    query: `INSERT INTO tse_sessions
              (se_run_id, se_date, se_day_of_week, se_score_type, se_event_name,
               se_tournament, se_event_type, se_is_summary, se_club_nzb)
            SELECT
              s1_run_id, s1_date, TO_CHAR(s1_date, 'FMDay'),
              CASE WHEN s1_score_type = 'VP' THEN 'VP'
                   WHEN s1_score_type = 'XIMP' THEN 'XIMP'
                   WHEN s1_score_type = '${UNKNOWN_SCORE_TYPE}' THEN '${UNKNOWN_SCORE_TYPE}'
                   ELSE 'MP' END,
              s1_event_name,
              s1_tournament, s1_event_type, s1_is_summary, s1_club_nzb
            FROM ts1_sessions
            WHERE s1_date IS NOT NULL${dateFilter}
            ORDER BY s1_date, s1_run_id
            ON CONFLICT (se_run_id) DO NOTHING
            RETURNING se_seid, se_run_id, se_club_nzb`,
    params: dateParams,
    isupdate: true
  })
  if (!insertResult.ok) {
    write_logging({ lg_functionname: 'buildSessionsFromStaging', lg_caller: group, lg_msg: 'Failed to insert tse_sessions from staging: ' + insertResult.error, lg_severity: 'E' })
    return { inserted: 0, skipped: 0, total: 0 }
  }
  const result = insertResult.data as { se_seid: number; se_run_id: number; se_club_nzb: number }[]

  //
  //  Fix-up: a session already built with no club (NO_CLUB_NZB) whose ts1 row now carries a
  //  club number — e.g. the AKBC search re-saw a session the tracked import could not match
  //
  const fixupResult = await table_query({
    caller: 'buildSteps/sessions/club-fixup',
    table: 'tse_sessions',
    query: `UPDATE tse_sessions SET se_club_nzb = s1_club_nzb
            FROM ts1_sessions
            WHERE se_run_id = s1_run_id
              AND se_club_nzb = ${NO_CLUB_NZB}
              AND s1_club_nzb <> ${NO_CLUB_NZB}
              AND s1_date IS NOT NULL${dateFilter}`,
    params: dateParams,
    isupdate: true
  })
  if (!fixupResult.ok) {
    write_logging({ lg_functionname: 'buildSessionsFromStaging', lg_caller: group, lg_msg: 'Failed to fix up tse_sessions stored with no club: ' + fixupResult.error, lg_severity: 'E' })
  }

  //
  //  A just-built session left at NO_CLUB_NZB although its page showed a club label — one 'W'
  //  per distinct label, so a label that matches no tcl_clubs name is visible
  //
  const noClubRunIds = result.filter(r => r.se_club_nzb === NO_CLUB_NZB).map(r => r.se_run_id)
  if (noClubRunIds.length > 0) {
    const labelsResult = await table_query({
      caller: 'buildSteps/sessions/no-club-labels',
      table: 'ts1_sessions',
      query: `SELECT DISTINCT s1_club FROM ts1_sessions WHERE s1_run_id = ANY($1) AND s1_club <> ''`,
      params: [noClubRunIds] as unknown as (string | number | boolean | null)[],
      skipCache: true
    })
    const labels = labelsResult.ok ? (labelsResult.data as { s1_club: string }[]) : []
    for (const { s1_club } of labels) {
      await write_logging({
        lg_functionname: 'buildSessionsFromStaging',
        lg_caller: group,
        lg_msg: `se_club_nzb set to No club (${NO_CLUB_NZB}) — label matches no tcl_clubs name: "${s1_club}"`,
        lg_severity: 'W'
      })
    }
  }

  const totalResult = await table_query({
    caller: 'buildSteps/sessions/count',
    table: 'ts1_sessions',
    query: `SELECT COUNT(s1_run_id)::int AS n FROM ts1_sessions WHERE s1_date IS NOT NULL${dateFilter}`,
    params: dateParams,
    skipCache: true
  })
  if (!totalResult.ok) {
    write_logging({ lg_functionname: 'buildSessionsFromStaging', lg_caller: group, lg_msg: 'Failed to count ts1_sessions: ' + totalResult.error, lg_severity: 'E' })
  }
  const total = totalResult.ok ? (totalResult.data as { n: number }[]) : []

  const inserted = result.length
  const skipped  = (total[0]?.n ?? 0) - inserted

  if (!skipLog) {
    await logPipelineStep({
      run_id, step, sub_step: 'b', step_name: 'Build Sessions',
      input_table: 'ts1_sessions', input_recs: total[0]?.n ?? 0,
      output_table: 'tse_sessions', output_recs: inserted,
      duration_ms: Date.now() - t0
    })
  }

  return { inserted, skipped, total: total[0]?.n ?? 0 }
}

//----------------------------------------------------------------------------------
//  buildResultsFromStaging — ts2_results → tpa_partners + tre_results. Optional
//  fromDate/toDate scopes it (via the joined tse_sessions.se_date) — same
//  both/to-only/from-only/neither semantics as buildSessionsFromStaging. Same `group`
//  and `skipLog` meaning as buildSessionsFromStaging.
//----------------------------------------------------------------------------------
export async function buildResultsFromStaging(forceNewRun = false, fromDate?: string, toDate?: string, group: 'akbc' | 'tracked' = 'akbc', skipLog = false): Promise<BuildResultsResult> {
  const t0 = Date.now()
  const step = group === 'akbc' ? 1 : 2
  const run_id = await resolvePipRunId(step, forceNewRun)

  const { dateFilter, dateParams } = dateRangeFilter('se_date', fromDate, toDate)

  const partnersResult = await table_query({
    caller: 'buildSteps/results/upsert-partners',
    table: 'tpa_partners',
    query: `INSERT INTO tpa_partners (pa_plid1, pa_plid2)
            SELECT DISTINCT s2_plid1, s2_plid2
            FROM ts2_results
            JOIN tse_sessions ON se_run_id = s2_run_id
            WHERE NOT EXISTS (SELECT 1 FROM tre_results WHERE re_seid = se_seid)${dateFilter}
            ON CONFLICT (pa_plid1, pa_plid2) DO NOTHING`,
    params: dateParams,
    isupdate: true
  })
  if (!partnersResult.ok) {
    write_logging({ lg_functionname: 'buildResultsFromStaging', lg_caller: group, lg_msg: 'Failed to upsert tpa_partners from staging: ' + partnersResult.error, lg_severity: 'E' })
    return { inserted: 0 }
  }

  const insertResult = await table_query({
    caller: 'buildSteps/results/insert',
    table: 'tre_results',
    query: `INSERT INTO tre_results (re_seid, re_paid, re_score_value)
            SELECT DISTINCT ON (se_seid, pa_paid) se_seid, pa_paid,
              CASE WHEN s1_score_type = 'VP'
                THEN LEAST(${VP_SCORE_HARD_CAP}.0, s2_score_value)
                WHEN s1_score_type = 'XIMP'
                THEN LEAST(${XIMP_SCORE_HARD_CAP}.0, s2_score_value)
                WHEN s1_score_type = '${UNKNOWN_SCORE_TYPE}'
                THEN s2_score_value
                ELSE LEAST(${VP_SCORE_HARD_CAP}.0, GREATEST(${MP_PERCENTAGE_MIN}.0, LEAST(${MP_PERCENTAGE_MAX}.0, s2_score_value)))
              END
            FROM ts2_results
            JOIN tse_sessions ON se_run_id  = s2_run_id
            JOIN ts1_sessions ON s1_run_id  = s2_run_id
            JOIN tpa_partners ON pa_plid1 = s2_plid1 AND pa_plid2 = s2_plid2
            WHERE NOT EXISTS (SELECT 1 FROM tre_results WHERE re_seid = se_seid)${dateFilter}
            RETURNING re_reid`,
    params: dateParams,
    isupdate: true
  })
  if (!insertResult.ok) {
    write_logging({ lg_functionname: 'buildResultsFromStaging', lg_caller: group, lg_msg: 'Failed to insert tre_results from staging: ' + insertResult.error, lg_severity: 'E' })
    return { inserted: 0 }
  }
  const result = insertResult.data as { re_reid: number }[]

  const inserted = result.length

  if (!skipLog) {
    await logPipelineStep({
      run_id, step, sub_step: 'c', step_name: 'Build Results',
      input_table: 'ts2_results', output_table: 'tre_results', output_recs: inserted,
      duration_ms: Date.now() - t0
    })
  }

  return { inserted }
}

//----------------------------------------------------------------------------------
//  dateRangeFilter — the ` AND <column> …` SQL fragment + positional params for an
//  optional from/to window. both → BETWEEN $1 AND $2; toDate only → <= $1; fromDate
//  only → >= $1; neither → '' with no params. `column` is a bare, already-unique
//  column name (s1_date / se_date), never user input.
//----------------------------------------------------------------------------------
function dateRangeFilter(column: string, fromDate?: string, toDate?: string): { dateFilter: string; dateParams: string[] } {
  if (fromDate && toDate) return { dateFilter: ` AND ${column} BETWEEN $1 AND $2`, dateParams: [fromDate, toDate] }
  if (toDate)             return { dateFilter: ` AND ${column} <= $1`,             dateParams: [toDate] }
  if (fromDate)           return { dateFilter: ` AND ${column} >= $1`,             dateParams: [fromDate] }
  return { dateFilter: '', dateParams: [] }
}
