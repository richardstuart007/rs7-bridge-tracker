//==============================================================================================
//  1) DESCRIPTION
//    PATCH — /api/admin/players/[id]/tracked route handler. Sets tpl_players.pl_tracked
//    for the player id in the path to the request body's `pl_tracked` boolean.
//
//    Parameters:
//      request — JSON body { pl_tracked: boolean }
//      params  — route params promise resolving to { id } (the pl_plid, as a string)
//
//    Returns:
//      JSON { ok: true }; 400 on a bad id / body, 403 { error } on the live site
//      (IS_DEV false), 500 { error } on a DB failure
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { table_update } from 'rs7-shared/table_update'
import { IS_DEV, LOCAL_ONLY_MESSAGE } from '@/src/lib/constants'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!IS_DEV) return NextResponse.json({ error: LOCAL_ONLY_MESSAGE }, { status: 403 })

  const { id } = await params
  const plid = parseInt(id, 10)
  if (isNaN(plid)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })

  let body: { pl_tracked?: boolean }
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  if (typeof body.pl_tracked !== 'boolean') {
    return NextResponse.json({ error: 'pl_tracked boolean required' }, { status: 400 })
  }

  try {
    const result = await table_update({
      caller: 'admin/players/tracked',
      table: 'tpl_players',
      columnValuePairs: [{ column: 'pl_tracked', value: body.pl_tracked }],
      whereColumnValuePairs: [{ column: 'pl_plid', value: plid }]
    })
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
