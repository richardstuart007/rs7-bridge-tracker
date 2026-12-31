'use server'

import { table_fetch } from 'rs7-shared/table_fetch'
import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'
import { fetchFiltered } from 'rs7-shared/fetchFiltered'
import { fetchTotalPages } from 'rs7-shared/fetchTotalPages'
import type { Filter } from 'rs7-shared/structures'

const SESSIONS_TABLE = 'tse_sessions'

export type SessionFilters = {
  dateFrom?:         string
  days?:             string[]
  score_type?:       string[]
  name?:             string
  runId?:            string
  club_nzb?:         number[]
  eventTypes?:       string[]
  summaryTypes?:     string[]
  tournamentTypes?:  string[]
}

export type SessionListRow = {
  se_seid:         number
  se_run_id:       number
  se_date:         string
  se_day_of_week:  string
  se_score_type:   string
  se_event_name:   string
  se_tournament:   string
  se_club_nzb:     number
  cl_club:         string   // the club name, looked up from tcl_clubs by se_club_nzb
  se_event_type:   string
  se_is_summary:   boolean | null
  se_data_code:    string | null   // DATA_CODE_GOOD, or why it is bad data; null not checked
}

//----------------------------------------------------------------------------------
//  buildSessionFilters — SessionFilters → Filter[] for fetchFiltered/fetchTotalPages.
//  `column` is passed straight into the generated SQL, so a raw expression (e.g.
//  RIGHT(se_tournament, 1)) works the same as a plain column name — used here for the
//  tournament-type filter (derived from se_tournament's last character) and the boolean
//  se_is_summary column (cast to text, since Filter.value doesn't accept boolean).
//----------------------------------------------------------------------------------
function buildSessionFilters(f: SessionFilters): Filter[] {
  const result: Filter[] = []
  if (f.dateFrom) result.push({ column: 'se_date', operator: '>=', value: f.dateFrom })
  if (f.days && f.days.length > 0)
    result.push({ column: 'se_day_of_week', operator: 'IN', value: f.days })
  if (f.score_type && f.score_type.length > 0)
    result.push({ column: 'se_score_type', operator: 'IN', value: f.score_type })
  if (f.name)    result.push({ column: 'se_event_name', operator: 'LIKE', value: f.name })
  if (f.runId)   result.push({ column: 'se_run_id::text', operator: 'LIKE', value: f.runId })
  if (f.club_nzb && f.club_nzb.length > 0)
    result.push({ column: 'se_club_nzb', operator: 'IN', value: f.club_nzb })
  if (f.eventTypes && f.eventTypes.length > 0)
    result.push({ column: 'se_event_type', operator: 'IN', value: f.eventTypes })
  if (f.summaryTypes?.length === 1) {
    if (f.summaryTypes[0] === 'Summary') result.push({ column: 'se_is_summary::text', operator: '=',  value: 'true' })
    else                                 result.push({ column: 'se_is_summary::text', operator: '<>', value: 'true' })
  }
  if (f.tournamentTypes && f.tournamentTypes.length > 0)
    result.push({ column: 'RIGHT(se_tournament, 1)', operator: 'IN', value: f.tournamentTypes })
  return result
}

//----------------------------------------------------------------------------------
//  withDateText — the same rows with se_date as 'YYYY-MM-DD' text. se_date is a plain
//  calendar date (the day played in NZ), but the pg driver returns it as a Date at the
//  server's local midnight; turned into UTC, that is the day before on a NZ PC.
//  Params: rows — tse_sessions rows as read from the database
//  Returns: the rows with se_date as text
//----------------------------------------------------------------------------------
function withDateText(rows: any[]): any[] {
  const dated = rows.map(r => ({ ...r, se_date: toDateText(r.se_date) }))
  return dated
}

//----------------------------------------------------------------------------------
//  toDateText — a database date as 'YYYY-MM-DD', read from its local day, month and
//  year
//  Params: value — a Date at local midnight, or text already starting 'YYYY-MM-DD'
//  Returns: the date text
//----------------------------------------------------------------------------------
function toDateText(value: Date | string): string {
  if (!(value instanceof Date)) return String(value).slice(0, 10)
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  const dateText = `${value.getFullYear()}-${month}-${day}`
  return dateText
}

//----------------------------------------------------------------------------------
//  getSessionsPaged — real server-side pagination for the Home page's Sessions tab.
//  Returns only the current page's rows plus the total page count for the same filter
//  set, instead of loading the whole table client-side. Each row gets cl_club, the club
//  name looked up from tcl_clubs by se_club_nzb ('' when the number has no tcl_clubs row).
//----------------------------------------------------------------------------------
export async function getSessionsPaged(
  page: number,
  itemsPerPage: number,
  filters: SessionFilters = {}
): Promise<{ rows: SessionListRow[]; totalPages: number }> {
  const filterArray = buildSessionFilters(filters)
  const offset = (page - 1) * itemsPerPage

  const [rowsResult, pagesResult] = await Promise.all([
    fetchFiltered({
      table: SESSIONS_TABLE,
      filters: filterArray,
      orderBy: 'se_date DESC',
      limit: itemsPerPage,
      offset,
      caller: 'getSessionsPaged'
    }),
    fetchTotalPages({
      table: SESSIONS_TABLE,
      filters: filterArray,
      items_per_page: itemsPerPage,
      caller: 'getSessionsPaged'
    })
  ])

  if (!rowsResult.ok || !pagesResult.ok) {
    write_logging({ lg_functionname: 'getSessionsPaged', lg_caller: 'getSessionsPaged', lg_msg: 'Failed to page tse_sessions: ' + (rowsResult.error ?? pagesResult.error), lg_severity: 'E' })
    return { rows: [], totalPages: 0 }
  }

  //
  //  fetchFiltered reads one table — add the club name from tcl_clubs by number
  //
  const clubsResult = await table_fetch({ caller: 'getSessionsPaged/clubs', table: 'tcl_clubs' })
  const clubs = clubsResult.ok ? (clubsResult.data as { cl_club_nzb: number; cl_club: string }[]) : []
  const clubByNzb = new Map(clubs.map(c => [c.cl_club_nzb, c.cl_club]))
  const rows = (withDateText(rowsResult.data) as Omit<SessionListRow, 'cl_club'>[]).map(r => ({ ...r, cl_club: clubByNzb.get(r.se_club_nzb) ?? '' }))
  const paged = { rows, totalPages: pagesResult.data }
  return paged
}

//----------------------------------------------------------------------------------
//  getSessionsByYear — every session for the given calendar year (se_date DESC), or
//  every session when year is null
//----------------------------------------------------------------------------------
export async function getSessionsByYear(year: number | null) {
  const result = await table_query({
    caller: 'getSessionsByYear',
    table: 'tse_sessions',
    query: year
      ? `SELECT * FROM ${SESSIONS_TABLE} WHERE EXTRACT(YEAR FROM se_date) = $1 ORDER BY se_date DESC`
      : `SELECT * FROM ${SESSIONS_TABLE} ORDER BY se_date DESC`,
    params: year ? [year] : []
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getSessionsByYear', lg_caller: 'getSessionsByYear', lg_msg: 'Failed to fetch sessions by year: ' + result.error, lg_severity: 'E' })
    return []
  }
  const rows = withDateText(result.data)
  return rows
}

//----------------------------------------------------------------------------------
//  getSessionById — the tse_sessions row for se_seid plus its club name cl_club (1:1
//  join to tcl_clubs on se_club_nzb), or null
//----------------------------------------------------------------------------------
export async function getSessionById(seId: number) {
  const result = await table_query({
    caller: 'getSessionById',
    table: 'tse_sessions',
    query: `SELECT * FROM tse_sessions
            LEFT JOIN tcl_clubs ON cl_club_nzb = se_club_nzb
            WHERE se_seid = $1`,
    params: [seId]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getSessionById', lg_caller: 'getSessionById', lg_msg: 'Failed to fetch session by seid: ' + result.error, lg_severity: 'E' })
    return null
  }
  const session = withDateText(result.data)[0] ?? null
  return session
}

//----------------------------------------------------------------------------------
//  getLatestSessionDate — the newest se_date in tse_sessions as 'YYYY-MM-DD' (the
//  "Results up to" date), or null when there are no sessions
//----------------------------------------------------------------------------------
export async function getLatestSessionDate(): Promise<string | null> {
  const result = await table_query({
    caller: 'getLatestSessionDate',
    table: 'tse_sessions',
    query: `SELECT MAX(se_date)::text AS se_date FROM tse_sessions`,
    params: []
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getLatestSessionDate', lg_caller: 'getLatestSessionDate', lg_msg: 'Failed to read the latest session date: ' + result.error, lg_severity: 'E' })
    return null
  }
  const se_date = (result.data[0]?.se_date as string | null) ?? null
  return se_date
}

export type EventListRow = {
  se_seid:        number   // the session to open: the event's summary, else its first round
  se_date:        string
  se_day_of_week: string
  se_event_name:  string
  se_score_type:  string
  cl_club:        string | null
  rounds:         number   // sessions in the event, summary left out
}

//----------------------------------------------------------------------------------
//  getLatestEvents — the newest events, one row each. An event is the sessions with
//  the same se_date, se_club_nzb and se_event_name (each round of a multi-round event
//  is its own session). Clicking an event opens its summary session when one exists,
//  otherwise its first round (lowest se_run_id)
//  Params: limit — how many events
//  Returns: EventListRow per event, newest first
//----------------------------------------------------------------------------------
export async function getLatestEvents(limit: number): Promise<EventListRow[]> {
  const result = await table_query({
    caller: 'getLatestEvents',
    table: 'tse_sessions',
    query: `
      SELECT (ARRAY_AGG(se_seid ORDER BY se_is_summary IS TRUE DESC, se_run_id))[1] AS se_seid,
             se_date::text AS se_date,
             MIN(se_day_of_week) AS se_day_of_week,
             se_event_name,
             MIN(se_score_type) AS se_score_type,
             MIN(cl_club) AS cl_club,
             (COUNT(*) FILTER (WHERE se_is_summary IS NOT TRUE))::int AS rounds
      FROM tse_sessions
      LEFT JOIN tcl_clubs ON cl_club_nzb = se_club_nzb
      GROUP BY se_date, se_club_nzb, se_event_name
      ORDER BY se_date DESC, MAX(se_run_id) DESC
      LIMIT $1`,
    params: [limit]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getLatestEvents', lg_caller: 'getLatestEvents', lg_msg: 'Failed to fetch the latest events: ' + result.error, lg_severity: 'E' })
    return []
  }
  const rows = result.data as EventListRow[]
  return rows
}

export type EventRoundRow = {
  se_seid:       number
  se_run_id:     number
  se_is_summary: boolean | null
}

//----------------------------------------------------------------------------------
//  getEventRounds — every session of the event a session belongs to (same se_date,
//  se_club_nzb and se_event_name), in se_run_id order, which is round order
//  Params: seId — any session of the event
//  Returns: EventRoundRow per session, the summary included; [] on failure
//----------------------------------------------------------------------------------
export async function getEventRounds(seId: number): Promise<EventRoundRow[]> {
  const result = await table_query({
    caller: 'getEventRounds',
    table: 'tse_sessions',
    query: `
      SELECT e.se_seid, e.se_run_id, e.se_is_summary
      FROM tse_sessions s
      JOIN tse_sessions e ON e.se_date = s.se_date
                         AND e.se_club_nzb = s.se_club_nzb
                         AND e.se_event_name = s.se_event_name
      WHERE s.se_seid = $1
      ORDER BY e.se_run_id`,
    params: [seId]
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getEventRounds', lg_caller: 'getEventRounds', lg_msg: 'Failed to fetch the rounds of an event: ' + result.error, lg_severity: 'E' })
    return []
  }
  const rows = result.data as EventRoundRow[]
  return rows
}
