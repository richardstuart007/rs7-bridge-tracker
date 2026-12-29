'use client'

//==============================================================================================
//  1) DESCRIPTION
//    SessionPageClient — the /session/[id] page body. Loads the session row (getSessionById),
//    the other rounds of its event (getEventRounds) and its pair results
//    (/api/sessions/[id]/results), then renders a header (date, club, tournament, scoring, the
//    event's rounds, a link to the nzbridge page) and a client-paginated results table with
//    each pair's place. The names link to the player pages; "Pair ›" opens the partnership.
//
//    Parameters:
//      sessionId — the se_seid to display
//
//  2) NOTES
//    ?plid=<pl_plid> (added by the Player History and partnership links) highlights the row
//    of that player's pair and opens the results at the page holding it. Links to the other
//    rounds keep it.
//
//  3) CHANGE HISTORY
//    2026-12-13 — heading shows the event name, club and tournament type; scores are formatted
//                 by scoring type (XIMP no longer shown as a percentage)
//    2026-12-14 — "#" became Place (ties shared); "Rounds in this event" and "View on
//                 nzbridge ↗" under the heading; ?plid= highlights that pair and opens its
//                 page; rows no longer clickable, "Pair ›" link instead; date "Sat 12 Dec
//                 2026"; rows use row-cell
//    2026-12-29 — "Bad data" badge with its reason under the heading
//==============================================================================================

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { getSessionById, getEventRounds, EventRoundRow } from '@/src/lib/actions/sessions'
import Link from 'next/link'
import MyPaginationFooter from 'rs7-shared/MyPaginationFooter'
import { MyBackHomeNav } from 'rs7-shared/MyBackHomeNav'
import { useBackNav, saveBackNav } from 'rs7-shared/useBackNav'
import { formatScoreValue } from '@/src/ui/shared/ScoreTypeSelects'
import { formatSessionDate } from '@/src/lib/formatSessionDate'
import { BadDataBadge } from '@/src/ui/shared/BadDataBadge'
import { BACK_KEY, ROWS_PER_PAGE } from '@/src/lib/constants'

interface SessionRow {
  se_seid: number
  se_date: string
  se_day_of_week: string

  se_score_type: string
  se_run_id: number
  se_event_name: string
  se_tournament: string
  se_data_code: string | null
  cl_club: string | null
}

interface ResultRow {
  re_score_value: number | null
  plid: number
  pl_name: string
  pl_player_nzb: number
  partner_plid: number
  partner_name: string
  partner_player_nzb: number
  place: number   // RANK in the session, ties shared
}

export default function SessionPageClient({ sessionId }: { sessionId: number }) {
  const searchParams = useSearchParams()
  const plidParam = searchParams.get('plid')
  const highlightPlid = plidParam ? parseInt(plidParam, 10) : null
  const [session, setSession] = useState<SessionRow | null>(null)
  const [rounds, setRounds] = useState<EventRoundRow[]>([])
  const [results, setResults] = useState<ResultRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(ROWS_PER_PAGE)
  const backPath = useBackNav(BACK_KEY)

  useEffect(() => {
    if (isNaN(sessionId)) {
      setError('Invalid session ID')
      setLoading(false)
      return
    }

    //------------------------------------------------------------------------------------------
    //  load — fetches the session row, its event's rounds and its results in parallel; opens
    //  the results at the page holding the ?plid= pair, else page 1
    //------------------------------------------------------------------------------------------
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const [sessionData, roundRows, res] = await Promise.all([
          getSessionById(sessionId),
          getEventRounds(sessionId),
          fetch(`/api/sessions/${sessionId}/results`)
        ])

        if (!sessionData) {
          setError(`Session ${sessionId} not found`)
          return
        }

        setSession(sessionData as SessionRow)
        setRounds(roundRows)

        if (res.ok) {
          const rows: ResultRow[] = await res.json()
          setResults(rows)
          const pairIndex = highlightPlid === null ? -1 : rows.findIndex(r => isHighlighted(r, highlightPlid))
          const startPage = pairIndex >= 0 ? Math.floor(pairIndex / itemsPerPage) + 1 : 1
          setCurrentPage(startPage)
        } else {
          setError('Failed to load results')
        }
      } catch (err) {
        setError(String(err))
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [sessionId])

  if (loading) {
    return <div className='text-sm text-gray-500 py-8 text-center'>Loading…</div>
  }

  if (error) {
    return <div className='rounded bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700'>{error}</div>
  }

  if (!session) return null

  const heading = session.se_event_name || 'Session'
  const scoreLabel = session.se_score_type === 'MP' ? '%' : session.se_score_type
  const dateText = formatSessionDate(session.se_date)
  const showClub = !!session.cl_club
  const showTournament = !!session.se_tournament
  const scoreTypeClass = session.se_score_type === 'VP' ? 'text-purple-600 font-medium' : ''
  const nzbridgeUrl = `https://www.nzbridge.co.nz/results.html?run_id=${session.se_run_id}`
  const plidQuery = highlightPlid !== null ? `?plid=${highlightPlid}` : ''
  //
  //  The event's rounds: numbered by run id, the summary last; nothing for a single session
  //
  const roundLinks = buildRoundLinks(rounds, sessionId, plidQuery)
  const showRounds = roundLinks.length > 1
  const resultsHeading = `Results — ${results.length} pair${results.length !== 1 ? 's' : ''}`
  const hasResults = results.length > 0
  const showPaging = results.length > itemsPerPage
  const totalPages = Math.ceil(results.length / itemsPerPage)
  const pageRows = results
    .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
    .map((r, i) => ({
      ...r,
      key: `${r.plid}_${r.partner_plid}_${i}`,
      rowClass: `border-b border-gray-100 ${highlightPlid !== null && isHighlighted(r, highlightPlid) ? 'bg-yellow-100' : 'hover:bg-gray-50'}`,
      scoreText: formatScoreValue(session.se_score_type, r.re_score_value),
      playerNzbText: r.pl_player_nzb || '—',
      partnerNzbText: r.partner_player_nzb || '—',
    }))

  return (
    <div className='space-y-6'>
      {/* Session header */}
      <div className='rounded border border-gray-200 p-4'>
        <div className='flex items-center gap-2 mb-1'>
          <MyBackHomeNav backPath={backPath} linkClass='text-xs text-blue-600 hover:underline' />
        </div>
        <h1 className='text-xl font-bold text-gray-900'>
          {heading}
          <span className='ml-3 text-sm font-normal text-gray-400'>#{session.se_run_id}</span>
        </h1>
        <div className='flex flex-wrap gap-4 text-sm text-gray-600 mt-1'>
          <span>{dateText}</span>
          {showClub && <span>{session.cl_club}</span>}
          {showTournament && <span>Tournament type: {session.se_tournament}</span>}
          <span className={scoreTypeClass}>{session.se_score_type}</span>
          <BadDataBadge se_data_code={session.se_data_code} showReason />
          <a href={nzbridgeUrl} target='_blank' rel='noopener noreferrer' className='text-blue-600 hover:underline'>View on nzbridge ↗</a>
        </div>
        {showRounds && (
          <div className='flex flex-wrap items-center gap-x-1 text-sm text-gray-600 mt-1'>
            <span className='mr-1'>Rounds in this event:</span>
            {roundLinks.map(r => (
              <span key={r.se_seid}>
                {r.isCurrent
                  ? <strong className='text-gray-900'>{r.label}</strong>
                  : <Link href={r.href} className='text-blue-600 hover:underline'>{r.label}</Link>}
                {r.showDot && <span className='text-gray-400'> · </span>}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Results table */}
      <div className='rounded border border-gray-200 p-4'>
        <h2 className='text-base font-semibold text-gray-800 mb-3'>{resultsHeading}</h2>

        {!hasResults && <div className='text-sm text-gray-400 text-center py-4'>No results found</div>}
        {hasResults && (
          <table className='w-full text-sm'>
            <thead>
              <tr className='border-b border-gray-200'>
                <th className='py-1.5 text-left text-xs text-gray-500 font-medium w-12'>Place</th>
                <th className='py-1.5 text-left text-xs text-gray-500 font-medium'>Player 1</th>
                <th className='py-1.5 text-left text-xs text-gray-500 font-medium'>NZ#</th>
                <th className='py-1.5 text-left text-xs text-gray-500 font-medium'>Player 2</th>
                <th className='py-1.5 text-left text-xs text-gray-500 font-medium'>NZ#</th>
                <th className='py-1.5 text-right text-xs text-gray-500 font-medium'>{scoreLabel}</th>
                <th className='py-1.5 w-16' />
              </tr>
            </thead>
            <tbody>
              {pageRows.map(r => (
                <tr key={r.key} className={r.rowClass}>
                  <td className='row-cell text-gray-500'>{r.place}</td>
                  <td className='row-cell'>
                    <Link href={`/player/${r.plid}`} className='text-blue-600 hover:underline'
                      onClick={() => saveBackNav(BACK_KEY)}>
                      {r.pl_name}
                    </Link>
                  </td>
                  <td className='row-cell text-xs text-gray-400'>{r.playerNzbText}</td>
                  <td className='row-cell'>
                    <Link href={`/player/${r.partner_plid}`} className='text-blue-600 hover:underline'
                      onClick={() => saveBackNav(BACK_KEY)}>
                      {r.partner_name}
                    </Link>
                  </td>
                  <td className='row-cell text-xs text-gray-400'>{r.partnerNzbText}</td>
                  <td className='row-cell text-right font-medium'>{r.scoreText}</td>
                  <td className='row-cell text-right'>
                    <Link href={`/player/${r.plid}?partner=${r.partner_plid}`} className='text-xs text-blue-600 hover:underline'
                      onClick={() => saveBackNav(BACK_KEY)}>
                      Pair ›
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {showPaging && (
          <MyPaginationFooter
            totalPages={totalPages}
            statecurrentPage={currentPage}
            setStateCurrentPage={setCurrentPage}
            rowsPerPage={itemsPerPage}
            setRowsPerPage={v => { setItemsPerPage(v); setCurrentPage(1) }}
          />
        )}
      </div>
    </div>
  )
}

//----------------------------------------------------------------------------------------------
//  isHighlighted — whether a result row is the pair holding the given player
//  Params: r — the result row; plid — the player's pl_plid
//  Returns: true when either player of the pair is that player
//----------------------------------------------------------------------------------------------
function isHighlighted(r: ResultRow, plid: number): boolean {
  const match = r.plid === plid || r.partner_plid === plid
  return match
}

//----------------------------------------------------------------------------------------------
//  buildRoundLinks — the "Rounds in this event" entries: the rounds numbered 1, 2, 3 … in run
//  id order, then "Summary" when the event has one
//  Params: rounds — the event's sessions (getEventRounds, run id order); currentSeid — this
//          page's session; plidQuery — '?plid=…' to keep on the links, or ''
//  Returns: one entry per session, with its label, link and whether it is this page
//----------------------------------------------------------------------------------------------
function buildRoundLinks(rounds: EventRoundRow[], currentSeid: number, plidQuery: string) {
  const ordered = [...rounds.filter(r => r.se_is_summary !== true), ...rounds.filter(r => r.se_is_summary === true)]
  const links = ordered.map((r, i) => ({
    se_seid:   r.se_seid,
    label:     r.se_is_summary === true ? 'Summary' : String(i + 1),
    href:      `/session/${r.se_seid}${plidQuery}`,
    isCurrent: r.se_seid === currentSeid,
    showDot:   i < ordered.length - 1,
  }))
  return links
}
