//==============================================================================================
//  1) DESCRIPTION
//    GET — /api/admin/players route handler. Returns one filtered, paginated page of
//    tpl_players rows, each joined 1:1 to aggregated ta1_player_stats ('all' group) session
//    totals and MP average, plus the page/row totals for the same filter set.
//
//    Parameters:
//      request — query string: page, itemsPerPage, name, player_nzb, ranks, grades, club_nzb
//                (comma-separated club numbers), rating_min, a_points_min, sessions_min,
//                tracked, excludeNzb0, plids (comma-separated pl_plids, only those players)
//
//    Returns:
//      JSON { rows, totalPages, totalCount } — each row carries pl_club_nzb and the club
//      name cl_club (1:1 join to tcl_clubs); 500 { error } on failure
//
//  3) CHANGE HISTORY
//    2026-12-12 — club by number: pl_club_nzb + cl_club (joined), ?club_nzb= filter (was
//                 ?clubs= names); ?nzb= renamed ?player_nzb=
//    2026-12-13 — ?plids= filter added, for the home page's My players
//    2026-12-14 — reads only the all-time stats period (a1_period = 'all')
//    2027-01-01 — ?name= ignores apostrophes, as names are stored without them
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { table_query } from 'rs7-shared/table_query'
import { ROWS_PER_PAGE, STATS_PERIOD_ALL, TOURNAMENT_GROUP_ALL } from '@/src/lib/constants'
import { playerNameSearch } from '@/src/lib/playerName'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const pageParsed         = parseInt(searchParams.get('page') ?? '1', 10)
  const itemsPerPageParsed = parseInt(searchParams.get('itemsPerPage') ?? String(ROWS_PER_PAGE), 10)
  const page         = Number.isFinite(pageParsed) && pageParsed > 0 ? pageParsed : 1
  const itemsPerPage = Number.isFinite(itemsPerPageParsed) && itemsPerPageParsed > 0 ? itemsPerPageParsed : ROWS_PER_PAGE
  const offset       = (page - 1) * itemsPerPage

  const { where, params } = buildWhere(searchParams)

  const fromJoin = `
    FROM tpl_players
    LEFT JOIN tcl_clubs ON cl_club_nzb = pl_club_nzb
    LEFT JOIN (
      SELECT a1_plid,
             SUM(a1_sessions) AS a1_sessions,
             MAX(a1_score_avg) FILTER (WHERE a1_score_type = 'MP') AS a1_score_avg
      FROM ta1_player_stats
      WHERE a1_group = '${TOURNAMENT_GROUP_ALL}' AND a1_period = '${STATS_PERIOD_ALL}'
      GROUP BY a1_plid
    ) s ON s.a1_plid = pl_plid
    ${where}
  `

  try {
    const [rowsResult, countResult] = await Promise.all([
      table_query({
        caller: 'admin/players',
        table: 'tpl_players',
        query: `
          SELECT pl_plid, pl_name, pl_club_nzb, cl_club, pl_grade, pl_rank,
                 pl_a_points, pl_rating,
                 COALESCE(s.a1_sessions, 0) AS a1_sessions,
                 COALESCE(s.a1_score_avg, 0)  AS a1_score_avg,
                 pl_tracked, pl_player_nzb
          ${fromJoin}
          ORDER BY pl_name ASC
          LIMIT ${itemsPerPage} OFFSET ${offset}
        `,
        params,
        skipCache: true
      }),
      table_query({
        caller: 'admin/players/count',
        table: 'tpl_players',
        query: `SELECT COUNT(*)::int AS n ${fromJoin}`,
        params,
        skipCache: true
      })
    ])

    if (!rowsResult.ok || !countResult.ok) throw new Error('admin/players: ' + (rowsResult.error ?? countResult.error))
    const rows = rowsResult.data
    const totalCount = countResult.data[0]?.n ?? 0
    const totalPages = Math.max(1, Math.ceil(totalCount / itemsPerPage))
    return NextResponse.json({ rows, totalPages, totalCount })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

//----------------------------------------------------------------------------------
//  buildWhere — builds the shared WHERE clause (and its bound params) for both the
//  page-of-rows query and the companion COUNT(*) query, so the two always agree on
//  which rows are being counted/fetched
//----------------------------------------------------------------------------------
function buildWhere(searchParams: URLSearchParams): { where: string; params: (string | number | boolean)[] } {
  const name       = playerNameSearch(searchParams.get('name') ?? '')
  const player_nzb = searchParams.get('player_nzb')?.trim() ?? ''
  const ranks      = searchParams.get('ranks')?.split(',').filter(Boolean)  ?? []
  const grades     = searchParams.get('grades')?.split(',').filter(Boolean) ?? []
  const club_nzb   = (searchParams.get('club_nzb')?.split(',') ?? []).map(Number).filter(Number.isInteger)
  const ratingMin  = searchParams.get('rating_min')
  const aMin       = searchParams.get('a_points_min')
  const sessMin    = searchParams.get('sessions_min')
  const tracked    = searchParams.get('tracked') === 'true'
  const excludeNzb0 = searchParams.get('excludeNzb0') !== 'false'
  const plids      = (searchParams.get('plids')?.split(',') ?? []).filter(Boolean).map(Number).filter(Number.isInteger)

  const conditions: string[] = []
  const params: (string | number | boolean)[] = []

  if (name) { params.push(`%${name}%`); conditions.push(`pl_name ILIKE $${params.length}`) }
  if (player_nzb) { params.push(`%${player_nzb}%`); conditions.push(`pl_player_nzb::text ILIKE $${params.length}`) }
  if (ranks.length > 0) {
    // Blank / 'n/a' / 'unknown' ranks are matched as 'No Rank' — pl_rank itself may still
    // hold raw 'n/a'/'unknown'/'' values that the "No Rank" lookup option represents
    const placeholders = ranks.map(r => { params.push(r); return `$${params.length}` }).join(', ')
    conditions.push(`
      CASE WHEN LOWER(pl_rank) IN ('n/a', 'no rank', 'unknown') OR pl_rank = ''
           THEN 'No Rank' ELSE pl_rank END IN (${placeholders})
    `)
  }
  if (grades.length > 0) {
    const placeholders = grades.map(g => { params.push(g); return `$${params.length}` }).join(', ')
    conditions.push(`pl_grade IN (${placeholders})`)
  }
  if (club_nzb.length > 0) {
    const placeholders = club_nzb.map(c => { params.push(c); return `$${params.length}` }).join(', ')
    conditions.push(`pl_club_nzb IN (${placeholders})`)
  }
  if (plids.length > 0) {
    const placeholders = plids.map(p => { params.push(p); return `$${params.length}` }).join(', ')
    conditions.push(`pl_plid IN (${placeholders})`)
  }
  if (ratingMin) { params.push(parseFloat(ratingMin)); conditions.push(`pl_rating >= $${params.length}`) }
  if (aMin)      { params.push(parseFloat(aMin));      conditions.push(`pl_a_points >= $${params.length}`) }
  if (sessMin)   { params.push(parseFloat(sessMin));   conditions.push(`COALESCE(s.a1_sessions, 0) >= $${params.length}`) }
  if (tracked)   conditions.push(`pl_tracked = true`)
  if (excludeNzb0) conditions.push(`pl_player_nzb > 0`)

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
  return { where, params }
}
