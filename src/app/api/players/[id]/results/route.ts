//==============================================================================================
//  1) DESCRIPTION
//    GET — /api/players/[id]/results route handler. Returns every session result row for the
//    player id in the path (as either partner of the pairing), resolved to session detail and
//    the other player's name/nzb/tracked flag, newest run_id first.
//
//    Parameters:
//      request — query string: optional day_of_week, optional partner_id (restrict to
//                pairings that also include that player)
//      params  — route params promise resolving to { id } (the pl_plid, as a string)
//
//    Returns:
//      JSON array of result rows; 400 on a bad id, 500 { error } on failure
//
//  2) NOTES
//    placed is joined back to tre_results on re_reid (the same table twice, so the
//    columns are qualified there)
//
//  3) CHANGE HISTORY
//    2026-12-10 — returns the rows array again (table_query's { ok, data, error } wrapper was
//                 being sent as-is); a failed query now returns 500 { error }
//    2026-12-12 — rows carry club_nzb (se_club_nzb) and club (the name, joined from tcl_clubs);
//                 scoring → score_type, partner_nzb → partner_player_nzb
//    2026-12-14 — rows carry place (RANK in the session, ties shared) and pairs (pairs in
//                 the session), for the Place column
//    2026-12-29 — rows carry se_data_code (bad data)
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const plId = parseInt(id, 10)

  if (isNaN(plId)) {
    return NextResponse.json({ error: 'Invalid player ID' }, { status: 400 })
  }

  const dayOfWeek = request.nextUrl.searchParams.get('day_of_week')
  const partnerIdStr = request.nextUrl.searchParams.get('partner_id')
  const partnerId = partnerIdStr ? parseInt(partnerIdStr, 10) : null

  try {
    //
    //  placed — each result's place in its session (ties share a place, RANK) and the number
    //  of pairs in the session, for every session this player played in. One list per
    //  session: tre_results holds no N-S / E-W direction
    //
    let query = `
      WITH placed AS (
        SELECT re_reid,
               (RANK() OVER (PARTITION BY re_seid ORDER BY re_score_value DESC NULLS LAST))::int AS place,
               (COUNT(*) OVER (PARTITION BY re_seid))::int AS pairs
        FROM tre_results
        WHERE re_seid IN (SELECT re_seid FROM tre_results
                          JOIN tpa_partners ON pa_paid = re_paid
                          WHERE pa_plid1 = $1 OR pa_plid2 = $1)
      )
      SELECT
        se_seid          AS session_id,
        se_run_id        AS run_id,
        se_date::text    AS date,
        se_day_of_week   AS day_of_week,
        se_score_type    AS score_type,
        se_event_name          AS session_name,
        se_club_nzb      AS club_nzb,
        cl_club          AS club,
        se_tournament    AS tournament,
        se_event_type    AS event_type,
        se_is_summary    AS is_summary,
        se_data_code,
        CASE WHEN se_score_type = 'MP' THEN re_score_value END AS percentage,
        CASE WHEN se_score_type = 'VP' THEN re_score_value END AS vp,
        CASE WHEN se_score_type = 'XIMP' THEN re_score_value END AS ximp,
        CASE WHEN pa_plid1 = $1 THEN pa_plid2 ELSE pa_plid1 END AS partner_id,
        pl_name          AS partner_name,
        pl_player_nzb    AS partner_player_nzb,
        pl_tracked   AS partner_tracked,
        placed.place,
        placed.pairs
      FROM tre_results
      JOIN placed ON placed.re_reid = tre_results.re_reid
      JOIN tse_sessions ON se_seid = re_seid
      JOIN tpa_partners ON pa_paid = re_paid
      LEFT JOIN tcl_clubs ON cl_club_nzb = se_club_nzb
      LEFT JOIN tpl_players ON pl_plid =
        CASE WHEN pa_plid1 = $1 THEN pa_plid2 ELSE pa_plid1 END
      WHERE (pa_plid1 = $1 OR pa_plid2 = $1)
    `
    const queryParams: (string | number)[] = [plId]
    let paramIndex = 2

    if (dayOfWeek) {
      query += ` AND se_day_of_week = $${paramIndex++}`
      queryParams.push(dayOfWeek)
    }
    if (partnerId !== null && !isNaN(partnerId)) {
      query += ` AND (pa_plid1 = $${paramIndex} OR pa_plid2 = $${paramIndex})`
      paramIndex++
      queryParams.push(partnerId)
    }

    query += ' ORDER BY se_run_id DESC'

    //
    //  rs7-shared table_query returns { ok, data, error } — send only the rows (data)
    //
    const result = await table_query({ caller: 'players/[id]/results', table: 'tre_results', query, params: queryParams })
    if (!result.ok) {
      await write_logging({ lg_functionname: 'GET', lg_caller: 'players/[id]/results', lg_msg: 'Failed to load player results: ' + result.error, lg_severity: 'E' })
      return NextResponse.json({ error: result.error }, { status: 500 })
    }
    const rows = result.data

    return NextResponse.json(rows)
  } catch (err) {
    await write_logging({ lg_functionname: 'GET', lg_caller: 'players/[id]/results', lg_msg: String(err), lg_severity: 'E' })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
