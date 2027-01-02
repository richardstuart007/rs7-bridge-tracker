'use client'

//==============================================================================================
//  1) DESCRIPTION
//    HomeStart — the home page's first tab: a player search, the person's starred players
//    (My players, with their recent form) and the latest events.
//
//  2) NOTES
//    My players come from /api/admin/players?plids=, so the figures match the Players tab.
//    Their recent-form lines (one per scoring type) come from getRecentForm.
//    Latest sessions lists events, not sessions: the rounds of one event (same date, club and
//    event name) are one row, "N rounds"; it opens the event's summary, else round 1.
//
//  3) CHANGE HISTORY
//    2026-12-13 — new component
//    2026-12-14 — Latest sessions grouped by event ("N rounds"); My players show recent form
//                 per scoring type; dates "Sat 12 Dec 2026"
//==============================================================================================

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { saveBackNav } from 'rs7-shared/useBackNav'
import { getLatestEvents, EventListRow } from '@/src/lib/actions/sessions'
import { getRecentForm, RecentFormRow } from '@/src/lib/actions/players'
import { formatSessionDate } from '@/src/lib/formatSessionDate'
import { formatRecentForm } from '@/src/lib/formatRecentForm'
import { HeaderTypeahead } from '@/src/ui/rankings/RankingsPageClient'
import { MyPlayerStar } from '@/src/ui/shared/MyPlayerStar'
import { useMyPlayers } from '@/src/ui/shared/useMyPlayers'
import { BACK_KEY, HOME_LATEST_SESSIONS_LIMIT } from '@/src/lib/constants'

type MyPlayerRow = {
  pl_plid: number
  pl_name: string
  pl_grade: string
  cl_club: string | null
  a1_sessions: number
  a1_score_avg: number
}

type PanelRow = {
  key:    number
  href:   string
  main:   string
  detail: string
  end:    string[]   // one or more lines at the right
  star?:  React.ReactNode
}

export function HomeStart() {
  const router = useRouter()
  const { myPlids } = useMyPlayers()
  const [myPlayers, setMyPlayers] = useState<MyPlayerRow[]>([])
  const [myPlayersError, setMyPlayersError] = useState(false)
  const [recentForm, setRecentForm] = useState<RecentFormRow[]>([])
  const [events, setEvents] = useState<EventListRow[]>([])
  const [loadingSessions, setLoadingSessions] = useState(true)

  const plidsParam = myPlids.join(',')

  useEffect(() => {
    let cancelled = false
    //--------------------------------------------------------------------------------------------
    //  loadMyPlayers — fetches the starred players' rows; no request when none are starred
    //--------------------------------------------------------------------------------------------
    async function loadMyPlayers() {
      if (!plidsParam) { setMyPlayers([]); setRecentForm([]); setMyPlayersError(false); return }
      try {
        const plids = plidsParam.split(',').map(Number)
        const itemsPerPage = plids.length
        const r = await fetch(`/api/admin/players?plids=${plidsParam}&excludeNzb0=false&itemsPerPage=${itemsPerPage}`)
        const data = await r.json()
        const form = await getRecentForm(plids)
        if (cancelled) return
        setMyPlayers(data.rows ?? [])
        setRecentForm(form)
        setMyPlayersError(!r.ok)
      } catch {
        if (!cancelled) setMyPlayersError(true)
      }
    }
    loadMyPlayers()
    return () => { cancelled = true }
  }, [plidsParam])

  useEffect(() => {
    //--------------------------------------------------------------------------------------------
    //  loadSessions — fetches the latest events, newest first
    //--------------------------------------------------------------------------------------------
    async function loadSessions() {
      try {
        const rows = await getLatestEvents(HOME_LATEST_SESSIONS_LIMIT)
        setEvents(rows)
      } finally {
        setLoadingSessions(false)
      }
    }
    loadSessions()
  }, [])

  //
  //  A player just un-starred is dropped at once, without waiting for the re-fetch
  //
  const playerRows: PanelRow[] = myPlayers
    .filter(p => myPlids.includes(p.pl_plid))
    .map(p => ({
      key:    p.pl_plid,
      href:   `/player/${p.pl_plid}`,
      main:   p.pl_name,
      detail: [p.cl_club, p.pl_grade].filter(Boolean).join(' · '),
      end:    playerFormLines(p),
      star:   <MyPlayerStar plid={p.pl_plid} name={p.pl_name} />
    }))
  const sessionRows: PanelRow[] = events.map(e => ({
    key:    e.se_seid,
    href:   `/session/${e.se_seid}`,
    main:   e.se_event_name || 'Session',
    detail: [e.cl_club, e.rounds > 1 ? `${e.rounds} rounds` : ''].filter(Boolean).join(' · '),
    end:    [`${formatSessionDate(e.se_date)} · ${e.se_score_type}`]
  }))
  const playersMessage = myPlayersError
    ? 'Your players could not be loaded.'
    : myPlids.length === 0
      ? 'No players yet. Find a player above, then click the star on their page.'
      : 'Loading…'
  const sessionsMessage = loadingSessions ? 'Loading…' : 'No sessions found.'

  return (
    <div className='space-y-4'>
      <div className='max-w-md'>
        <h2 className='mb-1 text-base font-semibold text-gray-800'>Find a player</h2>
        <HeaderTypeahead placeholder='Type at least 2 letters of a name…' onSelect={openPlayer} onClear={() => {}}
          inputClass='px-3 py-2 text-sm' listClass='w-full' />
      </div>
      <div className='grid gap-4 lg:grid-cols-2'>
        <LinkPanel title='My players' rows={playerRows} emptyMessage={playersMessage} />
        <LinkPanel title='Latest sessions' rows={sessionRows} emptyMessage={sessionsMessage} />
      </div>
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

  //----------------------------------------------------------------------------------------------
  //  playerFormLines — a starred player's right-hand lines: one recent-form line per scoring
  //  type they play, or just their session count until the form has loaded
  //  Params: p — the player's row
  //  Returns: the lines
  //----------------------------------------------------------------------------------------------
  function playerFormLines(p: MyPlayerRow): string[] {
    const formLines = recentForm
      .filter(f => f.pl_plid === p.pl_plid)
      .map(f => formatRecentForm(f.se_score_type, f.score_avg, f.recent_score_avg))
    const lines = formLines.length > 0 ? formLines : [`${p.a1_sessions} sessions`]
    return lines
  }
}

//----------------------------------------------------------------------------------
//  LinkPanel — a titled box of linked rows: main text with a detail line under it,
//  a figure at the right and an optional star
//  Params: title; rows; emptyMessage — shown when there are no rows
//----------------------------------------------------------------------------------
function LinkPanel({ title, rows, emptyMessage }: { title: string; rows: PanelRow[]; emptyMessage: string }) {
  const isEmpty = rows.length === 0
  return (
    <div className='rounded border border-gray-200 p-4'>
      <h2 className='mb-2 text-base font-semibold text-gray-800'>{title}</h2>
      {isEmpty && <p className='text-sm text-gray-500'>{emptyMessage}</p>}
      <ul className='divide-y divide-gray-100'>
        {rows.map(r => (
          <li key={r.key} className='flex items-center gap-2 hover:bg-gray-50'>
            {r.star}
            <Link href={r.href} onClick={() => saveBackNav(BACK_KEY)}
              className='flex flex-1 items-center justify-between gap-4 py-1.5 text-sm'>
              <span>
                <span className='block font-medium text-blue-600'>{r.main}</span>
                <span className='block text-xs text-gray-500'>{r.detail}</span>
              </span>
              <span className='whitespace-nowrap text-right text-xs text-gray-600'>
                {r.end.map(line => <span key={line} className='block'>{line}</span>)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
