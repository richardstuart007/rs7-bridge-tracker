'use server'

import * as cheerio from 'cheerio'
import { table_query } from 'rs7-shared/table_query'
import { table_write } from 'rs7-shared/table_write'
import { table_upsert } from 'rs7-shared/table_upsert'
import { table_truncate } from 'rs7-shared/table_truncate'
import { write_logging } from 'rs7-shared/write_logging'
import { extractRunIds, parseDate } from '@/src/lib/scrapeUtils'
import { logPipelineStep, nextPipBatch, resolvePipRunId } from '@/src/lib/actions/pipelineLog'
import { cleanClubLabel, parseClubOptions } from '@/src/lib/scrape/parseHtml'
import { refreshClubsFromPage, getClubNzbByLabel, matchClubNzb } from '@/src/lib/clubs'

//
//  PHASE7-TRACE — bring-up trace logging at severity 'P' (persists on prod, unlike 'I').
//  Remove every `trace(...)` call and this helper once the new cron split is proven.
//
function trace(where: string, msg: string) {
  const result = write_logging({ lg_functionname: where, lg_caller: 'phase7', lg_msg: msg, lg_severity: 'P' })
  return result
}
import {
  AKBC_CLUB_NZB,
  SCRAPE_FALLBACK_LOOKBACK_DAYS,
  FETCH_TIMEOUT_MS,
  TRACKED_SCRAPE_BATCH_SIZE,
  MP_PERCENTAGE_MIN,
  MP_PERCENTAGE_MAX,
  VP_SCORE_SANITY_MAX,
  VP_SCORE_SANITY_RESET,
  UNKNOWN_SCORE_TYPE,
  NZB_ORIGIN,
  NZB_SEARCH_ROW_CAP,
  NO_CLUB_NZB
} from '@/src/lib/constants'

const NZB_BASE = NZB_ORIGIN
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; rs7-bridge-tracker-bot/1.0)' }

export type ScrapeSessionsResult = {
  run_ids_new:     number
  pairs_total:     number
  players_created: number
}

export type ScrapeClubSessionsResult = ScrapeSessionsResult & {
  from_date: string
  to_date:   string
}

//----------------------------------------------------------------------------------
//  fetchWithTimeout — fetch(url) aborted by an AbortController after timeoutMs
//  (default FETCH_TIMEOUT_MS). The pipeline scrape's raw fetches had no timeout at
//  all, so one stalled nzbridge connection could burn the whole function budget.
//  Overrideable per run via the routes' ?fetch_timeout_ms= query param.
//----------------------------------------------------------------------------------
async function fetchWithTimeout(url: string, timeoutMs: number = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { headers: UA, signal: controller.signal })
    return response
  } finally {
    clearTimeout(timer)
  }
}

//----------------------------------------------------------------------------------
//  logFetchError — writes one 'I' xlg_logging line for a failed nzbridge fetch, with
//  enough detail to tell a Cloudflare block from a timeout or a network failure.
//  Params:
//    where   — the calling function name (lg_functionname)
//    label   — what was being fetched (e.g. the day, run_id or player name)
//    url     — the URL that was requested
//    failure — the non-OK Response, or the error thrown by fetchWithTimeout
//  Returns: nothing (the log write result is ignored)
//----------------------------------------------------------------------------------
async function logFetchError(where: string, label: string, url: string, failure: Response | unknown): Promise<void> {
  let detail: string
  if (failure instanceof Response) {
    //
    //  Non-OK response — status, server header, cf-ray presence and the page title
    //  (Cloudflare's bot check answers 403 with the title "Just a moment...")
    //
    const server = failure.headers.get('server') ?? 'none'
    const cfRay = failure.headers.get('cf-ray') ? 'yes' : 'no'
    let title = 'none'
    try {
      const body = await failure.text()
      const match = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      title = match ? match[1].trim() : 'none'
    } catch {
      title = 'unreadable'
    }
    detail = `HTTP ${failure.status} · server ${server} · cf-ray ${cfRay} · title "${title}"`
  } else {
    //
    //  Thrown error — AbortError is the fetchWithTimeout timeout; Node's "fetch failed"
    //  TypeError carries the real reason (ECONNRESET, ENOTFOUND, ...) in err.cause
    //
    const err = failure as Error & { cause?: { code?: string; message?: string } }
    const cause = err?.cause ? ` · cause ${err.cause.code ?? ''} ${err.cause.message ?? ''}`.trimEnd() : ''
    detail = `${err?.name ?? 'Error'}: ${err?.message ?? String(failure)}${cause}`
  }
  await write_logging({
    lg_functionname: where,
    lg_caller: 'pipelineScrape/fetch',
    lg_msg: `nzbridge fetch failed: ${label} — ${detail} · ${url}`,
    lg_severity: 'I'
  })
}

//----------------------------------------------------------------------------------
//  datesInRange — every ISO (YYYY-MM-DD) date string from `from` to `to` inclusive
//----------------------------------------------------------------------------------
function datesInRange(from: string, to: string): string[] {
  const dates: string[] = []
  const cur = new Date(from)
  const end = new Date(to)
  while (cur <= end) {
    dates.push(cur.toISOString().slice(0, 10))
    cur.setDate(cur.getDate() + 1)
  }
  return dates
}

//----------------------------------------------------------------------------------
//  parseScore — splits a score cell into { value, type }, reading a PCT/VP/XIMP(S)
//  suffix; an unrecognised suffix still yields the numeric value under the
//  UNKNOWN_SCORE_TYPE sentinel; null only when there is no leading number at all
//----------------------------------------------------------------------------------
function parseScore(raw: string): { value: number; type: 'PCT' | 'VP' | 'XIMP' | typeof UNKNOWN_SCORE_TYPE } | null {
  const trimmed = raw.trim()
  const known = trimmed.match(/^([\d.]+)\s*(PCT|VP|XIMPS?)$/i)
  if (known) {
    const suffix = known[2].toUpperCase()
    const type = suffix.startsWith('XIMP') ? 'XIMP' : (suffix as 'PCT' | 'VP')
    return { value: parseFloat(known[1]), type }
  }
  //
  //  Suffix isn't a recognized score type — still capture the numeric value under a sentinel
  //  type instead of silently dropping the row, so the session survives into
  //  ts1_sessions/tse_sessions as visible, queryable "known bad/unhandled data" rather than
  //  vanishing with no trace of what it was
  //
  const unrecognised = trimmed.match(/^([\d.]+)\s*\S+$/)
  if (!unrecognised) return null
  return { value: parseFloat(unrecognised[1]), type: UNKNOWN_SCORE_TYPE }
}

//----------------------------------------------------------------------------------
//  normaliseScore — resets an out-of-range PCT to 50 and an over-VP_SCORE_SANITY_MAX
//  VP to VP_SCORE_SANITY_RESET; passes every other value through unchanged
//----------------------------------------------------------------------------------
function normaliseScore(value: number, type: 'PCT' | 'VP' | 'XIMP' | typeof UNKNOWN_SCORE_TYPE): number {
  if (type === 'PCT' && (value < MP_PERCENTAGE_MIN || value > MP_PERCENTAGE_MAX)) return 50
  if (type === 'VP' && value > VP_SCORE_SANITY_MAX) return VP_SCORE_SANITY_RESET
  return value
}

type ParsedRow = {
  run_id:       number
  event_name:   string
  date:         string | null
  club:         string   // the club label as shown on the page — matched to a club_nzb on write
  player_names: string[]
  score_value:  number
  score_type:   'PCT' | 'VP' | 'XIMP' | typeof UNKNOWN_SCORE_TYPE
  tournament:   string
}

//----------------------------------------------------------------------------------
//  parsePage — parses an NZB results HTML page into ParsedRow[] grouped by run_id,
//  scanning only tables that have both an "event" and a "player" header column and
//  keeping only rows whose event link carries a run_id and whose score parses
//----------------------------------------------------------------------------------
function parsePage(html: string): Map<number, ParsedRow[]> {
  const $ = cheerio.load(html)
  const rowsByRunId = new Map<number, ParsedRow[]>()

  $('table').each((_, table) => {
    const headerRow   = $(table).find('tr').first()
    const headerCells = headerRow.find('th, td').toArray().map(th => $(th).text().trim().toLowerCase())

    if (!headerCells.some(h => h.includes('event')) || !headerCells.some(h => h.includes('player'))) return

    const colDate    = headerCells.findIndex(h => h === 'date')
    const colClub    = headerCells.findIndex(h => h.includes('club'))
    const colEvent   = headerCells.findIndex(h => h.includes('event'))
    const colPlayers = headerCells.findIndex(h => h.includes('player'))
    const colMpts    = headerCells.findIndex(h => h.includes('mpt') || h === 'mp' || h.includes('point'))
    const colScore   = headerCells.findIndex(h => h.includes('score'))

    if (colEvent < 0 || colPlayers < 0 || colScore < 0) return

    $(table).find('tr').each((rowIdx, tr) => {
      if (rowIdx === 0) return
      const cells = $(tr).find('td').toArray()
      if (cells.length < Math.max(colEvent, colPlayers, colScore) + 1) return

      //----------------------------------------------------------------------------------------------
      //  get — trimmed text of the cell at column idx, or '' when idx < 0
      //----------------------------------------------------------------------------------------------
      function get(idx: number): string {
        return idx >= 0 ? $(cells[idx]).text().trim() : ''
      }

      const eventCell = colEvent >= 0 ? $(cells[colEvent]) : null
      const eventHref = eventCell?.find('a').attr('href') ?? ''
      const runMatch  = eventHref.match(/run_id=(\d+)/)
      if (!runMatch) return

      const run_id     = parseInt(runMatch[1], 10)
      const event_name = eventCell?.find('a').text().trim() || get(colEvent)
      const playersRaw = get(colPlayers)
      const scoreRaw   = get(colScore)

      const parsedDate   = parseDate(get(colDate))
      const score        = parseScore(scoreRaw)
      if (!score) return

      const player_names = playersRaw.split(',').map(s => s.trim()).filter(Boolean)
      const existing     = rowsByRunId.get(run_id) ?? []
      existing.push({
        //
        //  the club label only — persistSessionsFromPage turns it into s1_club_nzb
        //
        run_id, event_name, date: parsedDate, club: cleanClubLabel(get(colClub)),
        player_names,
        score_value: normaliseScore(score.value, score.type),
        score_type: score.type,
        tournament: get(colMpts)
      })
      rowsByRunId.set(run_id, existing)
    })
  })

  return rowsByRunId
}

//----------------------------------------------------------------------------------
//  getOrCreatePlayer — returns the pl_plid for a whitespace-normalised name,
//  inserting a tpl_players row (pl_player_nzb 0) when none exists; `created` says whether
//  a new row was made. Reselects after an ON CONFLICT no-op insert
//----------------------------------------------------------------------------------
async function getOrCreatePlayer(rawName: string): Promise<{ plid: number; created: boolean }> {
  const name = rawName.replace(/\s+/g, ' ').trim()
  const existingResult = await table_query({
    caller: 'pipelineScrape/lookup',
    table: 'tpl_players',
    query:  `SELECT pl_plid FROM tpl_players WHERE LOWER(pl_name) = LOWER($1)`,
    params: [name]
  })
  if (!existingResult.ok) throw new Error('pipelineScrape/getOrCreatePlayer/lookup: ' + existingResult.error)
  const existing = existingResult.data as { pl_plid: number }[]
  if (existing.length > 0) return { plid: existing[0].pl_plid, created: false }

  const insertedResult = await table_write({
    caller: 'pipelineScrape/create',
    table: 'tpl_players',
    conflictColumn: 'pl_name',
    columnValuePairs: [
      { column: 'pl_name',             value: name },
      { column: 'pl_player_nzb', value: 0 },
    ]
  })
  if (!insertedResult.ok) throw new Error('pipelineScrape/getOrCreatePlayer/create: ' + insertedResult.error)
  const inserted = insertedResult.data as { pl_plid: number }[]
  if (inserted.length > 0) return { plid: inserted[0].pl_plid, created: true }

  const reselectResult = await table_query({
    caller: 'pipelineScrape/reselect',
    table: 'tpl_players',
    query:  `SELECT pl_plid FROM tpl_players WHERE pl_name = $1`,
    params: [name]
  })
  if (!reselectResult.ok) throw new Error('pipelineScrape/getOrCreatePlayer/reselect: ' + reselectResult.error)
  const reselect = reselectResult.data as { pl_plid: number }[]
  return { plid: reselect[0].pl_plid, created: false }
}

//----------------------------------------------------------------------------------
//  batchCheckMissing — excludes a run_id already in tse_sessions (built) OR
//  ts1_sessions (scraped but not yet built), so a session already captured by a
//  previous run is never re-fetched from nzbridge.co.nz again, regardless of which
//  scrape step found it or whether Build Sessions has run yet
//----------------------------------------------------------------------------------
async function batchCheckMissing(runIds: number[]): Promise<number[]> {
  if (runIds.length === 0) return []
  const existingResult = await table_query({
    caller: 'pipelineScrape/check',
    table: 'tse_sessions',
    query: `SELECT se_run_id AS run_id FROM tse_sessions WHERE se_run_id = ANY($1)
            UNION
            SELECT s1_run_id AS run_id FROM ts1_sessions WHERE s1_run_id = ANY($1)`,
    params: [runIds] as unknown as (string | number | boolean | null)[],
    skipCache: true
  })
  if (!existingResult.ok) throw new Error('pipelineScrape/batchCheckMissing: ' + existingResult.error)
  const existing = existingResult.data as { run_id: number }[]
  const existingSet = new Set(existing.map(r => r.run_id))
  return runIds.filter(id => !existingSet.has(id))
}

//----------------------------------------------------------------------------------
//  getStoredRunIds — which of the given run_ids are fully stored, so an AKBC import can
//  skip them. Stricter than batchCheckMissing: the session must be built in tse_sessions
//  WITH results, and have a known club. A session only staged, built without results, or
//  stored as NO_CLUB_NZB is not "stored", so a re-import still completes it or fixes its club.
//  Params:
//    runIds — nzbridge run_ids
//  Returns: the stored ones
//----------------------------------------------------------------------------------
export async function getStoredRunIds(runIds: number[]): Promise<number[]> {
  if (runIds.length === 0) return []
  const storedResult = await table_query({
    caller: 'pipelineScrape/stored-run-ids',
    table: 'tse_sessions',
    query: `SELECT se_run_id FROM tse_sessions
            WHERE se_run_id = ANY($1)
              AND se_club_nzb <> ${NO_CLUB_NZB}
              AND EXISTS (SELECT 1 FROM tre_results WHERE re_seid = se_seid)`,
    params: [runIds] as unknown as (string | number | boolean | null)[],
    skipCache: true
  })
  if (!storedResult.ok) throw new Error('pipelineScrape/getStoredRunIds: ' + storedResult.error)
  const stored = (storedResult.data as { se_run_id: number }[]).map(r => r.se_run_id)
  return stored
}

//----------------------------------------------------------------------------------
//  persistSessionsFromPage — for every run_id in a parsed results page, upserts its
//  ts1_sessions header + inserts every ts2_results pair row (creating players as
//  needed), and deletes the ts1_sessions header again for any run_id that yielded no
//  valid pairs. Shared by the AKBC day-search scrape (many run_ids per page) and the
//  tracked per-run_id scrape (one). `toDate` (ISO YYYY-MM-DD) skips a session dated
//  after the cap without any write (ISO strings compare lexicographically).
//  `club_nzb` — the club of every session on the page when the caller knows it (the
//  AKBC search: AKBC_CLUB_NZB); omitted → each session's club label is matched against
//  tcl_clubs names (matchClubNzb), NO_CLUB_NZB when none matches. Stored as s1_club_nzb;
//  s1_club keeps the label as scraped.
//----------------------------------------------------------------------------------
async function persistSessionsFromPage(rowsByRunId: Map<number, ParsedRow[]>, toDate?: string, club_nzb?: number): Promise<{ pairs_total: number; players_created: number }> {
  let pairs_total = 0, players_created = 0
  const clubNzbByLabel = club_nzb === undefined ? await getClubNzbByLabel('persistSessionsFromPage') : new Map<string, number>()

  for (const [run_id, rows] of rowsByRunId) {
    if (rows.length === 0) continue

    const headerRow = rows.find(r => r.player_names.length === 2 || r.player_names.length === 4)
    const sessionDate = headerRow?.date ?? rows[0]?.date ?? null
    if (toDate && sessionDate && sessionDate > toDate) {
      await trace('persistSessionsFromPage', `run_id ${run_id} dated ${sessionDate} > cap ${toDate} — skipped`)
      continue
    }

    if (headerRow) {
      const event_type = headerRow.player_names.length === 4 ? 'teams' : 'pairs'
      const s1_club_nzb = club_nzb ?? matchClubNzb(headerRow.club, clubNzbByLabel)
      const upsertTs1Result = await table_upsert({
        caller: 'pipelineScrape/upsert-ts1',
        table: 'ts1_sessions',
        conflictColumns: ['s1_run_id'],
        columnValuePairs: [
          { column: 's1_run_id',     value: run_id },
          { column: 's1_date',       value: headerRow.date },
          { column: 's1_club',       value: headerRow.club },
          { column: 's1_club_nzb',   value: s1_club_nzb },
          { column: 's1_event_name', value: headerRow.event_name },
          { column: 's1_score_type', value: headerRow.score_type },
          { column: 's1_event_type', value: event_type },
          { column: 's1_tournament', value: headerRow.tournament },
        ]
      })
      if (!upsertTs1Result.ok) {
        write_logging({ lg_functionname: 'persistSessionsFromPage', lg_caller: 'pipelineScrape/upsert-ts1', lg_msg: `Failed to upsert ts1_sessions for run_id ${run_id}: ` + upsertTs1Result.error, lg_severity: 'E' })
      }
    }

    let pairs = 0
    for (const row of rows) {
      const { player_names, score_value } = row
      let pairList: [string, string][] = []
      if (player_names.length === 2)      pairList = [[player_names[0], player_names[1]]]
      else if (player_names.length === 4) pairList = [[player_names[0], player_names[1]], [player_names[2], player_names[3]]]
      else continue

      for (const [nameA, nameB] of pairList) {
        const a = await getOrCreatePlayer(nameA)
        const b = await getOrCreatePlayer(nameB)
        if (a.created) players_created++
        if (b.created) players_created++
        const insertTs2Result = await table_write({
          caller: 'pipelineScrape/insert-ts2',
          table: 'ts2_results',
          conflictColumn: 's2_run_id, s2_plid1, s2_plid2',
          columnValuePairs: [
            { column: 's2_run_id',      value: run_id },
            { column: 's2_plid1',      value: Math.min(a.plid, b.plid) },
            { column: 's2_plid2',      value: Math.max(a.plid, b.plid) },
            { column: 's2_score_value', value: score_value },
          ]
        })
        if (!insertTs2Result.ok) {
          write_logging({ lg_functionname: 'persistSessionsFromPage', lg_caller: 'pipelineScrape/insert-ts2', lg_msg: `Failed to insert ts2_results for run_id ${run_id}: ` + insertTs2Result.error, lg_severity: 'E' })
        }
        pairs++
      }
    }

    if (pairs === 0 && headerRow) {
      //
      //  This run_id's page had no valid pair rows (e.g. the website shows the session
      //  with no player data) — remove its ts1_sessions header so it never reaches Build
      //  Sessions with nothing for Build Results to ever fill in
      //
      const deleteEmptyResult = await table_query({
        caller: 'pipelineScrape/delete-empty-ts1',
        table: 'ts1_sessions',
        query: `DELETE FROM ts1_sessions WHERE s1_run_id = $1`,
        params: [run_id],
        isupdate: true
      })
      if (!deleteEmptyResult.ok) {
        write_logging({ lg_functionname: 'persistSessionsFromPage', lg_caller: 'pipelineScrape/delete-empty-ts1', lg_msg: `Failed to delete empty ts1_sessions header for run_id ${run_id}: ` + deleteEmptyResult.error, lg_severity: 'E' })
      }
      await trace('persistSessionsFromPage', `run_id ${run_id} (${sessionDate ?? '?'}) had no pairs — ts1 header removed`)
    } else {
      await trace('persistSessionsFromPage', `run_id ${run_id} (${sessionDate ?? '?'}) "${headerRow?.event_name ?? ''}" → ${pairs} pairs written`)
    }

    pairs_total += pairs
  }

  return { pairs_total, players_created }
}

//----------------------------------------------------------------------------------
//  scrapeRunId — fetches one run_id's results page and persists just that session's
//  ts1_sessions + ts2_results rows via persistSessionsFromPage. Used by the tracked
//  scrape, whose online-points discovery yields run_ids with no date/pair data.
//  `toDate` (ISO YYYY-MM-DD) skips a session dated after the cap without any write.
//  `club_nzb` — passed on to persistSessionsFromPage (AKBC_CLUB_NZB from the AKBC scrape;
//  omitted → the club label is matched against tcl_clubs).
//----------------------------------------------------------------------------------
async function scrapeRunId(run_id: number, fetchTimeoutMs?: number, toDate?: string, club_nzb?: number): Promise<{ pairs: number; created: number }> {
  let response: Response
  const url = `${NZB_BASE}/results.html?run_id=${run_id}`
  try {
    response = await fetchWithTimeout(url, fetchTimeoutMs)
  } catch (err) {
    //
    //  Timed out / network error on this one run_id — skip it (like a non-OK response)
    //  rather than failing the whole batch; a later run re-fetches it via batchCheckMissing
    //
    await trace('scrapeRunId', `run_id ${run_id} fetch failed/timed out — skipped`)
    await logFetchError('scrapeRunId', `run_id ${run_id}`, url, err)
    return { pairs: 0, created: 0 }
  }
  if (!response.ok) {
    await trace('scrapeRunId', `run_id ${run_id} HTTP ${response.status} — skipped`)
    await logFetchError('scrapeRunId', `run_id ${run_id}`, url, response)
    return { pairs: 0, created: 0 }
  }

  const html = await response.text()
  await refreshClubsFromPage(html, 'scrapeRunId')
  const rowsByRunId = parsePage(html)
  const oneSession = new Map<number, ParsedRow[]>([[run_id, rowsByRunId.get(run_id) ?? []]])
  const { pairs_total, players_created } = await persistSessionsFromPage(oneSession, toDate, club_nzb)
  return { pairs: pairs_total, created: players_created }
}

//----------------------------------------------------------------------------------
//  scrapeRunIds — fetches and writes every run_id in the given set; shared by both
//  the club and tracked-player scrape steps. `club_nzb` as for scrapeRunId.
//----------------------------------------------------------------------------------
async function scrapeRunIds(missingIds: Set<number>, fetchTimeoutMs?: number, toDate?: string, club_nzb?: number): Promise<{ pairs_total: number; players_created: number }> {
  let pairs_total = 0, players_created = 0
  for (const missingRunId of missingIds) {
    const { pairs, created } = await scrapeRunId(missingRunId, fetchTimeoutMs, toDate, club_nzb)
    pairs_total      += pairs
    players_created  += created
  }
  return { pairs_total, players_created }
}

//----------------------------------------------------------------------------------
//  getMaxSessionDate — MAX(se_date) from tse_sessions as an ISO text string, or
//  null when nothing matches (uncached). `scope` picks the club filter:
//    'akbc'    → se_club_nzb = AKBC_CLUB_NZB (the AKBC catch-up / next-day scrape,
//               so a non-AKBC session the tracked scrape pulled in can't skew it)
//    'tracked' → se_club_nzb IS DISTINCT FROM AKBC_CLUB_NZB (every non-AKBC session,
//               NULL-safe — clubs with no cl_club_nzb still count). No caller yet; kept
//               for a future tracked-day scrape.
//----------------------------------------------------------------------------------
async function getMaxSessionDate(scope: 'akbc' | 'tracked'): Promise<string | null> {
  const clubFilter = scope === 'akbc'
    ? 'se_club_nzb = $1'
    : 'se_club_nzb IS DISTINCT FROM $1'
  const result = await table_query({
    caller: 'pipelineScrape/from-date',
    table: 'tse_sessions',
    query:  `SELECT MAX(se_date)::text AS from_date FROM tse_sessions WHERE ${clubFilter}`,
    params: [AKBC_CLUB_NZB],
    skipCache: true
  })
  if (!result.ok) {
    write_logging({ lg_functionname: 'getMaxSessionDate', lg_caller: 'pipelineScrape/from-date', lg_msg: `Failed to read MAX(se_date) for scope ${scope}: ` + result.error, lg_severity: 'E' })
    return null
  }
  const rows = result.data as { from_date: string | null }[]
  return rows[0]?.from_date ?? null
}

//----------------------------------------------------------------------------------
//  getDateRange — resolves the scrape date window: an override wins, else
//  MAX(se_date), else SCRAPE_FALLBACK_LOOKBACK_DAYS back from today for from_date;
//  to_date defaults to today
//----------------------------------------------------------------------------------
async function getDateRange(fromDateOverride?: string, toDateOverride?: string): Promise<{ from_date: string; to_date: string }> {
  const from_date = fromDateOverride
    ?? (await getMaxSessionDate('akbc'))
    ?? new Date(Date.now() - SCRAPE_FALLBACK_LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const to_date = toDateOverride ?? new Date().toISOString().slice(0, 10)
  return { from_date, to_date }
}

//----------------------------------------------------------------------------------
//  getScrapeFromDate — the automatic starting point for the next Scrape run (MAX
//  se_date in tse_sessions), for display next to the optional to_date input in the UI
//----------------------------------------------------------------------------------
export async function getScrapeFromDate(): Promise<string | null> {
  return getMaxSessionDate('akbc')
}

//----------------------------------------------------------------------------------
//  getPipelineMaxDates — MAX(se_date) for each pipeline: akbc = se_club_nzb 106,
//  tracked = everything else (NULL-safe). Shown on the /owner/pipeline Overview so
//  it's clear how far each side has caught up.
//----------------------------------------------------------------------------------
export async function getPipelineMaxDates(): Promise<{ akbc: string | null; tracked: string | null }> {
  const [akbc, tracked] = await Promise.all([
    getMaxSessionDate('akbc'),
    getMaxSessionDate('tracked')
  ])
  const result = { akbc, tracked }
  return result
}

//----------------------------------------------------------------------------------
//  addOneDay — ISO YYYY-MM-DD string advanced by one calendar day
//----------------------------------------------------------------------------------
function addOneDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

//----------------------------------------------------------------------------------
//  getNextScrapeDay — the single day the AKBC per-day cron should scrape: MAX(se_date)
//  + 1 (or the fallback-lookback day + 1 when no session exists yet). Returns null
//  when that day is in the future, or past `toDate` when given — nothing to scrape
//  yet. `toDate` (ISO YYYY-MM-DD) is the UI test cap; prod passes it empty → undefined.
//----------------------------------------------------------------------------------
export async function getNextScrapeDay(toDate?: string): Promise<string | null> {
  const max = await getMaxSessionDate('akbc')
  const base = max ?? new Date(Date.now() - SCRAPE_FALLBACK_LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const next = addOneDay(base)
  const today = new Date().toISOString().slice(0, 10)
  const cap = toDate && toDate < today ? toDate : today
  const result = next > cap ? null : next
  await trace('getNextScrapeDay', `MAX(se_date)=${max ?? 'none'} cap=${cap}${toDate ? ` (to_date ${toDate})` : ''} → ${result ?? 'past cap, nothing to scrape'}`)
  return result
}

//----------------------------------------------------------------------------------
//  getAkbcDays — one row per calendar day, newest first, from the first day the AKBC
//  import (1d / 1e) ever searched up to yesterday (UTC, the bookmark's own cap). Feeds
//  the AKBC days table and the gap bookmark's list of days to skip.
//  Returns per day:
//    day         — YYYY-MM-DD
//    day_of_week — e.g. Mon
//    sessions    — AKBC sessions stored for that day, whoever stored them
//    searched    — when the day was last searched (its step 1 "Import AKBC <from>–<to>"
//                  log row), null when never
//  A busy day that stopped part-way counts as searched: its sessions log one row each
//----------------------------------------------------------------------------------
export type AkbcDay = { day: string; day_of_week: string; sessions: number; searched: string | null }

export async function getAkbcDays(): Promise<AkbcDay[]> {
  const result = await table_query({
    caller: 'pipelineScrape/akbc-days',
    table: 'tse_sessions',
    query: `WITH imports AS (
              SELECT SUBSTRING(pip_step_name FROM '^Import AKBC (\\d{4}-\\d{2}-\\d{2})')::date AS import_from,
                     SUBSTRING(pip_step_name FROM '(\\d{4}-\\d{2}-\\d{2})$')::date AS import_to,
                     pip_created
              FROM tpip_pipelinelog
              WHERE pip_step = 1 AND pip_step_name LIKE 'Import AKBC %'
            )
            SELECT day::date::text AS day, TO_CHAR(day, 'Dy') AS day_of_week,
                   (SELECT COUNT(se_seid)::int FROM tse_sessions WHERE se_date = day::date AND se_club_nzb = $1) AS sessions,
                   (SELECT MAX(pip_created) FROM imports WHERE day::date BETWEEN import_from AND import_to) AS searched
            FROM GENERATE_SERIES((SELECT MIN(import_from) FROM imports)::timestamp,
                                 (NOW() AT TIME ZONE 'UTC')::date - INTERVAL '1 day', INTERVAL '1 day') AS day
            ORDER BY day DESC`,
    params: [AKBC_CLUB_NZB],
    skipCache: true
  })
  if (!result.ok) throw new Error('pipelineScrape/getAkbcDays: ' + result.error)
  const days = result.data as AkbcDay[]
  return days
}

//----------------------------------------------------------------------------------
//  logAkbcDaySearched — the step 1 log row for a day the bookmark searched with nothing
//  to import (no sessions, or a busy day already fully stored), named like an import's
//  row so getAkbcDays counts the day as searched
//  Params:
//    day — YYYY-MM-DD
//----------------------------------------------------------------------------------
export async function logAkbcDaySearched(day: string): Promise<void> {
  const run_id = await resolvePipRunId(1, false)
  const batch = await nextPipBatch(run_id, 1)
  await logPipelineStep({
    run_id, step: 1, batch, step_name: `Import AKBC ${day}–${day}`,
    input_table: 'ts2_results', input_recs: 0,
    output_table: 'tre_results', output_recs: 0,
    duration_ms: 0
  })
}

//----------------------------------------------------------------------------------
//  scrapeAkbcDay — scrapes exactly one AKBC day in a single fetch of the club/date
//  search page (which carries the full pair detail), writing ts1_sessions +
//  ts2_results for every session that day via persistSessionsFromPage. No per-run_id
//  fetch. Caller is responsible for truncating staging and building.
//----------------------------------------------------------------------------------
export async function scrapeAkbcDay(day: string, fetchTimeoutMs?: number): Promise<{ run_ids: number; pairs_total: number; players_created: number }> {
  const url = `${NZB_BASE}/results.html?mp_filter_club=${AKBC_CLUB_NZB}&date_start=${day}&date_end=${day}&mp_results=Search`
  await trace('scrapeAkbcDay', `${day} — fetching ${url}`)
  let res: Response
  try {
    res = await fetchWithTimeout(url, fetchTimeoutMs)
  } catch (err) {
    await trace('scrapeAkbcDay', `${day} — search fetch failed/timed out`)
    await logFetchError('scrapeAkbcDay', `AKBC day ${day}`, url, err)
    return { run_ids: 0, pairs_total: 0, players_created: 0 }
  }
  if (!res.ok) {
    await trace('scrapeAkbcDay', `${day} — search HTTP ${res.status}`)
    await logFetchError('scrapeAkbcDay', `AKBC day ${day}`, url, res)
    return { run_ids: 0, pairs_total: 0, players_created: 0 }
  }

  const html = await res.text()
  await refreshClubsFromPage(html, 'scrapeAkbcDay')
  const rowsByRunId = parsePage(html)
  await trace('scrapeAkbcDay', `${day} — parsed ${rowsByRunId.size} session(s): run_ids [${[...rowsByRunId.keys()].join(', ')}]`)
  const { pairs_total, players_created } = await persistSessionsFromPage(rowsByRunId, undefined, AKBC_CLUB_NZB)
  await trace('scrapeAkbcDay', `${day} — done: ${rowsByRunId.size} sessions, ${pairs_total} pairs, ${players_created} new players`)
  return { run_ids: rowsByRunId.size, pairs_total, players_created }
}

//----------------------------------------------------------------------------------
//  importAkbcPage — the saved-page counterpart of scrapeAkbcDay: takes the HTML of an
//  AKBC club/date search page saved from a browser (nzbridge's Cloudflare check blocks
//  server fetches) and writes ts1_sessions + ts2_results for every session on it via
//  the same parsePage + persistSessionsFromPage. Caller builds for from_date–to_date.
//  Params:
//    html — the saved page's full HTML text
//  Returns:
//    from_date / to_date — earliest / latest session date on the page (null when none)
//    run_ids             — sessions found on the page
//    stored              — of those, sessions skipped because they are already stored
//                          (AKBC day pages only, getStoredRunIds)
//    pairs_total         — ts2_results rows written
//    players_created     — new tpl_players rows
//    message             — why nothing was imported (Cloudflare page / no sessions / row
//                          cap reached), else null
//    empty               — true only when the page is a real results page with no sessions
//                          (a day AKBC didn't play) — the bookmarklet skips such a day
//    capped              — true when the page reached NZB_SEARCH_ROW_CAP (nothing written) —
//                          the bookmarklet then switches to its busy-day path
//  onlyRunId (optional param) — the page is one session's own page (/results.html?run_id=N,
//    from a bookmarklet): only that run_id's rows are written, exactly as scrapeRunId does,
//    and the row cap check is skipped (a session page isn't a capped search)
//  group (optional param, default 'akbc') — 'akbc': every session on the page is an AKBC
//    session (the club search, or a busy-day session page) → s1_club_nzb AKBC_CLUB_NZB;
//    'tracked': each session's club label is matched against tcl_clubs
//  The page's club dropdown refreshes tcl_clubs first (refreshClubsFromPage).
//----------------------------------------------------------------------------------
export async function importAkbcPage(html: string, onlyRunId?: number, group: 'akbc' | 'tracked' = 'akbc'): Promise<{ from_date: string | null; to_date: string | null; run_ids: number; stored: number; pairs_total: number; players_created: number; message: string | null; empty: boolean; capped: boolean }> {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const title = titleMatch ? titleMatch[1].trim() : ''
  if (/just a moment/i.test(title)) {
    const blocked = { from_date: null, to_date: null, run_ids: 0, stored: 0, pairs_total: 0, players_created: 0, empty: false, capped: false, message: 'This is the Cloudflare "Just a moment..." page, not the results — open the URL in the browser, wait for the results, then save again' }
    await trace('importAkbcPage', blocked.message)
    return blocked
  }

  const parsed = parsePage(html)
  //
  //  A session's own page: keep only that run_id, as scrapeRunId does
  //
  const rowsByRunId = onlyRunId !== undefined
    ? new Map<number, ParsedRow[]>(parsed.has(onlyRunId) ? [[onlyRunId, parsed.get(onlyRunId) ?? []]] : [])
    : parsed
  const rows = [...rowsByRunId.values()].flat()
  const dates = rows.map(r => r.date).filter((d): d is string => d !== null).sort()
  if (rowsByRunId.size === 0 || dates.length === 0) {
    //
    //  empty only for a real results page (it has the club dropdown) — any other page
    //  without sessions is an error, so its day is never taken as "no sessions"
    //
    const isResultsPage = parseClubOptions(html).length > 0
    const empty = { from_date: null, to_date: null, run_ids: 0, stored: 0, pairs_total: 0, players_created: 0, empty: isResultsPage, capped: false, message: `No sessions found in the page (title "${title}") — it needs the results table with event links (save as "Webpage, HTML only")` }
    await trace('importAkbcPage', empty.message)
    return empty
  }

  //
  //  nzbridge's search stops at NZB_SEARCH_ROW_CAP rows, newest first — a page that reaches it
  //  may have its oldest day cut off, so nothing on it is written
  //
  if (onlyRunId === undefined && rows.length >= NZB_SEARCH_ROW_CAP) {
    const capped = { from_date: null, to_date: null, run_ids: 0, stored: 0, pairs_total: 0, players_created: 0, empty: false, capped: true, message: `The page has ${rows.length} result rows — nzbridge stops at ${NZB_SEARCH_ROW_CAP}, so its oldest day may be cut off. Nothing imported: use a shorter date range` }
    await trace('importAkbcPage', capped.message)
    return capped
  }

  const from_date = dates[0]
  const to_date = dates[dates.length - 1]
  await trace('importAkbcPage', `${from_date}–${to_date} — parsed ${rowsByRunId.size} session(s): run_ids [${[...rowsByRunId.keys()].join(', ')}]`)
  await refreshClubsFromPage(html, 'importAkbcPage')
  const club_nzb = group === 'akbc' ? AKBC_CLUB_NZB : undefined
  //
  //  An AKBC day page lists every session that day — skip the slow pair-by-pair staging
  //  writes for those already stored. A single session's page was already checked by its caller
  //
  const checkStored = group === 'akbc' && onlyRunId === undefined
  const storedRunIds = new Set(checkStored ? await getStoredRunIds([...rowsByRunId.keys()]) : [])
  const newRowsByRunId = new Map([...rowsByRunId].filter(([run_id]) => !storedRunIds.has(run_id)))
  const { pairs_total, players_created } = await persistSessionsFromPage(newRowsByRunId, undefined, club_nzb)
  await trace('importAkbcPage', `${from_date}–${to_date} — done: ${rowsByRunId.size} sessions (${storedRunIds.size} already stored), ${pairs_total} pairs, ${players_created} new players`)
  const result = { from_date, to_date, run_ids: rowsByRunId.size, stored: storedRunIds.size, pairs_total, players_created, message: null, empty: false, capped: false }
  return result
}

//----------------------------------------------------------------------------------
//  scrapeClubSessions — step 1: discovers and scrapes AKBC club sessions since the
//  last-built session date (or fromDateOverride, when the automatic MAX(se_date) has
//  been pushed forward by tracked-player sessions and a historical backlog still needs
//  processing; or toDateOverride, if capping a catch-up run to a smaller range),
//  writing ts1_sessions + ts2_results. Truncates staging first. This param-less-friendly
//  catch-up loop (many days per call) is kept for manual / `npm run localprod` use;
//  the daily crons use the one-day /api/build/scrape-akbc-day route instead.
//----------------------------------------------------------------------------------
export async function scrapeClubSessions(fromDateOverride?: string, toDateOverride?: string, fetchTimeoutMs?: number): Promise<ScrapeClubSessionsResult> {
  const t0 = Date.now()
  const run_id = await resolvePipRunId(1, false)

  const { from_date, to_date } = await getDateRange(fromDateOverride, toDateOverride)

  const tr1 = await table_truncate('ts1_sessions', 'pipelineScrape/truncate-ts1')
  const tr2 = await table_truncate('ts2_results',  'pipelineScrape/truncate-ts2')
  if (!tr1.ok || !tr2.ok) {
    write_logging({ lg_functionname: 'scrapeClubSessions', lg_caller: 'pipelineScrape/truncate', lg_msg: 'Failed to truncate staging tables: ' + (tr1.error ?? tr2.error), lg_severity: 'E' })
  }

  const allMissingIds = new Set<number>()
  for (const day of datesInRange(from_date, to_date)) {
    const url = `${NZB_BASE}/results.html?mp_filter_club=${AKBC_CLUB_NZB}&date_start=${day}&date_end=${day}&mp_results=Search`
    let res: Response
    try {
      res = await fetchWithTimeout(url, fetchTimeoutMs)
    } catch (err) {
      await logFetchError('scrapeClubSessions', `AKBC day ${day}`, url, err)
      continue
    }
    if (!res.ok) {
      await logFetchError('scrapeClubSessions', `AKBC day ${day}`, url, res)
      continue
    }
    const { runIds } = extractRunIds(await res.text())
    const missing = await batchCheckMissing(runIds)
    missing.forEach(id => allMissingIds.add(id))
  }

  const runIdsResult = await scrapeRunIds(allMissingIds, fetchTimeoutMs, toDateOverride, AKBC_CLUB_NZB)

  await logPipelineStep({
    run_id, step: 1, sub_step: 'a', step_name: 'Scrape AKBC',
    output_table: 'ts2_results', output_recs: runIdsResult.pairs_total,
    duration_ms: Date.now() - t0
  })

  return { from_date, to_date, run_ids_new: allMissingIds.size, pairs_total: runIdsResult.pairs_total, players_created: runIdsResult.players_created }
}

//----------------------------------------------------------------------------------
//  scrapeTrackedPlayerSessions — step 2: discovers and scrapes every flagged tracked
//  player's full match history, writing ts1_sessions + ts2_results. No date range (NZB
//  returns each player's entire history) and no truncate — relies on
//  batchCheckMissing() to skip anything already in tse_sessions/ts1_sessions, so
//  re-running this never re-fetches sessions already captured by a previous run
//  (including this same session's Scrape AKBC step, once Build Sessions has run).
//  No date filter (user decision 2026-12-11, replacing the earlier per-player last-date
//  rule): every run_id on a player's online-points page (about the last year) goes to
//  batchCheckMissing, and only run_ids not already stored are fetched. The player list and
//  the per-player check are the shared getTrackedPlayers / findMissingTrackedRunIds, also
//  used by the tracked bookmarklet (row 2e). `batch` (**1-indexed**) restricts
//  it to one TRACKED_SCRAPE_BATCH_SIZE slice of the pl_name-ordered tracked list — the
//  per-batch cron path (logs its per-player rows under pip_batch = the batch number,
//  pip_sub_sub = the player, no summary row — the route writes that); undefined = every
//  tracked player + a summary row (pip_batch 1 via the logPipelineStep default), as
//  before (manual / localprod).
//----------------------------------------------------------------------------------
export async function scrapeTrackedPlayerSessions(fetchTimeoutMs?: number, batch?: number): Promise<ScrapeSessionsResult> {
  const t0 = Date.now()
  const run_id = await resolvePipRunId(2, false)
  const flagged = await getTrackedPlayers(batch)

  await trace('scrapeTrackedPlayerSessions', `${batch != null ? `batch ${batch}` : 'all players'} — ${flagged.length} player(s): ${flagged.map(p => p.pl_name).join(', ')}`)

  const allMissingIds = new Set<number>()
  for (let i = 0; i < flagged.length; i++) {
    const player = flagged[i]
    const tPlayer = Date.now()
    const url = `${NZB_BASE}/online-points.html?mpsr=1&mp_user=${player.pl_player_nzb}`
    let res: Response
    try {
      res = await fetchWithTimeout(url, fetchTimeoutMs)
    } catch (err) {
      await trace('scrapeTrackedPlayerSessions', `${player.pl_name} — online-points fetch failed/timed out`)
      await logFetchError('scrapeTrackedPlayerSessions', `${player.pl_name} online-points`, url, err)
      continue
    }
    if (!res.ok) {
      await trace('scrapeTrackedPlayerSessions', `${player.pl_name} — online-points HTTP ${res.status}`)
      await logFetchError('scrapeTrackedPlayerSessions', `${player.pl_name} online-points`, url, res)
      continue
    }
    const { on_page, missing } = await findMissingTrackedRunIds(await res.text())
    missing.forEach(id => allMissingIds.add(id))
    await trace('scrapeTrackedPlayerSessions', `${player.pl_name} — ${on_page} run_ids on page, ${missing.length} missing`)
    await logPipelineStep({
      run_id, step: 2, batch: batch ?? 1, sub_sub: String(i + 1).padStart(2, '0'),
      step_name: trackedPlayerStepName(player.pl_name, on_page, missing.length), output_recs: missing.length,
      duration_ms: Date.now() - tPlayer
    })
  }

  await trace('scrapeTrackedPlayerSessions', `${batch != null ? `batch ${batch}` : 'all'} — ${allMissingIds.size} unique missing run_ids to fetch`)
  const runIdsResult = await scrapeRunIds(allMissingIds, fetchTimeoutMs)

  if (batch == null) {
    await logPipelineStep({
      run_id, step: 2, step_name: 'Scrape Tracked Players',
      output_table: 'ts2_results', output_recs: runIdsResult.pairs_total,
      duration_ms: Date.now() - t0
    })
  }

  return { run_ids_new: allMissingIds.size, pairs_total: runIdsResult.pairs_total, players_created: runIdsResult.players_created }
}

//----------------------------------------------------------------------------------
//  getTrackedPlayers — the tracked players to scrape, in pl_name order. Shared by
//  scrapeTrackedPlayerSessions and the tracked bookmarklet's /api/build/tracked-players.
//  Params:
//    batch — optional 1-indexed TRACKED_SCRAPE_BATCH_SIZE slice (cron path); omitted = all
//  Returns: pl_plid, pl_name, pl_player_nzb per tracked player with an NZB number
//----------------------------------------------------------------------------------
export async function getTrackedPlayers(batch?: number): Promise<{ pl_plid: number; pl_name: string; pl_player_nzb: number }[]> {
  const sliceClause = batch != null
    ? ` LIMIT ${TRACKED_SCRAPE_BATCH_SIZE} OFFSET ${(batch - 1) * TRACKED_SCRAPE_BATCH_SIZE}`
    : ''
  const flaggedResult = await table_query({
    caller: 'pipelineScrape/flagged',
    table: 'tpl_players',
    query:  `SELECT pl_plid, pl_name, pl_player_nzb
               FROM tpl_players WHERE pl_tracked = TRUE AND pl_player_nzb > 0 ORDER BY pl_name ASC${sliceClause}`,
    params: [],
    skipCache: true
  })
  if (!flaggedResult.ok) {
    write_logging({ lg_functionname: 'getTrackedPlayers', lg_caller: 'pipelineScrape/flagged', lg_msg: 'Failed to read tracked players: ' + flaggedResult.error, lg_severity: 'E' })
    throw new Error('getTrackedPlayers: failed to read tracked players: ' + flaggedResult.error)
  }
  const players = flaggedResult.data as { pl_plid: number; pl_name: string; pl_player_nzb: number }[]
  return players
}

//----------------------------------------------------------------------------------
//  findMissingTrackedRunIds — the run_ids on a player's online-points page that are not
//  stored yet (batchCheckMissing — no date filter). Shared by scrapeTrackedPlayerSessions
//  and the tracked bookmarklet's /api/build/tracked-missing.
//  Params:
//    html — the player's online-points page
//  Returns:
//    on_page — run_ids found on the page
//    missing — those not already in tse_sessions / ts1_sessions
//----------------------------------------------------------------------------------
export async function findMissingTrackedRunIds(html: string): Promise<{ on_page: number; missing: number[] }> {
  const { runIds } = extractRunIds(html)
  const missing = await batchCheckMissing(runIds)
  const result = { on_page: runIds.length, missing }
  return result
}

//----------------------------------------------------------------------------------
//  checkTrackedPlayerPage — the tracked bookmarklet's per-player step: finds the missing
//  run_ids on the player's online-points page and logs the same per-player step 2 row the
//  cron scrape writes (pip_batch = the click's batch, pip_sub_sub = the player's index)
//  Params:
//    plid    — pl_plid of the tracked player
//    html    — the player's online-points page, fetched by the browser
//    batch   — the click's pip_batch (from /api/build/tracked-players)
//    sub_sub — the player's 2-digit index within the click
//  Returns: pl_name, on_page, missing (as findMissingTrackedRunIds)
//----------------------------------------------------------------------------------
export async function checkTrackedPlayerPage(plid: number, html: string, batch: number, sub_sub: string): Promise<{ pl_name: string; on_page: number; missing: number[] }> {
  const t0 = Date.now()
  const players = await getTrackedPlayers()
  const player = players.find(p => p.pl_plid === plid)
  if (!player) throw new Error(`checkTrackedPlayerPage: plid ${plid} is not a tracked player`)
  const run_id = await resolvePipRunId(2, false)
  const { on_page, missing } = await findMissingTrackedRunIds(html)
  await trace('checkTrackedPlayerPage', `${player.pl_name} — ${on_page} run_ids on page, ${missing.length} missing`)
  await logPipelineStep({
    run_id, step: 2, batch, sub_sub,
    step_name: trackedPlayerStepName(player.pl_name, on_page, missing.length), output_recs: missing.length,
    duration_ms: Date.now() - t0
  })
  const result = { pl_name: player.pl_name, on_page, missing }
  return result
}

//----------------------------------------------------------------------------------
//  trackedPlayerStepName — the per-player tpip_pipelinelog step_name, shared by the cron
//  scrape and the bookmarklet so both log the same text
//  Params: name — pl_name; on_page / missing — the findMissingTrackedRunIds counts
//  Returns: e.g. "Richard Stuart — 52 on page, 3 missing"
//----------------------------------------------------------------------------------
function trackedPlayerStepName(name: string, on_page: number, missing: number): string {
  const stepName = `${name} — ${on_page} on page, ${missing} missing`
  return stepName
}
