'use client'

//==============================================================================================
//  1) DESCRIPTION
//    SnapshotExport — /owner "Snapshot Export" tab: a Help popover and an Export button that
//    writes the mobile app's data files (exportSnapshot), then shows the database they came from,
//    where each file is, its size and the rows per table, or the error.
//
//  2) NOTES
//    Modelled on rs7-bridgeschool's Quiz Export tab. The files' contents are not shown: each is
//    around 30 MB.
//
//  3) CHANGE HISTORY
//    2026-12-25 — new
//    2026-12-30 — also shows the SQLite .db file
//==============================================================================================

import { useState } from 'react'
import MyBox from 'rs7-shared/MyBox'
import { MyButton } from 'rs7-shared/MyButton'
import { HelpItem, MyHelp } from 'rs7-shared/MyHelp'
import { exportSnapshot, type ExportSnapshotResult } from '@/src/lib/actions/exportSnapshot'
import { SNAPSHOT_EXPORT_FOLDER, SNAPSHOT_EXPORT_FILENAME, SNAPSHOT_EXPORT_DB_FILENAME } from '@/src/lib/constants'

const HELP_ITEMS: HelpItem[] = [
  {
    heading: 'What it does',
    body: 'Copies the players, sessions, results, partners, stats and lookup tables, as stored, into two files for the mobile app (rs7-bridge-tracker-native): a SQLite .db file, and the same data as JSON for the released app, until it reads the .db.'
  },
  {
    heading: 'Where the files go',
    body: `${SNAPSHOT_EXPORT_DB_FILENAME} and ${SNAPSHOT_EXPORT_FILENAME}, in this project's ${SNAPSHOT_EXPORT_FOLDER} folder (not in git), replacing the last ones. The full paths are shown after the export.`
  },
  {
    heading: 'Which database',
    body: 'The one this server is running against, named in the result.'
  },
  {
    heading: 'When to run it',
    body: 'After the Pipeline page\'s Finish step, so the stats are up to date. Not while a bookmark is still loading: the tables are read one after another, so the files could miss part of a session.'
  }
]

export default function SnapshotExport() {
  const [exporting, setExporting] = useState<boolean>(false)
  const [exportResult, setExportResult] = useState<ExportSnapshotResult | null>(null)
  const [error, setError] = useState<string>('')

  const buttonLabel = exporting ? 'Exporting...' : 'Export'
  const files = exportResult
    ? [
        { file_path: exportResult.db_file_path, megabytes: (exportResult.db_file_bytes / 1_000_000).toFixed(1) },
        { file_path: exportResult.file_path, megabytes: (exportResult.file_bytes / 1_000_000).toFixed(1) }
      ]
    : []
  const totalRows = (exportResult?.total_rows ?? 0).toLocaleString()
  const tableRows = Object.entries(exportResult?.table_rows ?? {}).map(([table, count]) => ({
    table,
    count: count.toLocaleString()
  }))

  return (
    <div className='p-6 md:p-8 space-y-4 text-sm'>
      <div className='flex items-center gap-2'>
        <MyHelp items={HELP_ITEMS} title='Snapshot Export Help' label='Help' />
        <MyButton onClick={handleExport} disabled={exporting}>
          {buttonLabel}
        </MyButton>
      </div>

      {error && <p className='text-red-600'>{error}</p>}

      {exportResult && (
        <MyBox title='Export result' collapsible>
          <div className='space-y-2 text-green-700'>
            <p>Database: {exportResult.database}</p>
            {files.map(file => (
              <p key={file.file_path}>
                File: <span className='font-mono select-text'>{file.file_path}</span> ({file.megabytes} MB)
              </p>
            ))}
            <p>Results to: {exportResult.exp_results_to}</p>
            <table className='text-left'>
              <thead>
                <tr>
                  <th className='pr-4'>Table</th>
                  <th className='text-right'>Rows</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map(row => (
                  <tr key={row.table}>
                    <td className='pr-4'>{row.table}</td>
                    <td className='text-right'>{row.count}</td>
                  </tr>
                ))}
                <tr className='font-bold'>
                  <td className='pr-4'>Total</td>
                  <td className='text-right'>{totalRows}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </MyBox>
      )}
    </div>
  )

  //----------------------------------------------------------------------------------------------
  //  handleExport — writes the files on the server and shows the result or the error
  //----------------------------------------------------------------------------------------------
  async function handleExport() {
    setExporting(true)
    setExportResult(null)
    setError('')
    try {
      const result = await exportSnapshot()
      if (result.ok) setExportResult(result.data)
      else setError(result.error)
    } catch (err) {
      setError(String(err))
    }
    setExporting(false)
  }
}
