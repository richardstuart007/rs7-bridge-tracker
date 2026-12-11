//==============================================================================================
//  1) DESCRIPTION
//    POST /api/build/tracked-done — the tracked bookmarklet's last call: logs the click's
//    combined step 2 row (pip_batch = the click's batch, no sub_sub), the counterpart of the
//    "Tracked batch N" row the cron route scrape-tracked-batch writes.
//
//    Parameters:
//      request body — JSON { batch, players, sessions_fetched, pairs, sessions, results,
//                     duration_ms } totalled by the bookmarklet
//
//    Returns:
//      { ok: true }; 400 { error } on a bad batch; 500 { error }
//
//  2) NOTES
//    Called from a page on nzbridge.co.nz, so every reply carries nzbCorsHeaders() and
//    OPTIONS answers the preflight (a JSON body always triggers one).
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { resolvePipRunId, logPipelineStep } from '@/src/lib/actions/pipelineLog'
import { nzbCorsHeaders, nzbCorsPreflight } from '@/src/lib/nzbCors'

//----------------------------------------------------------------------------------
//  OPTIONS — the browser's CORS preflight from the bookmarklet
//----------------------------------------------------------------------------------
export async function OPTIONS() {
  const response = nzbCorsPreflight()
  return response
}

export async function POST(request: NextRequest) {
  const headers = nzbCorsHeaders()
  try {
    const body = await request.json() as { batch: number; players: number; sessions_fetched: number; pairs: number; sessions: number; results: number; duration_ms: number }
    if (!Number.isInteger(body.batch) || body.batch < 1) {
      const bad = NextResponse.json({ error: 'batch is required' }, { status: 400, headers })
      return bad
    }
    const run_id = await resolvePipRunId(2, false)
    await logPipelineStep({
      run_id, step: 2, batch: body.batch,
      step_name: `Tracked bookmarklet batch ${body.batch} — ${body.players} players, ${body.sessions_fetched} sessions`,
      input_table: 'ts2_results', input_recs: Number(body.pairs) || 0,
      output_table: 'tre_results', output_recs: Number(body.results) || 0,
      duration_ms: Number(body.duration_ms) || 0
    })
    const response = NextResponse.json({ ok: true }, { headers })
    return response
  } catch (err) {
    const response = NextResponse.json({ error: String(err) }, { status: 500, headers })
    return response
  }
}
