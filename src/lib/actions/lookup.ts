'use server'

import { table_fetch } from 'rs7-shared/table_fetch'
import { write_logging } from 'rs7-shared/write_logging'

//----------------------------------------------------------------------------------
//  getAllRanks — every trk_ranks row, ordered by rk_rank (uncached)
//----------------------------------------------------------------------------------
export async function getAllRanks() {
  const result = await table_fetch({ caller: 'getAllRanks', table: 'trk_ranks', orderBy: 'rk_rank ASC', skipCache: true })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getAllRanks', lg_caller: 'getAllRanks', lg_msg: 'Failed to fetch trk_ranks: ' + result.error, lg_severity: 'E' })
    return []
  }
  return result.data
}

//----------------------------------------------------------------------------------
//  getAllClubs — every tcl_clubs row, ordered by cl_club (uncached)
//----------------------------------------------------------------------------------
export async function getAllClubs() {
  const result = await table_fetch({ caller: 'getAllClubs', table: 'tcl_clubs', orderBy: 'cl_club ASC', skipCache: true })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getAllClubs', lg_caller: 'getAllClubs', lg_msg: 'Failed to fetch tcl_clubs: ' + result.error, lg_severity: 'E' })
    return []
  }
  return result.data
}

//----------------------------------------------------------------------------------
//  getAllGrades — every tgr_grades row, ordered by gr_grade (uncached)
//----------------------------------------------------------------------------------
export async function getAllGrades() {
  const result = await table_fetch({ caller: 'getAllGrades', table: 'tgr_grades', orderBy: 'gr_grade ASC', skipCache: true })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getAllGrades', lg_caller: 'getAllGrades', lg_msg: 'Failed to fetch tgr_grades: ' + result.error, lg_severity: 'E' })
    return []
  }
  return result.data
}

//----------------------------------------------------------------------------------
//  getAllEventTypes — every tet_event_types row, ordered by et_event_type (uncached)
//----------------------------------------------------------------------------------
export async function getAllEventTypes() {
  const result = await table_fetch({ caller: 'getAllEventTypes', table: 'tet_event_types', orderBy: 'et_event_type ASC', skipCache: true })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getAllEventTypes', lg_caller: 'getAllEventTypes', lg_msg: 'Failed to fetch tet_event_types: ' + result.error, lg_severity: 'E' })
    return []
  }
  return result.data
}
