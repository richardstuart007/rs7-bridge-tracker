import * as cheerio from 'cheerio'

// -----------------------------------------------------------------------
// nzbridge.co.nz player table parsing
// -----------------------------------------------------------------------

export interface ParsedPlayer {
  player_nzb: number
  name: string
  club: string
  rank: string
  grade: string
  rating: number
  a_points: number
  b_points: number
  c_points: number
}

//----------------------------------------------------------------------------------
//  parsePlayerTable — parses the nzbridge.co.nz online-points page (columns: Name |
//  Number | Club | Rank | Stars | Grade | Rating | A Pts | B Pts | C Pts) and
//  returns the first matching data row, or null if none
//----------------------------------------------------------------------------------
export function parsePlayerTable(html: string): ParsedPlayer | null {
  return parsePlayerTableByName(html, null)
}

//----------------------------------------------------------------------------------
//  parsePlayerTableByName — parses the online-points page and returns the row
//  matching name (case-insensitive), preferring the lowest NZ bridge number on a
//  tie; returns the first data row when name is null, or null when none match
//----------------------------------------------------------------------------------
export function parsePlayerTableByName(html: string, name: string | null): ParsedPlayer | null {
  const $ = cheerio.load(html)
  const normTarget = name ? name.toLowerCase().replace(/\s+/g, ' ').trim() : null

  const candidates: ParsedPlayer[] = []

  $('table tr').each((_i, row) => {
    const cells = $(row).find('td')
    if (cells.length < 10) return

    const numberStr = $(cells[1]).text().trim()
    const player_nzb = parseInt(numberStr, 10)
    if (isNaN(player_nzb)) return

    const rowName = $(cells[0]).text().trim()

    // If a target name is given, skip rows that don't match
    if (normTarget && rowName.toLowerCase().replace(/\s+/g, ' ').trim() !== normTarget) return

    candidates.push({
      player_nzb,
      name: rowName || '',
      club: cleanClubLabel($(cells[2]).text().trim()),
      rank: $(cells[3]).text().trim(),
      grade: $(cells[5]).text().trim(),
      rating: parseDecimal($(cells[6]).text().trim()),
      a_points: parseDecimal($(cells[7]).text().trim()),
      b_points: parseDecimal($(cells[8]).text().trim()),
      c_points: parseDecimal($(cells[9]).text().trim())
    })
  })

  if (candidates.length === 0) return null

  // When multiple matches, prefer the lowest NZ bridge number
  return candidates.reduce((best, c) => c.player_nzb < best.player_nzb ? c : best)
}

// -----------------------------------------------------------------------
// Fuzzy name matching (surname exact, first name by progressive prefix)
// -----------------------------------------------------------------------

//----------------------------------------------------------------------------------
//  parseAllRows — parses every non-archived data row from an nzbridge.co.nz
//  results page into ParsedPlayer records
//----------------------------------------------------------------------------------
function parseAllRows(html: string): ParsedPlayer[] {
  const $ = cheerio.load(html)
  const rows: ParsedPlayer[] = []

  $('table tr').each((_i, row) => {
    const cells = $(row).find('td')
    if (cells.length < 10) return
    const player_nzb = parseInt($(cells[1]).text().trim(), 10)
    if (isNaN(player_nzb)) return
    rows.push({
      player_nzb,
      name: $(cells[0]).text().trim(),
      club: cleanClubLabel($(cells[2]).text().trim()),
      rank: $(cells[3]).text().trim(),
      grade: $(cells[5]).text().trim(),
      rating: parseDecimal($(cells[6]).text().trim()),
      a_points: parseDecimal($(cells[7]).text().trim()),
      b_points: parseDecimal($(cells[8]).text().trim()),
      c_points: parseDecimal($(cells[9]).text().trim())
    })
  })

  return rows
}

//----------------------------------------------------------------------------------
//  nameParts — splits a full name into { first, last } (both lowercased); the
//  last whitespace-separated token is the surname, everything before it the first
//----------------------------------------------------------------------------------
function nameParts(name: string): { first: string; last: string } {
  const parts = name.trim().split(/\s+/)
  return {
    last:  parts[parts.length - 1].toLowerCase(),
    first: parts.slice(0, parts.length - 1).join(' ').toLowerCase()
  }
}

//----------------------------------------------------------------------------------
//  fuzzyFirstMatch — true when a and b are equal or the shorter is a prefix of the
//  longer (e.g. "Bev"/"Beverley" match; "Bob"/"Robert" do not)
//----------------------------------------------------------------------------------
function fuzzyFirstMatch(a: string, b: string): boolean {
  if (a === b) return true
  const shorter = a.length <= b.length ? a : b
  const longer  = a.length <= b.length ? b : a
  return shorter.length >= 1 && longer.startsWith(shorter)
}

//----------------------------------------------------------------------------------
//  parsePlayerTableFuzzy — finds the player whose surname exactly matches name and
//  whose first name fuzzy-matches by progressive prefix narrowing; returns the
//  single best match, or null when none match or it stays ambiguous
//----------------------------------------------------------------------------------
export function parsePlayerTableFuzzy(html: string, name: string): ParsedPlayer | null {
  const all = parseAllRows(html)
  const target = nameParts(name)
  if (!target.last) return null

  // Must share exact surname
  const bySurname = all.filter(r => nameParts(r.name).last === target.last)
  if (bySurname.length === 0) return null

  // Only one person with this surname — require at least first-letter match
  if (bySurname.length === 1) {
    const nzFirst = nameParts(bySurname[0].name).first
    return fuzzyFirstMatch(target.first.slice(0, 1), nzFirst.slice(0, 1)) ? bySurname[0] : null
  }

  // Multiple — narrow progressively by first-name prefix
  const targetFirst = target.first
  let remaining = bySurname
  for (let len = 1; len <= targetFirst.length; len++) {
    const prefix = targetFirst.slice(0, len)
    const narrowed = remaining.filter(r => {
      const nzFirst = nameParts(r.name).first
      return fuzzyFirstMatch(prefix, nzFirst.slice(0, len))
    })
    if (narrowed.length === 1) return narrowed[0]
    if (narrowed.length === 0) break
    remaining = narrowed
  }

  return null // ambiguous or no match
}

//----------------------------------------------------------------------------------
//  parseDecimal — parseFloat that returns 0 instead of NaN for a blank/unparseable
//  value
//----------------------------------------------------------------------------------
function parseDecimal(val: string): number {
  const n = parseFloat(val)
  return isNaN(n) ? 0 : n
}

// -----------------------------------------------------------------------
// Club labels and the club dropdown
// -----------------------------------------------------------------------

//----------------------------------------------------------------------------------
//  cleanClubLabel — a club label as shown on a page, trimmed with internal
//  whitespace collapsed. Only a label: the club itself is stored by its number
//  (club_nzb), matched against tcl_clubs names by matchClubNzb (clubs.ts)
//----------------------------------------------------------------------------------
export function cleanClubLabel(raw: string): string {
  const label = raw.replace(/\s+/g, ' ').trim()
  return label
}

//----------------------------------------------------------------------------------
//  parseClubOptions — every club in a results page's club dropdown
//  (<select name="mp_filter_club">): nzbridge's club number and its current name.
//  Options without a numeric value (e.g. "All clubs") are skipped.
//  Params:
//    html — the page's full HTML
//  Returns: { cl_club_nzb, cl_club }[] — empty when the page has no dropdown
//----------------------------------------------------------------------------------
export function parseClubOptions(html: string): { cl_club_nzb: number; cl_club: string }[] {
  const $ = cheerio.load(html)
  const clubs: { cl_club_nzb: number; cl_club: string }[] = []
  $('select[name="mp_filter_club"] option').each((_i, option) => {
    const value = ($(option).attr('value') ?? '').trim()
    if (!/^\d+$/.test(value)) return
    const cl_club = cleanClubLabel($(option).text())
    if (!cl_club) return
    clubs.push({ cl_club_nzb: parseInt(value, 10), cl_club })
  })
  return clubs
}
