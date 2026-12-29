//==============================================================================================
//  1) DESCRIPTION
//    GET /api/build/akbc-next-day — the AKBC bookmarklet's starting point: the last
//    AKBC day searched, which is searched again, and the last day to search: yesterday (UTC), so a
//    day whose evening sessions may not be posted yet is never imported.
//
//    Returns:
//      { next_date, cap } — next_date is null only when no day was ever searched and there is
//      nothing up to cap to search
//      500 { error } on failure
//
//  2) NOTES
//    Called from a page on nzbridge.co.nz, so every reply carries nzbCorsHeaders() and
//    OPTIONS answers the preflight. Reads only, uncached.
//    The last day searched is included because a busy day that stopped part-way counts as
//    searched: searching it again loads the rest. Stored sessions are not loaded twice.
//    With no day ever searched it falls back to getNextScrapeDay (latest stored day + 1).
//
//  3) CHANGE HISTORY
//    2026-12-13 — reply adds done_days
//    2026-12-29 — starts after the last day searched, not the latest day stored: a tracked
//                 import can store a session for a day AKBC hasn't searched, which was skipped
//    2026-12-29 — starts with the last day searched; no done_days, the gap fill is gone
//==============================================================================================

import { NextResponse } from 'next/server'
import { getNextScrapeDay, getAkbcDays } from '@/src/lib/actions/pipelineScrape'
import { nzbCorsHeaders, nzbCorsPreflight } from '@/src/lib/nzbCors'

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
    //
    //  Yesterday in UTC — in NZ that is always yesterday or the day before, so a day still
    //  being played is never imported
    //
    const d = new Date()
    d.setUTCDate(d.getUTCDate() - 1)
    const cap = d.toISOString().slice(0, 10)
    const akbcDays = await getAkbcDays()
    const lastSearched = akbcDays.find(d => d.searched !== null)
    const next_date = lastSearched ? lastSearched.day : await getNextScrapeDay(cap)
    const response = NextResponse.json({ next_date, cap }, { headers })
    return response
  } catch (err) {
    const response = NextResponse.json({ error: String(err) }, { status: 500, headers })
    return response
  }
}
