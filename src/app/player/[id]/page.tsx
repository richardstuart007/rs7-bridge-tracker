//==============================================================================================
//  1) DESCRIPTION
//    PlayerPage — the /player/[id] route. Awaits the route params and renders PlayerPageClient
//    for the numeric player id inside a Suspense boundary.
//
//    Parameters:
//      params       — route params promise resolving to { id } (the pl_plid, as a string)
//      searchParams — query params promise; partner (a pl_plid) selects the partnership view
//
//  2) NOTES
//    The key gives each player / partnership its own PlayerPageClient, so going from a player to
//    one of their partnerships starts fresh and picks up its own Back link.
//
//  3) CHANGE HISTORY
//    2026-12-13 — PlayerPageClient keyed by player and partner
//==============================================================================================

import { Suspense } from 'react'
import PlayerPageClient from '@/src/ui/player/PlayerPageClient'

export default async function PlayerPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ partner?: string }>
}) {
  const { id } = await params
  const { partner } = await searchParams
  const key = `${id}_${partner ?? ''}`
  return (
    <Suspense fallback={<div className='text-sm text-gray-500 py-8 text-center'>Loading…</div>}>
      <PlayerPageClient key={key} playerId={parseInt(id, 10)} />
    </Suspense>
  )
}
