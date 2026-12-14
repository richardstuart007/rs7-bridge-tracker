//==============================================================================================
//  1) DESCRIPTION
//    formatSessionDate — a session date for display, NZ style: "Sat 12 Dec 2026", or
//    "12 Dec 2026" without the weekday (tables that have their own Day column).
//
//    Parameters:
//      dateText    — the date as 'YYYY-MM-DD' (anything after the first 10 characters is
//                    ignored); '' / null gives ''
//      withWeekday — true (default) to start with the short weekday
//
//    Returns:
//      the display text
//
//  2) NOTES
//    Works from the date's own year, month and day, never through the PC's time zone, so a
//    session played on Saturday in NZ always shows as Saturday. CSV exports keep YYYY-MM-DD.
//
//  3) CHANGE HISTORY
//    2026-12-14 — new: one date format across the user pages
//==============================================================================================

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function formatSessionDate(dateText: string | null | undefined, withWeekday: boolean = true): string {
  if (!dateText) return ''
  const [year, month, day] = String(dateText).slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return String(dateText)
  //
  //  Date.UTC keeps the calendar day as written, whatever the PC's time zone
  //
  const weekday = WEEKDAY_SHORT[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]
  const dayMonthYear = `${day} ${MONTH_SHORT[month - 1]} ${year}`
  const display = withWeekday ? `${weekday} ${dayMonthYear}` : dayMonthYear
  return display
}
