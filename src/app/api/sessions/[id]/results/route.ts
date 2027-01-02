//==============================================================================================
//  1) DESCRIPTION
//    GET — /api/sessions/[id]/results route handler. Returns every pair result for the session
//    id in the path, each row oriented so the lower NZ number is the primary player and the
//    other is the partner, ordered by re_score_value DESC, with its place (RANK: ties share a
//    place, the next place skips).
//
//    Parameters:
//      _request — unused
//      params   — route params promise resolving to { id } (the se_seid, as a string)
//
//    Returns:
//      JSON array of result rows; 400 on a bad id, 500 { error } on failure
//
//  3) CHANGE HISTORY
//    2026-12-10 — returns the rows array again (table_query's { ok, data, error } wrapper was
//                 being sent as-is); a failed query now returns 500 { error }
//    2026-12-12 — data dictionary: re_score → re_score_value; pl_nzb1/2 → pl_player_nzb1/2,
//                 partner_nzb → partner_player_nzb
//    2026-12-14 — rows carry place (RANK, ties shared), as the player page's Place column
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'
import { NO_PLAYER_NZB_SORT_VALUE } from '@/src/lib/constants'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const seid = parseInt(id, 10)

  if (isNaN(seid)) {
    return NextResponse.json({ error: 'Invalid session ID' }, { status: 400 })
  }

  try {
    //
    //  rs7-shared table_query returns { ok, data, error } — send only the rows (data)
    //
    const result = await table_query({
      caller: 'sessions/[id]/results',
      table: 'tre_results',
      query: `
        WITH ranked AS (
          SELECT
            re_score_value,
            pa_plid1,
            pa_plid2,
            p1.pl_name       AS pl_name1,
            p2.pl_name       AS pl_name2,
            COALESCE(p1.pl_player_nzb, 0) AS pl_player_nzb1,
            COALESCE(p2.pl_player_nzb, 0) AS pl_player_nzb2,
            CASE WHEN COALESCE(p1.pl_player_nzb, 0) = 0 THEN ${NO_PLAYER_NZB_SORT_VALUE}
                 ELSE p1.pl_player_nzb END AS sort1,
            CASE WHEN COALESCE(p2.pl_player_nzb, 0) = 0 THEN ${NO_PLAYER_NZB_SORT_VALUE}
                 ELSE p2.pl_player_nzb END AS sort2
          FROM tre_results
          JOIN tpa_partners ON pa_paid = re_paid
          JOIN tpl_players p1 ON p1.pl_plid = pa_plid1
          JOIN tpl_players p2 ON p2.pl_plid = pa_plid2
          WHERE re_seid = $1
        )
        SELECT
          re_score_value,
          CASE WHEN sort1 <= sort2 THEN pa_plid1 ELSE pa_plid2 END AS plid1,
          CASE WHEN sort1 <= sort2 THEN pl_name1 ELSE pl_name2 END AS pl_name1,
          CASE WHEN sort1 <= sort2 THEN pl_player_nzb1 ELSE pl_player_nzb2 END AS pl_player_nzb1,
          CASE WHEN sort1 <= sort2 THEN pa_plid2 ELSE pa_plid1 END AS plid2,
          CASE WHEN sort1 <= sort2 THEN pl_name2 ELSE pl_name1 END AS pl_name2,
          CASE WHEN sort1 <= sort2 THEN pl_player_nzb2 ELSE pl_player_nzb1 END AS pl_player_nzb2,
          (RANK() OVER (ORDER BY re_score_value DESC NULLS LAST))::int AS place
        FROM ranked
        ORDER BY re_score_value DESC NULLS LAST
      `,
      params: [seid]
    })
    if (!result.ok) {
      await write_logging({ lg_functionname: 'GET', lg_caller: 'sessions/[id]/results', lg_msg: 'Failed to load session results: ' + result.error, lg_severity: 'E' })
      return NextResponse.json({ error: result.error }, { status: 500 })
    }
    const rows = result.data

    return NextResponse.json(rows)
  } catch (err) {
    await write_logging({ lg_functionname: 'GET', lg_caller: 'sessions/[id]/results', lg_msg: String(err), lg_severity: 'E' })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
