//==============================================================================================
//  1) DESCRIPTION
//    akbcDaysToSearch — the AKBC days still to be searched: those after the last day searched.
//    The Scrape tab counts them. The bookmark loads them, after searching the last day again.
//
//    Parameters:
//      days — getAkbcDays' rows, newest first, up to yesterday (UTC)
//
//    Returns:
//      the days to search, oldest first; empty when up to date
//
//  2) NOTES
//    An unsearched day before the last one searched is left out on purpose (user, 2026-12-29).
//    A new one can't arise: a click always starts with the last day searched. The History tab's
//    AKBC days would show it as "Not searched".
//
//  3) CHANGE HISTORY
//    2026-12-29 — new
//==============================================================================================

import type { AkbcDay } from '@/src/lib/actions/pipelineScrape'

export function akbcDaysToSearch(days: AkbcDay[]): string[] {
  const lastSearched = days.findIndex(d => d.searched !== null)
  const newer = lastSearched === -1 ? days : days.slice(0, lastSearched)
  const result = newer.map(d => d.day).reverse()
  return result
}
