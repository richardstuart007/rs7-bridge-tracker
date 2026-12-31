//==============================================================================================
//  1) DESCRIPTION
//    Player names — the one style they are stored in, and how a name is matched and searched,
//    so the same person is not stored twice.
//
//    Exports:
//      standardPlayerName  — a name as shown on a page → the style stored in pl_name
//      playerNameSearch    — text typed in a name filter → what to look for in pl_name
//      playerNameKeySql    — SQL for the letters-only form two names are compared by
//
//  2) NOTES
//    The style (user, 2027-01-01): apostrophes and extra spaces removed, then a capital at the
//    start of each part and lower case after it — O'brien → Obrien, McLeod → Mcleod, Baker-Smith
//    unchanged. Consistent rather than always the correct spelling. Same result as Postgres
//    INITCAP, which restyled the names already stored.
//
//  3) CHANGE HISTORY
//    2027-01-01 — new
//==============================================================================================

const APOSTROPHES = /['‘’`´]/g

export function standardPlayerName(rawName: string): string {
  const plain = rawName.replace(APOSTROPHES, '').replace(/\s+/g, ' ').trim().toLowerCase()
  const name = plain.replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (_match, before: string, letter: string) => before + letter.toUpperCase())
  return name
}

//----------------------------------------------------------------------------------
//  playerNameSearch — typed text with apostrophes and extra spaces removed, for an
//  ILIKE search of pl_name (which ignores capitals)
//  Params: typed — the text as typed
//  Returns: the text to search for; '' when nothing is left
//----------------------------------------------------------------------------------
export function playerNameSearch(typed: string): string {
  const search = typed.replace(APOSTROPHES, '').replace(/\s+/g, ' ').trim()
  return search
}

//----------------------------------------------------------------------------------
//  playerNameKeySql — SQL giving a name's letters only, in lower case, so spaces,
//  hyphens, dots, apostrophes and capitals make no difference when two names are compared
//  Params: nameSql — the column or placeholder holding the name
//  Returns: the SQL expression
//----------------------------------------------------------------------------------
export function playerNameKeySql(nameSql: string): string {
  const keySql = `LOWER(REGEXP_REPLACE(${nameSql}, '[^[:alpha:]]', '', 'g'))`
  return keySql
}
