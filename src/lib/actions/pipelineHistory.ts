'use server'

//==============================================================================================
//  1) DESCRIPTION
//    pipelineHistory — reads tpip_pipelinelog for the Pipeline page's History tab.
//
//    getPipelineRunsPaged — one page of every logged job of every run, newest first
//    getPipelineRunPlayers — the players checked in one tracked players click
//    getTrackedChecks      — the latest check of each tracked player
//
//  2) NOTES
//    A player's row (pip_sub_sub set) is left out of getPipelineRunsPaged: it belongs under its
//    click. A click cut off before its totals row was logged therefore isn't listed.
//    The bookmark logs a player as "<name> — N on page, M missing" (tracked-missing route); the
//    older server scrape logged the name only, so on_page and missing are null there.
//    Nothing here is cached: the log changes while the page is open.
//
//  3) CHANGE HISTORY
//    2026-12-29 — new
//==============================================================================================

import { fetchFiltered } from 'rs7-shared/fetchFiltered'
import { fetchTotalRows } from 'rs7-shared/fetchTotalRows'
import { table_query } from 'rs7-shared/table_query'
import type { Filter } from 'rs7-shared/structures'
import type { PipelineStatus } from '@/src/lib/actions/pipelineLog'
import { PIPELINE_STEPS } from '@/src/lib/constants'

const PIPELINELOG_TABLE = 'tpip_pipelinelog'

export type TrackedCheck = { pl_plid: number; pl_name: string; pip_created: string | null; on_page: number | null; missing: number | null }

//----------------------------------------------------------------------------------
//  getPipelineRunsPaged — one page of the log, without the per-player rows
//  Params:
//    page         — 1-based page number
//    itemsPerPage — rows on a page
//  Returns: the rows, and the page and row counts of the whole list
//----------------------------------------------------------------------------------
export async function getPipelineRunsPaged(page: number, itemsPerPage: number): Promise<{ rows: PipelineStatus[]; totalPages: number; totalRows: number }> {
  //
  //  Rows with no pip_sub_sub. Written this way because fetchFiltered always adds a value, which
  //  IS NULL can't take
  //
  const filters: Filter[] = [{ column: `COALESCE(pip_sub_sub, '')`, operator: '=', value: '' }]
  const offset = (page - 1) * itemsPerPage
  const [rowsResult, totalResult] = await Promise.all([
    fetchFiltered({
      caller: 'getPipelineRunsPaged', table: PIPELINELOG_TABLE, filters,
      orderBy: 'pip_run_id DESC, pip_created DESC, pip_pipid DESC',
      limit: itemsPerPage, offset, skipCache: true
    }),
    fetchTotalRows({ caller: 'getPipelineRunsPaged', table: PIPELINELOG_TABLE, filters, skipCache: true })
  ])
  if (!rowsResult.ok || !totalResult.ok) throw new Error('getPipelineRunsPaged: ' + (rowsResult.error ?? totalResult.error))
  const paged = { rows: rowsResult.data as PipelineStatus[], totalPages: Math.ceil(totalResult.data / itemsPerPage), totalRows: totalResult.data }
  return paged
}

//----------------------------------------------------------------------------------
//  getPipelineRunPlayers — the player rows logged under one tracked players click
//  Params:
//    run_id, batch, sub_step — the click's pip_run_id, pip_batch and pip_sub_step
//  Returns: the rows in the order the players were checked
//----------------------------------------------------------------------------------
export async function getPipelineRunPlayers(run_id: number, batch: number, sub_step: string | null): Promise<PipelineStatus[]> {
  const result = await table_query({
    caller: 'getPipelineRunPlayers',
    table: PIPELINELOG_TABLE,
    query: `SELECT * FROM tpip_pipelinelog
            WHERE pip_run_id = $1 AND pip_step = ${PIPELINE_STEPS.tracked} AND pip_batch = $2
              AND COALESCE(pip_sub_step, '') = $3 AND pip_sub_sub IS NOT NULL
            ORDER BY pip_sub_sub, pip_created`,
    params: [run_id, batch, sub_step ?? ''],
    skipCache: true
  })
  if (!result.ok) throw new Error('getPipelineRunPlayers: ' + result.error)
  const rows = result.data as PipelineStatus[]
  return rows
}

//----------------------------------------------------------------------------------
//  getTrackedChecks — every tracked player with their latest check
//  Returns: in name order; pip_created, on_page and missing null when never checked
//----------------------------------------------------------------------------------
export async function getTrackedChecks(): Promise<TrackedCheck[]> {
  const result = await table_query({
    caller: 'getTrackedChecks',
    table: 'tpl_players',
    query: `SELECT pl_plid, pl_name, pip_created,
                   SUBSTRING(pip_step_name FROM '(\\d+) on page')::int AS on_page,
                   SUBSTRING(pip_step_name FROM '(\\d+) missing')::int AS missing
            FROM tpl_players
            LEFT JOIN LATERAL (
              SELECT pip_created, pip_step_name FROM tpip_pipelinelog
              WHERE pip_step = ${PIPELINE_STEPS.tracked} AND pip_sub_sub IS NOT NULL
                AND (pip_step_name = pl_name OR STARTS_WITH(pip_step_name, pl_name || ' — '))
              ORDER BY pip_created DESC LIMIT 1
            ) AS latest ON TRUE
            WHERE pl_tracked = TRUE AND pl_player_nzb > 0
            ORDER BY pl_name`,
    params: [],
    skipCache: true
  })
  if (!result.ok) throw new Error('getTrackedChecks: ' + result.error)
  const checks = result.data as TrackedCheck[]
  return checks
}
