//==============================================================================================
//  1) DESCRIPTION
//    GET — /api/rankings route handler. Returns one page each of the player-rankings and
//    partnership-rankings tabs for a given group + scoring type, applying the tab's own
//    filters and pagination, plus per-tab total counts and the group's precomputed
//    a1/a2_group_total.
//
//    Parameters:
//      request — query string: playersMin, partnersMin, score_type, group, period ('all' |
//                '12m', default 'all'); player filters
//                name/player_nzb/grades/club_nzb (comma-separated club numbers)/tracked;
//                partnership filters name1/name2/player_nzb1/player_nzb2/paid/partnerTracked;
//                and per-tab pagination
//                players*/partners* (Page / ItemsPerPage)
//
//    Returns:
//      JSON { players, playersTotalPages, playersTotalCount, playersGroupTotal,
//             partnerships, partnersTotalPages, partnersTotalCount, partnersGroupTotal };
//      500 { error } on failure
//
//  3) CHANGE HISTORY
//    2026-12-12 — data dictionary names: ?scoring= → ?score_type=, ?nzb= → ?player_nzb=,
//                 ?nzb1/2= → ?player_nzb1/2=, ?clubs= (names) → ?club_nzb= (numbers);
//                 players rows carry pl_club_nzb + cl_club, partnership rows pl_player_nzb1/2
//    2026-12-14 — ?period= (all time / last 12 months) reads a1_period / a2_period; the
//                 playersTopN / partnersTopN params are removed (paging only)
//    2027-01-01 — ?name= / ?name1= / ?name2= ignore apostrophes, as names are stored without them
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'
import { SCORING_TYPES, ROWS_PER_PAGE, STATS_PERIOD_ALL, STATS_PERIOD_RECENT, RANKING_DEFAULT_SCORE_TYPE, TOURNAMENT_GROUP_ALL } from '@/src/lib/constants'
import { playersDefaultMinFor, partnersDefaultMinFor } from '@/src/lib/rankingDefaults'
import { playerNameSearch } from '@/src/lib/playerName'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const scoreTypeParam = searchParams.get('score_type') ?? RANKING_DEFAULT_SCORE_TYPE
  const score_type = (SCORING_TYPES as readonly string[]).includes(scoreTypeParam) ? scoreTypeParam : RANKING_DEFAULT_SCORE_TYPE
  const playersMin = parseInt(searchParams.get('playersMin') ?? String(playersDefaultMinFor(score_type)), 10)
  const partnersMin = parseInt(searchParams.get('partnersMin') ?? String(partnersDefaultMinFor(score_type)), 10)
  const group = searchParams.get('group') ?? TOURNAMENT_GROUP_ALL
  const periodParam = searchParams.get('period') ?? STATS_PERIOD_ALL
  const period = periodParam === STATS_PERIOD_RECENT ? STATS_PERIOD_RECENT : STATS_PERIOD_ALL

  const name = playerNameSearch(searchParams.get('name') ?? '')
  const player_nzb = searchParams.get('player_nzb')?.trim() ?? ''
  const grades  = searchParams.get('grades')?.split(',').filter(Boolean) ?? []
  const club_nzb = (searchParams.get('club_nzb')?.split(',') ?? []).map(Number).filter(Number.isInteger)
  const tracked = searchParams.get('tracked') === 'true'

  const name1 = playerNameSearch(searchParams.get('name1') ?? '')
  const name2 = playerNameSearch(searchParams.get('name2') ?? '')
  const player_nzb1 = searchParams.get('player_nzb1')?.trim() ?? ''
  const player_nzb2 = searchParams.get('player_nzb2')?.trim() ?? ''
  const paid            = searchParams.get('paid')?.trim() ?? ''
  const partnerTracked = searchParams.get('partnerTracked') === 'true'

  try {
    const playersConditions: string[] = ['a1_sessions >= $1']
    const playersParams: (string | number)[] = [playersMin, group, score_type, period]
    if (name) {
      playersParams.push(`%${name}%`)
      playersConditions.push(`pl_name ILIKE $${playersParams.length}`)
    }
    if (player_nzb) {
      playersParams.push(`%${player_nzb}%`)
      playersConditions.push(`pl_player_nzb::text ILIKE $${playersParams.length}`)
    }
    if (grades.length > 0) {
      const placeholders = grades.map(g => { playersParams.push(g); return `$${playersParams.length}` }).join(', ')
      playersConditions.push(`pl_grade IN (${placeholders})`)
    }
    if (club_nzb.length > 0) {
      const placeholders = club_nzb.map(c => { playersParams.push(c); return `$${playersParams.length}` }).join(', ')
      playersConditions.push(`pl_club_nzb IN (${placeholders})`)
    }
    if (tracked) playersConditions.push(`pl_tracked = true`)
    const playersWhere = playersConditions.join(' AND ')
    const { limit: playersLimit, offset: playersOffset } = pageParams(searchParams, 'players')

    const partnersConditions: string[] = ['a2_sessions >= $1']
    const partnersParams: (string | number)[] = [partnersMin, group, score_type, period]
    if (name1) {
      partnersParams.push(`%${name1}%`)
      partnersConditions.push(`pl_name1 ILIKE $${partnersParams.length}`)
    }
    if (name2) {
      partnersParams.push(`%${name2}%`)
      partnersConditions.push(`pl_name2 ILIKE $${partnersParams.length}`)
    }
    if (player_nzb1) {
      partnersParams.push(`%${player_nzb1}%`)
      partnersConditions.push(`pl_player_nzb1::text ILIKE $${partnersParams.length}`)
    }
    if (player_nzb2) {
      partnersParams.push(`%${player_nzb2}%`)
      partnersConditions.push(`pl_player_nzb2::text ILIKE $${partnersParams.length}`)
    }
    if (paid) {
      partnersParams.push(`%${paid}%`)
      partnersConditions.push(`pa_paid::text ILIKE $${partnersParams.length}`)
    }
    if (partnerTracked) partnersConditions.push(`(pl_tracked1 = true OR pl_tracked2 = true)`)
    const partnersWhere = partnersConditions.join(' AND ')
    const { limit: partnersLimit, offset: partnersOffset } = pageParams(searchParams, 'partners')

    const playersFrom = `
      FROM tpl_players
      LEFT JOIN tcl_clubs ON cl_club_nzb = pl_club_nzb
      JOIN ta1_player_stats ON a1_plid = pl_plid AND a1_group = $2 AND a1_score_type = $3 AND a1_period = $4
      WHERE ${playersWhere}
    `
    //
    //  pa_plid1/pa_plid2 storage order is not reliably alphabetical (two different write paths
    //  use different conventions — see Data flow.md) — so this subquery always puts the
    //  alphabetically-first player into the *1 columns for display/filtering, regardless of how
    //  the pair happens to be stored
    //
    const partnersFrom = `
      FROM (
        SELECT
          pa_paid,
          a2_sessions,
          a2_score_avg,
          a2_avg_rank,
          CASE WHEN p1.pl_name <= p2.pl_name THEN p1.pl_plid ELSE p2.pl_plid END AS pl_plid1,
          CASE WHEN p1.pl_name <= p2.pl_name THEN p1.pl_name ELSE p2.pl_name END AS pl_name1,
          CASE WHEN p1.pl_name <= p2.pl_name THEN p1.pl_tracked ELSE p2.pl_tracked END AS pl_tracked1,
          CASE WHEN p1.pl_name <= p2.pl_name THEN p1.pl_player_nzb ELSE p2.pl_player_nzb END AS pl_player_nzb1,
          CASE WHEN p1.pl_name <= p2.pl_name THEN p2.pl_plid ELSE p1.pl_plid END AS pl_plid2,
          CASE WHEN p1.pl_name <= p2.pl_name THEN p2.pl_name ELSE p1.pl_name END AS pl_name2,
          CASE WHEN p1.pl_name <= p2.pl_name THEN p2.pl_tracked ELSE p1.pl_tracked END AS pl_tracked2,
          CASE WHEN p1.pl_name <= p2.pl_name THEN p2.pl_player_nzb ELSE p1.pl_player_nzb END AS pl_player_nzb2
        FROM tpa_partners
        JOIN ta2_partner_stats ON a2_paid = pa_paid AND a2_group = $2 AND a2_score_type = $3 AND a2_period = $4
        JOIN tpl_players p1 ON p1.pl_plid = pa_plid1
        JOIN tpl_players p2 ON p2.pl_plid = pa_plid2
      ) t
      WHERE ${partnersWhere}
    `

    const [playersResult, playersCountResult, partnershipsResult, partnersCountResult, playersGroupTotalResult, partnersGroupTotalResult] = await Promise.all([
      table_query({
        caller: 'rankings players',
        table: 'tpl_players',
        query: `
          SELECT
            pl_plid,
            pl_name,
            pl_player_nzb,
            a1_score_avg,
            a1_sessions,
            a1_avg_rank,
            pl_grade,
            pl_club_nzb,
            cl_club,
            pl_tracked
          ${playersFrom}
          ORDER BY a1_score_avg DESC
          LIMIT ${playersLimit} OFFSET ${playersOffset}
        `,
        params: playersParams,
        skipCache: true
      }),
      table_query({
        caller: 'rankings players/count',
        table: 'tpl_players',
        query: `SELECT COUNT(*)::int AS n ${playersFrom}`,
        params: playersParams,
        skipCache: true
      }),
      table_query({
        caller: 'rankings partnerships',
        table: 'tpa_partners',
        query: `
          SELECT
            pa_paid,
            a2_sessions,
            a2_score_avg,
            a2_avg_rank,
            pl_plid1,
            pl_name1,
            pl_tracked1,
            pl_player_nzb1,
            pl_plid2,
            pl_name2,
            pl_tracked2,
            pl_player_nzb2
          ${partnersFrom}
          ORDER BY a2_score_avg DESC
          LIMIT ${partnersLimit} OFFSET ${partnersOffset}
        `,
        params: partnersParams,
        skipCache: true
      }),
      table_query({
        caller: 'rankings partnerships/count',
        table: 'tpa_partners',
        query: `SELECT COUNT(*)::int AS n ${partnersFrom}`,
        params: partnersParams,
        skipCache: true
      }),
      table_query({
        caller: 'rankings players/groupTotal',
        table: 'ta1_player_stats',
        query: `SELECT a1_group_total FROM ta1_player_stats WHERE a1_group = $1 AND a1_score_type = $2 AND a1_period = $3 AND a1_group_total IS NOT NULL LIMIT 1`,
        params: [group, score_type, period],
        skipCache: true
      }),
      table_query({
        caller: 'rankings partnerships/groupTotal',
        table: 'ta2_partner_stats',
        query: `SELECT a2_group_total FROM ta2_partner_stats WHERE a2_group = $1 AND a2_score_type = $2 AND a2_period = $3 AND a2_group_total IS NOT NULL LIMIT 1`,
        params: [group, score_type, period],
        skipCache: true
      })
    ])

    if (!playersResult.ok || !playersCountResult.ok || !partnershipsResult.ok || !partnersCountResult.ok || !playersGroupTotalResult.ok || !partnersGroupTotalResult.ok) {
      throw new Error('rankings: ' + (playersResult.error ?? playersCountResult.error ?? partnershipsResult.error ?? partnersCountResult.error ?? playersGroupTotalResult.error ?? partnersGroupTotalResult.error))
    }

    const players = playersResult.data
    const partnerships = partnershipsResult.data
    const playersGroupTotalRows = playersGroupTotalResult.data
    const partnersGroupTotalRows = partnersGroupTotalResult.data
    const playersTotalCount = playersCountResult.data[0]?.n ?? 0
    const partnersTotalCount = partnersCountResult.data[0]?.n ?? 0

    return NextResponse.json({
      players,
      playersTotalPages: Math.max(1, Math.ceil(playersTotalCount / playersLimit)),
      playersTotalCount,
      playersGroupTotal: playersGroupTotalRows[0]?.a1_group_total ?? null,
      partnerships,
      partnersTotalPages: Math.max(1, Math.ceil(partnersTotalCount / partnersLimit)),
      partnersTotalCount,
      partnersGroupTotal: partnersGroupTotalRows[0]?.a2_group_total ?? null
    })
  } catch (err) {
    await write_logging({ lg_functionname: 'GET', lg_caller: 'rankings', lg_msg: String(err), lg_severity: 'E' })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

//----------------------------------------------------------------------------------
//  pageParams — resolves page/itemsPerPage for one tab into a LIMIT / OFFSET
//  Params: searchParams — the request's query string; prefix — 'players' or 'partners'
//  Returns: limit and offset for the tab's page
//----------------------------------------------------------------------------------
function pageParams(searchParams: URLSearchParams, prefix: string): { limit: number; offset: number } {
  const pageParsed       = parseInt(searchParams.get(`${prefix}Page`) ?? '1', 10)
  const itemsPerPageParsed = parseInt(searchParams.get(`${prefix}ItemsPerPage`) ?? String(ROWS_PER_PAGE), 10)
  const page         = Number.isFinite(pageParsed) && pageParsed > 0 ? pageParsed : 1
  const itemsPerPage = Number.isFinite(itemsPerPageParsed) && itemsPerPageParsed > 0 ? itemsPerPageParsed : ROWS_PER_PAGE

  const limits = { limit: itemsPerPage, offset: (page - 1) * itemsPerPage }
  return limits
}
