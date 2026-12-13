'use client'

//==============================================================================================
//  1) DESCRIPTION
//    FilterPlid — a multi-select dropdown over a list of players (by pl_plid) with an optional
//    "select my players" shortcut, shown when any of the listed players is starred.
//
//    Parameters:
//      players       — { plid, name, count } list to choose from
//      selected      — Set of currently-selected plids (size === players.length means "All")
//      onChange      — called with the new Set
//      overrideClass — extra classes for the trigger button (default WIDTH_PLID)
//
//  2) NOTES
//    "All selected" is represented as a full Set, not an empty one; toggling a single row while
//    All is active narrows to just that row.
//
//  3) CHANGE HISTORY
//    2026-12-11 — the "All" box and each player row use rs7-shared MyToggle instead of a raw
//                 checkbox; same meaning (All = full Set; clicking a row from All narrows to it)
//    2026-12-13 — "Select tracked" became "Select my players" (useMyPlayers); `tracked` removed
//                 from the players rows
//==============================================================================================

import { useState, useEffect, useRef, useId } from 'react'
import { MyButton } from 'rs7-shared/MyButton'
import { MyToggle } from 'rs7-shared/MyToggle'
import { useMyPlayers } from '@/src/ui/shared/useMyPlayers'
import { WIDTH_PLID } from '@/src/lib/constants'

const ROW_CLASS = 'flex items-center gap-2 px-3 py-1 hover:bg-gray-50 text-xs whitespace-nowrap'

export function FilterPlid({ players, selected, onChange, overrideClass = WIDTH_PLID }: {
  players: { plid: number; name: string; count: number }[]
  selected: Set<number>
  onChange: (s: Set<number>) => void
  overrideClass?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { myPlids } = useMyPlayers()
  //
  //  MyToggle uses inputName as the element id — useId keeps the ids unique when more than one
  //  FilterPlid is on a page
  //
  const idBase = `filter_plid_${useId()}`

  useEffect(() => {
    if (!open) return
    //--------------------------------------------------------------------------------------------
    //  handle — closes the dropdown on a mousedown outside the component
    //--------------------------------------------------------------------------------------------
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  const allSelected = selected.size === players.length
  const minePlids = players.filter(p => myPlids.includes(p.plid)).map(p => p.plid)
  const label = allSelected ? 'All' : `${selected.size} / ${players.length}`
  const allRowClass = `${ROW_CLASS} border-b border-gray-100 font-medium`
  const allInputName = `${idBase}_all`
  //
  //  One prepared row per player: toggle id, checked state (unticked while All) and row class
  //  (amber when in My players)
  //
  const playerRows = players.map(p => ({
    plid:      p.plid,
    name:      p.name,
    count:     p.count,
    inputName: `${idBase}_${p.plid}`,
    checked:   !allSelected && selected.has(p.plid),
    rowClass:  minePlids.includes(p.plid) ? `${ROW_CLASS} text-amber-700` : ROW_CLASS
  }))

  //--------------------------------------------------------------------------------------------
  //  toggleAll — selects every player
  //--------------------------------------------------------------------------------------------
  function toggleAll() {
    onChange(new Set(players.map(p => p.plid)))
  }

  //--------------------------------------------------------------------------------------------
  //  selectMine — selects only the players in My players
  //--------------------------------------------------------------------------------------------
  function selectMine() {
    onChange(new Set(minePlids))
  }

  //--------------------------------------------------------------------------------------------
  //  toggle — adds/removes one plid; from the "All" state, narrows to just that plid
  //--------------------------------------------------------------------------------------------
  function toggle(plid: number) {
    if (allSelected) {
      onChange(new Set([plid]))
    } else {
      const next = new Set(selected)
      if (next.has(plid)) next.delete(plid)
      else next.add(plid)
      onChange(next)
    }
  }

  return (
    <div ref={ref} className='relative'>
      <MyButton type='button' onClick={() => setOpen(v => !v)}
        overrideClass={`w-full text-left rounded border border-gray-300 px-1.5 py-0.5 text-xs bg-white truncate text-gray-700 justify-start h-auto md:h-auto ${overrideClass}`}>
        {label}
      </MyButton>
      {open && (
        <div className='absolute left-0 top-full z-20 bg-white border border-gray-200 rounded shadow-lg min-w-max max-h-56 overflow-y-auto'>
          <div className={allRowClass}>
            <MyToggle inputName={allInputName} inputValue={allSelected} onChange={toggleAll} />
            All
          </div>
          {minePlids.length > 0 && (
            <MyButton type='button' onClick={selectMine}
              overrideClass='w-full text-left px-3 py-1 hover:bg-amber-50 text-xs text-amber-700 font-medium border-b border-gray-100 whitespace-nowrap bg-white justify-start h-auto md:h-auto rounded-none'>
              ★ Select my players ({minePlids.length})
            </MyButton>
          )}
          {playerRows.map(r => (
            <div key={r.plid} className={r.rowClass}>
              <MyToggle inputName={r.inputName} inputValue={r.checked} onChange={() => toggle(r.plid)} />
              {r.name} <span className='text-gray-400'>({r.count})</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
