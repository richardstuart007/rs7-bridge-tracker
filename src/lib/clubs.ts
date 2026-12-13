//==============================================================================================
//  1) DESCRIPTION
//    clubs — server-side club helpers. A club is stored everywhere by nzbridge's own club
//    number (club_nzb); the name lives only on tcl_clubs.
//
//    refreshClubsFromPage — upserts tcl_clubs from a results page's club dropdown
//    getClubNzbByLabel    — every tcl_clubs name → cl_club_nzb, for matching labels
//    matchClubNzb         — one club label → its club_nzb, or NO_CLUB_NZB when none matches
//
//  2) NOTES
//    Results rows and player rows show the club only as text, so a label is matched
//    against tcl_clubs names (case and whitespace ignored). The dropdown gives each club's
//    CURRENT name, so a session uploaded under an older name matches only when that name is
//    in FORMER_CLUB_LABELS (e.g. "Remuera Bowls & Bridge Inc" for 106); any other unknown
//    name gets NO_CLUB_NZB. AKBC search sessions are set to
//    AKBC_CLUB_NZB directly, and Build Sessions fixes up any stored as NO_CLUB_NZB.
//
//  3) CHANGE HISTORY
//    2026-12-12 — new: replaces CLUB_TRANSLATIONS / NZB_CLUB_NAME_ALIASES name mapping
//    2026-12-13 — refreshClubsFromPage: fixed "cl_club is ambiguous" (no refresh had worked)
//    2026-12-13 — getClubNzbByLabel also returns the former names in FORMER_CLUB_LABELS
//==============================================================================================

import { table_query } from 'rs7-shared/table_query'
import { table_fetch } from 'rs7-shared/table_fetch'
import { write_logging } from 'rs7-shared/write_logging'
import { cache_clearTable } from 'rs7-shared/userCache_store'
import { parseClubOptions, cleanClubLabel } from '@/src/lib/scrape/parseHtml'
import { NO_CLUB_NZB, ARCHIVE_CLUB_NZB, FORMER_CLUB_LABELS } from '@/src/lib/constants'

//----------------------------------------------------------------------------------
//  refreshClubsFromPage — upserts every club in the page's club dropdown into
//  tcl_clubs (new number → new row; known number → name updated when it changed).
//  Never deletes, and never touches the local rows NO_CLUB_NZB / ARCHIVE_CLUB_NZB.
//  The WHERE needs tcl_clubs.cl_club (not bare cl_club): EXCLUDED has the same column.
//  Params:
//    html   — the results page's full HTML
//    caller — for logging
//  Returns: the number of dropdown clubs seen (0 when the page has no dropdown)
//----------------------------------------------------------------------------------
export async function refreshClubsFromPage(html: string, caller: string): Promise<number> {
  const clubs = parseClubOptions(html).filter(c => c.cl_club_nzb !== NO_CLUB_NZB && c.cl_club_nzb !== ARCHIVE_CLUB_NZB)
  if (clubs.length === 0) return 0
  const upsertResult = await table_query({
    caller: `${caller}/refresh-clubs`,
    table: 'tcl_clubs',
    query: `INSERT INTO tcl_clubs (cl_club_nzb, cl_club)
            SELECT * FROM UNNEST($1::int[], $2::varchar[])
            ON CONFLICT (cl_club_nzb) DO UPDATE SET cl_club = EXCLUDED.cl_club
            WHERE tcl_clubs.cl_club IS DISTINCT FROM EXCLUDED.cl_club`,
    params: [clubs.map(c => c.cl_club_nzb), clubs.map(c => c.cl_club)] as unknown as (string | number | boolean | null)[],
    isupdate: true
  })
  if (!upsertResult.ok) {
    write_logging({ lg_functionname: 'refreshClubsFromPage', lg_caller: caller, lg_msg: 'Failed to refresh tcl_clubs from the page dropdown: ' + upsertResult.error, lg_severity: 'E' })
    return 0
  }
  cache_clearTable('tcl_clubs', caller)
  const seen = clubs.length
  return seen
}

//----------------------------------------------------------------------------------
//  getClubNzbByLabel — every tcl_clubs row as a lookup from its name (lower-cased,
//  whitespace collapsed) to cl_club_nzb, plus the names in FORMER_CLUB_LABELS (a
//  current tcl_clubs name wins). Uncached: read right after a refresh.
//  Params:
//    caller — for logging
//  Returns: Map of label key → cl_club_nzb (empty on a read failure)
//----------------------------------------------------------------------------------
export async function getClubNzbByLabel(caller: string): Promise<Map<string, number>> {
  const clubNzbByLabel = new Map<string, number>()
  const fetchResult = await table_fetch({ caller: `${caller}/clubs`, table: 'tcl_clubs', skipCache: true })
  if (!fetchResult.ok) {
    write_logging({ lg_functionname: 'getClubNzbByLabel', lg_caller: caller, lg_msg: 'Failed to read tcl_clubs: ' + fetchResult.error, lg_severity: 'E' })
    return clubNzbByLabel
  }
  for (const former of FORMER_CLUB_LABELS) {
    clubNzbByLabel.set(labelKey(former.label), former.club_nzb)
  }
  for (const row of fetchResult.data as { cl_club_nzb: number; cl_club: string }[]) {
    clubNzbByLabel.set(labelKey(row.cl_club), row.cl_club_nzb)
  }
  return clubNzbByLabel
}

//----------------------------------------------------------------------------------
//  matchClubNzb — the club_nzb for a club label as shown on a page
//  Params:
//    label          — the club text from a results / player row
//    clubNzbByLabel — from getClubNzbByLabel
//  Returns: the matching cl_club_nzb, or NO_CLUB_NZB for a blank or unmatched label
//----------------------------------------------------------------------------------
export function matchClubNzb(label: string, clubNzbByLabel: Map<string, number>): number {
  const club_nzb = clubNzbByLabel.get(labelKey(label)) ?? NO_CLUB_NZB
  return club_nzb
}

//----------------------------------------------------------------------------------
//  labelKey — a club label reduced for matching: cleaned and lower-cased
//----------------------------------------------------------------------------------
function labelKey(label: string): string {
  const key = cleanClubLabel(label).toLowerCase()
  return key
}
