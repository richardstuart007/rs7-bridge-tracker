'use client'

//==============================================================================================
//  1) DESCRIPTION
//    BadDataBadge — the red "Bad data" badge for a session flagged in se_data_code; nothing for a
//    good or unchecked one. The reason shows on hover, or beside the badge with showReason.
//
//    Parameters:
//      se_data_code — the session's data code; null when not checked
//      showReason   — true to write the reason next to the badge; default false
//
//  3) CHANGE HISTORY
//    2026-12-29 — new
//==============================================================================================

import { badDataReason } from '@/src/lib/isCountedResult'

type Props = {
  se_data_code: string | null | undefined
  showReason?:  boolean
}

export function BadDataBadge({ se_data_code, showReason = false }: Props) {
  const reason = badDataReason(se_data_code)
  if (!reason) return null

  return (
    <span title={reason} className='whitespace-nowrap'>
      <span className='rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-700'>Bad data</span>
      {showReason && <span className='ml-2 text-xs text-red-700'>{reason}: not counted in the stats</span>}
    </span>
  )
}
