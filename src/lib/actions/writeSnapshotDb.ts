//==============================================================================================
//  1) DESCRIPTION
//    writeSnapshotDb — writes the exported rows to a new SQLite file, with the primary keys and
//    indexes rs7-bridge-tracker-native looks up by, so the app can open it as it is.
//
//    Parameters:
//      file_path       — the file to write; one left there by a failed run is deleted first
//      exp_exported_at — when the export ran, ISO UTC
//      exp_results_to  — the newest session date in the export
//      tables          — the rows of every SNAPSHOT_EXPORT_TABLES table, by table name
//
//    Returns: nothing; throws on any failure, after deleting the unfinished file
//
//  2) NOTES
//    Has no 'use server', so it can't be called from a browser: only exportSnapshot.ts calls it,
//    with a temporary name that it renames once the file is complete.
//    node:sqlite is loaded inside the function, so nothing loads it on Vercel.
//    The tables are STRICT: a value of the wrong type fails the export instead of being stored.
//    Two tables are not in the database: texp_export (one row about the export) and tdc_data_codes
//    (DATA_CODE_REASONS from constants.ts).
//
//  3) CHANGE HISTORY
//    2026-12-30 — new
//==============================================================================================

import { rm } from 'node:fs/promises'
import type { DatabaseSync } from 'node:sqlite'
import {
  SNAPSHOT_EXPORT_DB_VERSION, SNAPSHOT_EXPORT_TABLES, DATA_CODE_REASONS, type SnapshotExportTable
} from '@/src/lib/constants'

export type SnapshotTable = { columns: string[]; rows: unknown[][] }

type WriteSnapshotDbParams = {
  file_path:       string
  exp_exported_at: string
  exp_results_to:  string
  tables:          Record<string, SnapshotTable>
}

export async function writeSnapshotDb({ file_path, exp_exported_at, exp_results_to, tables }: WriteSnapshotDbParams): Promise<void> {
  await rm(file_path, { force: true })
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(file_path)
  try {
    //
    //  DELETE keeps everything in the one file, with no -wal file beside it
    //
    db.exec('PRAGMA journal_mode = DELETE')
    db.exec('BEGIN')
    db.exec('CREATE TABLE texp_export (exp_version INTEGER, exp_exported_at TEXT, exp_results_to TEXT) STRICT')
    insertRows(db, 'texp_export', [[SNAPSHOT_EXPORT_DB_VERSION, exp_exported_at, exp_results_to]])
    db.exec('CREATE TABLE tdc_data_codes (dc_code TEXT PRIMARY KEY, dc_reason TEXT) STRICT')
    insertRows(db, 'tdc_data_codes', Object.entries(DATA_CODE_REASONS))
    for (const exportTable of SNAPSHOT_EXPORT_TABLES) {
      db.exec(createTableSql(exportTable))
      insertRows(db, exportTable.table, tables[exportTable.table].rows)
    }
    db.exec('COMMIT')
    for (const { table, indexColumns = [] } of SNAPSHOT_EXPORT_TABLES) {
      for (const column of indexColumns) db.exec(createIndexSql(table, column))
    }
    db.exec('VACUUM')
    db.close()
  } catch (err) {
    if (db.isOpen) db.close()
    await rm(file_path, { force: true })
    throw err
  }
}

//----------------------------------------------------------------------------------
//  insertRows — inserts rows into one table with a prepared statement
//  Params:
//    db    — the open file
//    table — the table, already created
//    rows  — its rows, values in column order; true/false is stored as 1/0
//----------------------------------------------------------------------------------
function insertRows(db: DatabaseSync, table: string, rows: unknown[][]): void {
  if (rows.length === 0) return
  const placeholders = rows[0].map(() => '?').join(', ')
  const insert = db.prepare(`INSERT INTO ${table} VALUES (${placeholders})`)
  for (const row of rows) {
    const values = row.map(value => (typeof value === 'boolean' ? Number(value) : value)) as (string | number | null)[]
    insert.run(...values)
  }
}

//----------------------------------------------------------------------------------
//  createTableSql — the CREATE TABLE statement for one exported table
//  Params:
//    exportTable — its SNAPSHOT_EXPORT_TABLES entry, which decides each column's type
//  Returns: the SQL
//----------------------------------------------------------------------------------
function createTableSql({ table, columns, textColumns, primaryKey }: SnapshotExportTable): string {
  const definitions = columns.map(column => {
    const [name, cast] = column.split('::')
    const type = textColumns.includes(name) ? 'TEXT' : cast === 'float8' ? 'REAL' : 'INTEGER'
    const key = name === primaryKey ? ' PRIMARY KEY' : ''
    const definition = `${name} ${type}${key}`
    return definition
  })
  const sql = `CREATE TABLE ${table} (${definitions.join(', ')}) STRICT`
  return sql
}

//----------------------------------------------------------------------------------
//  createIndexSql — the CREATE INDEX statement for one column, named as in scripts/schema.sql:
//  idx_<table>_<column without its table prefix>
//  Params:
//    table  — the table
//    column — the column to index
//  Returns: the SQL
//----------------------------------------------------------------------------------
function createIndexSql(table: string, column: string): string {
  const name = column.slice(column.indexOf('_') + 1)
  const sql = `CREATE INDEX idx_${table}_${name} ON ${table} (${column})`
  return sql
}
