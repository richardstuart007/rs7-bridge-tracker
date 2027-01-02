import {
  MIN_RANKING_SESSIONS_MP, MIN_RANKING_SESSIONS_VP, MIN_RANKING_SESSIONS_XIMP,
  MIN_RANKING_SESSIONS_PARTNER_MP, MIN_RANKING_SESSIONS_PARTNER_VP, MIN_RANKING_SESSIONS_PARTNER_XIMP
} from '@/src/lib/constants'

//----------------------------------------------------------------------------------------------
//  playersDefaultMinFor / partnersDefaultMinFor — the minimum sessions Rankings starts from for a
//  scoring type, matching statsCompute.ts's floors. Used by the page and by /api/rankings, so the
//  two can't differ
//----------------------------------------------------------------------------------------------
export function playersDefaultMinFor(score_type: string): number {
  if (score_type === 'MP') return MIN_RANKING_SESSIONS_MP
  if (score_type === 'VP') return MIN_RANKING_SESSIONS_VP
  return MIN_RANKING_SESSIONS_XIMP
}

export function partnersDefaultMinFor(score_type: string): number {
  if (score_type === 'MP') return MIN_RANKING_SESSIONS_PARTNER_MP
  if (score_type === 'VP') return MIN_RANKING_SESSIONS_PARTNER_VP
  return MIN_RANKING_SESSIONS_PARTNER_XIMP
}
