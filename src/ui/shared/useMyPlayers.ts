'use client'

//==============================================================================================
//  1) DESCRIPTION
//    useMyPlayers — the players this person has starred ("My players"), kept in this browser's
//    localStorage as a list of pl_plid. Independent of pl_tracked, which is the owner's scrape
//    list.
//
//    Returns:
//      myPlids      — the starred pl_plids, in the order they were starred
//      toggleMyPlid — adds the plid, or removes it if already starred
//
//  2) NOTES
//    Every component using the hook on a page stays in step: toggleMyPlid raises an event the
//    others listen to, and a change in another tab arrives through the browser's storage event.
//    During server rendering the list is empty; the saved list appears once mounted.
//
//  3) CHANGE HISTORY
//    2026-12-13 — new hook
//==============================================================================================

import { useMemo, useSyncExternalStore } from 'react'
import { MY_PLAYERS_STORAGE_KEY } from '@/src/lib/constants'

const CHANGE_EVENT = 'my_players_changed'
const EMPTY_LIST = '[]'

export function useMyPlayers(): { myPlids: number[]; toggleMyPlid: (plid: number) => void } {
  const stored = useSyncExternalStore(subscribe, readStored, readServer)
  const myPlids = useMemo(() => parsePlids(stored), [stored])
  return { myPlids, toggleMyPlid }
}

//----------------------------------------------------------------------------------
//  subscribe — calls onChange when the list changes, in this tab or another one
//  Params: onChange — React's re-read callback
//  Returns: the unsubscribe function
//----------------------------------------------------------------------------------
function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

//----------------------------------------------------------------------------------
//  readStored — the saved list as its raw JSON text (a string, so React can compare
//  it between renders); an empty list when nothing is saved or storage is blocked
//  Returns: JSON text
//----------------------------------------------------------------------------------
function readStored(): string {
  try {
    const stored = localStorage.getItem(MY_PLAYERS_STORAGE_KEY) ?? EMPTY_LIST
    return stored
  } catch {
    return EMPTY_LIST
  }
}

//----------------------------------------------------------------------------------
//  readServer — the list used while rendering on the server, where there is no
//  localStorage
//  Returns: JSON text of an empty list
//----------------------------------------------------------------------------------
function readServer(): string {
  return EMPTY_LIST
}

//----------------------------------------------------------------------------------
//  parsePlids — the saved JSON text as plids, ignoring anything that isn't a whole
//  number
//  Params: stored — JSON text from readStored
//  Returns: the plids
//----------------------------------------------------------------------------------
function parsePlids(stored: string): number[] {
  try {
    const parsed: unknown = JSON.parse(stored)
    const plids = Array.isArray(parsed) ? parsed.filter(p => Number.isInteger(p)) as number[] : []
    return plids
  } catch {
    return []
  }
}

//----------------------------------------------------------------------------------
//  toggleMyPlid — adds the plid to the saved list, or removes it if already there,
//  then tells every useMyPlayers on the page
//  Params: plid — the player to add or remove
//----------------------------------------------------------------------------------
function toggleMyPlid(plid: number) {
  const plids = parsePlids(readStored())
  const next = plids.includes(plid) ? plids.filter(p => p !== plid) : [...plids, plid]
  try {
    localStorage.setItem(MY_PLAYERS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    //
    //  Storage blocked or full — the star simply doesn't change
    //
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}
