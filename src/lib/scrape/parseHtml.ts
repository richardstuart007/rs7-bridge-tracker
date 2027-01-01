import * as cheerio from 'cheerio'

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

// -----------------------------------------------------------------------
// A player's own page (online-points.html?mpsr=1&mp_user=N)
// -----------------------------------------------------------------------

//
//  The details on a player's page; null where the page doesn't show one
//
export type ParsedPlayerDetails = {
  player_nzb: number | null
  club:       string | null
  rank:       string | null
  grade:      string | null
  rating:     number | null
  a_points:   number | null
  b_points:   number | null
  c_points:   number | null
}

//----------------------------------------------------------------------------------
//  parsePlayerDetails — a player's current details from their own page: number, club and
//  total points from the block at the top (.mpuser); rank, grade and rating from the
//  "Current" row of the Yearly Rankings table (its points are blank on the page)
//  Params:
//    html — the page's full HTML
//  Returns: ParsedPlayerDetails — club is the label as shown, e.g. "RBB Auckland Club"
//----------------------------------------------------------------------------------
export function parsePlayerDetails(html: string): ParsedPlayerDetails {
  const $ = cheerio.load(html)
  const details: ParsedPlayerDetails = { player_nzb: null, club: null, rank: null, grade: null, rating: null, a_points: null, b_points: null, c_points: null }

  //
  //  Each span in the block ends with, or holds, a ":" divider; the points spans reuse the
  //  number / club / region classes, so they are told apart by their text
  //
  $('.mpuser > span').each((_i, span) => {
    const text = cleanClubLabel($(span).text())
    const points = text.match(/^Total ([ABC]) Points\s*:\s*(.*)$/i)
    if (points) {
      const value = parseNumber(points[2])
      if (points[1].toUpperCase() === 'A') details.a_points = value
      if (points[1].toUpperCase() === 'B') details.b_points = value
      if (points[1].toUpperCase() === 'C') details.c_points = value
      return
    }
    const label = text.replace(/\s*:$/, '')
    if ($(span).hasClass('number')) details.player_nzb = parseNumber(label)
    if ($(span).hasClass('club'))   details.club = label || null
  })

  $('table').each((_i, table) => {
    const headers = $(table).find('tr').first().find('th, td').toArray().map(th => $(th).text().trim().toLowerCase())
    const colYear = headers.indexOf('year')
    if (colYear < 0) return
    const currentRow = $(table).find('tr').toArray().find(tr => $($(tr).find('td')[colYear]).text().trim().toLowerCase() === 'current')
    if (!currentRow) return
    const cells = $(currentRow).find('td').toArray().map(td => cleanClubLabel($(td).text()))
    details.rank   = cells[headers.indexOf('rank')] || null
    details.grade  = cells[headers.indexOf('grade')] || null
    details.rating = parseNumber(cells[headers.indexOf('rating')] ?? '')
  })

  return details
}

//----------------------------------------------------------------------------------
//  parseNumber — a number as shown on a page (thousands commas allowed)
//  Params: raw — the text
//  Returns: the number, or null when the text isn't one
//----------------------------------------------------------------------------------
function parseNumber(raw: string): number | null {
  const text = raw.replace(/,/g, '').trim()
  const value = /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null
  return value
}
