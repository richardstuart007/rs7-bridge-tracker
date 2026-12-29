//==============================================================================================
//  1) DESCRIPTION
//    PipelineHelpPage — the /owner/pipeline/help route: the whole data update routine on one
//    page, meant to stay open in its own browser tab. The text comes from PIPELINE_HELP_PAGE.
//
//  3) CHANGE HISTORY
//    2026-12-24 — new page
//==============================================================================================

import type { Metadata } from 'next'
import MyBox from 'rs7-shared/MyBox'
import { MyLink } from 'rs7-shared/MyLink'
import { NZB_ORIGIN } from '@/src/lib/constants'
import { PIPELINE_HELP_PAGE } from '@/src/ui/admin/pipelineHelp'
import { PIPELINE_BUTTON_CLASS } from '@/src/ui/admin/pipelineButtons'

export const metadata: Metadata = { title: 'Pipeline help' }

export default function PipelineHelpPage() {
  return (
    <div className='p-8 max-w-4xl'>
      <h1 className='text-xl font-bold text-gray-900 mb-4'>Updating the data</h1>
      <div className='flex items-center gap-2 mb-6'>
        <MyLink href={{ reference: 'pipeline', pathname: '/owner/pipeline' }} target='_blank' rel='noopener noreferrer' overrideClass={PIPELINE_BUTTON_CLASS}>
          Open Pipeline ↗
        </MyLink>
        <MyLink href={{ reference: 'nzbridge', pathname: NZB_ORIGIN }} target='_blank' rel='noopener noreferrer' overrideClass={PIPELINE_BUTTON_CLASS}>
          Open nzbridge ↗
        </MyLink>
      </div>
      {PIPELINE_HELP_PAGE.map(section => (
        <MyBox key={section.title} title={section.title} className='bg-white' titleClass='text-sm font-bold mb-2'>
          <p className='text-sm text-gray-700 whitespace-pre-wrap'>{section.text}</p>
        </MyBox>
      ))}
    </div>
  )
}
