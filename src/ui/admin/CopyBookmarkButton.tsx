'use client'

//==============================================================================================
//  1) DESCRIPTION
//    CopyBookmarkButton — the "Copy bookmark" button: copies one nzbridge bookmark's loader for
//    this server to the clipboard, then reads "Copied". Used by rows 1e / 2e and by steps 2 / 3
//    of the Update tab.
//
//    Parameters:
//      bookmark — 'akbc' or 'tracked'
//      onError  — given the error text when the copy fails, and '' when a new copy starts
//
//  3) CHANGE HISTORY
//    2026-12-24 — new: moved out of PipelineTable's BookmarkStepRow
//==============================================================================================

import { useState } from 'react'
import { MyButton } from 'rs7-shared/MyButton'
import type { BookmarkName } from '@/src/lib/actions/bookmarks'

export default function CopyBookmarkButton({ bookmark, onError }: { bookmark: BookmarkName; onError: (error: string) => void }) {
  const [copied, setCopied] = useState(false)
  const copyLabel = copied ? 'Copied' : 'Copy bookmark'

  return (
    <MyButton onClick={handleCopy}
      overrideClass='ml-2 h-auto md:h-auto bg-transparent hover:bg-transparent text-blue-600 hover:text-blue-800 border border-blue-300 px-1.5 py-0.5 text-xs leading-none'>
      {copyLabel}
    </MyButton>
  )

  //----------------------------------------------------------------------------------------------
  //  handleCopy — copies the loader bookmark for this server to the clipboard
  //----------------------------------------------------------------------------------------------
  async function handleCopy() {
    setCopied(false)
    onError('')
    try {
      const response = await fetch(`/api/build/bookmark-loader?bookmark=${bookmark}`)
      const json = await response.json() as { bookmarklet?: string; error?: string }
      if (!response.ok || !json.bookmarklet) throw new Error(json.error ?? `HTTP ${response.status}`)
      await navigator.clipboard.writeText(json.bookmarklet)
      setCopied(true)
    } catch (err) {
      onError(`Could not copy the bookmark: ${String(err)}`)
    }
  }
}
