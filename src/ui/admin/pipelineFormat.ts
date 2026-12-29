//==============================================================================================
//  1) DESCRIPTION
//    formatPipDate — a pip_created timestamp as "YYYY/MM/DD HH:MM:SS" (24-hour, local time).
//    Shared by the Pipeline page's tabs, as are the step names and numbers below it.
//
//    Parameters:
//      value — the timestamp
//
//    Returns:
//      the formatted text
//==============================================================================================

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
//  START_STEP — the pip_step of Start Run
//
export const START_STEP = 0

//
//  PIPELINE_STEP_LABELS — the name of each pip_step in tpip_pipelinelog
//
export const PIPELINE_STEP_LABELS: Record<number, string> = {
  0: 'Start Run', 1: 'AKBC', 2: 'Tracked Players', 3: 'Build Partners',
  4: 'Player Stats', 5: 'Partner Stats',
}
