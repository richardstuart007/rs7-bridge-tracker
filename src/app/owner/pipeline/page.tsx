//==============================================================================================
//  1) DESCRIPTION
//    PipelinePage — the /owner/pipeline route. Renders the PipelineTable (its Scrape and
//    History tabs) under a heading with the Help link.
//
//  3) CHANGE HISTORY
//    2026-12-11 — PipelineHelp popover removed (out of date); replaced by the per-tab "How to"
//    2026-12-24 — "Help" link opens /owner/pipeline/help in a new browser tab
//    2026-12-29 — lower Help button
//==============================================================================================

import { MyLink } from 'rs7-shared/MyLink'
import PipelineTable from '@/src/ui/admin/PipelineTable'
import { PIPELINE_BUTTON_CLASS } from '@/src/ui/admin/pipelineButtons'

export default function PipelinePage() {
  return (
    <div className='p-8'>
      <div className='flex items-center gap-2 mb-6'>
        <h1 className='text-xl font-bold text-gray-900'>Pipeline</h1>
        <MyLink href={{ reference: 'pipeline-help', pathname: '/owner/pipeline/help' }} target='_blank' rel='noopener noreferrer' overrideClass={PIPELINE_BUTTON_CLASS}>
          Help ↗
        </MyLink>
      </div>
      <PipelineTable />
    </div>
  )
}
