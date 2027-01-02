'use server'

import { table_fetch } from 'rs7-shared/table_fetch'
import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'
import { playerNameSearch } from '@/src/lib/playerName'
import { PLAYER_SEARCH_ALL_LIMIT, STATS_PERIOD_ALL, RECENT_FORM_SESSIONS, COUNTED_SESSION_SQL, TOURNAMENT_GROUP_ALL } from '@/src/lib/constants'

const PLAYERS_TABLE = 'tpl_players'

//----------------------------------------------------------------------------------
//  getPlayerById — the tpl_players row for pl_plid plus its club name cl_club (1:1
//  join to tcl_clubs on pl_club_nzb), or null
//----------------------------------------------------------------------------------
export async function getPlayerById(plid: number) {
  const result = await table_query({
    caller: 'getPlayerById',
    table: 'tpl_players',
    query: `SELECT * FROM tpl_players
            LEFT JOIN tcl_clubs ON cl_club_nzb = pl_club_nzb
            WHERE pl_plid = $1`,
    params: [plid]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getPlayerById', lg_caller: 'getPlayerById', lg_msg: 'Failed to fetch player by plid: ' + result.error, lg_severity: 'E' })
    return null
  }
  return result.data[0] ?? null
}

//----------------------------------------------------------------------------------
//  searchAllPlayers — tpl_players rows whose pl_name contains the query (capitals and
//  apostrophes ignored),
//  including pl_player_nzb = 0 players, ordered by pl_name and capped at
//  PLAYER_SEARCH_ALL_LIMIT; each row also carries its club name cl_club
//  (1:1 join to tcl_clubs on pl_club_nzb)
//----------------------------------------------------------------------------------
export async function searchAllPlayers(query: string) {
  const search = playerNameSearch(query)
  const result = await table_query({
    caller: 'searchAllPlayers',
    table: 'tpl_players',
    query: `SELECT * FROM tpl_players
            LEFT JOIN tcl_clubs ON cl_club_nzb = pl_club_nzb
            WHERE pl_name ILIKE $1
            ORDER BY pl_name ASC
            LIMIT ${PLAYER_SEARCH_ALL_LIMIT}`,
    params: [`%${search}%`]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'searchAllPlayers', lg_caller: 'searchAllPlayers', lg_msg: 'Failed to search all players: ' + result.error, lg_severity: 'E' })
    return []
  }
  return result.data
}

//----------------------------------------------------------------------------------
//  getAllPlayers — every tpl_players row, ordered by pl_name
//----------------------------------------------------------------------------------
export async function getAllPlayers() {
  const result = await table_fetch({
    caller: 'getAllPlayers',
    table: PLAYERS_TABLE,
    orderBy: 'pl_name ASC'
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getAllPlayers', lg_caller: 'getAllPlayers', lg_msg: 'Failed to fetch all players: ' + result.error, lg_severity: 'E' })
    return []
  }
  return result.data
}

//----------------------------------------------------------------------------------
//  getPlayerAllGroupStats — every group/scoring stats row (A/B/C/all × MP/VP/XIMP)
//  for a player from ta1_player_stats (all-time period), ordered by group then scoring;
//  avg_rank/group_total/pct_rank are precomputed by statsCompute.ts during the
//  "Update Stats" pipeline step, not recalculated here
//----------------------------------------------------------------------------------
export async function getPlayerAllGroupStats(plid: number) {
  const result = await table_query({
    caller: 'getPlayerAllGroupStats',
    table: 'ta1_player_stats',
    query: `
      SELECT a1_group, a1_score_type, a1_sessions, a1_score_avg, a1_score_stddev,
             a1_pct_rank, a1_avg_rank, a1_group_total
      FROM ta1_player_stats
      WHERE a1_plid = $1 AND a1_period = $2
      ORDER BY a1_group, a1_score_type
    `,
    params: [plid, STATS_PERIOD_ALL]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getPlayerAllGroupStats', lg_caller: 'getPlayerAllGroupStats', lg_msg: 'Failed to fetch player group stats: ' + result.error, lg_severity: 'E' })
    return []
  }
  return result.data as {
    a1_group:       string
    a1_score_type:     string
    a1_sessions:    number
    a1_score_avg:         number
    a1_score_stddev:      number | null
    a1_pct_rank:    number | null
    a1_avg_rank:    number | null
    a1_group_total: number | null
  }[]
}

//----------------------------------------------------------------------------------
//  countPartners — status-only count of tpa_partners rows (no writes); the
//  Build Partners pipeline step's reported figure
//----------------------------------------------------------------------------------
export async function countPartners(): Promise<{ pairs: number }> {
  const result = await table_query({
    caller: 'countPartners/count',
    table: 'tpa_partners',
    query: `SELECT COUNT(*)::int AS n FROM tpa_partners`,
    params: []
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'countPartners', lg_caller: 'countPartners/count', lg_msg: 'Failed to count tpa_partners: ' + result.error, lg_severity: 'E' })
    return { pairs: 0 }
  }
  const rows = result.data as { n: number }[]
  return { pairs: rows[0]?.n ?? 0 }
}

//----------------------------------------------------------------------------------
//  getPartnerStats — partnership stats over every tournament type (the 'all' group,
//  one row per scoring type) for a pair from ta2_partner_stats; ID order does not
//  matter
//----------------------------------------------------------------------------------
export async function getPartnerStats(plid1: number, plid2: number) {
  const result = await table_query({
    caller: 'getPartnerStats',
    table: 'ta2_partner_stats',
    query: `SELECT a2_score_type, a2_sessions, a2_score_avg, a2_score_stddev FROM ta2_partner_stats
            WHERE a2_paid IN (
              SELECT pa_paid FROM tpa_partners
              WHERE (pa_plid1 = $1 AND pa_plid2 = $2)
                 OR (pa_plid1 = $2 AND pa_plid2 = $1)
            )
            AND a2_group = '${TOURNAMENT_GROUP_ALL}' AND a2_period = $3`,
    params: [plid1, plid2, STATS_PERIOD_ALL]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getPartnerStats', lg_caller: 'getPartnerStats', lg_msg: 'Failed to fetch partner stats: ' + result.error, lg_severity: 'E' })
    return []
  }
  return result.data as {
    a2_score_type:  string
    a2_sessions: number
    a2_score_avg:      number
    a2_score_stddev:   number | null
  }[]
}

export type RecentFormRow = {
  pl_plid:          number
  se_score_type:    string
  score_avg:        number
  recent_score_avg: number
}

//----------------------------------------------------------------------------------
//  getRecentForm — for each given player and scoring type: the all-time average and the
//  average of their latest RECENT_FORM_SESSIONS sessions (summaries and bad data left out, newest by
//  se_date then se_run_id). Worked out from tre_results, the same way the player page
//  works it out from the results it loads. Used by the home page's My players list
//  Params: plids — the players' pl_plid values
//  Returns: one RecentFormRow per player and scoring type played; [] on failure or no plids
//----------------------------------------------------------------------------------
export async function getRecentForm(plids: number[]): Promise<RecentFormRow[]> {
  if (plids.length === 0) return []
  //
  //  One placeholder per player ($2, $3, ...); $1 is RECENT_FORM_SESSIONS
  //
  const plidList = plids.map((_, i) => `$${i + 2}`).join(', ')
  const result = await table_query({
    caller: 'getRecentForm',
    table: 'tre_results',
    query: `
      WITH played AS (
        SELECT u.plid AS pl_plid, se_score_type, re_score_value,
               ROW_NUMBER() OVER (PARTITION BY u.plid, se_score_type ORDER BY se_date DESC, se_run_id DESC) AS recent_order
        FROM tre_results
        JOIN tse_sessions ON se_seid = re_seid
        JOIN tpa_partners ON pa_paid = re_paid
        CROSS JOIN LATERAL unnest(ARRAY[pa_plid1, pa_plid2]) AS u(plid)
        WHERE ${COUNTED_SESSION_SQL}
          AND (pa_plid1 IN (${plidList}) OR pa_plid2 IN (${plidList}))
          AND u.plid IN (${plidList})
      )
      SELECT pl_plid, se_score_type,
             ROUND(AVG(re_score_value)::numeric, 2) AS score_avg,
             ROUND((AVG(re_score_value) FILTER (WHERE recent_order <= $1))::numeric, 2) AS recent_score_avg
      FROM played
      GROUP BY pl_plid, se_score_type
    `,
    params: [RECENT_FORM_SESSIONS, ...plids]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getRecentForm', lg_caller: 'getRecentForm', lg_msg: 'Failed to fetch recent form for My players: ' + result.error, lg_severity: 'E' })
    return []
  }
  const rows = result.data as RecentFormRow[]
  return rows
}
