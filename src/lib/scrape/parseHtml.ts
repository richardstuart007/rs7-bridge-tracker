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
