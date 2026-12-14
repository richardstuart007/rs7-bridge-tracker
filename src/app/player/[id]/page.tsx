//==============================================================================================
//  1) DESCRIPTION
//    PlayerPage — the /player/[id] route. Awaits the route params and renders the app header
//    and PlayerPageClient for the numeric player id inside a Suspense boundary.
//    generateMetadata — the browser tab title: APP_TITLE then the player's name (and the
//    partner's name on a partnership page).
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
//    2026-12-14 — side margins as on Home; AppHeader above the page; tab title with the
//                 player's name
//==============================================================================================

import { Suspense } from 'react'
import type { Metadata } from 'next'
import PlayerPageClient from '@/src/ui/player/PlayerPageClient'
import { AppHeader } from '@/src/ui/shared/AppHeader'
import { getPlayerById } from '@/src/lib/actions/players'
import { APP_TITLE } from '@/src/lib/constants'

type PageProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<{ partner?: string }>
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { id } = await params
  const { partner } = await searchParams
  const player = await getPlayerById(parseInt(id, 10))
  const partnerRow = partner ? await getPlayerById(parseInt(partner, 10)) : null
  const pl_name = player?.pl_name ?? ''
  const partnerText = partnerRow?.pl_name ? ` with ${partnerRow.pl_name}` : ''
  const metadata = { title: `${APP_TITLE} ${pl_name}${partnerText}`.trim() }
  return metadata
}

export default async function PlayerPage({ params, searchParams }: PageProps) {
  const { id } = await params
  const { partner } = await searchParams
  const key = `${id}_${partner ?? ''}`
  return (
    <div className='w-full max-w-[1920px] px-4 py-6 space-y-4'>
      <AppHeader />
      <Suspense fallback={<div className='text-sm text-gray-500 py-8 text-center'>Loading…</div>}>
        <PlayerPageClient key={key} playerId={parseInt(id, 10)} />
      </Suspense>
    </div>
  )
}
