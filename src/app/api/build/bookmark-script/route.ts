//==============================================================================================
//  1) DESCRIPTION
//    GET /api/build/bookmark-script — the code an installed nzbridge bookmark runs: the bookmark
//    itself is only a loader (bookmark-loader) that fetches this on every click, so code changes
//    apply without re-copying it.
//
//    Parameters:
//      ?bookmark=akbc|tracked — which bookmark
//
//    Returns:
//      the JavaScript, as text; 400 / 500 with the reason as text
//
//  2) NOTES
//    Called from a page on nzbridge.co.nz, so every reply carries nzbCorsHeaders() and
//    OPTIONS answers the preflight. Never cached by the browser.
//
//  3) CHANGE HISTORY
//    2026-12-13 — new
//    2026-12-29 — the pause is always NZB_BOOKMARKLET_DELAY_MS
//    2026-12-29 — no gap fill settings
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { buildAkbcScript, buildTrackedScript } from '@/src/lib/akbcBookmarklet'
import { NZB_BOOKMARKLET_DELAY_MS } from '@/src/lib/constants'
import { nzbCorsHeaders, nzbCorsPreflight } from '@/src/lib/nzbCors'

//----------------------------------------------------------------------------------
//  OPTIONS — the browser's CORS preflight from the bookmark
//----------------------------------------------------------------------------------
export async function OPTIONS() {
  const response = nzbCorsPreflight()
  return response
}

export async function GET(request: NextRequest) {
  const headers = { ...nzbCorsHeaders(), 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' }
  const bookmark = request.nextUrl.searchParams.get('bookmark')
  if (bookmark !== 'akbc' && bookmark !== 'tracked') {
    const bad = new NextResponse('bookmark must be akbc or tracked', { status: 400, headers })
    return bad
  }
  try {
    const base = request.nextUrl.origin
    const script = bookmark === 'akbc'
      ? buildAkbcScript(base, NZB_BOOKMARKLET_DELAY_MS)
      : buildTrackedScript(base, NZB_BOOKMARKLET_DELAY_MS)
    const response = new NextResponse(script, { headers })
    return response
  } catch (err) {
    const response = new NextResponse(String(err), { status: 500, headers })
    return response
  }
}
