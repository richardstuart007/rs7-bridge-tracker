'use client'

//==============================================================================================
//  1) DESCRIPTION
//    AppHeader — the thin header on the player and session pages: the app name (a link to
//    Home), the Find a player search, a Home link, and under them the "Results up to" date.
//    ResultsUpTo — the "Results up to Sat 12 Dec 2026" line on its own, also used on Home.
//
//    Parameters: none
//
//  3) CHANGE HISTORY
//    2026-12-14 — new (player / session page header, and the "Results up to" date)
//==============================================================================================

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { HeaderTypeahead } from '@/src/ui/rankings/RankingsPageClient'
import { getLatestSessionDate } from '@/src/lib/actions/sessions'
import { formatSessionDate } from '@/src/lib/formatSessionDate'
import { saveBackNav } from 'rs7-shared/useBackNav'
import { APP_TITLE, BACK_KEY } from '@/src/lib/constants'

export function AppHeader() {
  const router = useRouter()

  return (
    <div className='flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-gray-200 pb-3'>
      <div>
        <Link href='/' className='text-lg font-bold text-gray-900 hover:text-blue-600'>{APP_TITLE}</Link>
        <ResultsUpTo />
      </div>
      <div className='w-72'>
        <HeaderTypeahead placeholder='Find a player…' onSelect={openPlayer} onClear={() => {}}
          inputClass='px-3 py-1.5 text-sm' listClass='w-full' />
      </div>
      <Link href='/' className='ml-auto text-sm text-blue-600 hover:underline'>Home</Link>
    </div>
  )

  //----------------------------------------------------------------------------------------------
  //  openPlayer — goes to the player picked in the search
  //  Params: _name — the player's name (not used); plid — the player's pl_plid
  //----------------------------------------------------------------------------------------------
  function openPlayer(_name: string, plid: number) {
    saveBackNav(BACK_KEY)
    router.push(`/player/${plid}`)
  }
}

//----------------------------------------------------------------------------------------------
//  ResultsUpTo — "Results up to <newest session date>" in small grey text; nothing until the
//  date has loaded
//----------------------------------------------------------------------------------------------
export function ResultsUpTo() {
  const [se_date, setSe_date] = useState<string | null>(null)

  useEffect(() => {
    //--------------------------------------------------------------------------------------------
    //  load — reads the newest session date
    //--------------------------------------------------------------------------------------------
    async function load() {
      const latest = await getLatestSessionDate()
      setSe_date(latest)
    }
    load()
  }, [])

  const showDate = se_date !== null
  const dateText = formatSessionDate(se_date)
  return (
    <div className='text-xs text-gray-400'>
      {showDate && <>Results up to {dateText}</>}
    </div>
  )
}
