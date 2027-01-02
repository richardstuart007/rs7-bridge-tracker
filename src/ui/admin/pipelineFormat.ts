//==============================================================================================
//  1) DESCRIPTION
//    formatPipDate — a pip_created timestamp as "YYYY/MM/DD HH:MM:SS" (24-hour, local time).
//    Shared by the Pipeline page's tabs, as are the step names below it.
//
//    Parameters:
//      value — the timestamp
//
//    Returns:
//      the formatted text
//==============================================================================================

import { PIPELINE_STEPS } from '@/src/lib/constants'

export function formatPipDate(value: string): string {
  const d = new Date(value)
  function pad(num: number): string {
    const padded = String(num).padStart(2, '0')
    return padded
  }
  const formatted = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  return formatted
}

//
//  PIPELINE_STEP_LABELS — the name of each pip_step in tpip_pipelinelog
//
export const PIPELINE_STEP_LABELS: Record<number, string> = {
  [PIPELINE_STEPS.start]:        'Start Run',
  [PIPELINE_STEPS.akbc]:         'AKBC',
  [PIPELINE_STEPS.tracked]:      'Tracked Players',
  [PIPELINE_STEPS.partners]:     'Build Partners',
  [PIPELINE_STEPS.playerStats]:  'Player Stats',
  [PIPELINE_STEPS.partnerStats]: 'Partner Stats',
}
