//==============================================================================================
//  1) DESCRIPTION
//    formatPipDate — a pip_created timestamp as "YYYY/MM/DD HH:MM:SS" (24-hour, local time).
//    Shared by PipelineTable and PipelineUpdateTab.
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
