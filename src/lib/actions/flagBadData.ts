'use server'

//==============================================================================================
//  1) DESCRIPTION
//    flagBadData — checks every session not checked yet and records in se_data_code whether its
//    scores can be trusted. A flagged session is still shown, but left out of every statistic
//    (COUNTED_SESSION_SQL / isCountedResult).
//
//    Parameters: none
//
//    Returns:
//      checked — sessions checked in this run
//      flagged — how many of them were flagged as bad
//      error   — why the check failed (nothing was checked), or null
//
//  2) NOTES
//    se_data_code: NULL = not checked yet; DATA_CODE_GOOD = good (passed, or fixed by hand); any
//    other code = bad, with its reason in DATA_CODE_REASONS. Only NULL rows are looked at, so a
//    manual fix (DATA_CODE_GOOD set by SQL) is never flagged again; set it to NULL to have a
//    session checked again.
//    A session without results stays NULL until it has some.
//    Runs at the end of Build Results (buildResultsFromStaging), so always before the stats,
//    and from "Check for bad data" on /owner/builddata (tse tab), e.g. after a code is set to NULL.
//    Rules, whole session at a time:
//      - a score at SCORE_LIMIT_MIN or SCORE_LIMIT_MAX (Build Results cut it off there)
//      - unknown score type
//      - VP with a negative score (IMPs labelled VP)
//      - XIMP with every score from 0 to VP_SCORE_SANITY_MAX (VPs labelled XIMP); a real
//        cross-IMP session has negative or higher scores
//      - MP with a score below MP_PERCENTAGE_MIN or above MP_PERCENTAGE_MAX
//
//  3) CHANGE HISTORY
//    2026-12-29 — new
//==============================================================================================

import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'
import {
  BAD_DATA_CODES, DATA_CODE_GOOD, MP_PERCENTAGE_MIN, MP_PERCENTAGE_MAX, SCORE_LIMIT_MIN, SCORE_LIMIT_MAX,
  UNKNOWN_SCORE_TYPE, VP_SCORE_SANITY_MAX
} from '@/src/lib/constants'

export type FlagBadDataResult = { checked: number; flagged: number; error: string | null }

export async function flagBadData(): Promise<FlagBadDataResult> {
  const result = await table_query({
    caller: 'flagBadData',
    table: 'tse_sessions',
    query: `UPDATE tse_sessions
            SET se_data_code = CASE
              WHEN score_min <= ${SCORE_LIMIT_MIN} OR score_max >= ${SCORE_LIMIT_MAX} THEN '${BAD_DATA_CODES.scoreCutOff}'
              WHEN se_score_type = '${UNKNOWN_SCORE_TYPE}' THEN '${BAD_DATA_CODES.unknownScoreType}'
              WHEN se_score_type = 'VP' AND score_min < 0 THEN '${BAD_DATA_CODES.negativeVp}'
              WHEN se_score_type = 'XIMP' AND score_min >= 0 AND score_max <= ${VP_SCORE_SANITY_MAX} THEN '${BAD_DATA_CODES.vpLabelledXimp}'
              WHEN se_score_type = 'MP' AND (score_min < ${MP_PERCENTAGE_MIN} OR score_max > ${MP_PERCENTAGE_MAX}) THEN '${BAD_DATA_CODES.impossibleMp}'
              ELSE '${DATA_CODE_GOOD}'
            END
            FROM (
              SELECT re_seid, MIN(re_score_value) AS score_min, MAX(re_score_value) AS score_max
              FROM tre_results
              WHERE re_seid IN (SELECT se_seid FROM tse_sessions WHERE se_data_code IS NULL)
              GROUP BY re_seid
            ) AS scores
            WHERE se_seid = re_seid AND se_data_code IS NULL
            RETURNING se_seid, se_data_code`,
    params: [],
    isupdate: true
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'flagBadData', lg_caller: 'flagBadData', lg_msg: 'Sessions not checked for bad data: ' + result.error, lg_severity: 'E' })
    return { checked: 0, flagged: 0, error: result.error }
  }
  const rows = result.data as { se_seid: number; se_data_code: string }[]
  const flagged = rows.filter(r => r.se_data_code !== DATA_CODE_GOOD).length
  return { checked: rows.length, flagged, error: null }
}
