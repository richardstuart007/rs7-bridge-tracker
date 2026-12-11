'use client'

//==============================================================================================
//  1) DESCRIPTION
//    FilterTracked — a "tracked only" switch for the pl_tracked column, used in every table
//    filter row that offers a tracked-only toggle.
//
//    Parameters:
//      checked  — current state
//      onChange — called with the new boolean
//      title    — hover tooltip (default 'Tracked only')
//
//  3) CHANGE HISTORY
//    2026-12-11 — renders rs7-shared MyToggle (a switch) instead of a raw checkbox
//==============================================================================================

import { useId } from 'react'
import { MyToggle } from 'rs7-shared/MyToggle'

export function FilterTracked({ checked, onChange, title = 'Tracked only' }: {
  checked: boolean
  onChange: (v: boolean) => void
  title?: string
}) {
  //
  //  MyToggle uses inputName as the element id — useId keeps it unique when several
  //  FilterTracked controls are on one page
  //
  const inputName = `filter_tracked_${useId()}`
  return (
    <span className='flex items-center justify-center' title={title}>
      <MyToggle inputName={inputName} inputValue={checked} onChange={handleChange} />
    </span>
  )

  //----------------------------------------------------------------------------------------------
  //  handleChange — passes the switch's new state to onChange
  //  Params: e — the toggle's change event
  //----------------------------------------------------------------------------------------------
  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    onChange(e.target.checked)
  }
}
