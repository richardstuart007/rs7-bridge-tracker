//==============================================================================================
//  1) DESCRIPTION
//    formatRecentForm — one "recent form" line for one scoring type, e.g.
//    "MP: 51.80% all-time · 54.20% last 20 ▲". Used by the player page heading and the Home
//    My players list, so both read the same.
//
//    Parameters:
//      score_type       — 'MP' | 'VP' | 'XIMP' (formats the figures as formatScoreValue does)
//      score_avg        — the all-time average
//      recent_score_avg — the average of the latest RECENT_FORM_SESSIONS sessions
//
//    Returns:
//      the line; ▲ when recent is above all-time, ▼ when below, no arrow when equal
//
//  3) CHANGE HISTORY
//    2026-12-14 — new (recent form, R2)
//==============================================================================================

import { formatScoreValue } from '@/src/ui/shared/ScoreTypeSelects'
import { RECENT_FORM_SESSIONS } from '@/src/lib/constants'

export function formatRecentForm(score_type: string, score_avg: number | string, recent_score_avg: number | string): string {
  const allNum = Number(score_avg)
  const recentNum = Number(recent_score_avg)
  //
  //  Compare the figures as shown (2 decimals), so equal-looking figures get no arrow
  //
  const allShown = Number(allNum.toFixed(2))
  const recentShown = Number(recentNum.toFixed(2))
  const arrow = recentShown > allShown ? ' ▲' : recentShown < allShown ? ' ▼' : ''
  const line = `${score_type}: ${formatScoreValue(score_type, allNum)} all-time · ${formatScoreValue(score_type, recentNum)} last ${RECENT_FORM_SESSIONS}${arrow}`
  return line
}
