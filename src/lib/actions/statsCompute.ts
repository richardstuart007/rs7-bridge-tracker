'use server'

import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'
import {
  TOURNAMENT_GROUP_SQL_EXPR, TOURNAMENT_GROUP_ALL, COUNTED_SESSION_SQL,
  MIN_RANKING_SESSIONS_MP, MIN_RANKING_SESSIONS_VP, MIN_RANKING_SESSIONS_XIMP,
  MIN_RANKING_SESSIONS_PARTNER_MP, MIN_RANKING_SESSIONS_PARTNER_VP, MIN_RANKING_SESSIONS_PARTNER_XIMP,
  STATS_PERIOD_ALL, STATS_PERIOD_RECENT, RANKING_RECENT_MONTHS
} from '@/src/lib/constants'

const GRP_EXPR = TOURNAMENT_GROUP_SQL_EXPR

//
//  Both stats periods are computed on every group run: 'all' (every result) and the recent
//  period (the RANKING_RECENT_MONTHS months up to the newest session date)
//
const STATS_PERIODS = [STATS_PERIOD_ALL, STATS_PERIOD_RECENT]

//
//  Per-scoring-type minimum-sessions floor for a real precomputed rank — see the matching
//  comment on the constants themselves. Expressed as a SQL CASE so it can be dropped straight
//  into a WHERE clause against a1_sessions/a2_sessions. Players and partnerships use separate
//  constants (partnerships accumulate shared sessions far slower), so each gets its own CASE.
//
const MIN_RANKING_SESSIONS_CASE_SQL = `
  CASE a1_score_type
    WHEN 'MP' THEN ${MIN_RANKING_SESSIONS_MP}
    WHEN 'VP' THEN ${MIN_RANKING_SESSIONS_VP}
    WHEN 'XIMP' THEN ${MIN_RANKING_SESSIONS_XIMP}
  END`
const MIN_RANKING_SESSIONS_CASE_SQL_A2 = `
  CASE a2_score_type
    WHEN 'MP' THEN ${MIN_RANKING_SESSIONS_PARTNER_MP}
    WHEN 'VP' THEN ${MIN_RANKING_SESSIONS_PARTNER_VP}
    WHEN 'XIMP' THEN ${MIN_RANKING_SESSIONS_PARTNER_XIMP}
  END`

//----------------------------------------------------------------------------------
//  periodDateSql — the extra WHERE condition limiting results to one stats period: none
//  for 'all'; for the recent period, sessions after MAX(se_date) minus
//  RANKING_RECENT_MONTHS months
//  Params: period — STATS_PERIOD_ALL or STATS_PERIOD_RECENT
//  Returns: an SQL fragment starting with AND, or ''
//----------------------------------------------------------------------------------
function periodDateSql(period: string): string {
  const sqlText = period === STATS_PERIOD_RECENT
    ? `AND se_date > (SELECT MAX(se_date) FROM tse_sessions) - INTERVAL '${RANKING_RECENT_MONTHS} months'`
    : ''
  return sqlText
}

//----------------------------------------------------------------------------------
//  computePlayerGroupStats — (re)computes ta1_player_stats for one tournament group
//  ('A'/'B'/'C') or 'all', for both stats periods. Upsert on (a1_plid, a1_group,
//  a1_period, a1_score_type) so each group can be re-run independently with no truncate
//  needed first. Called by rebuildPlayerStats() for each group.
//  Params: grp — 'A' / 'B' / 'C' / 'all'
//  Returns: inserted — rows upserted over both periods; inputRecs — results counted for
//           the group (all period)
//----------------------------------------------------------------------------------
export async function computePlayerGroupStats(grp: string): Promise<{ inserted: number; inputRecs: number }> {
  const isAll = grp === TOURNAMENT_GROUP_ALL
  const inputResult = await table_query({
    caller: `statsCompute/player-${grp}-input`,
    table: 'tre_results',
    query: `SELECT COUNT(*)::int AS n
            FROM tre_results
            JOIN tse_sessions ON se_seid = re_seid
            JOIN tpa_partners ON pa_paid = re_paid
            WHERE ${COUNTED_SESSION_SQL}
            ${isAll ? '' : `AND ${GRP_EXPR} = $1`}`,
    params: isAll ? [] : [grp]
  })
  if (!inputResult.ok) {
    write_logging({ lg_functionname: 'computePlayerGroupStats', lg_caller: `statsCompute/player-${grp}-input`, lg_msg: `Failed to count player-stats input for group ${grp}: ` + inputResult.error, lg_severity: 'E' })
    return { inserted: 0, inputRecs: 0 }
  }
  const inputRows = inputResult.data as { n: number }[]
  const inputRecs = inputRows[0]?.n ?? 0

  let inserted = 0
  for (const period of STATS_PERIODS) {
    inserted += await computePlayerGroupPeriodStats(grp, period)
  }
  return { inserted, inputRecs }
}

//----------------------------------------------------------------------------------
//  computePlayerGroupPeriodStats — one group and one period of computePlayerGroupStats:
//  zeroes the old figures, upserts the averages, then precomputes the ranks
//  Params: grp — 'A' / 'B' / 'C' / 'all'; period — STATS_PERIOD_ALL / STATS_PERIOD_RECENT
//  Returns: the number of rows upserted
//----------------------------------------------------------------------------------
async function computePlayerGroupPeriodStats(grp: string, period: string): Promise<number> {
  const isAll = grp === TOURNAMENT_GROUP_ALL
  const caller = `statsCompute/player-${grp}-${period}`

  //
  //  A player can drop out of a period: the recent one moves forward, and in either one their
  //  sessions can be marked as summaries or bad data. The old figures are zeroed first; the upsert below
  //  then refreshes everyone still in the period, and the rank reset clears the ranks of the
  //  zeroed rows
  //
  const zeroResult = await table_query({
    caller: `${caller}-zero`,
    table: 'ta1_player_stats',
    query: `UPDATE ta1_player_stats
            SET a1_sessions = 0, a1_score_avg = 0, a1_score_stddev = NULL
            WHERE a1_group = $1 AND a1_period = $2`,
    params: [grp, period],
    isupdate: true
  })
  if (!zeroResult.ok) {
    write_logging({ lg_functionname: 'computePlayerGroupStats', lg_caller: `${caller}-zero`, lg_msg: `Failed to zero ta1_player_stats for group ${grp} period ${period}: ` + zeroResult.error, lg_severity: 'E' })
    return 0
  }

  const insertResult = await table_query({
    caller,
    table: 'ta1_player_stats',
    query: `INSERT INTO ta1_player_stats
              (a1_plid, a1_group, a1_period, a1_score_type, a1_sessions, a1_score_avg, a1_score_stddev)
            SELECT u.plid,
                   ${isAll ? `'${TOURNAMENT_GROUP_ALL}'` : '$2::varchar'},
                   $1::varchar,
                   se_score_type,
                   COUNT(*)::integer,
                   COALESCE(ROUND(AVG(re_score_value)::numeric, 2), 0),
                   ROUND(STDDEV_SAMP(re_score_value)::numeric, 2)
            FROM tre_results
            JOIN tse_sessions ON se_seid = re_seid
            JOIN tpa_partners ON pa_paid = re_paid
            CROSS JOIN LATERAL unnest(ARRAY[pa_plid1, pa_plid2]) AS u(plid)
            WHERE ${COUNTED_SESSION_SQL}
            ${isAll ? '' : `AND ${GRP_EXPR} = $2`}
            ${periodDateSql(period)}
            GROUP BY u.plid, se_score_type
            ON CONFLICT (a1_plid, a1_group, a1_period, a1_score_type) DO UPDATE SET
              a1_sessions = EXCLUDED.a1_sessions,
              a1_score_avg      = EXCLUDED.a1_score_avg,
              a1_score_stddev   = EXCLUDED.a1_score_stddev
            RETURNING 1`,
    params: isAll ? [period] : [period, grp],
    isupdate: true
  })
  if (!insertResult.ok) {
    write_logging({ lg_functionname: 'computePlayerGroupStats', lg_caller: caller, lg_msg: `Failed to upsert ta1_player_stats for group ${grp} period ${period}: ` + insertResult.error, lg_severity: 'E' })
    return 0
  }

  //
  //  Precompute rank/group_total/pct_rank for this group and period now that its averages are
  //  current — read on every Rankings/Player Stats page view otherwise, even though this data
  //  is static until the next "Update Stats" run. Only rows meeting their scoring type's
  //  MIN_RANKING_SESSIONS_* floor are ranked; below it, rank is reset to NULL (a player who
  //  drops back below threshold on a recompute must not keep a stale rank).
  //
  const rankResult = await table_query({
    caller: `${caller}-rank`,
    table: 'ta1_player_stats',
    query: `UPDATE ta1_player_stats t
            SET a1_avg_rank    = sub.avg_rank,
                a1_group_total = sub.group_total,
                a1_pct_rank    = sub.pct_rank
            FROM (
              SELECT a1_plid, a1_score_type,
                     RANK() OVER (PARTITION BY a1_score_type ORDER BY a1_score_avg DESC) AS avg_rank,
                     COUNT(*) OVER (PARTITION BY a1_score_type) AS group_total,
                     PERCENT_RANK() OVER (PARTITION BY a1_score_type ORDER BY a1_score_stddev NULLS LAST) AS pct_rank
              FROM ta1_player_stats
              WHERE a1_group = $1 AND a1_period = $2 AND a1_sessions >= ${MIN_RANKING_SESSIONS_CASE_SQL}
            ) sub
            WHERE t.a1_group = $1 AND t.a1_period = $2 AND t.a1_plid = sub.a1_plid AND t.a1_score_type = sub.a1_score_type`,
    params: [grp, period],
    isupdate: true
  })
  const rankResetResult = await table_query({
    caller: `${caller}-rank-reset`,
    table: 'ta1_player_stats',
    query: `UPDATE ta1_player_stats
            SET a1_avg_rank = NULL, a1_group_total = NULL, a1_pct_rank = NULL
            WHERE a1_group = $1 AND a1_period = $2 AND a1_sessions < ${MIN_RANKING_SESSIONS_CASE_SQL}`,
    params: [grp, period],
    isupdate: true
  })
  if (!rankResult.ok || !rankResetResult.ok) {
    write_logging({ lg_functionname: 'computePlayerGroupStats', lg_caller: `${caller}-rank`, lg_msg: `Failed to precompute player ranks for group ${grp} period ${period}: ` + (rankResult.error ?? rankResetResult.error), lg_severity: 'E' })
  }

  return insertResult.data.length
}

//----------------------------------------------------------------------------------
//  computePartnerGroupStats — (re)computes ta2_partner_stats for one tournament group
//  ('A'/'B'/'C') or 'all', for both stats periods. Upsert on (a2_paid, a2_group,
//  a2_period, a2_score_type), same reasoning as above.
//  Params: grp — 'A' / 'B' / 'C' / 'all'
//  Returns: inserted — rows upserted over both periods; inputRecs — results counted for
//           the group (all period)
//----------------------------------------------------------------------------------
export async function computePartnerGroupStats(grp: string): Promise<{ inserted: number; inputRecs: number }> {
  const isAll = grp === TOURNAMENT_GROUP_ALL
  const inputResult = await table_query({
    caller: `statsCompute/partner-${grp}-input`,
    table: 'tre_results',
    query: `SELECT COUNT(*)::int AS n
            FROM tre_results
            JOIN tse_sessions ON se_seid = re_seid
            WHERE ${COUNTED_SESSION_SQL}
            ${isAll ? '' : `AND ${GRP_EXPR} = $1`}`,
    params: isAll ? [] : [grp]
  })
  if (!inputResult.ok) {
    write_logging({ lg_functionname: 'computePartnerGroupStats', lg_caller: `statsCompute/partner-${grp}-input`, lg_msg: `Failed to count partner-stats input for group ${grp}: ` + inputResult.error, lg_severity: 'E' })
    return { inserted: 0, inputRecs: 0 }
  }
  const inputRows = inputResult.data as { n: number }[]
  const inputRecs = inputRows[0]?.n ?? 0

  let inserted = 0
  for (const period of STATS_PERIODS) {
    inserted += await computePartnerGroupPeriodStats(grp, period)
  }
  return { inserted, inputRecs }
}

//----------------------------------------------------------------------------------
//  computePartnerGroupPeriodStats — one group and one period of computePartnerGroupStats:
//  zeroes the old figures, upserts the averages, then precomputes the ranks
//  Params: grp — 'A' / 'B' / 'C' / 'all'; period — STATS_PERIOD_ALL / STATS_PERIOD_RECENT
//  Returns: the number of rows upserted
//----------------------------------------------------------------------------------
async function computePartnerGroupPeriodStats(grp: string, period: string): Promise<number> {
  const isAll = grp === TOURNAMENT_GROUP_ALL
  const caller = `statsCompute/partner-${grp}-${period}`

  //
  //  As for players: a partnership can drop out of either period, so its old figures are
  //  zeroed before the upsert
  //
  const zeroResult = await table_query({
    caller: `${caller}-zero`,
    table: 'ta2_partner_stats',
    query: `UPDATE ta2_partner_stats
            SET a2_sessions = 0, a2_score_avg = 0, a2_score_stddev = NULL
            WHERE a2_group = $1 AND a2_period = $2`,
    params: [grp, period],
    isupdate: true
  })
  if (!zeroResult.ok) {
    write_logging({ lg_functionname: 'computePartnerGroupStats', lg_caller: `${caller}-zero`, lg_msg: `Failed to zero ta2_partner_stats for group ${grp} period ${period}: ` + zeroResult.error, lg_severity: 'E' })
    return 0
  }

  const insertResult = await table_query({
    caller,
    table: 'ta2_partner_stats',
    query: `INSERT INTO ta2_partner_stats
              (a2_paid, a2_group, a2_period, a2_score_type, a2_sessions, a2_score_avg, a2_score_stddev)
            SELECT re_paid,
                   ${isAll ? `'${TOURNAMENT_GROUP_ALL}'` : '$2::varchar'},
                   $1::varchar,
                   se_score_type,
                   COUNT(*)::integer,
                   COALESCE(ROUND(AVG(re_score_value)::numeric, 2), 0),
                   ROUND(STDDEV_SAMP(re_score_value)::numeric, 2)
            FROM tre_results
            JOIN tse_sessions ON se_seid = re_seid
            WHERE ${COUNTED_SESSION_SQL}
            ${isAll ? '' : `AND ${GRP_EXPR} = $2`}
            ${periodDateSql(period)}
            GROUP BY re_paid, se_score_type
            ON CONFLICT (a2_paid, a2_group, a2_period, a2_score_type) DO UPDATE SET
              a2_sessions = EXCLUDED.a2_sessions,
              a2_score_avg      = EXCLUDED.a2_score_avg,
              a2_score_stddev   = EXCLUDED.a2_score_stddev
            RETURNING 1`,
    params: isAll ? [period] : [period, grp],
    isupdate: true
  })
  if (!insertResult.ok) {
    write_logging({ lg_functionname: 'computePartnerGroupStats', lg_caller: caller, lg_msg: `Failed to upsert ta2_partner_stats for group ${grp} period ${period}: ` + insertResult.error, lg_severity: 'E' })
    return 0
  }

  //
  //  Precompute rank/group_total for this group and period now that its averages are current
  //  — see the matching comment in computePlayerGroupPeriodStats for the full reasoning,
  //  including the per-scoring-type MIN_RANKING_SESSIONS_* floor and NULL-reset for rows
  //  below it
  //
  const rankResult = await table_query({
    caller: `${caller}-rank`,
    table: 'ta2_partner_stats',
    query: `UPDATE ta2_partner_stats t
            SET a2_avg_rank    = sub.avg_rank,
                a2_group_total = sub.group_total
            FROM (
              SELECT a2_paid, a2_score_type,
                     RANK() OVER (PARTITION BY a2_score_type ORDER BY a2_score_avg DESC) AS avg_rank,
                     COUNT(*) OVER (PARTITION BY a2_score_type) AS group_total
              FROM ta2_partner_stats
              WHERE a2_group = $1 AND a2_period = $2 AND a2_sessions >= ${MIN_RANKING_SESSIONS_CASE_SQL_A2}
            ) sub
            WHERE t.a2_group = $1 AND t.a2_period = $2 AND t.a2_paid = sub.a2_paid AND t.a2_score_type = sub.a2_score_type`,
    params: [grp, period],
    isupdate: true
  })
  const rankResetResult = await table_query({
    caller: `${caller}-rank-reset`,
    table: 'ta2_partner_stats',
    query: `UPDATE ta2_partner_stats
            SET a2_avg_rank = NULL, a2_group_total = NULL
            WHERE a2_group = $1 AND a2_period = $2 AND a2_sessions < ${MIN_RANKING_SESSIONS_CASE_SQL_A2}`,
    params: [grp, period],
    isupdate: true
  })
  if (!rankResult.ok || !rankResetResult.ok) {
    write_logging({ lg_functionname: 'computePartnerGroupStats', lg_caller: `${caller}-rank`, lg_msg: `Failed to precompute partner ranks for group ${grp} period ${period}: ` + (rankResult.error ?? rankResetResult.error), lg_severity: 'E' })
  }

  return insertResult.data.length
}
