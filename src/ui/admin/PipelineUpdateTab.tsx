'use client'

//==============================================================================================
//  1) DESCRIPTION
//    PipelineUpdateTab — the Pipeline page's Update tab: every step of a data update in one
//    place, in order (Start, AKBC, Tracked players, Finish, Check, Copy to production). It owns
//    no pipeline logic: its buttons call the same handlers as the other tabs.
//
//    Parameters:
//      refreshKey  — bumped by PipelineTable after every step; the figures are re-read
//      disabled    — a step is running, so both buttons are off
//      onStartRun  — PipelineTable's handleStartRun
//      starting    — Start Run is in progress
//      startError  — Start Run's last error, or null
//      onRunAll    — PipelineTable's runFinishPipeline
//      runningAll  — the Finish Run All is in progress
//      finishSteps — the Finish steps to show progress for, with their running / error state
//
//  2) NOTES
//    The figures are also re-read when the window regains focus, i.e. on coming back from the
//    nzbridge tab. A tracked click logs its totals row only at its end, so a last batch with
//    player rows but no totals row is a click still running or cut off.
//    Copy to production is text only, on purpose (user, 2026-12-24).
//
//  3) CHANGE HISTORY
//    2026-12-24 — new
//==============================================================================================

import { useState, useEffect } from 'react'
import MyBox from 'rs7-shared/MyBox'
import { MyButton } from 'rs7-shared/MyButton'
import { MyLink } from 'rs7-shared/MyLink'
import { getRecentRunIds, getPipelineRunStatus, type PipelineStatus } from '@/src/lib/actions/pipelineLog'
import type { BookmarkName } from '@/src/lib/actions/bookmarks'
import { getPipelineMaxDates, getAkbcDays } from '@/src/lib/actions/pipelineScrape'
import { NZB_ORIGIN } from '@/src/lib/constants'
import { UPDATE_STEPS, UPDATE_COPY_TEXT } from '@/src/ui/admin/pipelineHelp'
import CopyBookmarkButton from '@/src/ui/admin/CopyBookmarkButton'
import { formatPipDate } from '@/src/ui/admin/pipelineFormat'

export type FinishStep = { step: number; label: string; active: boolean; error: string | null }

type Figures = { akbcDate: string | null; akbcMissing: number; runs: PipelineStatus[] }

export default function PipelineUpdateTab({
  refreshKey, disabled, onStartRun, starting, startError, onRunAll, runningAll, finishSteps,
}: {
  refreshKey: number
  disabled: boolean
  onStartRun: () => void
  starting: boolean
  startError: string | null
  onRunAll: () => void
  runningAll: boolean
  finishSteps: FinishStep[]
}) {
  const [figures, setFigures] = useState<Figures | null>(null)
  const [error, setError] = useState('')

  useEffect(() => { loadFigures() }, [refreshKey])

  useEffect(() => {
    window.addEventListener('focus', loadFigures)
    return () => window.removeEventListener('focus', loadFigures)
  }, [])

  //----------------------------------------------------------------------------------------------
  //  loadFigures — re-reads the AKBC dates and the current (newest) run's log rows
  //----------------------------------------------------------------------------------------------
  async function loadFigures() {
    try {
      const [maxDates, days, runIds] = await Promise.all([getPipelineMaxDates(), getAkbcDays(), getRecentRunIds()])
      const runs = runIds.length > 0 ? await getPipelineRunStatus(runIds[0]) : []
      const akbcMissing = days.filter(d => d.searched === null).length
      setFigures({ akbcDate: maxDates.akbc, akbcMissing, runs })
      setError('')
    } catch (err) {
      setError(String(err))
    }
  }

  const runs = figures?.runs ?? []
  const startLabel = starting ? 'Running…' : 'Start Run'
  const runAllLabel = runningAll ? 'Running…' : 'Run All'
  const startRow = runs.find(r => r.pip_step === 0)
  const startText = startRow ? `Current run: ${startRow.pip_run_id}, started ${formatPipDate(startRow.pip_created)}` : ''
  const akbcText = figures ? `Latest date stored: ${figures.akbcDate ?? '—'}. Days not searched: ${figures.akbcMissing}` : ''
  const akbcClass = figures?.akbcMissing === 0 ? 'text-green-700' : 'text-orange-600'
  const trackedText = figures ? trackedClickText(runs) : ''
  const finishRows = finishSteps.map(s => {
    const doneTimes = runs.filter(r => r.pip_step === s.step).map(r => new Date(r.pip_created).getTime())
    const doneText = doneTimes.length > 0 ? `Done ${formatPipDate(new Date(Math.max(...doneTimes)).toISOString())}` : 'Not run yet in this run'
    const doneClass = doneTimes.length > 0 ? 'text-green-700' : 'text-gray-500'
    const text = s.active ? 'Running…' : s.error ?? doneText
    const textClass = s.active ? 'text-blue-600' : s.error ? 'text-red-600' : doneClass
    const row = { label: s.label, text, textClass }
    return row
  })

  return (
    <div className='max-w-4xl'>
      {error && <p className='text-xs text-red-600 mb-2'>{error}</p>}

      <UpdateStep num={1} title={UPDATE_STEPS.start.title} text={UPDATE_STEPS.start.text}>
        <MyButton onClick={onStartRun} disabled={disabled}>{startLabel}</MyButton>
        <span className='text-xs text-gray-600'>{startText}</span>
        {startError && <span className='text-xs text-red-600'>{startError}</span>}
      </UpdateStep>

      <UpdateStep num={2} title={UPDATE_STEPS.akbc.title} text={UPDATE_STEPS.akbc.text}>
        <BookmarkControls bookmark='akbc' />
        <span className={`text-xs ${akbcClass}`}>{akbcText}</span>
      </UpdateStep>

      <UpdateStep num={3} title={UPDATE_STEPS.tracked.title} text={UPDATE_STEPS.tracked.text}>
        <BookmarkControls bookmark='tracked' />
        <span className='text-xs text-gray-600'>{trackedText}</span>
      </UpdateStep>

      <UpdateStep num={4} title={UPDATE_STEPS.finish.title} text={UPDATE_STEPS.finish.text}>
        <MyButton onClick={onRunAll} disabled={disabled}>{runAllLabel}</MyButton>
        {finishRows.map(row => (
          <span key={row.label} className='text-xs text-gray-600'>
            {row.label}: <span className={row.textClass}>{row.text}</span>
          </span>
        ))}
      </UpdateStep>

      <UpdateStep num={5} title={UPDATE_STEPS.check.title} text={UPDATE_STEPS.check.text}>
        <MyLink href={{ reference: 'home', pathname: '/' }} target='_blank' rel='noopener noreferrer'>Open Home ↗</MyLink>
        <MyLink href={{ reference: 'rankings', pathname: '/', query: { tab: 'rankings' } }} target='_blank' rel='noopener noreferrer'>Open Rankings ↗</MyLink>
      </UpdateStep>

      <UpdateStep num={6} title='Copy to production' text={UPDATE_COPY_TEXT} />
    </div>
  )
}

//----------------------------------------------------------------------------------
//  UpdateStep — one numbered step: its title, instructions, then its controls and figures
//  Params:
//    num, title, text — the step's number, heading and instructions
//    children         — buttons and figures; none for a text-only step
//----------------------------------------------------------------------------------
function UpdateStep({ num, title, text, children }: { num: number; title: string; text: string; children?: React.ReactNode }) {
  const heading = `${num}. ${title}`
  return (
    <MyBox title={heading} className='bg-white' titleClass='text-sm font-bold mb-1'>
      <p className='text-sm text-gray-700'>{text}</p>
      {children && <div className='flex flex-wrap items-center gap-3 mt-2'>{children}</div>}
    </MyBox>
  )
}

//----------------------------------------------------------------------------------
//  BookmarkControls — steps 2 and 3: "Open nzbridge" (new browser tab) and "Copy bookmark",
//  which is only needed when first setting the bookmark up
//  Params:  bookmark — 'akbc' or 'tracked'
//----------------------------------------------------------------------------------
function BookmarkControls({ bookmark }: { bookmark: BookmarkName }) {
  const [copyError, setCopyError] = useState('')
  return (
    <>
      <MyLink href={{ reference: 'nzbridge', pathname: NZB_ORIGIN }} target='_blank' rel='noopener noreferrer'>
        Open nzbridge ↗
      </MyLink>
      <span className='inline-flex items-center gap-1 text-xs text-gray-500'>
        First time only:
        <CopyBookmarkButton bookmark={bookmark} onError={setCopyError} />
        then paste it as the bookmark's URL
      </span>
      {copyError && <span className='text-xs text-red-600'>{copyError}</span>}
    </>
  )
}

//----------------------------------------------------------------------------------
//  trackedClickText — what the newest tracked click of a run did
//  Params:  runs — the run's log rows
//  Returns: the click's totals, or that there was none, or that it has not finished
//----------------------------------------------------------------------------------
function trackedClickText(runs: PipelineStatus[]): string {
  const trackedRuns = runs.filter(r => r.pip_step === 2)
  if (trackedRuns.length === 0) return 'No click yet in this run'
  const lastBatch = Math.max(...trackedRuns.map(r => r.pip_batch))
  const batchRuns = trackedRuns.filter(r => r.pip_batch === lastBatch)
  const totals = batchRuns.find(r => r.pip_sub_sub === null)
  const text = totals
    ? `Last click: ${totals.pip_step_name}, finished ${formatPipDate(totals.pip_created)}`
    : `Last click: still running or cut off, ${batchRuns.length} players checked. If the box is gone, click the bookmark again`
  return text
}
