'use client'

//==============================================================================================
//  1) DESCRIPTION
//    PerformanceChart — a player's results-over-time line chart, one series per partner
//    (rolling-averaged by a selectable window), for a single scoring type. Partners are
//    ordered best-average first; the top CHART_TOP_N_PRESELECTED are pre-selected. Clickable
//    points/legend navigate to the session / partner page. On the player page a thick dark
//    "All partners" line runs through every session (overall form), with its own chip.
//
//    Parameters:
//      results          — the player's result rows (all scoring types; filtered here)
//      score_type       — which scoring type to chart (MP / VP / XIMP)
//      showAllPartners  — true to add the "All partners" line (player page); false on the
//                         partnership page, where it would equal the one partner line
//
//  3) CHANGE HISTORY
//    2026-12-14 — "All partners" line (ticked at the start, own chip); Smooth starts at
//                 RECENT_FORM_SESSIONS, choices from CHART_SMOOTHING_OPTIONS; the chart's own
//                 Export CSV removed (the page's "Export all data" replaces it)
//    2026-12-29 — sessions flagged as bad data left out
//==============================================================================================

import { useMemo, useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { MyLineChart } from '@/src/ui/graphs/graph_charts'
import { GraphStructure, Datasets } from '@/src/ui/graphs/graph_types'
import { MyButton } from 'rs7-shared/MyButton'
import MySelect from 'rs7-shared/MySelect'
import { saveBackNav } from 'rs7-shared/useBackNav'
import { isCountedResult } from '@/src/lib/isCountedResult'
import { BACK_KEY, CHART_TOP_N_PRESELECTED, SCORING_TYPES, RECENT_FORM_SESSIONS, CHART_SMOOTHING_OPTIONS } from '@/src/lib/constants'

interface ResultRow {
  session_id:   number
  date:         string
  day_of_week:  string
  percentage:   number | null
  vp:           number | null
  ximp:         number | null
  score_type:      string
  tournament:   string
  partner_id:   number
  partner_name: string
  is_summary?:  boolean | null
  se_data_code?: string | null
}

interface Props {
  results: ResultRow[]
  score_type: (typeof SCORING_TYPES)[number]
  showAllPartners?: boolean
}

const PARTNER_COLORS = [
  'rgba(54, 162, 235, 1)',  'rgba(255, 99, 132, 1)',  'rgba(75, 192, 192, 1)',
  'rgba(255, 159, 64, 1)',  'rgba(153, 102, 255, 1)', 'rgba(255, 205, 86, 1)',
  'rgba(201, 203, 207, 1)', 'rgba(0, 163, 108, 1)',   'rgba(220, 80, 50, 1)',
  'rgba(100, 100, 200, 1)',
]

//
//  The "All partners" line: thick and dark, so it stands out from the partner lines
//
const ALL_PARTNERS_COLOR = 'rgba(31, 41, 55, 1)'
const ALL_PARTNERS_WIDTH = 3

//
//  Smooth dropdown choices, from CHART_SMOOTHING_OPTIONS (0 = Off)
//
const SMOOTHING_CHOICES = CHART_SMOOTHING_OPTIONS.map(n => ({ value: n, label: n === 0 ? 'Off' : `${n} sessions` }))

//----------------------------------------------------------------------------------
//  rollingAvg — trailing moving average of `values` over a `window`-wide trailing
//  slice (the first few points average over fewer values)
//----------------------------------------------------------------------------------
function rollingAvg(values: number[], window: number): number[] {
  return values.map((_, i) => {
    const slice = values.slice(Math.max(0, i - window + 1), i + 1)
    return slice.reduce((s, v) => s + v, 0) / slice.length
  })
}

//----------------------------------------------------------------------------------
//  fmtDate — an ISO date as a short "Mon YY" label for the x-axis
//----------------------------------------------------------------------------------
function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-NZ', { month: 'short', year: '2-digit' })
}

export default function PerformanceChart({ results, score_type, showAllPartners = false }: Props) {
  const router = useRouter()
  const [smoothing,   setSmoothing]   = useState(RECENT_FORM_SESSIONS)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [showAll,     setShowAll]     = useState(true)
  const allLineOn = showAllPartners && showAll
  const initialised = useRef(false)

  const sorted = useMemo(() =>
    [...results]
      .filter(r => r.score_type === score_type && isCountedResult(r))
      .sort((a, b) => (a.date < b.date ? -1 : 1))
  , [results, score_type])

  //--------------------------------------------------------------------------------------------
  //  valueOf — the numeric score for a row under the current `scoring` (vp / ximp / percentage)
  //--------------------------------------------------------------------------------------------
  function valueOf(r: ResultRow): number {
    return score_type === 'VP'   ? parseFloat(String(r.vp   ?? 0)) :
           score_type === 'XIMP' ? parseFloat(String(r.ximp ?? 0)) :
           parseFloat(String(r.percentage))
  }

  const { partnerOrder, partnerMeta } = useMemo(() => {
    const groups = new Map<number, { name: string; vals: number[] }>()
    sorted.forEach(r => {
      const g = groups.get(r.partner_id) ?? { name: r.partner_name, vals: [] }
      g.vals.push(valueOf(r))
      groups.set(r.partner_id, g)
    })
    const order = [...groups.keys()].sort((a, b) => {
      const va = groups.get(a)!.vals, vb = groups.get(b)!.vals
      return (vb.reduce((s, v) => s + v, 0) / vb.length) - (va.reduce((s, v) => s + v, 0) / va.length)
    })
    const meta = new Map(order.map((id, idx) => {
      const g = groups.get(id)!
      const avg = g.vals.reduce((s, v) => s + v, 0) / g.vals.length
      return [id, { name: g.name, avg, color: PARTNER_COLORS[idx % PARTNER_COLORS.length] }]
    }))
    return { partnerOrder: order, partnerMeta: meta }
  }, [sorted, score_type])

  // First load → top 5; after that keep existing selection, only drop partners no longer available
  useEffect(() => {
    if (partnerOrder.length === 0) return
    if (!initialised.current) {
      setSelectedIds(new Set(partnerOrder.slice(0, CHART_TOP_N_PRESELECTED)))
      initialised.current = true
    } else {
      const available = new Set(partnerOrder)
      setSelectedIds(prev => new Set([...prev].filter(id => available.has(id))))
    }
  }, [partnerOrder])

  const dp   = 2
  const unit = score_type === 'MP' ? '%' : ''

  const graphData: GraphStructure = useMemo(() => {
    if (sorted.length === 0 || (selectedIds.size === 0 && !allLineOn)) return { labels: [], datasets: [] }
    const sessionIndex = new Map(sorted.map((r, i) => [r.session_id, i]))
    const labels = sorted.map(r => fmtDate(r.date))
    const datasets: Datasets[] = partnerOrder
      .filter(id => selectedIds.has(id))
      .map(partnerId => {
        const meta = partnerMeta.get(partnerId)!
        const rows = sorted.filter(r => r.partner_id === partnerId)
        const raw  = rows.map(valueOf)
        const vals = smoothing > 0 ? rollingAvg(raw, smoothing) : raw
        const data: (number | null)[] = Array(sorted.length).fill(null)
        const keys: number[]          = Array(sorted.length).fill(0)
        const tips: string[]          = Array(sorted.length).fill('')
        rows.forEach((r, i) => {
          const slot = sessionIndex.get(r.session_id)
          if (slot === undefined) return
          data[slot] = vals[i]
          keys[slot] = r.session_id
          tips[slot] = smoothing > 0
            ? `${r.date.slice(0, 10)} · ${r.day_of_week} · actual: ${raw[i].toFixed(dp)}${unit}`
            : `${r.date.slice(0, 10)} · ${r.day_of_week}`
        })
        return {
          label: `${meta.name} →`,
          data, keys, keyType: 'seid',
          borderColor: meta.color, tension: 0.2, tooltipData: tips,
        }
      })
    //
    //  "All partners" goes last, so it is drawn on top and the partner lines keep legend
    //  positions 0..n-1 (the legend click looks partners up by position)
    //
    if (allLineOn) {
      const raw  = sorted.map(valueOf)
      const vals = smoothing > 0 ? rollingAvg(raw, smoothing) : raw
      datasets.push({
        label: 'All partners',
        data: vals,
        keys: sorted.map(r => r.session_id),
        keyType: 'seid',
        borderColor: ALL_PARTNERS_COLOR, borderWidth: ALL_PARTNERS_WIDTH, tension: 0.2,
        tooltipData: sorted.map((r, i) => smoothing > 0
          ? `${r.date.slice(0, 10)} · ${r.day_of_week} · ${r.partner_name} · actual: ${raw[i].toFixed(dp)}${unit}`
          : `${r.date.slice(0, 10)} · ${r.day_of_week} · ${r.partner_name}`),
      })
    }
    const graph = { labels, datasets }
    return graph
  }, [sorted, smoothing, score_type, selectedIds, partnerOrder, partnerMeta, allLineOn])

  const overallAvg = sorted.length > 0
    ? parseFloat((sorted.reduce((s, r) => s + valueOf(r), 0) / sorted.length).toFixed(dp))
    : null

  const visibleOrder = partnerOrder.filter(id => selectedIds.has(id))

  //--------------------------------------------------------------------------------------------
  //  toggleId — adds/removes one partner id from the on-graph selection
  //--------------------------------------------------------------------------------------------
  function toggleId(id: number) {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id); else next.add(id)
    setSelectedIds(next)
  }

  //
  //  Partner chips — each MyButton's class (and a selected chip's colour) computed here, not
  //  in the JSX
  //
  const partnerChips = partnerOrder.map(id => {
    const meta = partnerMeta.get(id)!
    const sel  = selectedIds.has(id)
    const cls = `h-auto md:h-auto px-1.5 md:px-1.5 py-0.5 rounded text-xs border transition-colors ${sel ? 'text-white border-transparent hover:bg-transparent' : 'border-gray-300 text-gray-500 bg-white hover:bg-gray-50'}`
    const style = sel ? { backgroundColor: meta.color } : {}
    const text = `${meta.name} (${meta.avg.toFixed(dp)}${unit})`
    return { id, cls, style, text }
  })
  const allChipCls = `h-auto md:h-auto px-1.5 md:px-1.5 py-0.5 rounded text-xs border font-semibold transition-colors ${showAll ? 'text-white border-transparent hover:bg-transparent' : 'border-gray-300 text-gray-500 bg-white hover:bg-gray-50'}`
  const allChipStyle = showAll ? { backgroundColor: ALL_PARTNERS_COLOR } : {}
  const allChipText = overallAvg !== null ? `All partners (${overallAvg.toFixed(dp)}${unit})` : 'All partners'
  const showChips = partnerOrder.length > 0
  const nothingSelected = selectedIds.size === 0 && !allLineOn

  return (
    <div className='space-y-3'>
      <div className='flex items-center gap-4 flex-wrap'>
        <h2 className='text-base font-semibold text-gray-800'>Performance Over Time</h2>
        {overallAvg !== null && (
          <span className='text-sm text-gray-500'>avg <span className='font-medium text-gray-700'>{overallAvg}{score_type === 'MP' ? '%' : 'pts'}</span></span>
        )}
        <div className='flex items-center gap-1.5 ml-auto'>
          <label className='text-xs text-gray-500'>Smooth</label>
          <MySelect value={smoothing} onChange={e => setSmoothing(parseInt(e.target.value, 10))}
            overrideClass='rounded border border-gray-300 px-2 py-0.5 text-xs h-auto md:h-auto w-auto'>
            {SMOOTHING_CHOICES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </MySelect>
        </div>
      </div>

      {/* Partner chips — click to toggle */}
      {showChips && (
        <div className='flex flex-wrap items-center gap-1.5'>
          <span className='text-xs text-gray-500 font-medium whitespace-nowrap'>Show on graph:</span>
          {showAllPartners && (
            <MyButton onClick={() => setShowAll(!showAll)} overrideClass={allChipCls} style={allChipStyle}>
              {allChipText}
            </MyButton>
          )}
          {partnerChips.map(chip => (
            <MyButton key={chip.id} onClick={() => toggleId(chip.id)}
              overrideClass={chip.cls} style={chip.style}>
              {chip.text}
            </MyButton>
          ))}
        </div>
      )}

      {sorted.length === 0 ? (
        <div className='flex items-center justify-center h-48 text-gray-400 text-sm'>No {score_type} results</div>
      ) : nothingSelected ? (
        <div className='flex items-center justify-center h-48 text-gray-400 text-sm'>No partners selected</div>
      ) : (
        <div className='h-[576px]'>
          <MyLineChart
            LineGraphData={graphData}
            GridDisplayY={true}
            xMaxTicksLimit={24}
            onPointClick={key => {
              saveBackNav(BACK_KEY)
              router.push(`/session/${key}`)
            }}
            onLegendClick={idx => {
              const id = visibleOrder[idx]
              if (!id) return
              saveBackNav(BACK_KEY)
              router.push(`/player/${id}`)
            }}
          />
        </div>
      )}

      <p className='text-xs text-gray-500'>
        {sorted.length} session{sorted.length !== 1 ? 's' : ''}
        {' · '}{selectedIds.size} of {partnerOrder.length} partner{partnerOrder.length !== 1 ? 's' : ''}
        {' · '}click point → session · click legend → player page
      </p>
    </div>
  )
}
