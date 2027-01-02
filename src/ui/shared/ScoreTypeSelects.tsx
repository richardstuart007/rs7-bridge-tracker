'use client'

import MySelect from 'rs7-shared/MySelect'
import { MyButton } from 'rs7-shared/MyButton'
import { StringMultiSelect } from '@/src/ui/shared/LookupSelects'
import { isCountedResult } from '@/src/lib/isCountedResult'
import { SCORING_TYPES, WIDTH_SCORING } from '@/src/lib/constants'

const SELECT_OVERRIDE_CLASS = 'w-full rounded border border-gray-300 px-1 py-0.5 text-xs font-normal h-auto md:h-auto'

//----------------------------------------------------------------------------------------------
//  ScoreTypeSelect — <select> dropdown over the shared SCORING_TYPES list, with an optional
//  'all' choice. Single source of truth for this option list lives in constants.ts.
//----------------------------------------------------------------------------------------------
export function ScoreTypeSelect({
  value, onChange, includeAll = false, allValue = 'all', allLabel = 'All', overrideClass = SELECT_OVERRIDE_CLASS
}: {
  value: string
  onChange: (value: string) => void
  includeAll?: boolean
  allValue?: string
  allLabel?: string
  overrideClass?: string
}) {
  return (
    <MySelect value={value} onChange={e => onChange(e.target.value)} overrideClass={overrideClass}>
      {includeAll && <option value={allValue}>{allLabel}</option>}
      {SCORING_TYPES.map(s => <option key={s} value={s}>{s}</option>)}
    </MySelect>
  )
}

//----------------------------------------------------------------------------------------------
//  ScoreTypeToggle — pill/toggle button group over the shared SCORING_TYPES list.
//----------------------------------------------------------------------------------------------
export function ScoreTypeToggle({ value, onChange }: {
  value: (typeof SCORING_TYPES)[number]
  onChange: (value: (typeof SCORING_TYPES)[number]) => void
}) {
  //
  //  Each pill's MyButton class, computed here rather than in the JSX
  //
  const pills = SCORING_TYPES.map(s => {
    const cls = `h-auto md:h-auto px-2 md:px-2 py-0.5 rounded-none text-xs ${value === s ? 'bg-blue-600 hover:bg-blue-600 text-white' : 'bg-white hover:bg-gray-50 text-gray-700'}`
    return { s, cls }
  })
  return (
    <div className='flex rounded border border-gray-300 overflow-hidden text-xs'>
      {pills.map(p => (
        <MyButton key={p.s} onClick={() => onChange(p.s)} overrideClass={p.cls}>
          {p.s}
        </MyButton>
      ))}
    </div>
  )
}

//----------------------------------------------------------------------------------------------
//  ScoreTypeMultiSelect — checkbox-dropdown multi-select over the shared SCORING_TYPES list,
//  for filter bars where more than one scoring type can be selected at once (every option
//  selected = no filter, matching MySelectMulti's standard convention).
//----------------------------------------------------------------------------------------------
export function ScoreTypeMultiSelect({ selected, onChange, overrideClass = WIDTH_SCORING }: {
  selected: Set<string>
  onChange: (s: Set<string>) => void
  overrideClass?: string
}) {
  return <StringMultiSelect options={[...SCORING_TYPES]} selected={selected} onChange={onChange} overrideClass={overrideClass} />
}

//----------------------------------------------------------------------------------------------
//  formatScoreValue — MP renders as a percentage, every other scoring type (VP, XIMP, ...)
//  renders as a plain number (agreed 2026-07-28: XIMP displays like VP, no unit suffix).
//----------------------------------------------------------------------------------------------
export function formatScoreValue(score_type: string, value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const n = typeof value === 'string' ? parseFloat(value) : value
  return score_type === 'MP' ? `${n.toFixed(2)}%` : n.toFixed(2)
}

//----------------------------------------------------------------------------------------------
//  mostPlayedScoreType — the scoring type with the most results (summaries and bad data excluded), used as
//  the starting choice for a player's partners or one partnership; the first of SCORING_TYPES
//  on a tie or when there are none.
//----------------------------------------------------------------------------------------------
export function mostPlayedScoreType(results: { se_score_type: string; se_is_summary?: boolean | null; se_data_code?: string | null }[]): (typeof SCORING_TYPES)[number] {
  const counted = results.filter(isCountedResult)
  const counts = SCORING_TYPES.map(s => counted.filter(r => r.se_score_type === s).length)
  const mostPlayed = SCORING_TYPES[counts.indexOf(Math.max(...counts))]
  return mostPlayed
}

//----------------------------------------------------------------------------------------------
//  scoreTypeAvgLabel — column/header label for a scoring type's average value.
//----------------------------------------------------------------------------------------------
export function scoreTypeAvgLabel(score_type: string): string {
  return score_type === 'MP' ? 'Avg %' : `Avg ${score_type}`
}
