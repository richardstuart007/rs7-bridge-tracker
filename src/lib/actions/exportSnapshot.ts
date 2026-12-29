'use server'

//==============================================================================================
//  1) DESCRIPTION
//    exportSnapshot — the /owner Snapshot Export tab's server action: writes every row of the
//    SNAPSHOT_EXPORT_TABLES tables to two files on this PC, for rs7-bridge-tracker-native: a
//    SQLite .db file, and the same rows as JSON.
//
//    Parameters: none
//
//    Returns: { ok: true, data } or { ok: false, error }, where data is
//      database       — POSTGRES_DATABASE_LOCATION, i.e. which database was exported
//      file_path      — the absolute path of the JSON file
//      file_bytes     — its size
//      db_file_path   — the absolute path of the .db file
//      db_file_bytes  — its size
//      exp_results_to — the newest session date in the export
//      total_rows     — rows exported, all tables together
//      table_rows     — rows exported per table
//
//  2) NOTES
//    The JSON is temporary: the released app reads it, and it goes once the app reads the .db.
//    It is "import format v1", which the app checks exactly: change the columns or the
//    layout only together with the app, raising SNAPSHOT_EXPORT_VERSION.
//      { texp_export: { exp_version, exp_exported_at, exp_results_to },
//        <table>: { columns: [...], rows: [[...], ...] }, ...,
//        data_codes: { columns: ['dc_code', 'dc_reason'], rows } }
//    data_codes is DATA_CODE_REASONS from constants.ts, not a table; it is not in the row counts.
//    The .db file is written by writeSnapshotDb.ts; its format has its own SNAPSHOT_EXPORT_DB_VERSION.
//    A plain copy: nothing is filtered or calculated. Everything is read first, then the .db is
//    built under a temporary name, so a failed read or build leaves both previous files as they were.
//    Refuses to run unless NEXT_PUBLIC_APPENV_ISDEV is 'true': Vercel can't keep the files, and
//    a server action can be called without opening the /owner page.
//    The tables are read one after another, not in one transaction, so nothing else should be
//    loading (a bookmark click) during an export.
//
//  3) CHANGE HISTORY
//    2026-12-25 — new
//    2026-12-29 — the file also has data_codes, the reason for each se_data_code
//    2026-12-30 — also writes the SQLite .db file; returns db_file_path and db_file_bytes
//==============================================================================================

import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { table_query } from 'rs7-shared/table_query'
import { write_logging } from 'rs7-shared/write_logging'
import {
  SNAPSHOT_EXPORT_FOLDER, SNAPSHOT_EXPORT_FILENAME, SNAPSHOT_EXPORT_VERSION, SNAPSHOT_EXPORT_TABLES,
  SNAPSHOT_EXPORT_DATA_CODES, SNAPSHOT_EXPORT_DB_FILENAME, DATA_CODE_REASONS
} from '@/src/lib/constants'
import { writeSnapshotDb, type SnapshotTable } from '@/src/lib/actions/writeSnapshotDb'

export type ExportSnapshotResult = {
  database:       string
  file_path:      string
  file_bytes:     number
  db_file_path:   string
  db_file_bytes:  number
  exp_results_to: string
  total_rows:     number
  table_rows:     Record<string, number>
}

export type ExportSnapshotResponse =
  | { ok: true; data: ExportSnapshotResult }
  | { ok: false; error: string }

export async function exportSnapshot(): Promise<ExportSnapshotResponse> {
  if (process.env.NEXT_PUBLIC_APPENV_ISDEV !== 'true') {
    return { ok: false, error: 'The snapshot export only runs locally' }
  }
  try {
    const data = await writeSnapshot()
    return { ok: true, data }
  } catch (err) {
    const error = 'Snapshot not written: ' + (err as Error).message
    write_logging({ lg_functionname: 'exportSnapshot', lg_caller: 'SnapshotExport', lg_msg: error, lg_severity: 'E' })
    return { ok: false, error }
  }
}

//----------------------------------------------------------------------------------
//  writeSnapshot — reads every table, then writes the .db and JSON files
//  Returns: what was written (see the main header); throws on any failed read or write
//----------------------------------------------------------------------------------
async function writeSnapshot(): Promise<ExportSnapshotResult> {
  const exp_results_to = await fetchResultsTo()

  const tables: Record<string, SnapshotTable> = {}
  const table_rows: Record<string, number> = {}
  let total_rows = 0
  for (const { table, columns } of SNAPSHOT_EXPORT_TABLES) {
    const snapshotTable = await fetchSnapshotTable(table, columns)
    tables[table] = snapshotTable
    table_rows[table] = snapshotTable.rows.length
    total_rows += snapshotTable.rows.length
  }

  const exp_exported_at = new Date().toISOString()
  const texp_export = {
    exp_version: SNAPSHOT_EXPORT_VERSION,
    exp_exported_at,
    exp_results_to
  }
  const data_codes: SnapshotTable = { columns: ['dc_code', 'dc_reason'], rows: Object.entries(DATA_CODE_REASONS) }
  const json = JSON.stringify({ texp_export, ...tables, [SNAPSHOT_EXPORT_DATA_CODES]: data_codes })

  //
  //  turbopackIgnore: without it the build can't tell which folder this is and packs the whole
  //  project into the deployment. The export only runs locally, so nothing needs packing
  //
  const folderAbs = path.join(/*turbopackIgnore: true*/ process.cwd(), SNAPSHOT_EXPORT_FOLDER)
  const file_path = path.join(folderAbs, SNAPSHOT_EXPORT_FILENAME)
  await mkdir(folderAbs, { recursive: true })

  //
  //  The .db is built under a temporary name and renamed over the last one only when complete. The
  //  JSON is written in between, so a failed .db build leaves both files as they were
  //
  const db_file_path = path.join(folderAbs, SNAPSHOT_EXPORT_DB_FILENAME)
  const db_temp_path = `${db_file_path}.tmp`
  await writeSnapshotDb({ file_path: db_temp_path, exp_exported_at, exp_results_to, tables })
  try {
    await writeFile(file_path, json, 'utf8')
    await rename(db_temp_path, db_file_path)
  } catch (err) {
    await rm(db_temp_path, { force: true })
    throw err
  }
  const { size: db_file_bytes } = await stat(db_file_path)

  const result = {
    database: process.env.POSTGRES_DATABASE_LOCATION ?? '',
    file_path,
    file_bytes: Buffer.byteLength(json, 'utf8'),
    db_file_path,
    db_file_bytes,
    exp_results_to,
    total_rows,
    table_rows
  }
  return result
}

//----------------------------------------------------------------------------------
//  fetchResultsTo — the newest session date, as text so no time zone can shift it
//  Returns: the date as YYYY-MM-DD; throws when the read fails or there are no sessions
//----------------------------------------------------------------------------------
async function fetchResultsTo(): Promise<string> {
  const result = await table_query({
    caller: 'exportSnapshot/fetchResultsTo',
    table: 'tse_sessions',
    query: 'SELECT MAX(se_date)::text AS exp_results_to FROM tse_sessions',
    params: [],
    skipCache: true
  })
  if (!result.ok) throw new Error(result.error ?? 'read failed')
  const rows = (result.data ?? []) as { exp_results_to: string | null }[]
  const exp_results_to = rows[0]?.exp_results_to
  if (!exp_results_to) throw new Error('tse_sessions has no sessions')
  return exp_results_to
}

//----------------------------------------------------------------------------------
//  fetchSnapshotTable — every row of one table, as arrays in column order
//  Params:
//    table   — the table to read
//    columns — its SNAPSHOT_EXPORT_TABLES columns, some with a cast ('se_date::text')
//  Returns: the column names (without casts) and the rows; throws when the read fails
//----------------------------------------------------------------------------------
async function fetchSnapshotTable(table: string, columns: readonly string[]): Promise<SnapshotTable> {
  const result = await table_query({
    caller: 'exportSnapshot/fetchSnapshotTable',
    table,
    query: `SELECT ${columns.join(', ')} FROM ${table}`,
    params: [],
    skipCache: true
  })
  if (!result.ok) throw new Error(result.error ?? 'read failed')
  //
  //  A cast keeps the column's own name in the result row, so only the text after :: goes
  //
  const names = columns.map(c => c.split('::')[0])
  const dataRows = (result.data ?? []) as Record<string, unknown>[]
  const rows = dataRows.map(r => names.map(name => r[name]))
  const snapshotTable = { columns: names, rows }
  return snapshotTable
}
