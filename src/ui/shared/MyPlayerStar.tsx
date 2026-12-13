'use client'

//==============================================================================================
//  1) DESCRIPTION
//    MyPlayerStar — the star button that adds a player to, or removes them from, "My players"
//    (useMyPlayers). Filled when the player is in the list.
//
//    Parameters:
//      plid      — the player's pl_plid
//      name      — the player's name, for the tooltip
//      showLabel — also show "Add to My players" / "In My players" beside the star
//                  (default false)
//
//  2) NOTES
//    The click is not passed on, so the star can sit inside a clickable table row.
//
//  3) CHANGE HISTORY
//    2026-12-13 — new component
//==============================================================================================

import { MyButton } from 'rs7-shared/MyButton'
import { useMyPlayers } from '@/src/ui/shared/useMyPlayers'

export function MyPlayerStar({ plid, name, showLabel = false }: {
  plid: number
  name: string
  showLabel?: boolean
}) {
  const { myPlids, toggleMyPlid } = useMyPlayers()

  const isMine = myPlids.includes(plid)
  const star = isMine ? '★' : '☆'
  const label = isMine ? 'In My players' : 'Add to My players'
  const title = isMine ? `Remove ${name} from My players` : `Add ${name} to My players`
  const colour = isMine ? 'text-amber-500 hover:text-amber-600' : 'text-gray-400 hover:text-amber-500'
  const cls = `h-auto md:h-auto px-1 md:px-1 py-0 gap-1 bg-transparent hover:bg-transparent text-base leading-none ${colour}`

  return (
    <MyButton type='button' onClick={handleClick} title={title} aria-label={title} aria-pressed={isMine} overrideClass={cls}>
      {star}
      {showLabel && <span className='text-xs'>{label}</span>}
    </MyButton>
  )

  //----------------------------------------------------------------------------------------------
  //  handleClick — toggles the star without triggering the row it sits in
  //  Params: e — the click event
  //----------------------------------------------------------------------------------------------
  function handleClick(e: React.MouseEvent) {
    e.stopPropagation()
    toggleMyPlid(plid)
  }
}
