'use server'

//==============================================================================================
//  1) DESCRIPTION
//    rebuildPlayerStats / rebuildPartnerStats — recompute
//    ta1_player_stats and/or ta2_partner_stats for every tournament group (A/B/C plus
//    'all') via upsert, logging each group computation as its own sub-step under
//    pipeline step 4 (player) or step 5 (partner).
//
//    Parameters:
//      forceNewRun — allocate a fresh pip_run_id instead of reusing the current run's
//                    (default false)
//
//    Returns:
//      player_rows / partner_rows — total ta1_player_stats / ta2_partner_stats rows upserted
//                                   across all groups
//      groups — per-group row counts, keyed `player-<grp>` / `partner-<grp>`
//
//  2) NOTES
//    `groups` is keyed 'player-a' … 'partner-all'. Each group computation is
//    logged as a separate sub-step (a/b/c/d ↔ Group A/B/C/All) rather than one aggregate
//    row.
//
//    Each has its own route (/api/build/stats-player, /api/build/stats-partner) so a slow half
//    can't starve the other's maxDuration.
//
//  3) CHANGE HISTORY
//    2026-08-31 — split rebuildAllStats into rebuildPlayerStats + rebuildPartnerStats
//                 (each with its own cron route); rebuildAllStats now just calls both.
//                 Collapsed PLAYER_SUB_STEP/PARTNER_SUB_STEP into one GROUP_SUB_STEP map.
//    2026-12-29 — rebuildAllStats removed (nothing called it any more)
//==============================================================================================

import { logPipelineStep, resolvePipRunId } from '@/src/lib/actions/pipelineLog'
import { computePlayerGroupStats, computePartnerGroupStats } from '@/src/lib/actions/statsCompute'
import { TOURNAMENT_GROUPS, TOURNAMENT_GROUP_ALL, PIPELINE_STEPS } from '@/src/lib/constants'

export type RebuildPlayerStatsResult = {
  player_rows: number
  groups:      Record<string, number>
}

export type RebuildPartnerStatsResult = {
  partner_rows: number
  groups:       Record<string, number>
}

const GROUP_SUB_STEP: Record<string, string> = { A: 'a', B: 'b', C: 'c', [TOURNAMENT_GROUP_ALL]: 'd' }

//----------------------------------------------------------------------------------
//  rebuildPlayerStats — recompute ta1_player_stats for every tournament group, one
//  logged sub-step per group under pipeline step 4
//----------------------------------------------------------------------------------
export async function rebuildPlayerStats(forceNewRun = false): Promise<RebuildPlayerStatsResult> {
  const run_id = await resolvePipRunId(forceNewRun)
  const groups: Record<string, number> = {}

  let player_rows = 0
  for (const grp of [...TOURNAMENT_GROUPS, TOURNAMENT_GROUP_ALL]) {
    const t0 = Date.now()
    const { inserted, inputRecs } = await computePlayerGroupStats(grp)
    player_rows += inserted
    groups[`player-${grp.toLowerCase()}`] = inserted
    await logPipelineStep({
      run_id, step: PIPELINE_STEPS.playerStats, sub_step: GROUP_SUB_STEP[grp], step_name: `Player Stats — Group ${grp === TOURNAMENT_GROUP_ALL ? 'All' : grp}`,
      input_table: 'tre_results', input_recs: inputRecs, output_table: 'ta1_player_stats', output_recs: inserted,
      duration_ms: Date.now() - t0
    })
  }

  return { player_rows, groups }
}

//----------------------------------------------------------------------------------
//  rebuildPartnerStats — recompute ta2_partner_stats for every tournament group, one
//  logged sub-step per group under pipeline step 5
//----------------------------------------------------------------------------------
export async function rebuildPartnerStats(forceNewRun = false): Promise<RebuildPartnerStatsResult> {
  const run_id = await resolvePipRunId(forceNewRun)
  const groups: Record<string, number> = {}

  let partner_rows = 0
  for (const grp of [...TOURNAMENT_GROUPS, TOURNAMENT_GROUP_ALL]) {
    const t0 = Date.now()
    const { inserted, inputRecs } = await computePartnerGroupStats(grp)
    partner_rows += inserted
    groups[`partner-${grp.toLowerCase()}`] = inserted
    await logPipelineStep({
      run_id, step: PIPELINE_STEPS.partnerStats, sub_step: GROUP_SUB_STEP[grp], step_name: `Partner Stats — Group ${grp === TOURNAMENT_GROUP_ALL ? 'All' : grp}`,
      input_table: 'tre_results', input_recs: inputRecs, output_table: 'ta2_partner_stats', output_recs: inserted,
      duration_ms: Date.now() - t0
    })
  }

  return { partner_rows, groups }
}
