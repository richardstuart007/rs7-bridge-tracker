'use client'

//==============================================================================================
//  1) DESCRIPTION
//    TrackedPlayersPanel — the History tab's tracked players: when each was last checked, the
//    sessions on their nzbridge page and how many of those were missing at that check.
//
//    Parameters:
//      refreshKey — the players are re-read when it changes
//
//  3) CHANGE HISTORY
//    2026-12-29 — new
//    2026-12-29 — a page at a time; no box, as it is a tab of its own
//==============================================================================================

import { useState, useEffect } from 'react'
import MyPaginationFooter from 'rs7-shared/MyPaginationFooter'
import { getTrackedChecks, type TrackedCheck } from '@/src/lib/actions/pipelineHistory'
import { ROWS_PER_PAGE } from '@/src/lib/constants'
import { formatPipDate } from '@/src/ui/admin/pipelineFormat'

export default function TrackedPlayersPanel({ refreshKey }: { refreshKey: number }) {
  const [checks, setChecks] = useState<TrackedCheck[]>([])
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(ROWS_PER_PAGE)
  const [error, setError] = useState('')

  useEffect(() => { loadChecks() }, [refreshKey])

  //----------------------------------------------------------------------------------------------
  //  loadChecks — re-reads the players
  //----------------------------------------------------------------------------------------------
  async function loadChecks() {
    try {
      const trackedChecks = await getTrackedChecks()
      setChecks(trackedChecks)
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

  const showTable = checks.length > 0
  //
  //  The list can get shorter while a later page is open, so the page is kept within it
  //
  const totalPages = Math.max(1, Math.ceil(checks.length / rowsPerPage))
  const currentPage = Math.min(page, totalPages)
  const pageRows = checks.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage)
  const rows = pageRows.map(c => {
    const row = {
      plid: c.pl_plid, name: c.pl_name,
      checkedText: c.pip_created !== null ? formatPipDate(c.pip_created) : 'Never',
      onPageText: c.on_page ?? '—',
      missingText: c.missing ?? '—'
    }
    return row
  })

  return (
    <div>
      {error && <p className='text-xs text-red-600'>{error}</p>}
      <div className='overflow-x-auto'>
        <table className='text-xs'>
          <thead>
            <tr className='text-left text-gray-400'>
              <th className='font-medium px-2 py-1'>Player</th>
              <th className='font-medium px-2 py-1'>Last checked</th>
              <th className='font-medium px-2 py-1 text-right'>Sessions on their page</th>
              <th className='font-medium px-2 py-1 text-right'>Missing then</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.plid} className='border-t border-gray-50'>
                <td className='px-2 row-cell text-gray-800'>{row.name}</td>
                <td className='px-2 row-cell text-gray-500'>{row.checkedText}</td>
                <td className='px-2 row-cell text-right'>{row.onPageText}</td>
                <td className='px-2 row-cell text-right'>{row.missingText}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showTable && (
        <MyPaginationFooter
          totalPages={totalPages} statecurrentPage={currentPage} setStateCurrentPage={setPage}
          rowsPerPage={rowsPerPage} setRowsPerPage={handleRowsPerPage} totalRows={checks.length}
        />
      )}
    </div>
  )
}
