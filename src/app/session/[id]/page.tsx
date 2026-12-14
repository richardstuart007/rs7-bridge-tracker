//==============================================================================================
//  1) DESCRIPTION
//    SessionPage — the /session/[id] route. Awaits the route params and renders the app
//    header and SessionPageClient for the numeric session id.
//    generateMetadata — the browser tab title: APP_TITLE, the event name and the date.
//
//    Parameters:
//      params — route params promise resolving to { id } (the se_seid, as a string)
//
//  3) CHANGE HISTORY
//    2026-12-14 — side margins as on Home; AppHeader above the page; tab title with the event
//                 name and date; Suspense round SessionPageClient (it reads ?plid=)
//==============================================================================================

import { Suspense } from 'react'
import type { Metadata } from 'next'
import SessionPageClient from '@/src/ui/session/SessionPageClient'
import { AppHeader } from '@/src/ui/shared/AppHeader'
import { getSessionById } from '@/src/lib/actions/sessions'
import { formatSessionDate } from '@/src/lib/formatSessionDate'
import { APP_TITLE } from '@/src/lib/constants'

type PageProps = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const session = await getSessionById(parseInt(id, 10))
  const eventText = session ? `${session.se_event_name ?? ''} ${formatSessionDate(session.se_date)}` : ''
  const metadata = { title: `${APP_TITLE} ${eventText}`.trim() }
  return metadata
}

export default async function SessionPage({ params }: PageProps) {
  const { id } = await params
  return (
    <div className='w-full max-w-[1920px] px-4 py-6 space-y-4'>
      <AppHeader />
      <Suspense fallback={<div className='text-sm text-gray-500 py-8 text-center'>Loading…</div>}>
        <SessionPageClient sessionId={parseInt(id, 10)} />
      </Suspense>
    </div>
  )
}
