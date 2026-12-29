'use client'

//==============================================================================================
//  1) DESCRIPTION
//    ResultsHistory — the Player History table, shared by the player page and the partnership
//    page (/player/<id>?partner=<id>), so both show the same columns, filters and Place.
//      useResultsHistoryFilters — the table's filter + paging state, saved in sessionStorage
//                                 under the key given, and the filtered rows
//      ResultsHistoryTable      — the table itself (filter row above each column, paging)
//      ExportAllButton          — "Export all data": every row given, every column, as CSV
//      resultScoreValue         — a result's score as a number, whatever its scoring type
//
//    Parameters (ResultsHistoryTable):
//      history     — what useResultsHistoryFilters returned
//      playerId    — the page's player (pl_plid): session links carry ?plid= for it
//      showPartner — false on the partnership page (every row has the same partner)
//
//    Parameters (ExportAllButton):
//      player   — the page's player (name and NZ number go on every line)
//      results  — every result to export (on-screen filters are ignored)
//      fileName — the download's file name
//
//  2) NOTES
//    The Run ID column and filter show only when NEXT_PUBLIC_APPENV_ISDEV is 'true' (local);
//    the export always has Run ID. The Summary column shows the badge on summary rows only,
//    and the "Bad data" badge on rows whose session is flagged (left out of the stats).
//    Dates show "12 Dec 2026" (the Day column has the weekday); the CSV keeps YYYY-MM-DD.
//
//  3) CHANGE HISTORY
//    2026-12-14 — new: moved out of PlayerPageClient so the partnership page can use it; one
//                 Score column in place of % / VP / XIMP; Place column; "Event" heading; Run ID
//                 only when ISDEV; row click by router with ?plid=; one "Export all data"
//    2026-12-29 — "Bad data" badge in the Summary column, and a Bad data column in the export
//==============================================================================================

import { useState, useEffect, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { StringMultiSelect, ClubSelect, EventTypeSelect } from '@/src/ui/shared/LookupSelects'
import { TableEmptyRow } from '@/src/ui/shared/TableEmptyRow'
import { FilterName } from '@/src/ui/shared/FilterName'
import { FilterDate } from '@/src/ui/shared/FilterDate'
import { FilterDayOfWeek } from '@/src/ui/shared/FilterDayOfWeek'
import { FilterIsSummary } from '@/src/ui/shared/FilterIsSummary'
import { FilterPlid } from '@/src/ui/shared/FilterPlid'
import { FilterRunId } from '@/src/ui/shared/FilterRunId'
import { BadDataBadge } from '@/src/ui/shared/BadDataBadge'
import { badDataReason } from '@/src/lib/isCountedResult'
import { ScoreTypeSelect, formatScoreValue } from '@/src/ui/shared/ScoreTypeSelects'
import { formatSessionDate } from '@/src/lib/formatSessionDate'
import MyPaginationFooter from 'rs7-shared/MyPaginationFooter'
import { MyButton } from 'rs7-shared/MyButton'
import { saveBackNav } from 'rs7-shared/useBackNav'
import { isSelectionFiltering, SELECTION_ALL, serializeSelection } from 'rs7-shared/isSelectionFiltering'
import {
  BACK_KEY, ROWS_PER_PAGE, SCORING_TYPES, TABLE_MIN_HEIGHT_PX,
  WIDTH_RUN_ID, WIDTH_DATE, WIDTH_DAY_OF_WEEK, WIDTH_PLID, WIDTH_NAME, WIDTH_CLUB, WIDTH_TOURNAMENT_TYPE,
  WIDTH_EVENT_TYPE, WIDTH_SCORING, WIDTH_IS_SUMMARY
} from '@/src/lib/constants'

export interface ResultRow {
  session_id:         number
  run_id:             number
  date:               string
  day_of_week:        string
  score_type:         string
  session_name:       string
  club:               string   // the club name (tcl_clubs.cl_club)
  club_nzb:           number
  tournament:         string
  event_type:         string
  is_summary:         boolean | null
  se_data_code:       string | null   // DATA_CODE_GOOD, or why the session is bad data; null not checked
  percentage:         number | null
  vp:                 number | null
  ximp:               number | null
  partner_id:         number
  partner_name:       string
  partner_player_nzb: number | null
  place:              number   // place in the session, ties shared (RANK)
  pairs:              number   // pairs in the session
}

const IS_DEV = process.env.NEXT_PUBLIC_APPENV_ISDEV === 'true'
const TOURNAMENT_TYPES = ['A', 'B', 'C']
const EXPORT_BUTTON_CLASS = 'text-xs rounded border border-gray-300 bg-white px-2 py-0.5 hover:bg-gray-50 text-gray-700 h-auto md:h-auto'

type SummaryFilter = 'all' | 'summary' | 'session'
type ScoreTypeFilter = 'all' | (typeof SCORING_TYPES)[number]

//----------------------------------------------------------------------------------------------
//  resultScoreValue — a result's score as a number: the % for MP, the VP or the XIMP figure
//  Params: r — the result row
//  Returns: the score
//----------------------------------------------------------------------------------------------
export function resultScoreValue(r: Pick<ResultRow, 'score_type' | 'percentage' | 'vp' | 'ximp'>): number {
  const raw = r.score_type === 'VP' ? r.vp : r.score_type === 'XIMP' ? r.ximp : r.percentage
  const value = parseFloat(String(raw ?? 0))
  return value
}

//----------------------------------------------------------------------------------------------
//  loadSaved — the parsed saved filter state for a storage key, or null when absent or
//  unparseable
//----------------------------------------------------------------------------------------------
function loadSaved(storageKey: string) {
  try { return JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') } catch { return null }
}

//----------------------------------------------------------------------------------------------
//  useResultsHistoryFilters — the history table's filter and paging state, restored from and
//  saved to sessionStorage under storageKey, plus the rows the filters leave
//  Params: results — every result of the page; storageKey — where to save the state
//  Returns: the state and setters, uniquePartners, filteredRows, hasFilter, clearFilters
//----------------------------------------------------------------------------------------------
export function useResultsHistoryFilters(results: ResultRow[], storageKey: string) {
  const restoredRef = useRef(false)
  const savedRef    = useRef<Record<string, unknown> | null>(null)

  const [filter_run_id,      setFilter_run_id]      = useState('')
  const [filter_date_from,   setFilter_date_from]   = useState('')
  const [filter_day_of_week, setFilter_day_of_week] = useState('')
  const [filter_plid,        setFilter_plid]        = useState<Set<number>>(new Set())
  const [filter_name,        setFilter_name]        = useState('')
  const [filter_club_nzb,    setFilter_club_nzb]    = useState<Set<string>>(new Set())
  const [clubOptions,        setClubOptions]        = useState<string[]>([])
  const [filter_tournament,  setFilter_tournament]  = useState<Set<string>>(new Set(TOURNAMENT_TYPES))
  const [filter_event_type,  setFilter_event_type]  = useState<Set<string>>(new Set())
  const [eventTypeOptions,   setEventTypeOptions]   = useState<string[]>([])
  const [filter_is_summary,  setFilter_is_summary]  = useState<SummaryFilter>('all')
  const [filter_score_type,  setFilter_score_type]  = useState<ScoreTypeFilter>('all')
  const [currentPage,        setCurrentPage]        = useState(1)
  const [itemsPerPage,       setItemsPerPage]       = useState(ROWS_PER_PAGE)

  // ── Restore from sessionStorage on mount (does NOT set restoredRef) ──
  useEffect(() => {
    const s = loadSaved(storageKey)
    savedRef.current = s
    if (s) {
      if (s.filter_run_id)      setFilter_run_id(s.filter_run_id as string)
      if (s.filter_date_from)   setFilter_date_from(s.filter_date_from as string)
      if (s.filter_day_of_week) setFilter_day_of_week(s.filter_day_of_week as string)
      if (s.filter_name)        setFilter_name(s.filter_name as string)
      if (Array.isArray(s.filter_tournament) && s.filter_tournament.length) setFilter_tournament(new Set(s.filter_tournament as string[]))
      if (s.filter_is_summary)  setFilter_is_summary(s.filter_is_summary as SummaryFilter)
      if (s.filter_score_type)  setFilter_score_type(s.filter_score_type as ScoreTypeFilter)
      if (s.currentPage)        setCurrentPage(s.currentPage as number)
      if (s.itemsPerPage)       setItemsPerPage(s.itemsPerPage as number)
    }
  }, [storageKey])

  // ── Save to sessionStorage on every filter change (guarded until after restore) ──
  useEffect(() => {
    if (!restoredRef.current) return
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({
        filter_run_id, filter_date_from, filter_day_of_week, filter_name,
        filter_tournament: serializeSelection([...filter_tournament], TOURNAMENT_TYPES.length),
        filter_club_nzb: serializeSelection([...filter_club_nzb], clubOptions.length),
        filter_event_type: serializeSelection([...filter_event_type], eventTypeOptions.length),
        filter_plid: serializeSelection([...filter_plid].map(String), new Set(results.map(r => r.partner_id)).size),
        filter_is_summary, filter_score_type, currentPage, itemsPerPage,
      }))
    } catch {}
  }, [storageKey, filter_run_id, filter_date_from, filter_day_of_week, filter_name,
      filter_tournament, filter_club_nzb, clubOptions.length, filter_event_type, eventTypeOptions.length, filter_plid, results,
      filter_is_summary, filter_score_type, currentPage, itemsPerPage])

  // ── Mark restoration complete (declared after save so save is blocked on first render) ──
  useEffect(() => {
    restoredRef.current = true
  }, [storageKey])

  const uniquePartners = useMemo(() => {
    const seen = new Map<number, { name: string; player_nzb: number | null; count: number }>()
    results.forEach(r => {
      const entry = seen.get(r.partner_id)
      if (entry) entry.count++
      else seen.set(r.partner_id, { name: r.partner_name, player_nzb: r.partner_player_nzb ?? null, count: 1 })
    })
    const partners = [...seen.entries()]
      .map(([plid, { name, player_nzb, count }]) => ({ plid, name, player_nzb, count }))
      .sort((a, b) => a.name.localeCompare(b.name))
    return partners
  }, [results])

  // Initialise partners to all on load, or restore saved subset
  useEffect(() => {
    const all = new Set(results.map(r => r.partner_id))
    const saved = savedRef.current?.filter_plid as string[] | typeof SELECTION_ALL | undefined
    if (Array.isArray(saved) && saved.length) {
      const valid = new Set(saved.map(Number).filter(id => all.has(id)))
      setFilter_plid(valid.size > 0 ? valid : all)
    } else {
      setFilter_plid(all)
    }
  }, [results])

  const filteredRows = useMemo(() => {
    let rows = [...results].sort((a, b) => (a.date > b.date ? -1 : 1))
    if (IS_DEV && filter_run_id) rows = rows.filter(r => String(r.run_id).includes(filter_run_id))
    if (filter_date_from)         rows = rows.filter(r => r.date.slice(0, 10) >= filter_date_from)
    if (filter_day_of_week)       rows = rows.filter(r => r.day_of_week === filter_day_of_week)
    if (filter_plid.size < uniquePartners.length)
                                  rows = rows.filter(r => filter_plid.has(r.partner_id))
    if (filter_score_type !== 'all') rows = rows.filter(r => r.score_type === filter_score_type)
    if (filter_name)              rows = rows.filter(r => r.session_name.toLowerCase().includes(filter_name.toLowerCase()))
    if (isSelectionFiltering([...filter_club_nzb], clubOptions.length))
                                  rows = rows.filter(r => filter_club_nzb.has(String(r.club_nzb)))
    if (isSelectionFiltering([...filter_tournament], TOURNAMENT_TYPES.length))
                                  rows = rows.filter(r => filter_tournament.has((r.tournament ?? '').match(/[ABC]$/i)?.[0]?.toUpperCase() ?? ''))
    if (isSelectionFiltering([...filter_event_type], eventTypeOptions.length))
                                  rows = rows.filter(r => filter_event_type.has(r.event_type))
    if (filter_is_summary === 'summary') rows = rows.filter(r => r.is_summary === true)
    if (filter_is_summary === 'session') rows = rows.filter(r => r.is_summary !== true)
    return rows
  }, [results, filter_run_id, filter_date_from, filter_day_of_week, filter_plid, uniquePartners.length,
      filter_score_type, filter_name, filter_club_nzb, clubOptions.length, filter_tournament,
      filter_event_type, eventTypeOptions.length, filter_is_summary])

  useEffect(() => { setCurrentPage(1) },
    [filter_run_id, filter_date_from, filter_day_of_week, filter_plid, filter_score_type, filter_name,
     filter_club_nzb, filter_tournament, filter_event_type, filter_is_summary])

  const hasFilter = !!((IS_DEV && filter_run_id) || filter_date_from || filter_day_of_week ||
    filter_name ||
    filter_plid.size < uniquePartners.length ||
    isSelectionFiltering([...filter_club_nzb], clubOptions.length) ||
    isSelectionFiltering([...filter_tournament], TOURNAMENT_TYPES.length) ||
    isSelectionFiltering([...filter_event_type], eventTypeOptions.length) ||
    filter_score_type !== 'all')

  //--------------------------------------------------------------------------------------------
  //  clearFilters — resets every history-table filter to its "no filter" state
  //--------------------------------------------------------------------------------------------
  function clearFilters() {
    setFilter_run_id('')
    setFilter_date_from(''); setFilter_day_of_week('')
    setFilter_plid(new Set(results.map(r => r.partner_id)))
    setFilter_name('')
    setFilter_club_nzb(new Set(clubOptions))
    setFilter_tournament(new Set(TOURNAMENT_TYPES))
    setFilter_event_type(new Set(eventTypeOptions))
    setFilter_score_type('all')
  }

  const history = {
    savedRef,
    filter_run_id, setFilter_run_id, filter_date_from, setFilter_date_from,
    filter_day_of_week, setFilter_day_of_week, filter_plid, setFilter_plid,
    filter_name, setFilter_name, filter_club_nzb, setFilter_club_nzb, setClubOptions,
    filter_tournament, setFilter_tournament, filter_event_type, setFilter_event_type, setEventTypeOptions,
    filter_is_summary, setFilter_is_summary, filter_score_type, setFilter_score_type,
    currentPage, setCurrentPage, itemsPerPage, setItemsPerPage,
    uniquePartners, filteredRows, hasFilter, clearFilters,
  }
  return history
}

export type ResultsHistoryState = ReturnType<typeof useResultsHistoryFilters>

export function ResultsHistoryTable({ history, playerId, showPartner }: {
  history: ResultsHistoryState
  playerId: number
  showPartner: boolean
}) {
  const router = useRouter()
  const h = history

  //
  //  The page's rows, ready to show: date without the weekday (Day column has it), Place as
  //  "3 / 14", Score formatted for its scoring type, the badge on summary rows only
  //
  const pageRows = h.filteredRows
    .slice((h.currentPage - 1) * h.itemsPerPage, h.currentPage * h.itemsPerPage)
    .map(r => ({
      ...r,
      dateText:  formatSessionDate(r.date, false),
      placeText: r.place ? `${r.place} / ${r.pairs}` : '—',
      scoreText: formatScoreValue(r.score_type, resultScoreValue(r)),
      isSummary: r.is_summary === true,
    }))
  const colSpan = 11 + (IS_DEV ? 1 : 0) - (showPartner ? 0 : 1)
  const isEmpty = h.filteredRows.length === 0
  const totalPages = Math.ceil(h.filteredRows.length / h.itemsPerPage)
  const showPaging = h.filteredRows.length > h.itemsPerPage

  return (
    <>
      <div className='overflow-x-auto' style={{ minHeight: TABLE_MIN_HEIGHT_PX }}>
        <table className='w-full text-sm'>
          <thead>
            <tr className='border-b border-gray-200'>
              {IS_DEV && <th className={`py-1.5 text-left text-xs text-gray-500 font-medium ${WIDTH_RUN_ID}`}>Run ID</th>}
              <th className={`py-1.5 text-left text-xs text-gray-500 font-medium ${WIDTH_DATE}`}>Date</th>
              <th className={`py-1.5 text-left text-xs text-gray-500 font-medium ${WIDTH_DAY_OF_WEEK}`}>Day</th>
              {showPartner && <th className={`py-1.5 text-left text-xs text-gray-500 font-medium ${WIDTH_PLID}`}>Partner</th>}
              <th className={`py-1.5 text-left text-xs text-gray-500 font-medium ${WIDTH_NAME}`}>Event</th>
              <th className={`py-1.5 text-left text-xs text-gray-500 font-medium ${WIDTH_CLUB}`}>Club</th>
              <th className={`py-1.5 text-left text-xs text-gray-500 font-medium ${WIDTH_TOURNAMENT_TYPE}`}>Tournament</th>
              <th className={`py-1.5 text-left text-xs text-gray-500 font-medium ${WIDTH_EVENT_TYPE}`}>Event Type</th>
              <th className={`py-1.5 text-left text-xs text-gray-500 font-medium ${WIDTH_SCORING}`}>Scoring</th>
              <th className={`py-1.5 text-left text-xs text-gray-500 font-medium ${WIDTH_IS_SUMMARY}`}>Summary</th>
              <th className='py-1.5 text-right text-xs text-gray-500 font-medium w-16'>Place</th>
              <th className='py-1.5 text-right text-xs text-gray-500 font-medium w-20'>Score</th>
            </tr>
            <tr className='border-b border-gray-100 bg-gray-50 align-top'>
              {IS_DEV && (
                <td className='py-1 pr-1'>
                  <FilterRunId value={h.filter_run_id} onChange={h.setFilter_run_id} />
                </td>
              )}
              <td className='py-1 pr-1'>
                <FilterDate value={h.filter_date_from} onChange={h.setFilter_date_from} />
              </td>
              <td className='py-1 pr-1'>
                <FilterDayOfWeek value={h.filter_day_of_week} onChange={h.setFilter_day_of_week} />
              </td>
              {showPartner && (
                <td className='py-1 pr-1'>
                  <FilterPlid players={h.uniquePartners} selected={h.filter_plid} onChange={h.setFilter_plid} />
                </td>
              )}
              <td className='py-1 pr-1'>
                <FilterName value={h.filter_name} onChange={h.setFilter_name} placeholder='Search…' />
              </td>
              <td className='py-1 pr-1'>
                <ClubSelect selected={h.filter_club_nzb} onChange={h.setFilter_club_nzb}
                  onOptionsLoaded={opts => {
                    h.setClubOptions(opts)
                    const saved = h.savedRef.current?.filter_club_nzb as string[] | typeof SELECTION_ALL | undefined
                    if (Array.isArray(saved) && saved.length) {
                      const valid = new Set(saved.filter(o => opts.includes(o)))
                      h.setFilter_club_nzb(valid.size > 0 ? valid : new Set(opts))
                    } else {
                      h.setFilter_club_nzb(new Set(opts))
                    }
                  }} />
              </td>
              <td className='py-1 pr-1'>
                <StringMultiSelect options={TOURNAMENT_TYPES} selected={h.filter_tournament} onChange={h.setFilter_tournament} />
              </td>
              <td className='py-1 pr-1'>
                <EventTypeSelect selected={h.filter_event_type} onChange={h.setFilter_event_type}
                  onOptionsLoaded={opts => {
                    h.setEventTypeOptions(opts)
                    const saved = h.savedRef.current?.filter_event_type as string[] | typeof SELECTION_ALL | undefined
                    if (Array.isArray(saved) && saved.length) {
                      const valid = new Set(saved.filter(o => opts.includes(o)))
                      h.setFilter_event_type(valid.size > 0 ? valid : new Set(opts))
                    } else {
                      h.setFilter_event_type(new Set(opts))
                    }
                  }} />
              </td>
              <td className='py-1 pr-1'>
                <ScoreTypeSelect value={h.filter_score_type} onChange={v => h.setFilter_score_type(v as ScoreTypeFilter)} includeAll />
              </td>
              <td className='py-1 pr-1'>
                <FilterIsSummary value={h.filter_is_summary} onChange={h.setFilter_is_summary} />
              </td>
              {/* Place, Score — no filter */}
              <td className='py-1' />
              <td className='py-1' />
            </tr>
          </thead>
          <tbody>
            {isEmpty ? (
              <TableEmptyRow colSpan={colSpan} message='No results match the current filters.' />
            ) : pageRows.map((r, i) => (
              <tr key={i}
                className='border-b border-gray-100 hover:bg-gray-50 cursor-pointer'
                onClick={() => {
                  saveBackNav(BACK_KEY)
                  router.push(`/session/${r.session_id}?plid=${playerId}`)
                }}
              >
                {IS_DEV && <td className='row-cell text-gray-400 text-xs font-mono'>{r.run_id}</td>}
                <td className='row-cell whitespace-nowrap'>{r.dateText}</td>
                <td className='row-cell text-gray-500'>{r.day_of_week}</td>
                {showPartner && (
                  <td className='row-cell'>
                    <Link href={`/player/${playerId}?partner=${r.partner_id}`}
                      className='text-blue-600 hover:underline'
                      onClick={e => { e.stopPropagation(); saveBackNav(BACK_KEY) }}>
                      {r.partner_name}
                    </Link>
                  </td>
                )}
                <td className='row-cell text-gray-500 text-xs'>{r.session_name}</td>
                <td className='row-cell text-gray-500 text-xs'>{r.club}</td>
                <td className='row-cell text-gray-500 text-xs'>{r.tournament}</td>
                <td className='row-cell text-gray-500 text-xs'>{r.event_type}</td>
                <td className='row-cell text-xs text-gray-500'>{r.score_type}</td>
                <td className='row-cell'>
                  {r.isSummary && <span className='rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700'>Summary</span>}
                  <BadDataBadge se_data_code={r.se_data_code} />
                </td>
                <td className='row-cell text-right text-xs text-gray-600 whitespace-nowrap'>{r.placeText}</td>
                <td className='row-cell text-right font-medium text-xs'>{r.scoreText}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showPaging && (
        <MyPaginationFooter
          totalPages={totalPages}
          statecurrentPage={h.currentPage}
          setStateCurrentPage={h.setCurrentPage}
          rowsPerPage={h.itemsPerPage}
          setRowsPerPage={v => { h.setItemsPerPage(v); h.setCurrentPage(1) }}
        />
      )}
    </>
  )
}

//----------------------------------------------------------------------------------------------
//  ExportAllButton — "Export all data": downloads every row given, every column, as CSV
//  Params: player — { pl_name, pl_player_nzb }; results — the rows; fileName — download name
//----------------------------------------------------------------------------------------------
export function ExportAllButton({ player, results, fileName }: {
  player: { pl_name: string; pl_player_nzb: number | null }
  results: ResultRow[]
  fileName: string
}) {
  const isDisabled = results.length === 0
  return (
    <MyButton onClick={exportAll} disabled={isDisabled} overrideClass={EXPORT_BUTTON_CLASS}>Export all data</MyButton>
  )

  //--------------------------------------------------------------------------------------------
  //  exportAll — builds the CSV and starts the download
  //--------------------------------------------------------------------------------------------
  function exportAll() {
    const csv = buildResultsCSV(player, results)
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url; a.download = fileName
    a.click(); URL.revokeObjectURL(url)
  }
}

//----------------------------------------------------------------------------------------------
//  buildResultsCSV — a CSV string, header + one line per result, with the player's name and
//  NZ number on every line; dates as YYYY-MM-DD
//  Params: player — { pl_name, pl_player_nzb }; rows — the results
//  Returns: the CSV text
//----------------------------------------------------------------------------------------------
function buildResultsCSV(player: { pl_name: string; pl_player_nzb: number | null }, rows: ResultRow[]): string {
  const header = ['Player', 'NZB#', 'Run ID', 'Date', 'Day', 'Partner', 'Partner NZB#', 'Event', 'Club',
    'Tournament', 'Event Type', 'Scoring', 'Summary', 'Bad data', 'Place', 'Pairs', 'Score']
  const dataRows = rows.map(r => [
    player.pl_name,
    player.pl_player_nzb ?? '',
    r.run_id,
    r.date.slice(0, 10),
    r.day_of_week,
    r.partner_name,
    r.partner_player_nzb ?? '',
    r.session_name,
    r.club,
    r.tournament,
    r.event_type,
    r.score_type,
    r.is_summary === true ? 'Summary' : r.is_summary === null ? '?' : 'Session',
    badDataReason(r.se_data_code),
    r.place ?? '',
    r.pairs ?? '',
    resultScoreValue(r).toFixed(2),
  ].map(csvField).join(','))
  const csv = [header.join(','), ...dataRows].join('\n')
  return csv
}

//----------------------------------------------------------------------------------------------
//  csvField — a CSV field, double-quote-escaped and quoted when it contains a comma, quote or
//  newline
//  Params: v — the value
//  Returns: the field text
//----------------------------------------------------------------------------------------------
function csvField(v: string | number | null | undefined): string {
  const s = String(v ?? '')
  const field = s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s
  return field
}
