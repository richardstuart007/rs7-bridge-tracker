//==============================================================================================
//  1) DESCRIPTION
//    POST /api/build/tracked-missing?plid=N&batch=B&sub_sub=NN — the tracked bookmarklet's
//    per-player step: takes the player's online-points page (fetched by the browser), returns
//    the run_ids on it that are not stored yet, saves the player's club, rank, grade, rating
//    and points shown on it, and logs the per-player step 2 row exactly as
//    the cron scrape does (checkTrackedPlayerPage).
//
//    Parameters:
//      request body — the online-points page HTML, as plain text
//      plid, batch, sub_sub — the player, and the click's batch / the player's index (from
//                             /api/build/tracked-players)
//
//    Returns:
//      { name, on_page, missing: number[] }; 400 { error } on bad params; 500 { error }
//
//  2) NOTES
//    Called from a page on nzbridge.co.nz, so every reply carries nzbCorsHeaders() and
//    OPTIONS answers the preflight.
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { checkTrackedPlayerPage } from '@/src/lib/actions/pipelineScrape'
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
  const q = request.nextUrl.searchParams
  const plid    = Number(q.get('plid'))
  const batch   = Number(q.get('batch'))
  const sub_sub = q.get('sub_sub') ?? ''
  if (!Number.isInteger(plid) || plid <= 0 || !Number.isInteger(batch) || batch < 1 || !/^\d{1,4}$/.test(sub_sub)) {
    const bad = NextResponse.json({ error: 'plid, batch and sub_sub are required' }, { status: 400, headers })
    return bad
  }
  try {
    const html = await request.text()
    const checked = await checkTrackedPlayerPage(plid, html, batch, sub_sub)
    const response = NextResponse.json({ name: checked.pl_name, on_page: checked.on_page, missing: checked.missing }, { headers })
    return response
  } catch (err) {
    const response = NextResponse.json({ error: String(err) }, { status: 500, headers })
    return response
  }
}
