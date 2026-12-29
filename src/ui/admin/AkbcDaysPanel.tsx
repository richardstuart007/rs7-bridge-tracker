'use client'

//==============================================================================================
//  1) DESCRIPTION
//    AkbcDaysPanel — the History tab's AKBC days: every day since the first one searched, or only
//    those not searched yet, with the sessions stored and when the day was last searched.
//
//    Parameters:
//      refreshKey — the days are re-read when it changes
//
//  2) NOTES
//    Shows only what was done; days are loaded with the bookmark (Scrape tab, step 2).
//
//  3) CHANGE HISTORY
//    2026-12-29 — new: from PipelineTable's AkbcDaysTable; lists the unsearched days unless
//                 "Show all days" is on
//    2026-12-29 — "Show all days" is on by default; holds the gap fill settings (AkbcGapFill)
//    2026-12-29 — a page at a time; no box, as it is a tab of its own
//    2026-12-29 — gap fill removed; one count, "Days not searched"; "Show all days" is above
//                 the Sessions stored column
//==============================================================================================

import { useState, useEffect } from 'react'
import MyPaginationFooter from 'rs7-shared/MyPaginationFooter'
import { MyToggle } from 'rs7-shared/MyToggle'
import { getAkbcDays, type AkbcDay } from '@/src/lib/actions/pipelineScrape'
import { ROWS_PER_PAGE } from '@/src/lib/constants'
import { formatSessionDate } from '@/src/lib/formatSessionDate'
import { formatPipDate } from '@/src/ui/admin/pipelineFormat'
import { TableEmptyRow } from '@/src/ui/shared/TableEmptyRow'

export default function AkbcDaysPanel({ refreshKey }: { refreshKey: number }) {
  const [days, setDays] = useState<AkbcDay[]>([])
  const [loaded, setLoaded] = useState(false)
  const [showAll, setShowAll] = useState(true)
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(ROWS_PER_PAGE)
  const [error, setError] = useState('')

  useEffect(() => { loadDays() }, [refreshKey])

  //----------------------------------------------------------------------------------------------
  //  loadDays — re-reads the days
  //----------------------------------------------------------------------------------------------
  async function loadDays() {
    try {
      const akbcDays = await getAkbcDays()
      setDays(akbcDays)
      setLoaded(true)
      setError('')
    } catch (err) {
      setError(String(err))
    }
  }

  //----------------------------------------------------------------------------------------------
  //  handleRowsPerPage — changes the page size and goes back to the first page
  //  Params: value — rows on a page
  //----------------------------------------------------------------------------------------------
  function handleRowsPerPage(value: number) {
    setRowsPerPage(value)
    setPage(1)
  }

  //----------------------------------------------------------------------------------------------
  //  handleShowAll — lists every day or only those not searched, from the first page
  //  Params: value — true for every day
  //----------------------------------------------------------------------------------------------
  function handleShowAll(value: boolean) {
    setShowAll(value)
    setPage(1)
  }

  const notSearched = days.filter(d => d.searched === null)
  const countText = loaded ? `Days not searched: ${notSearched.length}` : 'Loading…'
  const shownDays = showAll ? days : notSearched
  const isEmpty = shownDays.length === 0
  //
  //  The list can get shorter while a later page is open, so the page is kept within it
  //
  const totalPages = Math.max(1, Math.ceil(shownDays.length / rowsPerPage))
  const currentPage = Math.min(page, totalPages)
  const pageRows = shownDays.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage)
  const rows = pageRows.map(d => {
    const status = d.searched === null ? 'Not searched' : d.sessions === 0 ? 'No sessions' : 'Searched'
    const statusClass = d.searched === null ? 'text-orange-600' : 'text-gray-500'
    const row = {
      day: d.day, dateText: formatSessionDate(d.day), sessions: d.sessions, status,
      statusClass: `px-2 row-cell ${statusClass}`,
      searchedText: d.searched !== null ? formatPipDate(d.searched) : '—'
    }
    return row
  })

  return (
    <div>
      <div className='flex items-center gap-4 mb-2 text-xs text-gray-600'>
        <span>{countText}</span>
        {error && <span className='text-red-600'>{error}</span>}
      </div>
      {loaded && (
        <div className='overflow-x-auto'>
          <table className='text-xs'>
            <thead>
              <tr className='text-gray-600'>
                <th></th>
                <th className='font-normal px-2 py-1 text-right'>
                  <span className='inline-flex items-center gap-1'>
                    Show all days
                    <MyToggle inputName='akbc_show_all' inputValue={showAll} onChange={e => handleShowAll(e.target.checked)} />
                  </span>
                </th>
                <th></th>
                <th></th>
              </tr>
              <tr className='text-left text-gray-400'>
                <th className='font-medium px-2 py-1'>Date</th>
                <th className='font-medium px-2 py-1 text-right'>Sessions stored</th>
                <th className='font-medium px-2 py-1'>Last searched</th>
                <th className='font-medium px-2 py-1'>Status</th>
              </tr>
            </thead>
            <tbody>
              {isEmpty && <TableEmptyRow colSpan={4} message='Every day has been searched.' />}
              {rows.map(row => (
                <tr key={row.day} className='border-t border-gray-50'>
                  <td className='px-2 row-cell text-gray-800'>{row.dateText}</td>
                  <td className='px-2 row-cell text-right'>{row.sessions}</td>
                  <td className='px-2 row-cell text-gray-500'>{row.searchedText}</td>
                  <td className={row.statusClass}>{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {loaded && (
        <MyPaginationFooter
          totalPages={totalPages} statecurrentPage={currentPage} setStateCurrentPage={setPage}
          rowsPerPage={rowsPerPage} setRowsPerPage={handleRowsPerPage} totalRows={shownDays.length}
        />
      )}
    </div>
  )
}
