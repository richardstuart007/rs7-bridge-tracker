//==============================================================================================
//  1) DESCRIPTION
//    PipelinePage — the /owner/pipeline route. Renders the PipelineTable (per-step Run buttons
//    plus "Run All") under a heading. Each tab's "How to" help lives in PipelineTable.
//
//  3) CHANGE HISTORY
//    2026-12-11 — PipelineHelp popover removed (out of date); replaced by the per-tab "How to"
//==============================================================================================

import PipelineTable from '@/src/ui/admin/PipelineTable'

export default function PipelinePage() {
  return (
    <div className='p-8'>
      <div className='flex items-center gap-2 mb-6'>
        <h1 className='text-xl font-bold text-gray-900'>Pipeline</h1>
      </div>
      <PipelineTable />
    </div>
  )
}
