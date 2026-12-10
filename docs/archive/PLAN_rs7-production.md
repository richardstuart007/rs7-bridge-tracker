# PLAN_rs7-production — rs7-bridge-tracker

## Title
rs7-production — move rs7-bridge-tracker onto its own production (Vercel project rs7-bridge renamed rs7-bridge-tracker and relinked to the new repo; production database unchanged)

## Plan
- [x] P2) Ready check
  - [x] git status clean and main pushed (no ahead/behind)
  - [x] Env var table: every process.env.* read (src, lib, scripts, next.config, node_modules/rs7-shared/src) vs names in .env.localprod; flag read-but-missing and present-but-never-read
  - [x] Remove never-read vars from .env.localprod (at least POSTGRES_USER, POSTGRES_HOST, POSTGRES_PASSWORD, POSTGRES_DATABASE)
  - [x] List the 12 vercel.json crons (path + schedule), confirm each route exists under src/app, say which check CRON_SECRET
  - [x] Read-only on the OLD database (current .env.localprod POSTGRES_URL): table list with row counts — baseline for P3
- [x] P3) Production database — ABANDONED (user decision 2026-12-10): no new Neon database, no copy. Production keeps the existing Neon neondb (host ep-still-flower-amv17pyu-pooler.c-5.us-east-1.aws.neon.tech); .env.localprod and Vercel's POSTGRES_URL stay as they are. Only the local database was switched. Crons do not need disabling.
- [ ] P4) Vercel — RENAME + RELINK the existing project (user decision 2026-12-10, replaces "new project"; same approach rs7-chess used)
  - [ ] STOP: user, on Vercel project rs7-bridge:
    - Settings -> General -> Project Name: rs7-bridge -> rs7-bridge-tracker
    - [x] Settings -> Git: disconnect richardstuart007/next-bridge, connect richardstuart007/rs7-bridge-tracker (production branch main) — done by user 2026-12-10
    - Settings -> Environment Variables (Production): unchanged (POSTGRES_URL stays on neondb); optionally delete POSTGRES_USER/HOST/PASSWORD/DATABASE if present (never read)
    - Settings -> Domains (user decision 2026-12-10: only rs7-bridge-tracker.vercel.app):
      1. Add rs7-bridge-tracker.vercel.app -> Production
      2. Remove next-bridge-tracker.vercel.app (old 307 redirect to rs7-bridge.vercel.app)
      3. Remove rs7-bridge.vercel.app
- [x] P5) Crons — no action: never disabled; the 12 crons come from this repo's vercel.json (identical schedule) from the first deployment in P6.
- [ ] P6) First deployment
  - [x] Relinking does not deploy by itself — trigger one (user-dictated commit; pushed 2026-12-10 as 4251252):
    git commit --allow-empty -m "Trigger first rs7 production deployment"
    git push
  - [ ] User watches Vercel -> Deployments until Ready (on failure, ask for build log)
- [x] P6b) Fix player and session pages (found 2026-12-10 after the first deploy; user: "make the fix")
  - [x] src/app/api/players/[id]/results/route.ts and src/app/api/sessions/[id]/results/route.ts:
    table_query returns { ok, data, error } (a pre-existing bug: next-bridge commit a2ad64d, the
    nextjs-shared 2.1.84 TableResult migration, missed these two routes — not caused by the rs7 move), and both
    routes send that wrapper as JSON, so PlayerPageClient / PartnersChart / PartnersTable /
    SessionPageClient get an object, not an array ("results.forEach is not a function").
    Fix, mirroring api/scrape/ts1/route.ts: const result = await table_query(...);
    if (!result.ok) → write_logging 'E' + 500 { error: result.error }; const rows = result.data;
    return NextResponse.json(rows). No other route has this (checked every table_* call stored
    under a non-Result name and every bare NextResponse.json).
  - [x] npx tsc --noEmit (clean); a #commit is needed to deploy the fix
- [ ] P7) Test production
  - [ ] STOP: user checks rs7-bridge-tracker.vercel.app loads styled with the existing data; header badge shows production; Cron Jobs lists all 12 and is enabled; next day's 12:50-15:25 UTC run completes (Claude verifies read-only in tpip_pipelinelog on neondb: run 125+, 18 rows)
- [x] P7b) Domains/redirects — ABANDONED (user decision 2026-12-10: nobody uses the app). No redirects() added. No separate old project to disconnect (it is the renamed one); pushes to the old next-bridge repo stop deploying once Git is relinked in P4.
- [x] P8) Record it
  - [x] .claude/CLAUDE.md "## Production" section: Vercel project rs7-bridge-tracker (renamed from rs7-bridge, relinked from next-bridge) + URL, GitHub repo, Neon database (host + db name only — the same neondb the old app used), 12 crons (which check CRON_SECRET), production env var NAMES (and local-only ones), no domain redirects
- [x] P9) #commit
  - [x] STOP: run secrets check, report, wait for user to type #commit:
    git check-ignore .env .env.locallocal .env.localprod
    git status --short

## Changes
### P2 — ready check (2026-12-10)
- git: main clean, in step with origin/main.
- Env vars read by code (src, next.config.mjs, rs7-shared/src; scripts read none):
  POSTGRES_URL, POSTGRES_DATABASE_LOCATION, NEXT_PUBLIC_APPENV_ISDEV, NEXT_PUBLIC_APPENV_DBHANDLER,
  NEXT_PUBLIC_APPENV_LOG_I, CRON_SECRET — all present in .env.localprod.
  Read but not set (fine): NEXT_PUBLIC_APPENV_LOG_D (rs7-shared write_logging, test page only otherwise),
  POSTGRES_URL1 (rs7-shared multi-db dbKey, unused by this project), PATH (system, rs7-shared version sync tool).
- Production values to watch: NEXT_PUBLIC_APPENV_ISDEV must NOT be true in Vercel — true bypasses
  CRON_SECRET and opens /owner (whose Constants tab displays POSTGRES_URL and CRON_SECRET).
  POSTGRES_DATABASE_LOCATION=prod drives the header badge.
  User decision 2026-12-10: "do not check isdev" — NEXT_PUBLIC_APPENV_ISDEV left out of the P4 list.
- Old crons ARE running: tpip_pipelinelog on the old DB shows one 18-row run every day
  (run 118 on 2026-12-03 … run 124 on 2026-12-09, roughly 13:00–16:25 UTC). P3 later abandoned
  (same database kept), so they keep running.
- Crons: all 12 routes exist under src/app/api/build. Only scrape-akbc-day (2) and
  scrape-tracked-batch (6) check CRON_SECRET; start-run, partners, stats-player, stats-partner do not.
  User decision 2026-12-10: leave those four unprotected — no change.
- Baseline, OLD DB (host ep-still-flower-amv17pyu-pooler.c-5.us-east-1.aws.neon.tech, db neondb):
  ta1_player_stats 47731, ta2_partner_stats 140627, tcl_clubs 123, tet_event_types 4, tgr_grades 4,
  tpa_partners 62348, tpip_pipelinelog 2385, tpl_players 13127, tre_results 361010, trk_ranks 15,
  ts1_sessions 0, ts2_results 0, tse_sessions 18133 (xlg_logging 7005, ignored).
### src/app/api/players/[id]/results/route.ts
- table_query result now unwrapped: !result.ok → write_logging 'E' + 500 { error }; otherwise returns
  result.data (the rows array). Before, the { ok, data, error } wrapper was sent, breaking the player
  page ("results.forEach is not a function"), PartnersChart and PartnersTable. Header CHANGE HISTORY added.
### src/app/api/sessions/[id]/results/route.ts
- Same unwrap fix — the session page got the wrapper instead of rows. Header CHANGE HISTORY added.
### P6 — first deployment
- Empty commit 4251252 "Trigger first rs7 production deployment" pushed to main (user-dictated).
### .env.localprod (not in git)
- Removed never-read POSTGRES_USER, POSTGRES_HOST, POSTGRES_PASSWORD, POSTGRES_DATABASE.

### .claude/CLAUDE.md
- New "## Production" section: Vercel project rs7-bridge-tracker (renamed/relinked rs7-bridge, only
  domain rs7-bridge-tracker.vercel.app), GitHub repo, Neon neondb host, crons + CRON_SECRET coverage,
  production env var names (ISDEV local-only), and the table_query { ok, data, error } note.
### P9 — secrets check (2026-12-10)
- git check-ignore lists .env, .env.locallocal, .env.localprod (all ignored).
- git status --short: M .claude/CLAUDE.md, M src/app/api/players/[id]/results/route.ts,
  M src/app/api/sessions/[id]/results/route.ts, ?? docs/plans/ — no env files.

## Testing
- [ ] Locally: open /player/17199 — the page loads with results and the partners table/chart (no "results.forEach" error)
- [ ] Locally: click a session from that page — /session/<id> lists its pair results
- [ ] Vercel → Domains shows only rs7-bridge-tracker.vercel.app (rs7-bridge.vercel.app and next-bridge-tracker.vercel.app removed)
- [ ] After #commit deploys: https://rs7-bridge-tracker.vercel.app loads styled with existing data; header badge shows production
- [ ] Production: /player/17199 and a /session/<id> page load
- [ ] Vercel → Settings → Cron Jobs lists all 12, enabled
- [ ] After the next 12:50–15:25 UTC run: Claude confirms run 125 (18 rows) in tpip_pipelinelog on neondb (read-only)
