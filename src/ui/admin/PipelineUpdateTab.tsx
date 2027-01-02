'use client'

//==============================================================================================
//  1) DESCRIPTION
//    PipelineUpdateTab — the Pipeline page's Scrape tab: every step of a data update in one
//    place, in order (Start, AKBC, Tracked players, Statistics, Copy to production). It owns
//    no pipeline logic: its buttons call PipelineTable's handlers.
//
//    Parameters:
//      refreshKey  — bumped by PipelineTable after every step; the figures are re-read
//      disabled    — a step is running, so both buttons are off
//      onStartRun  — PipelineTable's handleStartRun
//      starting    — Start Run is in progress
//      startError  — Start Run's last error, or null
//      onRunAll    — PipelineTable's handleRunAll
//      runningAll  — the Finish Run All is in progress
//      finishSteps — the Finish steps to show progress for, with their running / error state
//
//  2) NOTES
//    The figures are also re-read when the window regains focus, i.e. on coming back from the
//    nzbridge tab. A tracked click logs its totals row only at its end, so a last batch with
//    player rows but no totals row is a click still running or cut off.
//    "Players not checked" counts from the last Start Run.
//    Copy to production is text only, on purpose (user, 2026-12-24).
//
//  3) CHANGE HISTORY
//    2026-12-24 — new
//    2026-12-29 — one-line summaries (the full text is on the Help page), lower buttons, no Check
//                 step; Copy bookmark removed; step 3 shows the latest date stored
//    2026-12-29 — "Days not searched" counts only the days after the last one searched; step 3's
//                 line says when it was last scraped, players checked and new sessions
//    2026-12-29 — shown as "Scrape"; steps 2 and 3 show the same three figures (Updated, Latest
//                 session, days / players still to do); step 4 without a summary, one line per result
//==============================================================================================

import { useState, useEffect } from 'react'
import MyBox from 'rs7-shared/MyBox'
import { MyButton } from 'rs7-shared/MyButton'
import { MyLink } from 'rs7-shared/MyLink'
import { resolvePipRunId, getPipelineRunStatus, type PipelineStatus } from '@/src/lib/actions/pipelineLog'
import { getPipelineMaxDates, getAkbcDays } from '@/src/lib/actions/pipelineScrape'
import { getTrackedChecks } from '@/src/lib/actions/pipelineHistory'
import { akbcDaysToSearch } from '@/src/lib/akbcDaysToSearch'
import { NZB_ORIGIN, PIPELINE_STEPS } from '@/src/lib/constants'
import { UPDATE_STEPS } from '@/src/ui/admin/pipelineHelp'
import { PIPELINE_BUTTON_CLASS } from '@/src/ui/admin/pipelineButtons'
import { formatPipDate } from '@/src/ui/admin/pipelineFormat'

export type FinishStep = { step: number; label: string; active: boolean; error: string | null }

type ScrapeFigures = { updated: string; latestSession: string; remaining: number }

type Figures = { akbc: ScrapeFigures; tracked: ScrapeFigures; runs: PipelineStatus[] }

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
  //  loadFigures — re-reads the AKBC and tracked figures and the current (newest) run's log rows
  //----------------------------------------------------------------------------------------------
  async function loadFigures() {
    try {
      const [maxDates, days, checks, run_id] = await Promise.all([getPipelineMaxDates(), getAkbcDays(), getTrackedChecks(), resolvePipRunId(false)])
      const runs = await getPipelineRunStatus(run_id)
      const startRow = runs.find(r => r.pip_step === PIPELINE_STEPS.start)
      const startTime = startRow ? new Date(startRow.pip_created).getTime() : 0
      const notChecked = checks.filter(c => c.pip_created === null || new Date(c.pip_created).getTime() < startTime)
      const akbc = { updated: latestDay(days.map(d => d.searched)), latestSession: maxDates.akbc ?? '—', remaining: akbcDaysToSearch(days).length }
      const tracked = { updated: latestDay(checks.map(c => c.pip_created)), latestSession: maxDates.tracked ?? '—', remaining: notChecked.length }
      setFigures({ akbc, tracked, runs })
      setError('')
    } catch (err) {
      setError(String(err))
    }
  }

  const runs = figures?.runs ?? []
  const startLabel = starting ? 'Running…' : 'Start Run'
  const runAllLabel = runningAll ? 'Running…' : 'Run All'
  const startRow = runs.find(r => r.pip_step === PIPELINE_STEPS.start)
  const startText = startRow ? `Current run: ${startRow.pip_run_id}, started ${formatPipDate(startRow.pip_created)}` : ''
  const isTrackedCutOff = isLastTrackedClickOpen(runs)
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

      <UpdateStep num={1} title={UPDATE_STEPS.start.title} summary={UPDATE_STEPS.start.summary}>
        <MyButton onClick={onStartRun} disabled={disabled} overrideClass={PIPELINE_BUTTON_CLASS}>{startLabel}</MyButton>
        <span className='text-xs text-gray-600'>{startText}</span>
        {startError && <span className='text-xs text-red-600'>{startError}</span>}
      </UpdateStep>

      <UpdateStep num={2} title={UPDATE_STEPS.akbc.title} summary={UPDATE_STEPS.akbc.summary} withNzbridge>
        {figures && <FiguresLine figures={figures.akbc} remainingLabel='Days not searched' />}
      </UpdateStep>

      <UpdateStep num={3} title={UPDATE_STEPS.tracked.title} summary={UPDATE_STEPS.tracked.summary} withNzbridge>
        {figures && <FiguresLine figures={figures.tracked} remainingLabel='Players not checked' />}
        {isTrackedCutOff && <span className='text-xs text-orange-600'>The last scrape is still running or was cut off. If its box is gone, click the bookmark again</span>}
      </UpdateStep>

      <UpdateStep num={4} title={UPDATE_STEPS.finish.title}>
        <MyButton onClick={onRunAll} disabled={disabled} overrideClass={PIPELINE_BUTTON_CLASS}>{runAllLabel}</MyButton>
        <div className='w-full text-xs text-gray-600'>
          {finishRows.map(row => (
            <p key={row.label}>
              {row.label}: <span className={row.textClass}>{row.text}</span>
            </p>
          ))}
        </div>
      </UpdateStep>

      <UpdateStep num={5} title={UPDATE_STEPS.copy.title} summary={UPDATE_STEPS.copy.summary} />
    </div>
  )
}

//----------------------------------------------------------------------------------
//  UpdateStep — one numbered step: its title, one-line summary, then its controls and figures
//  Params:
//    num, title, summary — the step's number, heading and line (no line when left out)
//    withNzbridge        — steps 2 and 3: "a) Open nzbridge" on its own line, the summary as b)
//    children            — buttons and figures; none for a text-only step
//----------------------------------------------------------------------------------
function UpdateStep({ num, title, summary, withNzbridge = false, children }: {
  num: number
  title: string
  summary?: string
  withNzbridge?: boolean
  children?: React.ReactNode
}) {
  const heading = `${num}. ${title}`
  const summaryText = withNzbridge ? `b) ${summary}` : summary
  return (
    <MyBox title={heading} className='bg-white' titleClass='text-sm font-bold mb-1'>
      {withNzbridge && (
        <div className='flex items-center gap-1 mb-1 text-sm text-gray-700'>
          a)
          <MyLink href={{ reference: 'nzbridge', pathname: NZB_ORIGIN }} target='_blank' rel='noopener noreferrer' overrideClass={PIPELINE_BUTTON_CLASS}>
            Open nzbridge ↗
          </MyLink>
        </div>
      )}
      {summary && <p className='text-sm text-gray-700'>{summaryText}</p>}
      {children && <div className='flex flex-wrap items-center gap-3 mt-1'>{children}</div>}
    </MyBox>
  )
}

//----------------------------------------------------------------------------------
//  FiguresLine — the figures of a scrape step: when it was last run, the latest session
//  stored, and what is still to do (green when nothing is)
//  Params:
//    figures        — the step's figures
//    remainingLabel — what `remaining` counts
//----------------------------------------------------------------------------------
function FiguresLine({ figures, remainingLabel }: { figures: ScrapeFigures; remainingLabel: string }) {
  const remainingClass = figures.remaining === 0 ? 'text-green-700' : 'text-orange-600'
  return (
    <p className='flex flex-wrap gap-x-4 text-xs text-gray-600'>
      <span>Updated: {figures.updated}</span>
      <span>Latest session: {figures.latestSession}</span>
      <span className={remainingClass}>{remainingLabel}: {figures.remaining}</span>
    </p>
  )
}

//----------------------------------------------------------------------------------
//  latestDay — the day of the newest of some timestamps
//  Params:  values — timestamps, null where there is none
//  Returns: YYYY-MM-DD in local time, or '—' when all are null
//----------------------------------------------------------------------------------
function latestDay(values: (string | null)[]): string {
  const times = values.filter((v): v is string => v !== null).map(v => new Date(v).getTime())
  if (times.length === 0) return '—'
  const newest = new Date(Math.max(...times)).toISOString()
  const day = formatPipDate(newest).slice(0, 10).replaceAll('/', '-')
  return day
}

//----------------------------------------------------------------------------------
//  isLastTrackedClickOpen — whether a run's newest tracked click has no totals row yet
//  Params:  runs — the run's log rows
//  Returns: true when it is still running or was cut off; false when finished or none
//----------------------------------------------------------------------------------
function isLastTrackedClickOpen(runs: PipelineStatus[]): boolean {
  const trackedRuns = runs.filter(r => r.pip_step === PIPELINE_STEPS.tracked)
  if (trackedRuns.length === 0) return false
  const lastBatch = Math.max(...trackedRuns.map(r => r.pip_batch))
  const hasTotals = trackedRuns.some(r => r.pip_batch === lastBatch && r.pip_sub_sub === null)
  return !hasTotals
}
