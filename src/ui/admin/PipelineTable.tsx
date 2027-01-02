'use client'

//==============================================================================================
//  1) DESCRIPTION
//    PipelineTable — the /owner/pipeline page: the Scrape tab (PipelineUpdateTab, the steps of a
//    data update) and the History tab (PipelineHistoryTab). It runs the steps the Scrape tab's
//    buttons start and keeps their result while either tab is open.
//
//  3) CHANGE HISTORY
//    2026-12-11 — "Run All Cron" removed: the Vercel crons are disabled (nzbridge's Cloudflare
//                 check blocks their scrapes). The cron list is in git, commit cef2adb
//    2026-12-24 — Update tab (PipelineUpdateTab), first and open by default
//    2026-12-29 — Overview tab, the Copy bookmark button and "To date" removed
//    2026-12-29 — the AKBC, Tracked Players and Finish tabs replaced by History: no single-step
//                 or single-group runs, SQL previews, per-row help or old server scrape rows.
//                 The old tabs are in git, commit cef2adb
//    2026-12-29 — the Update tab is called "Scrape"
//==============================================================================================

import { useState } from 'react'
import { MyTab } from 'rs7-shared/MyTab'
import { PIPELINE_STEP_LABELS } from '@/src/ui/admin/pipelineFormat'
import { PIPELINE_STEPS } from '@/src/lib/constants'
import PipelineUpdateTab, { type FinishStep } from '@/src/ui/admin/PipelineUpdateTab'
import PipelineHistoryTab from '@/src/ui/admin/PipelineHistoryTab'

type Tab = 'update' | 'history'

const TABS: { id: Tab; label: string }[] = [
  { id: 'update',  label: 'Scrape' },
  { id: 'history', label: 'History' },
]

//
//  The steps of the Scrape tab's Run All, in order: pip_step and its route
//
const FINISH_STEPS: { step: number; url: string }[] = [
  { step: PIPELINE_STEPS.partners, url: '/api/build/partners' },
  { step: PIPELINE_STEPS.playerStats, url: '/api/build/stats-player' },
  { step: PIPELINE_STEPS.partnerStats, url: '/api/build/stats-partner' },
]

export default function PipelineTable() {
  const [activeTab, setActiveTab] = useState<Tab>('update')
  const [refreshKey, setRefreshKey] = useState(0)
  const [errors, setErrors] = useState<Record<number, string | null>>({})
  const [runningStep, setRunningStep] = useState<number | null>(null)
  const [runningAll, setRunningAll] = useState(false)

  //----------------------------------------------------------------------------------------------
  //  run — POSTs one step's route, keeps its error and bumps refreshKey so the figures reload
  //  Params:
  //    step — the pip_step
  //    url  — its route
  //----------------------------------------------------------------------------------------------
  async function run(step: number, url: string) {
    setRunningStep(step)
    let error: string | null = null
    try {
      const res = await fetch(url, { method: 'POST' })
      const json = await res.json()
      if (!res.ok) error = json.error ?? `HTTP ${res.status}`
    } catch (err) {
      error = String(err)
    }
    setErrors(prev => ({ ...prev, [step]: error }))
    setRunningStep(null)
    setRefreshKey(k => k + 1)
  }

  //----------------------------------------------------------------------------------------------
  //  handleStartRun — creates a new pipeline run_id (+ step-0 marker row) and clears staging
  //----------------------------------------------------------------------------------------------
  async function handleStartRun() {
    await run(PIPELINE_STEPS.start, '/api/build/start-run')
  }

  //----------------------------------------------------------------------------------------------
  //  handleRunAll — runs Partners, Player Stats and Partner Stats in order; an error in one
  //  doesn't stop the next
  //----------------------------------------------------------------------------------------------
  async function handleRunAll() {
    setRunningAll(true)
    for (const { step, url } of FINISH_STEPS) await run(step, url)
    setRunningAll(false)
  }

  const isRunning = runningStep !== null || runningAll
  const isUpdateTab = activeTab === 'update'
  const isHistoryTab = activeTab === 'history'
  const finishSteps: FinishStep[] = FINISH_STEPS.map(({ step }) => {
    const finishStep = { step, label: PIPELINE_STEP_LABELS[step], active: runningStep === step, error: errors[step] ?? null }
    return finishStep
  })

  return (
    <div className='space-y-4 relative'>
      <div className='flex gap-0 border-b border-gray-200'>
        {TABS.map(t => (
          <MyTab key={t.id} active={activeTab === t.id} onClick={() => setActiveTab(t.id)}>
            {t.label}
          </MyTab>
        ))}
      </div>
      {isUpdateTab && (
        <PipelineUpdateTab
          refreshKey={refreshKey} disabled={isRunning}
          onStartRun={handleStartRun} starting={runningStep === PIPELINE_STEPS.start} startError={errors[PIPELINE_STEPS.start] ?? null}
          onRunAll={handleRunAll} runningAll={runningAll} finishSteps={finishSteps}
        />
      )}
      {isHistoryTab && <PipelineHistoryTab refreshKey={refreshKey} />}
    </div>
  )
}
