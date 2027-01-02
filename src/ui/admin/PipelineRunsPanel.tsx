'use client'

//==============================================================================================
//  1) DESCRIPTION
//    PipelineRunsPanel — the History tab's list of every logged job of every pipeline run, newest
//    first, a page at a time.
//
//    Parameters:
//      refreshKey — the page shown is re-read when it changes
//
//  3) CHANGE HISTORY
//    2026-12-29 — new: replaces PipelineTable's per-run Summary and its run picker
//    2026-12-29 — no box, as it is a tab of its own
//==============================================================================================

import { useState, useEffect, Fragment } from 'react'
import { MyButton } from 'rs7-shared/MyButton'
import MyPaginationFooter from 'rs7-shared/MyPaginationFooter'
import { getPipelineRunsPaged, getPipelineRunPlayers } from '@/src/lib/actions/pipelineHistory'
import type { PipelineStatus } from '@/src/lib/actions/pipelineLog'
import { ROWS_PER_PAGE } from '@/src/lib/constants'
import { formatPipDate, PIPELINE_STEP_LABELS } from '@/src/ui/admin/pipelineFormat'
import { PIPELINE_STEPS } from '@/src/lib/constants'

export default function PipelineRunsPanel({ refreshKey }: { refreshKey: number }) {
  const [rows, setRows] = useState<PipelineStatus[]>([])
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(ROWS_PER_PAGE)
  const [totalPages, setTotalPages] = useState(0)
  const [totalRows, setTotalRows] = useState(0)
  const [playersByJob, setPlayersByJob] = useState<Record<number, PipelineStatus[]>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    //
    //  ignore — a slower answer for a page already left must not replace the newer one
    //
    let ignore = false
    async function load() {
      try {
        const paged = await getPipelineRunsPaged(page, rowsPerPage)
        if (ignore) return
        setRows(paged.rows)
        setTotalPages(paged.totalPages)
        setTotalRows(paged.totalRows)
        setError('')
      } catch (err) {
        if (!ignore) setError(String(err))
      }
    }
    load()
    return () => { ignore = true }
  }, [page, rowsPerPage, refreshKey])

  //----------------------------------------------------------------------------------------------
  //  handleToggle — opens (reads) or closes the players under a tracked players click
  //  Params: job — the click's row
  //----------------------------------------------------------------------------------------------
  async function handleToggle(job: PipelineStatus) {
    if (playersByJob[job.pip_pipid]) {
      const { [job.pip_pipid]: _closed, ...others } = playersByJob
      setPlayersByJob(others)
      return
    }
    try {
      const players = await getPipelineRunPlayers(job.pip_run_id, job.pip_batch, job.pip_sub_step)
      setPlayersByJob(prev => ({ ...prev, [job.pip_pipid]: players }))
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

  const showFooter = totalRows > 0
  const jobs = rows.map(r => {
    const players = playersByJob[r.pip_pipid]
    const job = {
      ...jobCells(r), row: r,
      canOpen: r.pip_step === PIPELINE_STEPS.tracked,
      icon: players ? '▼' : '▶',
      players: (players ?? []).map(jobCells),
      noPlayers: players !== undefined && players.length === 0
    }
    return job
  })

  return (
    <>
      {error && <p className='text-xs text-red-600'>{error}</p>}
      <div className='overflow-x-auto'>
        <table className='w-full text-xs'>
          <thead>
            <tr className='text-left text-gray-400'>
              <th className='font-medium px-2 py-1'>Run</th>
              <th className='font-medium px-2 py-1'>Step</th>
              <th className='font-medium px-2 py-1'>Job</th>
              <th className='font-medium px-2 py-1'>When</th>
              <th className='font-medium px-2 py-1 text-right'>Records in</th>
              <th className='font-medium px-2 py-1 text-right'>Records out</th>
              <th className='font-medium px-2 py-1 text-right'>Seconds</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map(job => (
              <Fragment key={job.pipid}>
                <tr className='border-t border-gray-100'>
                  <td className='px-2 row-cell text-gray-500'>{job.run_id}</td>
                  <td className='px-2 row-cell text-gray-800'>{job.step}</td>
                  <td className='px-2 row-cell text-gray-800'>
                    {job.canOpen && (
                      <MyButton type='button' onClick={() => handleToggle(job.row)}
                        overrideClass='inline-flex h-auto md:h-auto px-0 md:px-0 mr-1 text-xs text-gray-500 hover:text-gray-700 bg-transparent hover:bg-transparent'>
                        {job.icon}
                      </MyButton>
                    )}
                    {job.name}
                  </td>
                  <td className='px-2 row-cell text-gray-500'>{job.when}</td>
                  <td className='px-2 row-cell text-right'>{job.input}</td>
                  <td className='px-2 row-cell text-right'>{job.output}</td>
                  <td className='px-2 row-cell text-right'>{job.seconds}</td>
                </tr>
                {job.noPlayers && (
                  <tr className='bg-gray-50'><td colSpan={7} className='px-2 row-cell pl-8 text-gray-400'>No players logged</td></tr>
                )}
                {job.players.map(player => (
                  <tr key={player.pipid} className='border-t border-gray-50 bg-gray-50'>
                    <td colSpan={2}></td>
                    <td className='px-2 row-cell pl-8 text-gray-600'>{player.name}</td>
                    <td className='px-2 row-cell text-gray-500'>{player.when}</td>
                    <td></td>
                    <td className='px-2 row-cell text-right'>{player.output}</td>
                    <td className='px-2 row-cell text-right'>{player.seconds}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {showFooter && (
        <MyPaginationFooter
          totalPages={totalPages} statecurrentPage={page} setStateCurrentPage={setPage}
          rowsPerPage={rowsPerPage} setRowsPerPage={handleRowsPerPage} totalRows={totalRows}
        />
      )}
    </>
  )
}

//----------------------------------------------------------------------------------------------
//  jobCells — a log row's values as shown in the table
//  Params:  row — the log row
//  Returns: the display texts, plus pipid as the row's key
//----------------------------------------------------------------------------------------------
function jobCells(row: PipelineStatus) {
  const cells = {
    pipid: row.pip_pipid,
    run_id: row.pip_run_id,
    step: PIPELINE_STEP_LABELS[row.pip_step] ?? String(row.pip_step),
    name: row.pip_step_name,
    when: formatPipDate(row.pip_created),
    input: row.pip_input_recs.toLocaleString(),
    output: row.pip_output_recs.toLocaleString(),
    seconds: Math.round(row.pip_duration_ms / 1000).toLocaleString()
  }
  return cells
}
