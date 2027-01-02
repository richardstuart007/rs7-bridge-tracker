//==============================================================================================
//  1) DESCRIPTION
//    POST /api/build/import-akbc-page — imports an AKBC club/date search page saved from a
//    browser (nzbridge's Cloudflare check blocks server fetches). Runs importAkbcPage (parse + write
//    ts1/ts2) → Build Sessions + Build Results for the page's date range (skipLog) → one
//    combined pip_step 1 row, step_name `Import AKBC <from>–<to>`, under the current run's next
//    free pip_batch (nextPipBatch) so it gets its own log row.
//
//    Parameters:
//      request body — the saved page's HTML, as plain text
//      ?run_id=N    — optional: the page is that one session's own page (bookmarklets); only
//                     its rows are written and the row cap check is skipped
//      ?day=YYYY-MM-DD — optional: the day searched (the AKBC bookmark), logged as searched when
//                     the page holds no sessions
//      ?group=tracked — optional: the tracked bookmarklet. Builds as group 'tracked'
//                     and writes NO log row — the click's per-player rows and its combined
//                     row come from /api/build/tracked-missing and /api/build/tracked-done
//
//    Returns:
//      JSON summary { run_id, batch, from_date, to_date, run_ids, stored, pairs, players_created,
//      sessions, results } (stored = run_ids skipped as already stored); 400 { error, empty, capped } when the page holds no sessions (empty: true), is
//      the Cloudflare page, or reaches nzbridge's row cap (capped: true); 403 { error } on the live
//      site (IS_DEV false); 500 { error } on failure
//
//  2) NOTES
//    Works only when IS_DEV: anyone can call the live site's addresses, and this one writes results.
//    No CRON_SECRET check — same as start-run / partners / stats; manual use from
//    /owner/pipeline only. Staging is not truncated; both builds are
//    limited to the page's date range.
//    Also called by the AKBC bookmarklet from a page on nzbridge.co.nz, so every reply
//    carries nzbCorsHeaders() and OPTIONS answers the browser's preflight.
//
//  3) CHANGE HISTORY
//    2026-12-11 — CORS for NZB_ORIGIN (OPTIONS + headers on every reply); 400 reply carries
//                 `empty` so the bookmarklet can skip a day with no sessions, and `capped`
//                 so it can switch to its busy-day path
//    2026-12-11 — optional ?run_id= (one session's page) and ?group=tracked (tracked
//                 bookmarklet: tracked build, no log row)
//    2026-12-12 — passes group to importAkbcPage: akbc pages store s1_club_nzb AKBC_CLUB_NZB,
//                 tracked pages match each session's club label against tcl_clubs
//    2026-12-13 — an AKBC day page's already-stored sessions are skipped; reply adds `stored`
//    2026-12-13 — optional ?day=: a day with no sessions gets a log row
//==============================================================================================

import { NextRequest, NextResponse } from 'next/server'
import { resolvePipRunId, nextPipBatch, logPipelineStep } from '@/src/lib/actions/pipelineLog'
import { importAkbcPage, logAkbcDaySearched } from '@/src/lib/actions/pipelineScrape'
import { buildSessionsFromStaging, buildResultsFromStaging } from '@/src/lib/actions/buildSteps'
import { cronStart, cronEnd, cronFail } from '@/src/lib/actions/cronTrace'
import { nzbCorsHeaders, nzbCorsPreflight } from '@/src/lib/nzbCors'
import { PIPELINE_STEPS, AKBC_IMPORT_STEP_NAME, IS_DEV, LOCAL_ONLY_MESSAGE } from '@/src/lib/constants'

const ROUTE = 'build/import-akbc-page'

//----------------------------------------------------------------------------------
//  OPTIONS — the browser's CORS preflight from the bookmarklet
//----------------------------------------------------------------------------------
export async function OPTIONS() {
  const response = nzbCorsPreflight()
  return response
}

export async function POST(request: NextRequest) {
  const headers = nzbCorsHeaders()
  if (!IS_DEV) return NextResponse.json({ error: LOCAL_ONLY_MESSAGE }, { status: 403, headers })
  const q = request.nextUrl.searchParams
  const group: 'akbc' | 'tracked' = q.get('group') === 'tracked' ? 'tracked' : 'akbc'
  const rawRunId = Number(q.get('run_id'))
  const onlyRunId = Number.isInteger(rawRunId) && rawRunId > 0 ? rawRunId : undefined
  const rawDay = q.get('day') ?? ''
  const day = /^\d{4}-\d{2}-\d{2}$/.test(rawDay) ? rawDay : null
  const html = await request.text()
  await cronStart(ROUTE, { bytes: html.length, group, run_id: onlyRunId })
  try {
    const t0 = Date.now()
    const imported = await importAkbcPage(html, onlyRunId, group)
    if (imported.message || !imported.from_date || !imported.to_date) {
      if (imported.empty && day !== null) await logAkbcDaySearched(day)
      await cronEnd(ROUTE, `nothing imported — ${imported.message}`)
      return NextResponse.json({ error: imported.message, empty: imported.empty, capped: imported.capped }, { status: 400, headers })
    }

    const run_id   = await resolvePipRunId(false)
    const sessions = await buildSessionsFromStaging(false, imported.from_date, imported.to_date, group, true)
    const results  = await buildResultsFromStaging(false, imported.from_date, imported.to_date, group, true)

    //
    //  AKBC: one step 1 row per import under the next free batch. Tracked: no
    //  row here — tracked-missing logs each player and tracked-done the click's combined row
    //
    let batch: number | null = null
    if (group === 'akbc') {
      batch = await nextPipBatch(run_id, PIPELINE_STEPS.akbc)
      await logPipelineStep({
        run_id, step: PIPELINE_STEPS.akbc, batch, step_name: `${AKBC_IMPORT_STEP_NAME} ${imported.from_date}–${imported.to_date}`,
        input_table: 'wk_s2_results', input_recs: imported.pairs_total,
        output_table: 'tre_results', output_recs: results.inserted,
        duration_ms: Date.now() - t0
      })
    }

    const summary = {
      run_id, batch, from_date: imported.from_date, to_date: imported.to_date,
      run_ids: imported.run_ids, stored: imported.stored, pairs: imported.pairs_total, players_created: imported.players_created,
      sessions: sessions.inserted, results: results.inserted
    }
    await cronEnd(ROUTE, `${imported.from_date}–${imported.to_date}: ${imported.run_ids} sessions, ${imported.pairs_total} pairs, ${sessions.inserted} built sessions, ${results.inserted} built results, ${imported.players_created} new players`)
    return NextResponse.json(summary, { headers })
  } catch (err) {
    await cronFail(ROUTE, err)
    return NextResponse.json({ error: String(err) }, { status: 500, headers })
  }
}
