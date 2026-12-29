'use server'

import { table_fetch } from 'rs7-shared/table_fetch'
import { table_write } from 'rs7-shared/table_write'
import { table_update } from 'rs7-shared/table_update'
import { table_count } from 'rs7-shared/table_count'
import { table_upsert } from 'rs7-shared/table_upsert'
import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'
import { PLAYER_SEARCH_LIMIT, PLAYER_SEARCH_ALL_LIMIT, ARCHIVE_CLUB_NZB, STATS_PERIOD_ALL, RECENT_FORM_SESSIONS, COUNTED_SESSION_SQL } from '@/src/lib/constants'
import { getClubNzbByLabel, matchClubNzb } from '@/src/lib/clubs'

const PLAYERS_TABLE = 'tpl_players'

//----------------------------------------------------------------------------------
//  getPlayerById — the tpl_players row for pl_plid plus its club name cl_club (1:1
//  join to tcl_clubs on pl_club_nzb), or null
//----------------------------------------------------------------------------------
export async function getPlayerById(plPlid: number) {
  const result = await table_query({
    caller: 'getPlayerById',
    table: 'tpl_players',
    query: `SELECT * FROM tpl_players
            LEFT JOIN tcl_clubs ON cl_club_nzb = pl_club_nzb
            WHERE pl_plid = $1`,
    params: [plPlid]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getPlayerById', lg_caller: 'getPlayerById', lg_msg: 'Failed to fetch player by plid: ' + result.error, lg_severity: 'E' })
    return null
  }
  return result.data[0] ?? null
}

//----------------------------------------------------------------------------------
//  getPlayerByPlayerNzb — the tpl_players row for pl_player_nzb, or null
//----------------------------------------------------------------------------------
export async function getPlayerByPlayerNzb(player_nzb: number) {
  const result = await table_fetch({
    caller: 'getPlayerByPlayerNzb',
    table: PLAYERS_TABLE,
    whereColumnValuePairs: [{ column: 'pl_player_nzb', value: player_nzb }]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getPlayerByPlayerNzb', lg_caller: 'getPlayerByPlayerNzb', lg_msg: 'Failed to fetch player by player_nzb: ' + result.error, lg_severity: 'E' })
    return null
  }
  return result.data[0] ?? null
}

//----------------------------------------------------------------------------------
//  getPlayerByName — the best tpl_players row for a name, matched
//  whitespace-/case-insensitively, preferring non-Archive rows then highest
//  pl_rating; null when none match
//----------------------------------------------------------------------------------
export async function getPlayerByName(name: string) {
  const result = await table_query({
    caller: 'getPlayerByName',
    table: 'tpl_players',
    query: `SELECT * FROM ${PLAYERS_TABLE}
            WHERE LOWER(TRIM(REGEXP_REPLACE(pl_name, '\\s+', ' ', 'g'))) = LOWER(TRIM(REGEXP_REPLACE($1, '\\s+', ' ', 'g')))
            ORDER BY
              CASE WHEN pl_club_nzb = ${ARCHIVE_CLUB_NZB} THEN 1 ELSE 0 END ASC,
              pl_rating DESC`,
    params: [name]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getPlayerByName', lg_caller: 'getPlayerByName', lg_msg: 'Failed to fetch player by name: ' + result.error, lg_severity: 'E' })
    return null
  }
  return result.data[0] ?? null
}

//----------------------------------------------------------------------------------
//  searchPlayers — up to PLAYER_SEARCH_LIMIT tpl_players rows whose pl_name
//  contains the (title-cased) query and whose pl_player_nzb > 0, ordered by pl_name
//----------------------------------------------------------------------------------
export async function searchPlayers(query: string) {
  // Names are stored in Title Case. table_fetch LIKE is case-sensitive, so
  // title-case each word of the search term to match correctly.
  const titleCased = query.trim().split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
  const result = await table_fetch({
    caller: 'searchPlayers',
    table: PLAYERS_TABLE,
    whereColumnValuePairs: [
      { column: 'pl_name', value: `%${titleCased}%`, operator: 'LIKE' },
      { column: 'pl_player_nzb', value: 0, operator: '>' }
    ],
    orderBy: 'pl_name ASC',
    limit: PLAYER_SEARCH_LIMIT
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'searchPlayers', lg_caller: 'searchPlayers', lg_msg: 'Failed to search players: ' + result.error, lg_severity: 'E' })
    return []
  }
  return result.data
}

//----------------------------------------------------------------------------------
//  searchAllPlayers — like searchPlayers but includes pl_player_nzb = 0 players and is
//  capped at PLAYER_SEARCH_ALL_LIMIT; each row also carries its club name cl_club
//  (1:1 join to tcl_clubs on pl_club_nzb)
//----------------------------------------------------------------------------------
export async function searchAllPlayers(query: string) {
  const titleCased = query.trim().split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
  const result = await table_query({
    caller: 'searchAllPlayers',
    table: 'tpl_players',
    query: `SELECT * FROM tpl_players
            LEFT JOIN tcl_clubs ON cl_club_nzb = pl_club_nzb
            WHERE pl_name LIKE $1
            ORDER BY pl_name ASC
            LIMIT ${PLAYER_SEARCH_ALL_LIMIT}`,
    params: [`%${titleCased}%`]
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
//  getPlayersWithoutPlayerNzb — every tpl_players row with pl_player_nzb = 0, ordered by pl_name
//----------------------------------------------------------------------------------
export async function getPlayersWithoutPlayerNzb() {
  const result = await table_fetch({
    caller: 'getPlayersWithoutPlayerNzb',
    table: PLAYERS_TABLE,
    whereColumnValuePairs: [{ column: 'pl_player_nzb', value: 0 }],
    orderBy: 'pl_name ASC'
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getPlayersWithoutPlayerNzb', lg_caller: 'getPlayersWithoutPlayerNzb', lg_msg: 'Failed to fetch players without player_nzb: ' + result.error, lg_severity: 'E' })
    return []
  }
  return result.data
}

//----------------------------------------------------------------------------------
//  playerCount — total row count of tpl_players
//----------------------------------------------------------------------------------
export async function playerCount(): Promise<number> {
  const result = await table_count({
    table: PLAYERS_TABLE,
    caller: 'playerCount'
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'playerCount', lg_caller: 'playerCount', lg_msg: 'Failed to count tpl_players: ' + result.error, lg_severity: 'E' })
    return 0
  }
  return result.data
}

//----------------------------------------------------------------------------------
//  getPlayerCounts — { withNumber, withoutNumber } split of tpl_players by whether
//  pl_player_nzb > 0
//----------------------------------------------------------------------------------
export async function getPlayerCounts(): Promise<{ withNumber: number; withoutNumber: number }> {
  const totalResult = await table_count({
    table: PLAYERS_TABLE,
    caller: 'getPlayerCounts'
  })
  const withNumberResult = await table_count({
    table: PLAYERS_TABLE,
    whereColumnValuePairs: [{ column: 'pl_player_nzb', value: 0, operator: '>' }],
    caller: 'getPlayerCounts'
  })
  if (!totalResult.ok || !withNumberResult.ok) {
    write_logging({ lg_functionname: 'getPlayerCounts', lg_caller: 'getPlayerCounts', lg_msg: 'Failed to count tpl_players split: ' + (totalResult.error ?? withNumberResult.error), lg_severity: 'E' })
    return { withNumber: 0, withoutNumber: 0 }
  }
  return { withNumber: withNumberResult.data, withoutNumber: totalResult.data - withNumberResult.data }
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
//  upsertPlayer — upserts full player data (incl. NZ bridge number): updates the
//  row matched by name if one exists, else the row holding this player_nzb, else inserts
//  a new tpl_players row. club is the club label from the online-points page —
//  stored as pl_club_nzb by matching it against tcl_clubs names (NO_CLUB_NZB when none).
//----------------------------------------------------------------------------------
export async function upsertPlayer(data: {
  player_nzb: number
  name: string
  club?: string
  rank?: string
  grade?: string
  rating?: number
  a_points?: number
  b_points?: number
  c_points?: number
}) {
  const clubNzbByLabel = await getClubNzbByLabel('upsertPlayer')
  const pl_club_nzb = matchClubNzb(data.club ?? '', clubNzbByLabel)
  const statsCols = [
    { column: 'pl_player_nzb', value: data.player_nzb },
    { column: 'pl_name',             value: data.name },
    { column: 'pl_club_nzb',         value: pl_club_nzb },
    { column: 'pl_rank',             value: data.rank      ?? '' },
    { column: 'pl_grade',            value: data.grade     ?? '' },
    { column: 'pl_rating',           value: data.rating    ?? 0 },
    { column: 'pl_a_points',         value: data.a_points  ?? 0 },
    { column: 'pl_b_points',         value: data.b_points  ?? 0 },
    { column: 'pl_c_points',         value: data.c_points  ?? 0 }
  ]

  // If a player with this name already exists, update them (covers both 0 and real NZ number)
  const byName = await getPlayerByName(data.name)
  if (byName) {
    const updateResult = await table_update({
      caller: 'upsertPlayer',
      table: PLAYERS_TABLE,
      columnValuePairs: statsCols,
      whereColumnValuePairs: [{ column: 'pl_plid', value: byName.pl_plid }]
    })
    if (!updateResult.ok) {
      write_logging({ lg_functionname: 'upsertPlayer', lg_caller: 'upsertPlayer/byName', lg_msg: `Failed to update player ${data.name}: ` + updateResult.error, lg_severity: 'E' })
    }
    return updateResult
  }

  // If a different player already holds this NZ number, update them
  const byPlayerNzb = data.player_nzb > 0 ? await getPlayerByPlayerNzb(data.player_nzb) : null
  if (byPlayerNzb) {
    const updateResult = await table_update({
      caller: 'upsertPlayer',
      table: PLAYERS_TABLE,
      columnValuePairs: statsCols,
      whereColumnValuePairs: [{ column: 'pl_plid', value: byPlayerNzb.pl_plid }]
    })
    if (!updateResult.ok) {
      write_logging({ lg_functionname: 'upsertPlayer', lg_caller: 'upsertPlayer/byPlayerNzb', lg_msg: `Failed to update player player_nzb ${data.player_nzb}: ` + updateResult.error, lg_severity: 'E' })
    }
    return updateResult
  }

  // New player — insert
  const writeResult = await table_write({
    caller: 'upsertPlayer',
    table: PLAYERS_TABLE,
    columnValuePairs: statsCols
  })
  if (!writeResult.ok) {
    write_logging({ lg_functionname: 'upsertPlayer', lg_caller: 'upsertPlayer/insert', lg_msg: `Failed to insert player ${data.name}: ` + writeResult.error, lg_severity: 'E' })
  }
  return writeResult
}

const PARTNERS_TABLE = 'tpa_partners'

//----------------------------------------------------------------------------------
//  buildAllPartnerStats — status-only count of tpa_partners rows (no writes); the
//  Build Partners pipeline step's reported figure
//----------------------------------------------------------------------------------
export async function buildAllPartnerStats(): Promise<{ pairs: number }> {
  const result = await table_query({
    caller: 'buildAllPartnerStats/count',
    table: 'tpa_partners',
    query: `SELECT COUNT(*)::int AS n FROM tpa_partners`,
    params: []
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'buildAllPartnerStats', lg_caller: 'buildAllPartnerStats/count', lg_msg: 'Failed to count tpa_partners: ' + result.error, lg_severity: 'E' })
    return { pairs: 0 }
  }
  const rows = result.data as { n: number }[]
  return { pairs: rows[0]?.n ?? 0 }
}

//----------------------------------------------------------------------------------
//  getOrCreatePartnerRow — upserts the tpa_partners row for a pair and returns its
//  pa_paid; plid1/plid2 are stored in alphabetical name order (earlier name →
//  pa_plid1). Used during session import so re_paid can be set immediately
//----------------------------------------------------------------------------------
export async function getOrCreatePartnerRow(
  plid1: number, plid2: number,
  name1: string, name2: string
): Promise<number | null> {
  const firstIsAlpha = name1 <= name2
  const lo = firstIsAlpha ? plid1 : plid2
  const hi = firstIsAlpha ? plid2 : plid1

  const result = await table_upsert({
    caller: 'getOrCreatePartnerRow',
    table: PARTNERS_TABLE,
    columnValuePairs: [
      { column: 'pa_plid1', value: lo },
      { column: 'pa_plid2', value: hi }
    ],
    conflictColumns: ['pa_plid1', 'pa_plid2']
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getOrCreatePartnerRow', lg_caller: 'getOrCreatePartnerRow', lg_msg: 'Failed to upsert tpa_partners row: ' + result.error, lg_severity: 'E' })
    return null
  }
  return result.data[0]?.pa_paid ?? null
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
            AND a2_group = 'all' AND a2_period = $3`,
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
