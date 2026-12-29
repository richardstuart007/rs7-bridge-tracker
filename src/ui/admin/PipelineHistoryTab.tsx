'use client'

//==============================================================================================
//  1) DESCRIPTION
//    PipelineHistoryTab — the Pipeline page's History tab: what has been scraped (AKBC days,
//    tracked players) and every pipeline run, each in a tab of its own.
//
//    Parameters:
//      refreshKey — bumped by PipelineTable after every step; the panels are re-read
//
//  2) NOTES
//    Only the open tab's panel reads its data. It is also re-read when the window regains focus, i.e. on coming back from the
//    nzbridge tab.
//
//  3) CHANGE HISTORY
//    2026-12-29 — new: replaces the AKBC, Tracked Players and Finish tabs (git commit cef2adb)
//    2026-12-29 — Bookmark settings panel removed; the gap fill is in the AKBC days panel
//    2026-12-29 — the three panels are tabs
//    2026-12-29 — the gap fill is gone; this tab only shows what was done
//==============================================================================================

import { useState, useEffect } from 'react'
import { MyTab } from 'rs7-shared/MyTab'
import AkbcDaysPanel from '@/src/ui/admin/AkbcDaysPanel'
import TrackedPlayersPanel from '@/src/ui/admin/TrackedPlayersPanel'
import PipelineRunsPanel from '@/src/ui/admin/PipelineRunsPanel'

type HistoryTab = 'akbc' | 'tracked' | 'runs'

const HISTORY_TABS: { id: HistoryTab; label: string }[] = [
  { id: 'akbc',    label: 'AKBC days' },
  { id: 'tracked', label: 'Tracked players' },
  { id: 'runs',    label: 'Pipeline runs' },
]

export default function PipelineHistoryTab({ refreshKey }: { refreshKey: number }) {
  const [activeTab, setActiveTab] = useState<HistoryTab>('akbc')
  const [focusCount, setFocusCount] = useState(0)

  useEffect(() => {
    function handleFocus() { setFocusCount(c => c + 1) }
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [])

  const panelKey = refreshKey + focusCount
  const isAkbcTab = activeTab === 'akbc'
  const isTrackedTab = activeTab === 'tracked'
  const isRunsTab = activeTab === 'runs'

  return (
    <div className='space-y-4 max-w-4xl'>
      <div className='flex gap-0 border-b border-gray-200'>
        {HISTORY_TABS.map(t => (
          <MyTab key={t.id} active={activeTab === t.id} onClick={() => setActiveTab(t.id)}>
            {t.label}
          </MyTab>
        ))}
      </div>
      {isAkbcTab && <AkbcDaysPanel refreshKey={panelKey} />}
      {isTrackedTab && <TrackedPlayersPanel refreshKey={panelKey} />}
      {isRunsTab && <PipelineRunsPanel refreshKey={panelKey} />}
    </div>
  )
}
