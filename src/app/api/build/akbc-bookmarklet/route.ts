//==============================================================================================
//  1) DESCRIPTION
//    POST /api/build/akbc-bookmarklet — row 1e's Run: returns the AKBC bookmarklet built for
//    the origin this request came to (e.g. http://localhost:4040 on locallocal, :4042 on
//    localprod), so a bookmark copied from a server always loads that server's database.
//
//    Parameters:
//      ?from=YYYY-MM-DD — optional: build the gap-fill bookmark starting at that day
//
//    Returns:
//      { base, from, bookmarklet, length }; 400 { error } for a malformed from
//
//  2) NOTES
//    POST (not GET) only so it runs through PipelineTable's shared run() flow like every step.
//
//  3) CHANGE HISTORY
//    2026-12-12 — optional ?from= (gap-fill bookmark)
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { buildAkbcBookmarklet } from '@/src/lib/akbcBookmarklet'

export async function POST(request: NextRequest) {
  const base = request.nextUrl.origin
  const rawFrom = request.nextUrl.searchParams.get('from') ?? ''
  const from = rawFrom === '' ? null : rawFrom
  if (from !== null && !/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    const bad = NextResponse.json({ error: `from must be YYYY-MM-DD, got "${from}"` }, { status: 400 })
    return bad
  }
  const bookmarklet = buildAkbcBookmarklet(base, from ?? undefined)
  const response = NextResponse.json({ base, from, bookmarklet, length: bookmarklet.length })
  return response
}
