//==============================================================================================
//  1) DESCRIPTION
//    GET /api/build/bookmark-loader — the text (URL) of one nzbridge bookmark, built for the origin this request came to (e.g. http://localhost:4040), so a
//    bookmark always loads the server (and database) it was copied from. Installed once.
//
//    Parameters:
//      ?bookmark=akbc|tracked — which bookmark
//
//    Returns:
//      { bookmarklet }; 400 { error }
//
//  2) NOTES
//    No page links here. To recreate a lost bookmark: open this address on the server the
//    bookmark is for, take the bookmarklet text (starts "javascript:"), and paste it as the
//    bookmark's URL. The bookmarks' names and folder are in pipelineHelp.ts.
//
//  3) CHANGE HISTORY
//    2026-12-13 — new: replaces akbc-bookmarklet / tracked-bookmarklet, which returned the
//                 whole script
//    2026-12-29 — the Copy bookmark buttons that called it are gone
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
