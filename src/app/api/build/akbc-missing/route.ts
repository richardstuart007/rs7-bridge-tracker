//==============================================================================================
//  1) DESCRIPTION
//    POST /api/build/akbc-missing — the AKBC bookmarklet's (row 1e) busy-day check: which of a
//    day's run_ids still need fetching, so a stored session costs no nzbridge request. The
//    AKBC counterpart of /api/build/tracked-missing.
//
//    Parameters:
//      request body — JSON { day, run_ids: number[] }: the day (YYYY-MM-DD) and the run_ids on
//                     its master-points search. When none is missing the day is logged as
//                     searched, as no import will follow to log it
//
//    Returns:
//      { missing, stored } — run_ids to fetch / already stored, each in the order sent
//      400 { error } for a malformed body; 500 { error } on failure
//
//  2) NOTES
//    Called from a page on nzbridge.co.nz, so every reply carries nzbCorsHeaders() and
//    OPTIONS answers the preflight. "Stored" is getStoredRunIds' definition.
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { getStoredRunIds, logAkbcDaySearched } from '@/src/lib/actions/pipelineScrape'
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
    const body = await request.json() as { day?: unknown; run_ids?: unknown }
    const day = String(body.day ?? '')
    const run_ids = Array.isArray(body.run_ids) ? body.run_ids.map(Number) : []
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || run_ids.length === 0 || run_ids.some(id => !Number.isInteger(id) || id <= 0)) {
      const bad = NextResponse.json({ error: 'day (YYYY-MM-DD) and run_ids (positive whole numbers) are required' }, { status: 400, headers })
      return bad
    }
    const storedRunIds = new Set(await getStoredRunIds(run_ids))
    const missing = run_ids.filter(id => !storedRunIds.has(id))
    const stored = run_ids.filter(id => storedRunIds.has(id))
    if (missing.length === 0) await logAkbcDaySearched(day)
    const response = NextResponse.json({ missing, stored }, { headers })
    return response
  } catch (err) {
    const response = NextResponse.json({ error: String(err) }, { status: 500, headers })
    return response
  }
}
