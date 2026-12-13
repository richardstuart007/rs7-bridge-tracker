//==============================================================================================
//  1) DESCRIPTION
//    GET /api/build/akbc-next-day — the AKBC bookmarklet's (row 1e) starting point: the next
//    AKBC day to import, MAX(se_date)+1 via getNextScrapeDay, capped at yesterday (UTC) so a
//    day whose evening sessions may not be posted yet is never imported.
//
//    Returns:
//      { next_date, cap, done_days } — next_date is null when everything up to cap is already
//      loaded; done_days are the days already searched (getAkbcDays), which the gap-fill
//      bookmark skips
//      500 { error } on failure
//
//  2) NOTES
//    Called from a page on nzbridge.co.nz, so every reply carries nzbCorsHeaders() and
//    OPTIONS answers the preflight. Reads only (getMaxSessionDate is uncached).
//
//  3) CHANGE HISTORY
//    2026-12-13 — reply adds done_days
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
    const next_date = await getNextScrapeDay(cap)
    const akbcDays = await getAkbcDays()
    const done_days = akbcDays.filter(d => d.searched !== null).map(d => d.day)
    const response = NextResponse.json({ next_date, cap, done_days }, { headers })
    return response
  } catch (err) {
    const response = NextResponse.json({ error: String(err) }, { status: 500, headers })
    return response
  }
}
