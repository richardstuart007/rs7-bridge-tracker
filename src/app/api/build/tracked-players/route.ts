//==============================================================================================
//  1) DESCRIPTION
//    GET /api/build/tracked-players — the tracked bookmarklet's starting point: the
//    tracked player list (getTrackedPlayers, shared with the cron scrape) and the pip_batch
//    this click logs under (the next free step-2 batch of the current run).
//
//    Returns:
//      { run_id, batch, players: [{ plid, name, player_nzb, sub_sub }] } — sub_sub is the player's
//      2-digit index, used for its per-player log row (as the cron's per-player rows)
//      500 { error } on failure
//
//  2) NOTES
//    Called from a page on nzbridge.co.nz, so every reply carries nzbCorsHeaders() and
//    OPTIONS answers the preflight. Reads only.
//==============================================================================================

import { NextResponse } from 'next/server'
import { getTrackedPlayers } from '@/src/lib/actions/pipelineScrape'
import { resolvePipRunId, nextPipBatch } from '@/src/lib/actions/pipelineLog'
import { nzbCorsHeaders, nzbCorsPreflight } from '@/src/lib/nzbCors'
import { PIPELINE_STEPS } from '@/src/lib/constants'

//----------------------------------------------------------------------------------
//  OPTIONS — the browser's CORS preflight from the bookmarklet
//----------------------------------------------------------------------------------
export async function OPTIONS() {
  const response = nzbCorsPreflight()
  return response
}

export async function GET() {
  const headers = nzbCorsHeaders()
  try {
    const run_id  = await resolvePipRunId(false)
    const batch   = await nextPipBatch(run_id, PIPELINE_STEPS.tracked)
    const tracked = await getTrackedPlayers()
    const players = tracked.map((p, i) => ({ plid: p.pl_plid, name: p.pl_name, player_nzb: p.pl_player_nzb, sub_sub: String(i + 1).padStart(2, '0') }))
    const response = NextResponse.json({ run_id, batch, players }, { headers })
    return response
  } catch (err) {
    const response = NextResponse.json({ error: String(err) }, { status: 500, headers })
    return response
  }
}
