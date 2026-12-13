'use server'

//==============================================================================================
//  1) DESCRIPTION
//    bookmarks — reads and writes tbm_bookmarks: the settings each nzbridge bookmark (row 1e
//    'akbc', row 2e 'tracked') uses the next time it is clicked.
//
//    getBookmarkSettings  — one bookmark's settings, or the defaults when it has no row yet
//    saveBookmarkSettings — stores them (the row's Run button)
//    advanceBookmarkFrom  — moves a running gap fill's From day on, or ends the gap fill
//
//  2) NOTES
//    bm_from doubles as the gap fill's progress: the AKBC script moves it on after each day, so
//    a click always carries on from it. null = no gap fill, the normal catch-up.
//    Read with table_query (not table_fetch) for bm_from::text — a date column otherwise
//    arrives as a local-midnight Date and can shift by a day.
//
//  3) CHANGE HISTORY
//    2026-12-13 — new
//==============================================================================================

import { table_query } from 'rs7-shared/table_query'
import { table_upsert } from 'rs7-shared/table_upsert'
import { table_update } from 'rs7-shared/table_update'
import { NZB_BOOKMARKLET_DELAY_MS, NZB_BOOKMARKLET_DELAY_MIN_MS } from '@/src/lib/constants'

export type BookmarkName = 'akbc' | 'tracked'
export type BookmarkSettings = { bm_delay_ms: number; bm_from: string | null; bm_recheck: boolean }

//----------------------------------------------------------------------------------
//  getBookmarkSettings — one bookmark's settings
//  Params:
//    bookmark — 'akbc' (1e) or 'tracked' (2e)
//  Returns: the stored row, or the defaults (normal delay, no gap fill) when none
//----------------------------------------------------------------------------------
export async function getBookmarkSettings(bookmark: BookmarkName): Promise<BookmarkSettings> {
  const result = await table_query({
    caller: 'bookmarks/getBookmarkSettings',
    table: 'tbm_bookmarks',
    query: `SELECT bm_delay_ms, bm_from::text AS bm_from, bm_recheck FROM tbm_bookmarks WHERE bm_bookmark = $1`,
    params: [bookmark],
    skipCache: true
  })
  if (!result.ok) throw new Error('bookmarks/getBookmarkSettings: ' + result.error)
  const rows = result.data as BookmarkSettings[]
  const settings = rows[0] ?? { bm_delay_ms: NZB_BOOKMARKLET_DELAY_MS, bm_from: null, bm_recheck: false }
  return settings
}

//----------------------------------------------------------------------------------
//  saveBookmarkSettings — stores one bookmark's settings
//  Params:
//    bookmark — 'akbc' or 'tracked'
//    settings — bm_delay_ms below NZB_BOOKMARKLET_DELAY_MIN_MS is raised to it; bm_recheck
//               is stored false when there is no bm_from, as it only affects a gap fill
//  Returns: the settings as stored
//----------------------------------------------------------------------------------
export async function saveBookmarkSettings(bookmark: BookmarkName, settings: BookmarkSettings): Promise<BookmarkSettings> {
  const bm_from = settings.bm_from || null
  if (bm_from !== null && !/^\d{4}-\d{2}-\d{2}$/.test(bm_from)) throw new Error(`Gap from must be YYYY-MM-DD, got "${bm_from}"`)
  if (!Number.isFinite(settings.bm_delay_ms)) throw new Error('Delay must be a number')
  const bm_delay_ms = Math.max(NZB_BOOKMARKLET_DELAY_MIN_MS, Math.round(settings.bm_delay_ms))
  const bm_recheck = bm_from !== null && settings.bm_recheck
  const result = await table_upsert({
    caller: 'bookmarks/saveBookmarkSettings',
    table: 'tbm_bookmarks',
    conflictColumns: ['bm_bookmark'],
    columnValuePairs: [
      { column: 'bm_bookmark', value: bookmark },
      { column: 'bm_delay_ms', value: bm_delay_ms },
      { column: 'bm_from',     value: bm_from },
      { column: 'bm_recheck',  value: bm_recheck },
    ]
  })
  if (!result.ok) throw new Error('bookmarks/saveBookmarkSettings: ' + result.error)
  const saved = { bm_delay_ms, bm_from, bm_recheck }
  return saved
}

//----------------------------------------------------------------------------------
//  advanceBookmarkFrom — called by the AKBC script during a gap fill
//  Params:
//    from — the next day to search (YYYY-MM-DD), or null when the gap is filled: clears
//           bm_from and bm_recheck, so the next click is the normal catch-up
//----------------------------------------------------------------------------------
export async function advanceBookmarkFrom(from: string | null): Promise<void> {
  const columnValuePairs = from !== null
    ? [{ column: 'bm_from', value: from }]
    : [{ column: 'bm_from', value: null }, { column: 'bm_recheck', value: false }]
  const result = await table_update({
    caller: 'bookmarks/advanceBookmarkFrom',
    table: 'tbm_bookmarks',
    columnValuePairs,
    whereColumnValuePairs: [{ column: 'bm_bookmark', value: 'akbc' }]
  })
  if (!result.ok) throw new Error('bookmarks/advanceBookmarkFrom: ' + result.error)
}
