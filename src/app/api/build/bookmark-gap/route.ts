//==============================================================================================
//  1) DESCRIPTION
//    POST /api/build/bookmark-gap — a running AKBC gap fill's progress (advanceBookmarkFrom):
//    called by the AKBC script after each completed day and when the gap is filled.
//
//    Parameters:
//      request body — JSON { from }: the next day to search (YYYY-MM-DD), or null = gap filled
//
//    Returns:
//      { ok: true }; 400 / 500 { error }
//
//  2) NOTES
//    Called from a page on nzbridge.co.nz, so every reply carries nzbCorsHeaders() and
//    OPTIONS answers the preflight.
//
//  3) CHANGE HISTORY
//    2026-12-13 — new
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { advanceBookmarkFrom } from '@/src/lib/actions/bookmarks'
import { nzbCorsHeaders, nzbCorsPreflight } from '@/src/lib/nzbCors'

//----------------------------------------------------------------------------------
//  OPTIONS — the browser's CORS preflight from the bookmark
//----------------------------------------------------------------------------------
export async function OPTIONS() {
  const response = nzbCorsPreflight()
  return response
}

export async function POST(request: NextRequest) {
  const headers = nzbCorsHeaders()
  try {
    const { from } = await request.json() as { from?: unknown }
    const isDay = typeof from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(from)
    if (from !== null && !isDay) {
      const bad = NextResponse.json({ error: 'from must be YYYY-MM-DD or null' }, { status: 400, headers })
      return bad
    }
    await advanceBookmarkFrom(isDay ? from : null)
    const response = NextResponse.json({ ok: true }, { headers })
    return response
  } catch (err) {
    const response = NextResponse.json({ error: String(err) }, { status: 500, headers })
    return response
  }
}
