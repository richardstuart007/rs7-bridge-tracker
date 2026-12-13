//==============================================================================================
//  1) DESCRIPTION
//    GET /api/build/bookmark-loader — the bookmark text the rows 1e / 2e "Copy bookmark" button
//    copies, built for the origin this request came to (e.g. http://localhost:4040), so a
//    bookmark always loads the server (and database) it was copied from. Installed once.
//
//    Parameters:
//      ?bookmark=akbc|tracked — row 1e or 2e
//
//    Returns:
//      { bookmarklet }; 400 { error }
//
//  3) CHANGE HISTORY
//    2026-12-13 — new: replaces akbc-bookmarklet / tracked-bookmarklet, which returned the
//                 whole script
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { buildBookmarkLoader } from '@/src/lib/akbcBookmarklet'

export async function GET(request: NextRequest) {
  const bookmark = request.nextUrl.searchParams.get('bookmark')
  if (bookmark !== 'akbc' && bookmark !== 'tracked') {
    const bad = NextResponse.json({ error: 'bookmark must be akbc or tracked' }, { status: 400 })
    return bad
  }
  const bookmarklet = buildBookmarkLoader(request.nextUrl.origin, bookmark)
  const response = NextResponse.json({ bookmarklet })
  return response
}
