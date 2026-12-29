'use client'

//==============================================================================================
//  1) DESCRIPTION
//    PlayerPageClient — the /player/[id] page body. Two modes: with a ?partner= param it shows
//    that one partnership (heading, then a Data / Graph switch opening on Data: the pair's
//    sessions in the shared history table, or the chart with its scoring toggle); without one
//    it shows the full player view — a heading (club, grade, rank and recent form per scoring
//    type) over a Player History / Partners / Player Stats tab set. Player History has Data /
//    Graph views and "Export all data". Tab state is mirrored to sessionStorage per player id
//    and restored on mount; the history filters are saved by useResultsHistoryFilters.
//
//    Parameters:
//      playerId — the pl_plid to display
//
//  3) CHANGE HISTORY
//    2026-12-12 — club by number: the club filter holds cl_club_nzb and matches each row's
//                 club_nzb; the header shows cl_club; data dictionary names (score_type,
//                 partner_player_nzb, player_nzb)
//    2026-12-13 — partnership view has a scoring toggle, starting on the type the pair plays
//                 most, and lists averages that are zero or below; "All Partners History" is now
//                 "Partners", one row per partner; the Tracked badge became the My players star
//    2026-12-14 — tabs Player History / Partners / Player Stats (History still first); club,
//                 grade and rank in the heading with recent form (last RECENT_FORM_SESSIONS)
//                 per scoring type; the history table moved to ResultsHistory (shared with
//                 the partnership page, which gains Data / Graph opening on Data); one
//                 "Export all data" button; "All partners" graph line; tabs via AppTab;
//                 Consistency from CONSISTENCY_MIN_SESSIONS
//    2026-12-15 — club / grade / rank and recent form moved to a collapsible "Player summary"
//                 MyBox, its open / closed state remembered (PLAYER_SUMMARY_OPEN_STORAGE_KEY)
//    2026-12-29 — recent form leaves out sessions flagged as bad data
//==============================================================================================

import { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { getPlayerById, getPartnerStats, getPlayerAllGroupStats } from '@/src/lib/actions/players'
import { MyPlayerStar } from '@/src/ui/shared/MyPlayerStar'
import { ScoreTypeToggle, formatScoreValue, mostPlayedScoreType } from '@/src/ui/shared/ScoreTypeSelects'
import { AppTab, AppViewSwitch } from '@/src/ui/shared/AppTab'
import { formatRecentForm } from '@/src/lib/formatRecentForm'
import { isCountedResult } from '@/src/lib/isCountedResult'
import PerformanceChart from './PerformanceChart'
import PartnersTable from './PartnersTable'
import { ResultRow, useResultsHistoryFilters, ResultsHistoryTable, ExportAllButton, resultScoreValue } from './ResultsHistory'
import { MyButton } from 'rs7-shared/MyButton'
import MyBox from 'rs7-shared/MyBox'
import { MyBackHomeNav } from 'rs7-shared/MyBackHomeNav'
import { useBackNav } from 'rs7-shared/useBackNav'
import {
  BACK_KEY, SCORING_TYPES, CONSISTENCY_LEVELS, CONSISTENCY_MIN_SESSIONS, SESSION_STORAGE_PREFIX, RECENT_FORM_SESSIONS,
  PLAYER_SUMMARY_OPEN_STORAGE_KEY
} from '@/src/lib/constants'

interface Player {
  pl_plid:             number
  pl_player_nzb: number
  pl_name:             string
  pl_club_nzb:         number
  cl_club:             string | null
  pl_rank:             string
  pl_grade:            string
  pl_rating:           number
  pl_a_points:         number
  pl_b_points:         number
  pl_c_points:         number
}

type PlayerTab = 'history' | 'partners' | 'stats'
type HistoryView = 'data' | 'graph'

//
//  Tabs in display order; Player History is the default
//
const PLAYER_TABS: { value: PlayerTab; label: string }[] = [
  { value: 'history',  label: 'Player History' },
  { value: 'partners', label: 'Partners' },
  { value: 'stats',    label: 'Player Stats' },
]
const HISTORY_VIEWS: { value: HistoryView; label: string }[] = [
  { value: 'data',  label: 'Data' },
  { value: 'graph', label: 'Graph' },
]
const CLEAR_BUTTON_CLASS = 'text-xs text-blue-600 hover:underline bg-transparent hover:bg-transparent h-auto md:h-auto px-0'

//----------------------------------------------------------------------------------
//  playerStorageKey — the per-player sessionStorage key for this page's saved state
//----------------------------------------------------------------------------------
function playerStorageKey(id: number): string {
  const key = `${SESSION_STORAGE_PREFIX}player_state_${id}`
  return key
}

//----------------------------------------------------------------------------------
//  loadPlayerSaved — the parsed saved state for one player id, or null when absent
//  or unparseable
//----------------------------------------------------------------------------------
function loadPlayerSaved(id: number) {
  try { return JSON.parse(sessionStorage.getItem(playerStorageKey(id)) ?? 'null') } catch { return null }
}

export default function PlayerPageClient({ playerId }: { playerId: number }) {
  const searchParams = useSearchParams()
  const partnerParam = searchParams.get('partner')
  const filterPartnerId = partnerParam ? parseInt(partnerParam, 10) : null
  const restoredRef  = useRef(false)

  const backPath = useBackNav(BACK_KEY)

  const [player,       setPlayer]       = useState<Player | null>(null)
  const [results,      setResults]      = useState<ResultRow[]>([])
  const [partnerStats, setPartnerStats] = useState<{ a2_score_type: string; a2_sessions: number; a2_score_avg: number; a2_score_stddev: number | null }[]>([])
  const [playerStats,  setPlayerStats]  = useState<{
    a1_group: string; a1_score_type: string; a1_sessions: number; a1_score_avg: number; a1_score_stddev: number | null
    a1_pct_rank: number | null; a1_avg_rank: number | null; a1_group_total: number | null
  }[]>([])
  const [loading,      setLoading]      = useState(true)
  const [error,        setError]        = useState<string | null>(null)

  const [score_type,       setScore_type]       = useState<(typeof SCORING_TYPES)[number]>('MP')
  const [pair_score_type,  setPair_score_type]  = useState<(typeof SCORING_TYPES)[number] | null>(null)
  const [stats_score_type, setStats_score_type] = useState<(typeof SCORING_TYPES)[number]>('MP')
  const [activeTab,        setActiveTab]        = useState<PlayerTab>('history')
  const [historyView,      setHistoryView]      = useState<HistoryView>('data')
  const [pairView,         setPairView]         = useState<HistoryView>('data')

  //
  //  The history table's filters: one saved state per player, and one per partnership
  //
  const historyKey = filterPartnerId !== null
    ? `${SESSION_STORAGE_PREFIX}pair_history_${playerId}_${filterPartnerId}`
    : `${SESSION_STORAGE_PREFIX}player_history_${playerId}`
  const history = useResultsHistoryFilters(results, historyKey)

  // ── Restore from sessionStorage on mount (does NOT set restoredRef) ──
  useEffect(() => {
    const s = loadPlayerSaved(playerId)
    if (s) {
      if (s.activeTab === 'stats' || s.activeTab === 'history' || s.activeTab === 'partners') setActiveTab(s.activeTab)
      if (s.historyView === 'data' || s.historyView === 'graph') setHistoryView(s.historyView)
      if (s.score_type)       setScore_type(s.score_type as (typeof SCORING_TYPES)[number])
      if (s.stats_score_type) setStats_score_type(s.stats_score_type as (typeof SCORING_TYPES)[number])
    }
  }, [playerId])

  // ── Save to sessionStorage on every change (guarded until after restore) ──
  useEffect(() => {
    if (!restoredRef.current) return
    try {
      sessionStorage.setItem(playerStorageKey(playerId), JSON.stringify({
        activeTab, historyView, score_type, stats_score_type,
      }))
    } catch {}
  }, [playerId, activeTab, historyView, score_type, stats_score_type])

  // ── Mark restoration complete (declared after save so save is blocked on first render) ──
  useEffect(() => {
    restoredRef.current = true
  }, [playerId])

  useEffect(() => {
    if (isNaN(playerId)) { setError('Invalid player ID'); setLoading(false); return }
    setLoading(true); setResults([])
    //------------------------------------------------------------------------------------------
    //  load — fetches the player row, their results, all-group stats and (in partner mode) the
    //  pair stats in parallel, into the matching state
    //------------------------------------------------------------------------------------------
    async function load() {
      try {
        const url = filterPartnerId
          ? `/api/players/${playerId}/results?partner_id=${filterPartnerId}`
          : `/api/players/${playerId}/results`
        const [playerData, resultsRes, statsRow, allStats] = await Promise.all([
          getPlayerById(playerId),
          fetch(url),
          filterPartnerId ? getPartnerStats(playerId, filterPartnerId) : Promise.resolve(null),
          getPlayerAllGroupStats(playerId)
        ])
        if (!playerData) { setError(`Player ${playerId} not found`); return }
        setPlayer(playerData as Player)
        if (statsRow?.length) setPartnerStats(statsRow)
        if (allStats?.length) setPlayerStats(allStats)
        if (resultsRes.ok) setResults(await resultsRes.json())
      } catch (err) { setError(String(err)) }
      finally { setLoading(false) }
    }
    load()
  }, [playerId, filterPartnerId])

  if (loading) return <div className='text-sm text-gray-500 py-8 text-center'>Loading…</div>
  if (error)   return <div className='rounded bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700'>{error}</div>
  if (!player) return null

  const fileStem = player.pl_name.replace(/\s+/g, '_')
  const hasResults = results.length > 0

  // ── Partnership mode ──────────────────────────────────────────────────────
  if (filterPartnerId !== null) {
    const partnerName = results[0]?.partner_name ?? `Player ${filterPartnerId}`
    //
    //  Until the user picks a scoring type, chart the one this pair plays most
    //
    const chart_score_type = pair_score_type ?? mostPlayedScoreType(results)
    const pairSessions = partnerStats.length ? partnerStats.reduce((sum, r) => sum + r.a2_sessions, 0) : results.length
    const pairSessionsText = `${pairSessions} session${pairSessions !== 1 ? 's' : ''} together`
    const pairAverages = partnerStats
      .filter(r => r.a2_sessions > 0)
      .map(r => ({ key: r.a2_score_type, label: `${r.a2_score_type} Avg:`, value: formatScoreValue(r.a2_score_type, r.a2_score_avg) }))
    const pairFileName = `${fileStem}_with_${partnerName.replace(/\s+/g, '_')}_all_results.csv`
    const showPairData = pairView === 'data'
    const showPairGraph = pairView === 'graph'
    const showPairClear = showPairData && history.hasFilter
    return (
      <div className='space-y-6'>
        <div className='rounded border border-gray-200 p-4'>
          <MyBackHomeNav backPath={backPath} backLabel={player.pl_name} linkClass='text-xs text-blue-600 hover:underline' />
          <h1 className='text-xl font-bold text-gray-900 mt-1'>
            {player.pl_name} <span className='text-gray-400 font-normal'>with</span> {partnerName}
          </h1>
          <div className='flex flex-wrap gap-4 text-sm text-gray-500 mt-1'>
            <span>{pairSessionsText}</span>
            {pairAverages.map(a => (
              <span key={a.key}>{a.label} <strong>{a.value}</strong></span>
            ))}
          </div>
        </div>
        <div className='rounded border border-gray-200 p-4'>
          {!hasResults
            ? <div className='text-sm text-gray-400 py-4 text-center'>No results recorded for this partnership</div>
            : (
              <>
                <div className='flex items-center justify-between mb-3'>
                  <AppViewSwitch options={HISTORY_VIEWS} value={pairView} onChange={setPairView} />
                  <div className='flex items-center gap-2'>
                    {showPairClear && <MyButton onClick={history.clearFilters} overrideClass={CLEAR_BUTTON_CLASS}>Clear filters</MyButton>}
                    <ExportAllButton player={player} results={results} fileName={pairFileName} />
                  </div>
                </div>
                {showPairData && <ResultsHistoryTable history={history} playerId={playerId} showPartner={false} />}
                {showPairGraph && (
                  <>
                    <div className='flex items-center gap-2 mb-3'>
                      <ScoreTypeToggle value={chart_score_type} onChange={setPair_score_type} />
                    </div>
                    <PerformanceChart results={results} score_type={chart_score_type} />
                  </>
                )}
              </>
            )}
        </div>
      </div>
    )
  }

  // ── Full player view ──────────────────────────────────────────────────────
  //
  //  Heading: club, grade and rank, then one recent-form line per scoring type played
  //
  const playerDetail = [player.cl_club, player.pl_grade && `Grade ${player.pl_grade}`, player.pl_rank && `Rank ${player.pl_rank}`]
    .filter(Boolean).join(' · ')
  const formLines = recentFormLines(results)
  const tabs = PLAYER_TABS.map(t => ({ ...t, isActive: activeTab === t.value }))
  const showHistory = activeTab === 'history'
  const showPartners = activeTab === 'partners'
  const showStats = activeTab === 'stats'
  const showHistoryData = historyView === 'data'
  const showHistoryGraph = historyView === 'graph'
  const showHistoryClear = showHistoryData && history.hasFilter
  const historyCountText = `${history.filteredRows.length} of ${results.length}`
  const playerFileName = `${fileStem}_all_results.csv`

  return (
    <div className='space-y-6'>
      {/* Player info */}
      <div className='rounded border border-gray-200 p-4'>
        <div className='mb-1'>
          <MyBackHomeNav backPath={backPath} linkClass='text-xs text-blue-600 hover:underline' />
        </div>
        <div className='flex items-baseline gap-3'>
          <h1 className='text-xl font-bold text-gray-900'>{player.pl_name}</h1>
          <span className='text-xs text-gray-400'>NZ Bridge #{player.pl_player_nzb}</span>
          <MyPlayerStar plid={player.pl_plid} name={player.pl_name} showLabel />
        </div>
      </div>

      {/* Player summary — club, grade, rank and recent form; open / closed remembered */}
      <MyBox title='Player summary' collapsible defaultOpen storageKey={PLAYER_SUMMARY_OPEN_STORAGE_KEY}>
        <div className='text-sm text-gray-600'>{playerDetail}</div>
        {formLines.map(line => <div key={line} className='text-sm text-gray-600'>{line}</div>)}
      </MyBox>

      {/* Tabs */}
      <div className='flex gap-1 border-b border-gray-200'>
        {tabs.map(t => (
          <AppTab key={t.value} kind='main' active={t.isActive} onClick={() => setActiveTab(t.value)}>{t.label}</AppTab>
        ))}
      </div>

      {/* Player History */}
      {showHistory && (
        <div className='rounded border border-gray-200 p-4'>
          <div className='flex items-center justify-between mb-3'>
            <div className='flex items-center gap-3'>
              <h2 className='text-base font-semibold text-gray-800'>
                Player History
                <span className='ml-2 text-xs font-normal text-gray-400'>{historyCountText}</span>
              </h2>
              <AppViewSwitch options={HISTORY_VIEWS} value={historyView} onChange={setHistoryView} />
            </div>
            <div className='flex items-center gap-2'>
              {showHistoryClear && <MyButton onClick={history.clearFilters} overrideClass={CLEAR_BUTTON_CLASS}>Clear filters</MyButton>}
              <ExportAllButton player={player} results={results} fileName={playerFileName} />
            </div>
          </div>
          {!hasResults && <div className='text-sm text-gray-400 py-4 text-center'>No results recorded yet</div>}
          {hasResults && showHistoryGraph && (
            <>
              <div className='flex items-center gap-2 mb-3'>
                <ScoreTypeToggle value={score_type} onChange={setScore_type} />
              </div>
              <PerformanceChart results={history.filteredRows} score_type={score_type} showAllPartners />
            </>
          )}
          {hasResults && showHistoryData && <ResultsHistoryTable history={history} playerId={playerId} showPartner />}
        </div>
      )}

      {/* Partners */}
      {showPartners && (
        <div className='rounded border border-gray-200 p-4'>
          {!hasResults
            ? <div className='text-sm text-gray-400 py-4 text-center'>No results recorded yet</div>
            : <PartnersTable results={results} playerId={playerId} />}
        </div>
      )}

      {/* Player Stats */}
      {showStats && (
        <div className='rounded border border-gray-200 p-4'>
          <div className='flex flex-wrap gap-4 text-sm text-gray-600'>
            {player.pl_rating > 0 && <span>Rating: {player.pl_rating}</span>}
            {player.pl_a_points > 0 && <span>A pts: {player.pl_a_points}</span>}
            {player.pl_b_points > 0 && <span>B pts: {player.pl_b_points}</span>}
            {player.pl_c_points > 0 && <span>C pts: {player.pl_c_points}</span>}
          </div>
          {playerStats.length > 0 && (() => {
            const byGrp: Record<string, Record<string, (typeof playerStats)[number]>> = {}
            playerStats.forEach(r => { (byGrp[r.a1_group] ??= {})[r.a1_score_type] = r })
            const grps = (['A', 'B', 'C', 'all'] as const).filter(g => byGrp[g])
            //------------------------------------------------------------------------------------
            //  consistencyLabel — the CONSISTENCY_LEVELS band a pct_rank falls into (first
            //  whose `max` it is under), or null when pct_rank is null
            //------------------------------------------------------------------------------------
            function consistencyLabel(pctRank: number | null): { text: string; cls: string } | null {
              if (pctRank === null) return null
              return CONSISTENCY_LEVELS.find(level => pctRank < level.max) ?? null
            }
            return (
              <div className='mt-2'>
                <div className='flex items-center gap-1.5 mb-1.5'>
                  <span className='text-xs text-gray-500'>Scoring</span>
                  <ScoreTypeToggle value={stats_score_type} onChange={setStats_score_type} />
                </div>
                <table className='text-sm text-gray-600'>
                  <thead>
                    <tr>
                      <th className='text-center font-semibold text-gray-500 pb-1 px-4'>Tournament<br/>Type</th>
                      <th className='text-right text-gray-400 font-normal pb-1 px-4'>Avg</th>
                      <th className='text-right text-gray-400 font-normal pb-1 px-4'>Rank</th>
                      <th className='text-right text-gray-400 font-normal pb-1 px-4'>Sessions</th>
                      <th className='text-left text-gray-400 font-normal pb-1 px-4'>Consistency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grps.map(g => {
                      const r = byGrp[g][stats_score_type]
                      const sessions = r?.a1_sessions ?? 0
                      const label = consistencyLabel(r?.a1_pct_rank ?? null)
                      return (
                        <tr key={g}>
                          <td className='text-center text-gray-600 row-cell px-4'>{g === 'all' ? 'All' : g}</td>
                          <td className='text-right font-medium text-gray-700 row-cell px-4'>
                            {sessions > 0 ? formatScoreValue(stats_score_type, r.a1_score_avg) : '—'}
                          </td>
                          <td className='text-right text-xs text-gray-400 row-cell px-4'>
                            {sessions > 0
                              ? (r.a1_avg_rank != null ? `${r.a1_avg_rank} of ${r.a1_group_total}` : 'Not enough sessions')
                              : ''}
                          </td>
                          <td className='text-right text-gray-500 row-cell px-4'>
                            {sessions > 0 ? sessions : ''}
                          </td>
                          <td className={`text-left row-cell px-4 text-xs font-medium ${label?.cls ?? 'text-gray-300'}`}>
                            {sessions >= CONSISTENCY_MIN_SESSIONS && label ? `${label.text} (${parseFloat(String(r.a1_score_stddev)).toFixed(2)})` : ''}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )
          })()}
        </div>
      )}

    </div>
  )
}

//----------------------------------------------------------------------------------
//  recentFormLines — the heading's recent-form lines, one per scoring type the player
//  has played (summaries and bad data left out): the all-time average and the average of the latest
//  RECENT_FORM_SESSIONS sessions (newest by date, then run id), as getRecentForm does
//  Params: results — every result of the player
//  Returns: the lines, in SCORING_TYPES order
//----------------------------------------------------------------------------------
function recentFormLines(results: ResultRow[]): string[] {
  const lines = SCORING_TYPES.flatMap(score_type => {
    const played = results
      .filter(r => r.score_type === score_type && isCountedResult(r))
      .sort((a, b) => (a.date !== b.date ? (a.date > b.date ? -1 : 1) : b.run_id - a.run_id))
    if (played.length === 0) return []
    const values = played.map(resultScoreValue)
    const recent = values.slice(0, RECENT_FORM_SESSIONS)
    const allAvg = values.reduce((sum, v) => sum + v, 0) / values.length
    const recentAvg = recent.reduce((sum, v) => sum + v, 0) / recent.length
    const line = formatRecentForm(score_type, allAvg, recentAvg)
    return [line]
  })
  return lines
}
