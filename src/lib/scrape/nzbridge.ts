import { parsePlayerTable, parsePlayerTableByName, parsePlayerTableFuzzy, type ParsedPlayer } from './parseHtml'
import { write_logging } from 'rs7-shared/write_logging'
import { fetchHtml } from './fetchHtml'

const NZBRIDGE_BASE = 'https://www.nzbridge.co.nz'

//----------------------------------------------------------------------------------
//  fetchNzBridgePage — fetches the online-points search page for a name search
//  term (space-split, lowercased, '+'-joined); returns null on any fetch error
//----------------------------------------------------------------------------------
async function fetchNzBridgePage(searchTerm: string): Promise<string | null> {
  const encoded = searchTerm.toLowerCase().split(/\s+/).map(encodeURIComponent).join('+')
  const url = `${NZBRIDGE_BASE}/online-points.html?mp_filter_name=${encoded}&mp_filter_number=&mp_search=Search`
  try {
    return await fetchHtml(url, 'nzbridge')
  } catch {
    return null
  }
}

//----------------------------------------------------------------------------------
//  lookupPlayerByNumber — looks up a player on nzbridge.co.nz by exact NZ bridge
//  number (mp_filter_number); logs a warning on no data, an error on failure,
//  and returns null in both cases
//----------------------------------------------------------------------------------
export async function lookupPlayerByNumber(player_nzb: number): Promise<ParsedPlayer | null> {
  try {
    const url = `${NZBRIDGE_BASE}/online-points.html?mp_filter_name=&mp_filter_number=${player_nzb}&mp_search=Search`
    const html = await fetchHtml(url, 'nzbridge')
    const result = parsePlayerTable(html)
    if (!result) {
      await write_logging({ lg_functionname: 'lookupPlayerByNumber', lg_caller: 'nzbridge', lg_msg: `No data returned for NZ# ${player_nzb}`, lg_severity: 'W' })
    }
    return result
  } catch (err) {
    await write_logging({ lg_functionname: 'lookupPlayerByNumber', lg_caller: 'nzbridge', lg_msg: `Error for NZ# ${player_nzb}: ${String(err)}`, lg_severity: 'E' })
    return null
  }
}

//----------------------------------------------------------------------------------
//  lookupPlayer — looks up a player on nzbridge.co.nz by name in three passes:
//  (1) exact full-name search, (1.5) firstname % lastname wildcard for middle
//  initials/suffixes, (2) surname-only search with fuzzy first-name matching;
//  returns the first hit or null
//----------------------------------------------------------------------------------
export async function lookupPlayer(name: string): Promise<ParsedPlayer | null> {
  try {
    const parts = name.trim().split(/\s+/)

    // Step 1: full name search â€” exact name match only
    const html = await fetchNzBridgePage(name)
    if (html) {
      const found = parsePlayerTableByName(html, name)
      if (found) return found
    }

    // Step 1.5: firstname%lastname wildcard search (handles middle initials/names)
    if (parts.length >= 2) {
      const firstName = parts[0]
      const lastName = parts[parts.length - 1]
      const wildcardHtml = await fetchNzBridgePage(`${firstName} % ${lastName}`)
      if (wildcardHtml) {
        const found = parsePlayerTableByName(wildcardHtml, name)
        if (found) return found
      }
    }

    // Step 2: surname-only search â€” fuzzy first-name match (prefix)
    const surname = parts[parts.length - 1]
    if (!surname || surname.toLowerCase() === name.toLowerCase()) return null

    const surnameHtml = await fetchNzBridgePage(surname)
    if (!surnameHtml) return null

    return parsePlayerTableFuzzy(surnameHtml, name)
  } catch {
    return null
  }
}
