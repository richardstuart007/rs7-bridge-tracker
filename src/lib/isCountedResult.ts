//==============================================================================================
//  1) DESCRIPTION
//    isCountedResult — whether a result counts in averages, recent form and charts: its session
//    is neither an event summary nor flagged as bad data. The browser-side twin of
//    COUNTED_SESSION_SQL (constants.ts): keep the two the same.
//
//    Parameters:
//      r — a result row with is_summary (se_is_summary) and se_data_code
//
//    Returns:
//      true when the result counts
//
//  3) CHANGE HISTORY
//    2026-12-29 — new
//==============================================================================================

import { DATA_CODE_GOOD, DATA_CODE_REASONS } from '@/src/lib/constants'

export function isCountedResult(r: { is_summary?: boolean | null; se_data_code?: string | null }): boolean {
  const isCounted = r.is_summary !== true && !isBadDataCode(r.se_data_code)
  return isCounted
}

//----------------------------------------------------------------------------------
//  isBadDataCode — whether a data code means bad data: any code but DATA_CODE_GOOD
//  Params:  se_data_code — the session's code; null when not checked yet
//  Returns: true when bad; false when good or not checked
//----------------------------------------------------------------------------------
export function isBadDataCode(se_data_code: string | null | undefined): boolean {
  const isBad = (se_data_code ?? DATA_CODE_GOOD) !== DATA_CODE_GOOD
  return isBad
}

//----------------------------------------------------------------------------------
//  badDataReason — why a session is bad data, for the badge and the CSV export
//  Params:  se_data_code — the session's code; null when not checked yet
//  Returns: the reason (the code itself when it is not in DATA_CODE_REASONS); '' when the session
//           is good or not checked
//----------------------------------------------------------------------------------
export function badDataReason(se_data_code: string | null | undefined): string {
  if (!se_data_code || !isBadDataCode(se_data_code)) return ''
  const reason = DATA_CODE_REASONS[se_data_code] ?? `Code ${se_data_code}`
  return reason
}
