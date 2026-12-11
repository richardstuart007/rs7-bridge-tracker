//==============================================================================================
//  1) DESCRIPTION
//    POST /api/build/tracked-bookmarklet — row 2e's Run: returns the tracked bookmarklet built
//    for the origin this request came to (e.g. http://localhost:4040 on locallocal), so a
//    bookmark copied from a server always loads that server's database. Twin of
//    /api/build/akbc-bookmarklet.
//
//    Returns:
//      { base, bookmarklet, length }
//
//  2) NOTES
//    POST (not GET) only so it runs through PipelineTable's shared run() flow like every step.
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { buildTrackedBookmarklet } from '@/src/lib/akbcBookmarklet'

export async function POST(request: NextRequest) {
  const base = request.nextUrl.origin
  const bookmarklet = buildTrackedBookmarklet(base)
  const response = NextResponse.json({ base, bookmarklet, length: bookmarklet.length })
  return response
}
