'use client'

//==============================================================================================
//  1) DESCRIPTION
//    PartnersTable — a player's partners, one row each: sessions together, average and last
//    played, for the chosen scoring type. Click a heading to sort, click a row to open the
//    partnership page.
//
//    Parameters:
//      results  — the player's result rows (every scoring type, already loaded by the page)
//      playerId — the player whose partners these are
//
//  2) NOTES
//    Summary and bad-data sessions are left out, as they are in ta1_player_stats / ta2_partner_stats, so the
//    figures agree with the partnership page.
//
//  3) CHANGE HISTORY
//    2026-12-12 — club by number: the club filter holds cl_club_nzb and matches each row's
//                 club_nzb; data dictionary names (score_type, partner_player_nzb, player_nzb)
//    2026-12-13 — one row per partner, worked out from the player's own results; was a list of
//                 every session (the same rows as Player History) fetched partner by partner.
//                 Filters, graph and CSV export removed (Player History has them). Parameter
//                 `partners` replaced by `results`
//    2026-12-14 — "Last played" as "Sat 12 Dec 2026"; rows use row-cell
//    2026-12-29 — sessions flagged as bad data left out
//==============================================================================================

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import MyPaginationFooter from 'rs7-shared/MyPaginationFooter'
import { MyButton } from 'rs7-shared/MyButton'
import { saveBackNav } from 'rs7-shared/useBackNav'
import { BACK_KEY, ROWS_PER_PAGE, SCORING_TYPES } from '@/src/lib/constants'
import { TableEmptyRow } from '@/src/ui/shared/TableEmptyRow'
import { formatSessionDate } from '@/src/lib/formatSessionDate'
import { isCountedResult } from '@/src/lib/isCountedResult'
import { ScoreTypeToggle, formatScoreValue, scoreTypeAvgLabel, mostPlayedScoreType } from '@/src/ui/shared/ScoreTypeSelects'

type ResultRow = {
  date:               string
  score_type:         string
  is_summary:         boolean | null
  se_data_code:       string | null
  percentage:         number | null
  vp:                 number | null
  ximp:               number | null
  partner_id:         number
  partner_name:       string
  partner_player_nzb: number | null
}

type PartnerRow = {
  partner_id:         number
  partner_name:       string
  partner_player_nzb: number | null
  sessions:           number
  score_avg:          number
  last_date:          string
}

type SortKey = 'partner_name' | 'sessions' | 'score_avg' | 'last_date'

export default function PartnersTable({ results, playerId }: { results: ResultRow[]; playerId: number }) {
  const router = useRouter()
  const [score_type, setScore_type] = useState<(typeof SCORING_TYPES)[number]>(() => mostPlayedScoreType(results))
  const [sortKey, setSortKey] = useState<SortKey>('sessions')
  const [sortDesc, setSortDesc] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(ROWS_PER_PAGE)

  const partners = useMemo(() => buildPartners(results, score_type), [results, score_type])
  const sorted = useMemo(() => {
    const ascending = [...partners].sort((a, b) => comparePartners(a, b, sortKey))
    const ordered = sortDesc ? ascending.reverse() : ascending
    return ordered
  }, [partners, sortKey, sortDesc])

  //
  //  The page of rows shown, with each figure formatted
  //
  const rows = sorted.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage).map(p => ({
    partner_id:   p.partner_id,
    partner_name: p.partner_name,
    player_nzb:   p.partner_player_nzb || '—',
    sessions:     p.sessions,
    average:      formatScoreValue(score_type, p.score_avg),
    last_date:    formatSessionDate(p.last_date)
  }))
  const arrow = sortDesc ? ' ▼' : ' ▲'
  const isEmpty = sorted.length === 0
  const showPagination = sorted.length > itemsPerPage
  const totalPages = Math.ceil(sorted.length / itemsPerPage)
  const avgLabel = scoreTypeAvgLabel(score_type)
  const emptyMessage = `No ${score_type} sessions recorded.`

  return (
    <div className='space-y-3'>
      <div className='flex items-center gap-3'>
        <h2 className='text-base font-semibold text-gray-800'>
          Partners
          <span className='ml-2 text-xs font-normal text-gray-400'>{sorted.length}</span>
        </h2>
        <ScoreTypeToggle value={score_type} onChange={changeScoreType} />
      </div>
      <table className='w-full max-w-3xl text-sm'>
        <thead>
          <tr className='border-b border-gray-200'>
            <th className='py-1.5 text-left'>{sortHeading('partner_name', 'Partner', 'justify-start')}</th>
            <th className='py-1.5 text-right text-xs text-gray-500 font-medium'>NZ#</th>
            <th className='py-1.5 text-right'>{sortHeading('sessions', 'Sessions', 'justify-end')}</th>
            <th className='py-1.5 text-right'>{sortHeading('score_avg', avgLabel, 'justify-end')}</th>
            <th className='py-1.5 text-right'>{sortHeading('last_date', 'Last played', 'justify-end')}</th>
          </tr>
        </thead>
        <tbody>
          {isEmpty && <TableEmptyRow colSpan={5} message={emptyMessage} />}
          {rows.map(r => (
            <tr key={r.partner_id} className='border-b border-gray-100 hover:bg-gray-50 cursor-pointer'
              onClick={() => openPartnership(r.partner_id)}>
              <td className='row-cell font-medium text-blue-600'>{r.partner_name}</td>
              <td className='row-cell text-right text-xs text-gray-500'>{r.player_nzb}</td>
              <td className='row-cell text-right text-gray-600'>{r.sessions}</td>
              <td className='row-cell text-right font-medium'>{r.average}</td>
              <td className='row-cell text-right text-gray-600'>{r.last_date}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {showPagination && (
        <MyPaginationFooter
          totalPages={totalPages}
          statecurrentPage={currentPage}
          setStateCurrentPage={setCurrentPage}
          rowsPerPage={itemsPerPage}
          setRowsPerPage={changeRowsPerPage}
        />
      )}
    </div>
  )

  //----------------------------------------------------------------------------------------------
  //  changeScoreType — switches the scoring type and goes back to page 1
  //  Params: value — the new scoring type
  //----------------------------------------------------------------------------------------------
  function changeScoreType(value: (typeof SCORING_TYPES)[number]) {
    setScore_type(value)
    setCurrentPage(1)
  }

  //----------------------------------------------------------------------------------------------
  //  sortHeading — a clickable column heading, with an arrow on the sorted column
  //  Params: key — the column; label — its text; align — the flex justify class
  //  Returns: the heading button
  //----------------------------------------------------------------------------------------------
  function sortHeading(key: SortKey, label: string, align: string) {
    const text = key === sortKey ? `${label}${arrow}` : label
    const cls = `w-full ${align} h-auto md:h-auto px-0 md:px-0 text-xs font-medium text-gray-500 hover:text-gray-900 bg-transparent hover:bg-transparent`
    return <MyButton type='button' onClick={() => sortBy(key)} overrideClass={cls}>{text}</MyButton>
  }

  //----------------------------------------------------------------------------------------------
  //  sortBy — sorts by a column, or reverses it if already sorted by it. Names start A to Z;
  //  figures and dates start with the highest
  //  Params: key — the column
  //----------------------------------------------------------------------------------------------
  function sortBy(key: SortKey) {
    const nextDesc = key === sortKey ? !sortDesc : key !== 'partner_name'
    setSortKey(key)
    setSortDesc(nextDesc)
    setCurrentPage(1)
  }

  //----------------------------------------------------------------------------------------------
  //  openPartnership — goes to this player's partnership page with one partner
  //  Params: partner_id — the partner's pl_plid
  //----------------------------------------------------------------------------------------------
  function openPartnership(partner_id: number) {
    saveBackNav(BACK_KEY)
    router.push(`/player/${playerId}?partner=${partner_id}`)
  }

  //----------------------------------------------------------------------------------------------
  //  changeRowsPerPage — sets the page size and goes back to page 1
  //  Params: value — rows per page
  //----------------------------------------------------------------------------------------------
  function changeRowsPerPage(value: number) {
    setItemsPerPage(value)
    setCurrentPage(1)
  }
}

//----------------------------------------------------------------------------------
//  buildPartners — groups one scoring type's results (summaries and bad data excluded) by partner
//  Params: results — the player's results; score_type — the scoring type to use
//  Returns: one row per partner
//----------------------------------------------------------------------------------
function buildPartners(results: ResultRow[], score_type: string): PartnerRow[] {
  const byPartner = new Map<number, PartnerRow & { total: number }>()
  results
    .filter(r => r.score_type === score_type && isCountedResult(r))
    .forEach(r => {
      const value = Number(r.percentage ?? r.vp ?? r.ximp ?? 0)
      const entry = byPartner.get(r.partner_id) ?? {
        partner_id: r.partner_id, partner_name: r.partner_name, partner_player_nzb: r.partner_player_nzb,
        sessions: 0, score_avg: 0, last_date: '', total: 0
      }
      entry.sessions += 1
      entry.total += value
      if (r.date > entry.last_date) entry.last_date = r.date
      byPartner.set(r.partner_id, entry)
    })
  const partners = [...byPartner.values()].map(({ total, ...p }) => ({ ...p, score_avg: total / p.sessions }))
  return partners
}

//----------------------------------------------------------------------------------
//  comparePartners — ascending order of two partner rows by one column
//  Params: a, b — the rows; key — the column
//  Returns: negative, 0 or positive, as Array.sort expects
//----------------------------------------------------------------------------------
function comparePartners(a: PartnerRow, b: PartnerRow, key: SortKey): number {
  const left = a[key]
  const right = b[key]
  const order = typeof left === 'number' && typeof right === 'number'
    ? left - right
    : String(left).localeCompare(String(right))
  return order
}
