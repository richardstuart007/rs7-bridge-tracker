# PLAN_rs7-setup — rs7-bridge-tracker

## Title
rs7 setup — move next-bridge copy onto its own repo, database and rs7-shared

## Plan

Context: this folder is a fresh copy of next-bridge. Never change anything outside
C:\claude\rs7\rs7-bridge-tracker. .env.localprod still points at the OLD live production
database — never use localprod, never edit .env.localprod, and warn before anything would run
against it.

### Step 3 — Git and GitHub (set up only; nothing committed or pushed until step 10)
- [x] Check gh is signed in as richardstuart007 and whether the repo already exists (Claude runs):
  gh auth status
  gh repo view richardstuart007/rs7-bridge-tracker
- [x] If the repo does not exist (Claude runs):
  git init -b main
  gh repo create richardstuart007/rs7-bridge-tracker --private --source . --remote origin
  git remote -v
- [x] If it already exists: skip gh repo create, git init -b main, and check origin points at it (n/a — repo did not exist)
- [x] No commit before step 10 (if git add runs early, step 10's git add -A brings staged files up to date)

### Step 4 — Databases & .env
- [x] User stops the old project's dev server (nothing connected to local_bridge), then runs in pgAdmin:
  CREATE DATABASE "rs7-bridge-tracker" TEMPLATE local_bridge;
- [x] Verify rs7-bridge-tracker has the same tables and row counts as local_bridge (ignore xlg_logging count) — user confirmed match
- [x] .env.locallocal: point POSTGRES_URL at rs7-bridge-tracker
- [x] .env.locallocal: remove POSTGRES_DATABASE= if nothing reads it
- [x] .env.locallocal: delete POSTGRES_USER=, POSTGRES_HOST=, POSTGRES_PASSWORD= (nothing reads them); keep POSTGRES_DATABASE_LOCATION
  - AGREED: POSTGRES_PASSWORD was read only by stale scripts/01_export_local.ps1 and 03_compare.ps1 — those and 02_import_prod.ps1 deleted, then POSTGRES_PASSWORD deleted
- [x] .env.localprod left untouched

### Step 5 — Update the shared references
- [x] Read-only audit: table of every reference to nextjs-shared, C:\claude\github, old project names, old repos (richardstuart007/next-bridge etc.), *.vercel.app addresses, database names in .env files; mark unclear items "decide"; include top-level continue.md and Process_Summary.xlsx (keep, move or delete)
- [x] Add the agreed changes to this plan (rename list), then #code:
  - [x] nextjs-shared -> rs7-shared: imports, package.json dependency ("rs7-shared": "github:richardstuart007/rs7-shared"), next.config transpilePackages, Tailwind @source / content paths, comments
  - [x] package.json "name" -> rs7-bridge-tracker
  - [x] .claude/CLAUDE.md: title, references and paths updated; delete the "## Outstanding items" section
  - [x] C:\claude\github paths -> C:\claude\rs7 (or removed); "GitHub" meaning the remote host stays (none found)
  - [x] Comments naming old projects updated
- [x] Each "decide" item (old project history, old URLs/redirects, references to old plans/docs, unused env vars) agreed before it is changed

#### Step 5 audit (2026-12-09) — AGREED: accept all; D2 = delete; D6 = rs7-bridge-tracker-bot/1.0
No hits for C:\claude\github, *.vercel.app, or other old project names (bridgeschool, chess, dashboard, ...).

Mechanical (already agreed in principle):
- A1. 70 src files: `from 'nextjs-shared/...'` imports → `rs7-shared/...`
- A2. package.json dependency → "rs7-shared": "github:richardstuart007/rs7-shared"; "name" → rs7-bridge-tracker
- A3. next.config.mjs transpilePackages → ['rs7-shared']
- A4. src/app/globals.css @source → ../../node_modules/rs7-shared/src
- A5. Comments naming nextjs-shared → rs7-shared: owner/layout.tsx, owner/page.tsx, constants.ts (4), TableEmptyRow.tsx ("next-bridge"/"nextjs-shared"), PipelineDiagram.tsx ("next-bridge")
- A6. ConstantsPage.tsx consumer strings 'nextjs-shared/src/...' and "nextjs-shared's" → rs7-shared (rs7-shared has the same file layout as nextjs-shared — user confirmed 2026-12-09)
- A7. .claude/CLAUDE.md: title → rs7-bridge-tracker; nextjs-shared sections → rs7-shared; delete "## Outstanding items"

Decide:
- D1. continue.md — stale Continue AI / Ollama context, refers to /admin entry point → propose DELETE
- D2. Process_Summary.xlsx — keep / move to docs/ / delete?
- D3. lib/ (migrate.ts, create_prod_tables.sql, drop_prod_tables.sql, migrate_clean.sql) — old one-off Neon migration; migrate.ts reads a non-existent lib/schema.sql; drop_prod_tables.sql is DROP SQL → propose DELETE folder
- D4. package.json scripts schema:compare / copy:prod point at scripts/schema_compare.ts / copy_to_prod.ts, which don't exist → propose REMOVE both scripts (and the CLAUDE.md lines)
- D5. .claude/CLAUDE.md "Running locally" says ports 3030/3032; package.json uses 4040/4042 → propose fix to 4040/4042
- D6. User-Agent 'next-bridge-bot/1.0' sent to nzbridge.co.nz (11 places) → 'rs7-bridge-tracker-bot/1.0' or keep?
- D7. BACK_KEY = 'back_key_next_bridge' (sessionStorage key) → 'back_key_rs7_bridge_tracker' or keep?
- D8. References to old plans not in this repo: CLAUDE.md (PLAN_table-query-log-table, PLAN_prod-cron-pipeline-followups ×2 outside Outstanding), sessions.ts:71 and constants.ts:137 (docs/PLAN_production-data-errors.md) → propose remove the plan-name pointers, keep the surrounding explanation
- D9. src/lib/Data flow.md title "Next-Bridge — Data Flow Reference" → "rs7-bridge-tracker — ..."?
- D10. .env (old file, local_bridge) — replaced in step 7, no action. .env.localprod (neondb, old prod) — out of scope, untouched.

### Step 6 — Project .gitignore
- [x] Replace .gitignore with project-specific patterns only, plus the backstop:
  # Project-specific ignores only — common patterns in ~/.claude/shared/gitignore_global
  # .env* repeated here as a backstop: the global file is on Google Drive and is silently skipped if Drive isn't available
  .env*
- [x] Remove every line the global file already covers (.vercel, node_modules, .next, AGENTS.md, ...) and any .env variant (e.g. .env*.local)
- [x] Add any genuinely project-specific pattern below the backstop line
- [x] If AGENTS.md is tracked, untrack it (not tracked — no action):
  git rm --cached AGENTS.md

### Step 7 — Replace .env with .env.locallocal (Claude does this, after step 4)
- [x] Claude runs:
  Copy-Item .env.locallocal .env -Force
- [x] Claude checks they are identical (no output = identical) and reports:
  Compare-Object (Get-Content .env) (Get-Content .env.locallocal)
- [x] Leave .env like this through step 10 — no localprod in between

### Step 8 — #reinstall
- [x] Run the reinstall skill (delete node_modules / .next / package-lock.json, npm install, tsc, build)
- [x] Run the "force a fresh git-ref resolution" step for rs7-shared (not nextjs-shared)
- [x] Confirm the installed rs7-shared commit matches the latest rs7-shared commit on GitHub

### Step 9 — Test locally (locallocal only)
- [x] Pages styled correctly
- [x] Login works
- [x] /owner loads
- [x] New rows land in rs7-bridge-tracker, not local_bridge (user confirmed step 9 OK)

### Step 10 — #commit
- [x] Secrets check — every .env file listed as ignored, none in the status list (stop and fix if one appears):
  git check-ignore .env .env.locallocal .env.localprod
  git status --short
- [x] Any manual SQL from earlier steps confirmed as run (only CREATE DATABASE, step 4 — user confirmed)
- [x] #commit: type-check and build, patch version bump, first commit (git add -A), push (upstream set automatically), PLAN_rs7-setup.md moved to docs/archive and that move committed and pushed
- [x] Check the commit is on GitHub (51a8510 pushed; main tracks origin/main):
  git log --oneline -3
  git status -sb

## Changes
### Step 3 — Git and GitHub
- gh signed in as richardstuart007 (scopes: gist, read:org, repo, workflow); repo did not exist
- git init -b main; created private repo richardstuart007/rs7-bridge-tracker; origin =
  https://github.com/richardstuart007/rs7-bridge-tracker.git (fetch/push). Nothing staged or committed.

### Step 4 — Databases & .env
- User created database "rs7-bridge-tracker" from template local_bridge
- .env.locallocal: POSTGRES_URL → .../rs7-bridge-tracker; removed POSTGRES_USER, POSTGRES_HOST,
  POSTGRES_DATABASE, POSTGRES_PASSWORD (no code reads them). .env.localprod untouched.

### scripts/
- Deleted 01_export_local.ps1, 02_import_prod.ps1, 03_compare.ps1 — stale one-off local→Neon migration
  scripts (hardcoded -d bridgedb; 02 truncated and reloaded Neon prod tables). Only readers of
  POSTGRES_PASSWORD. scripts/schema.sql kept.

### Step 5 — Shared references (audit items A1–A7, D1–D9 agreed)
- src/** (70 files): every `nextjs-shared/...` import and comment → `rs7-shared` (incl. ConstantsPage.tsx
  consumer strings, constants.ts comments, owner/layout.tsx, owner/page.tsx)
- src/** (10 files, 12 places): scraper User-Agent `next-bridge-bot/1.0` → `rs7-bridge-tracker-bot/1.0`
- src/ui/shared/TableEmptyRow.tsx, src/ui/dataflow/PipelineDiagram.tsx: comment `next-bridge` → `rs7-bridge-tracker`
- src/lib/constants.ts: BACK_KEY `'back_key_next_bridge'` → `'back_key_rs7_bridge_tracker'`; removed pointer to old
  docs/PLAN_production-data-errors.md
- src/lib/actions/sessions.ts: removed pointer to old docs/PLAN_production-data-errors.md
- src/lib/Data flow.md: title → "rs7-bridge-tracker — Data Flow Reference"
- src/app/globals.css: @source → ../../node_modules/rs7-shared/src
- next.config.mjs: transpilePackages → ['rs7-shared']
- package.json: name → rs7-bridge-tracker; dependency → "rs7-shared": "github:richardstuart007/rs7-shared";
  removed scripts schema:compare and copy:prod (their target files did not exist)
- .claude/CLAUDE.md: title → rs7-bridge-tracker; nextjs-shared → rs7-shared; ports 3030/3032 → 4040/4042;
  removed copy:prod / schema:compare lines; removed PLAN_table-query-log-table and
  PLAN_prod-cron-pipeline-followups pointers; deleted "## Outstanding items"
- Deleted: continue.md (stale Continue AI/Ollama notes), Process_Summary.xlsx, lib/ (old one-off Neon
  migration: migrate.ts, create_prod_tables.sql, drop_prod_tables.sql, migrate_clean.sql)

### Step 6 — .gitignore
- Replaced with header + `.env*` backstop; kept the one project-specific rule `!src/app/api/build/` (un-ignores
  the cron route folder from the global `build/` rule); dropped `!.env.example` (no such file).
- Verified: .env, .env.locallocal, .env.localprod all ignored by .gitignore:3; src/app/api/build/* not ignored;
  AGENTS.md not tracked.

### Step 7 — .env
- Copied .env.locallocal over .env; Compare-Object reported no differences. .env now points at
  localhost:5432/rs7-bridge-tracker.

### Step 8 — #reinstall
- Leaked-env check clean; node_modules / package-lock.json / .next were absent (not copied).
- npm install --legacy-peer-deps: 126 packages, 0 vulnerabilities. New package-lock.json created.
- Forced rs7-shared git-ref resolution: rs7-shared@2.1.99, commit 592f70e2eb5d4d9a170e40ff645d3118eb7d1d48 =
  latest GitHub commit (2026-12-08 "Archive completed plan files").
- package.json: npm re-sorted dependencies alphabetically (rs7-shared moved after react-dom); spec unchanged.
- npx tsc --noEmit: pass. npm run build: pass (38 pages, env from .env → rs7-bridge-tracker).

### Step 9 — Local test
- User tested on locallocal: pages styled, login works, /owner loads, new rows land in rs7-bridge-tracker.

### Step 10 — #commit
- Secrets check clean (.env, .env.locallocal, .env.localprod ignored; none in status). tsc + build pass.
- package.json: version 0.1.22 → 0.1.23. First commit of the repo (git add -A), pushed to origin/main.

## Testing
- [x] locallocal: pages styled correctly (user, step 9)
- [x] locallocal: login works (user, step 9)
- [x] locallocal: /owner loads (user, step 9)
- [x] New rows land in rs7-bridge-tracker, not local_bridge (user, step 9)
- [ ] On GitHub, richardstuart007/rs7-bridge-tracker shows the commit and contains no .env files
