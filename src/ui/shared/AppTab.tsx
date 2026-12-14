'use client'

//==============================================================================================
//  1) DESCRIPTION
//    AppTab / AppViewSwitch — the app's tab looks, each defined once:
//      AppTab kind 'main' — boxed tabs (Home's Home / Players / Sessions / Rankings, the
//                           player page's Player History / Partners / Player Stats)
//      AppTab kind 'sub'  — underlined tabs inside a tab (Rankings' Players / Partnerships)
//      AppViewSwitch      — a small blue pill switch between views (Data | Graph)
//
//    Parameters (AppTab):
//      kind     — 'main' or 'sub'
//      active   — whether this tab is selected
//      onClick  — called when the tab is clicked
//      children — the tab label
//
//    Parameters (AppViewSwitch):
//      options  — the views, each { value, label }
//      value    — the selected view's value
//      onChange — called with the clicked view's value
//
//  3) CHANGE HISTORY
//    2026-12-14 — new: the boxed, underlined and pill styles moved here from the 7+ places
//                 that typed them out; no visible change
//==============================================================================================

import { MyTab } from 'rs7-shared/MyTab'

const MAIN_ACTIVE_CLASS   = 'px-4 py-1.5 text-sm font-medium rounded-t border border-b-0 bg-white border-gray-200 text-gray-900'
const MAIN_INACTIVE_CLASS = 'px-4 py-1.5 text-sm font-medium rounded-t border border-b-0 bg-gray-50 border-transparent text-gray-500 hover:text-gray-700'
const SUB_ACTIVE_CLASS    = 'px-4 py-2 text-sm font-medium border-b-2 -mb-px capitalize border-blue-600 text-blue-600'
const SUB_INACTIVE_CLASS  = 'px-4 py-2 text-sm font-medium border-b-2 -mb-px capitalize border-transparent text-gray-500 hover:text-gray-700'
const PILL_ACTIVE_CLASS   = 'px-2 py-0.5 capitalize rounded-none border-0 bg-blue-600 text-white'
const PILL_INACTIVE_CLASS = 'px-2 py-0.5 capitalize rounded-none border-0 bg-white text-gray-700 hover:bg-gray-50'

export function AppTab({ kind, active, onClick, children }: {
  kind: 'main' | 'sub'
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  const isMain = kind === 'main'
  const activeClass = isMain ? MAIN_ACTIVE_CLASS : SUB_ACTIVE_CLASS
  const inactiveClass = isMain ? MAIN_INACTIVE_CLASS : SUB_INACTIVE_CLASS
  return (
    <MyTab active={active} onClick={onClick} underlineActiveClass={activeClass} underlineInactiveClass={inactiveClass}>
      {children}
    </MyTab>
  )
}

//----------------------------------------------------------------------------------------------
//  AppViewSwitch — a row of pill buttons in one rounded box, one per view
//  Params: options — { value, label }[]; value — the selected value; onChange — gets the value
//----------------------------------------------------------------------------------------------
export function AppViewSwitch<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  const pills = options.map(o => ({ ...o, isActive: value === o.value }))
  return (
    <div className='flex rounded border border-gray-300 overflow-hidden text-xs'>
      {pills.map(p => (
        <MyTab key={p.value} variant='pill' active={p.isActive} onClick={() => onChange(p.value)}
          pillActiveClass={PILL_ACTIVE_CLASS} pillInactiveClass={PILL_INACTIVE_CLASS}>
          {p.label}
        </MyTab>
      ))}
    </div>
  )
}
