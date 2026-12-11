//==============================================================================================
//  1) DESCRIPTION
//    extractRunIds — parses run_ids out of an NZ Bridge results/points HTML page by scanning
//    every table for an "event" column link containing run_id=NNN.
//
//    Parameters:
//      html — raw HTML of an NZ Bridge results/points page
//
//    Returns:
//      runIds      — every run_id found on the page (deduplicated)
//      finalRunIds — the subset whose Session column reads "Final" (combined summary sessions)
//      runDates    — run_id → its row's Date column as ISO YYYY-MM-DD (null when the table has
//                    no Date column or the cell doesn't parse). Currently unused — the tracked
//                    scrape's date filter it was added for was dropped (no date filter)
//
//  3) CHANGE HISTORY
//    2026-12-11 — also returns runDates; parseDate moved here from pipelineScrape.ts (exported,
//                 one copy) so both files share it
//==============================================================================================

import * as cheerio from 'cheerio'

const MONTH: Record<string, string> = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12'
}

export function extractRunIds(html: string): { runIds: number[]; finalRunIds: number[]; runDates: Map<number, string | null> } {
  const $ = cheerio.load(html)
  const finalSet = new Set<number>()
  const allSet   = new Set<number>()
  const runDates = new Map<number, string | null>()

  $('table').each((_, table) => {
    const headerRow = $(table).find('tr').first()
    const headers = headerRow.find('th, td').toArray().map(th => $(th).text().trim().toLowerCase())
    const colSession = headers.findIndex(h => h === 'session')
    const colEvent   = headers.findIndex(h => h.includes('event'))
    const colDate    = headers.findIndex(h => h === 'date')
    if (colEvent < 0) return

    $(table).find('tr').each((rowIdx, tr) => {
      if (rowIdx === 0) return
      const cells = $(tr).find('td')
      const href = $(cells[colEvent]).find('a').attr('href') ?? ''
      const m = href.match(/run_id=(\d+)/)
      if (!m) return
      const runId = parseInt(m[1], 10)
      allSet.add(runId)
      if (!runDates.has(runId)) {
        const date = colDate >= 0 ? parseDate($(cells[colDate]).text()) : null
        runDates.set(runId, date)
      }
      if (colSession >= 0 && $(cells[colSession]).text().trim().toLowerCase() === 'final') {
        finalSet.add(runId)
      }
    })
  })

  const result = { runIds: [...allSet], finalRunIds: [...finalSet], runDates }
  return result
}

//----------------------------------------------------------------------------------
//  parseDate — "D MMM YY(YY)" → ISO YYYY-MM-DD; null when the string doesn't match
//  that shape or the month abbreviation is unknown. 2-digit years become 20xx
//  Params: raw — the date cell text
//  Returns: the ISO date, or null
//----------------------------------------------------------------------------------
export function parseDate(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})\s+(\w{3})\s+(\d{2,4})$/)
  if (!m) return null
  const month = MONTH[m[2]]
  if (!month) return null
  const year = m[3].length === 2 ? `20${m[3]}` : m[3]
  const iso = `${year}-${month}-${m[1].padStart(2, '0')}`
  return iso
}
