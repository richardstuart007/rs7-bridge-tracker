import { SessionStorageKeyPrefix } from 'rs7-shared/constants'

//
//  The app's name — the common start of every browser tab title, and the heading on Home and
//  on the player / session page header
//
export const APP_TITLE = 'RS7_Bridge_Tracker'

//
//  Running on the user's own PC rather than the live site: shows the Run ID and partnership ID
//  columns and the database badge, and allows the snapshot export, the page import and the tracked tick
//
export const IS_DEV = process.env.NEXT_PUBLIC_APPENV_ISDEV === 'true'

//
//  The answer from an address that only works when IS_DEV
//
export const LOCAL_ONLY_MESSAGE = 'Only available when the app runs locally'

//
//  This project's own sessionStorage sub-prefix, per rs7-shared/CONSUMING_PROJECTS.md's
//  "Session Storage tab" section — every key this project writes directly (not via
//  useBackNav/saveBackNav, which already prefix under rs7-shared's own rs7_shr_) must start
//  with this so /owner's Session Storage tab picks it up, and so it can never collide with a
//  key another project or rs7-shared itself writes in the same browser origin.
//
export const SESSION_STORAGE_PREFIX = `${SessionStorageKeyPrefix}br_`

//
//  localStorage key for "My players" — the pl_plids a person has starred in this browser
//  (useMyPlayers)
//
export const MY_PLAYERS_STORAGE_KEY = `${SESSION_STORAGE_PREFIX}my_players`

//
//  localStorage key remembering whether the player page's "Player summary" box was left open
//  or closed (rs7-shared MyBox storageKey); one setting for every player on this device
//
export const PLAYER_SUMMARY_OPEN_STORAGE_KEY = `${SESSION_STORAGE_PREFIX}player_summary_open`

//
//  Number of events in the home page's Latest sessions list (HomeStart) — an event's rounds
//  (same date, club and event name) count as one
//
export const HOME_LATEST_SESSIONS_LIMIT = 10

//
//  "Recent form": the average of a player's latest this-many sessions, shown beside the
//  all-time average (player page heading, Home My players). Also the graph's default Smooth
//  setting, so the end of the graph's line matches the recent-form figure
//
export const RECENT_FORM_SESSIONS = 20

//
//  The graph's Smooth choices — a rolling average over this many sessions (0 = Off)
//
export const CHART_SMOOTHING_OPTIONS = [0, 5, 10, 20, 50]

//
//  Most date labels along the bottom of the performance graph
//
export const CHART_MAX_DATE_LABELS = 24

//
//  Fewest sessions a player needs before the Player Stats tab shows their Consistency label
//
export const CONSISTENCY_MIN_SESSIONS = 10

//
//  Stats periods (ta1 a1_period / ta2 a2_period): 'all' = every result; '12m' = the
//  RANKING_RECENT_MONTHS months up to the newest session date (MAX(se_date)), not the run date
//
export const STATS_PERIOD_ALL = 'all'
export const STATS_PERIOD_RECENT = '12m'
export const RANKING_RECENT_MONTHS = 12

//
//  Default span (in days) the Pipeline page's "To" date defaults to, ahead of the
//  automatic "From" date — a starting point for the incremental catch-up workflow,
//  which you then advance forward each run
//
export const SCRAPE_DEFAULT_TO_DATE_WINDOW_DAYS = 7

//
//  sessionStorage key (via rs7-shared's saveBackNav/useBackNav): captures the page the user
//  navigated from, right before entering /session/[id] or /player/[id], so those pages can
//  render a real "back to where you came from" link via MyBackHomeNav
//
export const BACK_KEY = 'back_key_rs7_bridge_tracker'

//
//  Tournament group classification — derived from the last character of se_tournament: 'A' or
//  'B' if it ends in that letter, otherwise TOURNAMENT_DEFAULT_GROUP ('C', the fallback for
//  every other value). This default-to-'C' behavior is a pre-existing decision, surfaced here as
//  a named constant (rather than a literal typed inline) so it's visible during a constants
//  review, and shared from one place instead of being duplicated verbatim across files.
//  TOURNAMENT_GROUP_ALL is the a1_group / a2_group value for every group together.
//
export const TOURNAMENT_GROUPS = ['A', 'B', 'C'] as const
export const TOURNAMENT_GROUP_ALL = 'all'
export const TOURNAMENT_DEFAULT_GROUP: (typeof TOURNAMENT_GROUPS)[number] = 'C'
export const TOURNAMENT_GROUP_SQL_EXPR =
  `CASE WHEN RIGHT(se_tournament,1)='A' THEN 'A' WHEN RIGHT(se_tournament,1)='B' THEN 'B' ELSE '${TOURNAMENT_DEFAULT_GROUP}' END`

//
//  nzbridge club number (club_nzb) for AKBC (the primary club this project scrapes) — used
//  to filter nzbridge.co.nz results pages by club during the AKBC scrape step, and stored
//  as s1_club_nzb / se_club_nzb for every session the AKBC search finds
//
export const AKBC_CLUB_NZB = 106

//
//  Hard per-invocation ceiling (Vercel `export const maxDuration`, seconds) for the long-running
//  pipeline routes — stats-player, stats-partner. 300 is Vercel Pro's max
//  on the default runtime without Fluid Compute. Deploy-time only, not runtime-overrideable.
//  Canonical value / documentation: Next.js route segment config must be a literal, so each route
//  writes `export const maxDuration = 300` directly and keeps it in sync with this.
//
export const SCRAPE_MAX_DURATION_SECONDS = 300

//
//  When no session has ever been built yet, how many days back the AKBC bookmark
//  starts (getNextScrapeDay's fallback when tse_sessions is empty)
//
export const SCRAPE_FALLBACK_LOOKBACK_DAYS = 30

//
//  nzbridge.co.nz's origin — the base of every scrape URL, and the only origin allowed to call
//  the AKBC bookmarklet routes (CORS)
//
export const NZB_ORIGIN = 'https://www.nzbridge.co.nz'

//
//  nzbridge's results search returns at most this many rows (on screen and in the Excel export).
//  An imported page with this many rows may be cut off, so it is refused
//
export const NZB_SEARCH_ROW_CAP = 100

//
//  nzbridge bookmarklets (AKBC, Tracked): pause before every nzbridge fetch after
//  the first; the most AKBC days per click; the most tracked session pages per click
//
export const NZB_BOOKMARKLET_DELAY_MS = 1_000
export const AKBC_BOOKMARKLET_MAX_DAYS = 14
export const TRACKED_BOOKMARKLET_MAX_SESSIONS = 200

//
//  tcl_clubs row for "No club" — stored in pl_club_nzb / s1_club_nzb / se_club_nzb when a
//  club label on a page matches no tcl_clubs name (or a player has no club). 0 is not an
//  nzbridge club number (998 and 999 are real clubs locally), and the tcl_clubs refresh from
//  the page dropdown never overwrites it
//
export const NO_CLUB_NZB = 0

//
//  tcl_clubs row for "Archive" — players moved out of the way (listed last in the Players
//  admin). A local number, never overwritten by the tcl_clubs refresh
//
export const ARCHIVE_CLUB_NZB = 997

//
//  Former club names nzbridge still shows on some older sessions, with the club's number.
//  Its dropdown (tcl_clubs) lists only current names, so these would otherwise match nothing
//
export const FORMER_CLUB_LABELS: { label: string; club_nzb: number }[] = [
  { label: 'Remuera Bowls & Bridge Inc', club_nzb: AKBC_CLUB_NZB }
]

//
//  MP percentages a real session can have. A session with any score outside them is flagged as
//  bad data (flagBadData.ts); the scores themselves are not changed
//
export const MP_PERCENTAGE_MIN = 20
export const MP_PERCENTAGE_MAX = 90

//
//  The most VPs one match can give. A session with a VP score above this is an event total (the
//  final standings of a multi-match event), so the import marks it as a summary
//  (pipelineScrape.ts's isEventTotal)
//
export const VP_SCORE_SANITY_MAX = 20

//
//  The value the old scrape (deleted 2026-12-29) reset a VP score above VP_SCORE_SANITY_MAX to.
//  Kept for the reason shown on the sessions it changed (DATA_CODE_REASONS)
//
export const VP_SCORE_SANITY_RESET = 10

//
//  Tell an event total from a real cross-IMP score in a XIMP session with a score above
//  VP_SCORE_SANITY_MAX: every Swiss match averages SWISS_MATCH_AVERAGE_VP across the field, so the
//  field average of a total is a multiple of it (within SWISS_AVERAGE_TOLERANCE); a real
//  cross-IMP average falls anywhere
//
export const SWISS_MATCH_AVERAGE_VP = 10
export const SWISS_AVERAGE_TOLERANCE = 0.1

//
//  Limits on an imported score of any type: Build Results cuts a score outside them to the limit
//  (buildSteps.ts), and flagBadData.ts flags a session with a score at either one as bad data.
//  Neither may go past 999.99, the most tre_results.re_score_value can hold
//
export const SCORE_LIMIT_MIN = -999
export const SCORE_LIMIT_MAX = 999

//
//  The codes in tse_sessions.se_data_code: DATA_CODE_GOOD, or why the session's scores can't be
//  trusted (NULL = not checked yet). flagBadData.ts sets good and the first five bad ones;
//  scoresReset and negativesMissing are only set by hand, for damage done by the old import
//
export const DATA_CODE_GOOD = '0'
export const BAD_DATA_CODES = {
  scoreCutOff:      'A',
  unknownScoreType: 'B',
  negativeVp:       'C',
  vpLabelledXimp:   'D',
  impossibleMp:     'E',
  scoresReset:      'F',
  negativesMissing: 'H',
} as const

//
//  What each data code means: shown beside the "Bad data" badge, and written to the snapshot
//  export
//
export const DATA_CODE_REASONS: Record<string, string> = {
  [DATA_CODE_GOOD]:                  'Good',
  [BAD_DATA_CODES.scoreCutOff]:      'A score was cut off at the limit',
  [BAD_DATA_CODES.unknownScoreType]: 'Unknown score type',
  [BAD_DATA_CODES.negativeVp]:       'Negative scores: probably IMPs, not VPs',
  [BAD_DATA_CODES.vpLabelledXimp]:   `Scores are 0 to ${VP_SCORE_SANITY_MAX}: probably VPs, not XIMPs`,
  [BAD_DATA_CODES.impossibleMp]:     `A percentage is below ${MP_PERCENTAGE_MIN} or above ${MP_PERCENTAGE_MAX}`,
  [BAD_DATA_CODES.scoresReset]:      `Scores were reset to ${VP_SCORE_SANITY_RESET} at import`,
  [BAD_DATA_CODES.negativesMissing]: 'Negative scores are missing',
}

//
//  SQL condition for the sessions that count in the stats: not an event summary and not flagged
//  as bad data (NULL = not checked yet, still counted). The browser-side twin is
//  isCountedResult.ts: keep the two the same
//
export const COUNTED_SESSION_SQL = `se_is_summary IS NOT TRUE AND COALESCE(se_data_code, '${DATA_CODE_GOOD}') = '${DATA_CODE_GOOD}'`

//
//  Sentinel s1_score_type/se_score_type value for a scraped score whose suffix isn't a recognized
//  type (PCT/VP/XIMP). Used instead of silently dropping the row (pipelineScrape.ts's
//  parseScore), so a session with an unhandled scoring format still lands in
//  wk_s1_sessions/tse_sessions as visible, queryable data rather than vanishing with no trace.
//
export const UNKNOWN_SCORE_TYPE = 'UNK'

//
//  The pip_step of each pipeline step in tpip_pipelinelog. Stored in every logged row, so a number
//  can't be changed without changing the rows already there
//
export const PIPELINE_STEPS = { start: 0, akbc: 1, tracked: 2, partners: 3, playerStats: 4, partnerStats: 5 } as const

//
//  How an AKBC import's pip_step_name starts; its dates follow. The History tab finds the days
//  searched by it, so the same rule applies as for PIPELINE_STEPS
//
export const AKBC_IMPORT_STEP_NAME = 'Import AKBC'

//
//  Player search box: letters needed before it searches, and how long its list stays open after
//  leaving the box, so a click on a name still counts
//
export const PLAYER_SEARCH_MIN_LETTERS = 2
export const PLAYER_SEARCH_CLOSE_DELAY_MS = 150

//
//  Stands in for a missing NZ number when a pair is put in NZ number order, so that player comes last
//
export const NO_PLAYER_NZB_SORT_VALUE = 2147483647

//
//  Row cap for the player-search server action (players.ts)
//
export const PLAYER_SEARCH_ALL_LIMIT = 30

//
//  /owner Snapshot Export tab (exportSnapshot.ts) — the SQLite file
//  rs7-bridge-tracker-native opens as it is. The folder is inside the project and not in git.
//  SNAPSHOT_EXPORT_DB_VERSION is the file's format version.
//  The app needs every column it reads and ignores extra tables and columns, so remove or rename one
//  only together with the app.
//
export const SNAPSHOT_EXPORT_FOLDER = 'exported_data'
export const SNAPSHOT_EXPORT_DB_FILENAME = 'rs7-bridge-tracker-snapshot.db'
export const SNAPSHOT_EXPORT_DB_VERSION = 2

//
//  The exported tables. In columns, '::float8' makes the driver return a number instead of a string
//  and '::text' keeps a date from shifting with the time zone; the exported column name is the part
//  before '::'.
//  The rest only shapes the .db file: textColumns are TEXT, '::float8' columns are REAL and all others
//  INTEGER (true/false as 1/0); primaryKey is the INTEGER PRIMARY KEY; each of indexColumns gets its
//  own index.
//  Left out on purpose: pl_tracked, a1_a1id, a2_a2id
//
export type SnapshotExportTable = {
  table: string
  columns: string[]
  textColumns: string[]
  primaryKey?: string
  indexColumns?: string[]
}
export const SNAPSHOT_EXPORT_TABLES: SnapshotExportTable[] = [
  {
    table: 'tpl_players',
    columns: ['pl_plid', 'pl_name', 'pl_player_nzb', 'pl_rank', 'pl_grade', 'pl_rating::float8', 'pl_a_points::float8', 'pl_b_points::float8', 'pl_c_points::float8', 'pl_club_nzb'],
    textColumns: ['pl_name', 'pl_rank', 'pl_grade'],
    primaryKey: 'pl_plid'
  },
  {
    table: 'tse_sessions',
    columns: ['se_seid', 'se_date::text', 'se_day_of_week', 'se_score_type', 'se_run_id', 'se_event_name', 'se_tournament', 'se_event_type', 'se_is_summary', 'se_club_nzb', 'se_data_code'],
    textColumns: ['se_date', 'se_day_of_week', 'se_score_type', 'se_event_name', 'se_tournament', 'se_event_type', 'se_data_code'],
    primaryKey: 'se_seid',
    indexColumns: ['se_date']
  },
  {
    table: 'tre_results',
    columns: ['re_reid', 're_seid', 're_paid', 're_score_value::float8'],
    textColumns: [],
    primaryKey: 're_reid',
    indexColumns: ['re_seid', 're_paid']
  },
  {
    table: 'tpa_partners',
    columns: ['pa_paid', 'pa_plid1', 'pa_plid2'],
    textColumns: [],
    primaryKey: 'pa_paid',
    indexColumns: ['pa_plid1', 'pa_plid2']
  },
  {
    table: 'ta1_player_stats',
    columns: ['a1_plid', 'a1_group', 'a1_period', 'a1_score_type', 'a1_sessions', 'a1_score_avg::float8', 'a1_score_stddev::float8', 'a1_avg_rank', 'a1_group_total', 'a1_pct_rank::float8'],
    textColumns: ['a1_group', 'a1_period', 'a1_score_type'],
    indexColumns: ['a1_plid']
  },
  {
    table: 'ta2_partner_stats',
    columns: ['a2_paid', 'a2_group', 'a2_period', 'a2_score_type', 'a2_sessions', 'a2_score_avg::float8', 'a2_score_stddev::float8', 'a2_avg_rank', 'a2_group_total'],
    textColumns: ['a2_group', 'a2_period', 'a2_score_type'],
    indexColumns: ['a2_paid']
  },
  { table: 'tcl_clubs', columns: ['cl_club_nzb', 'cl_club'], textColumns: ['cl_club'], primaryKey: 'cl_club_nzb' },
  { table: 'tgr_grades', columns: ['gr_grid', 'gr_grade'], textColumns: ['gr_grade'], primaryKey: 'gr_grid' },
  { table: 'trk_ranks', columns: ['rk_rkid', 'rk_rank'], textColumns: ['rk_rank'], primaryKey: 'rk_rkid' },
  { table: 'tet_event_types', columns: ['et_etid', 'et_event_type'], textColumns: ['et_event_type'], primaryKey: 'et_etid' }
]

//
//  Earliest date the app's data begins — the min bound on every session/result date picker
//
export const EARLIEST_DATA_DATE = '2024-01-01'

//
//  Number of series pre-selected by default on the Partners/Performance charts
//
export const CHART_TOP_N_PRESELECTED = 5

//
//  Default page size for paginated tables across the app (server-side pagination)
//
export const ROWS_PER_PAGE = 10

//
//  Delay before a filter change triggers a paginated re-fetch (Home page Players/Sessions
//  tabs) — avoids firing a request on every keystroke while typing into a text filter
//
export const FILTER_DEBOUNCE_MS = 300

//
//  Recognized scoring types shown in scoring-type UI (ScoreTypeSelect/ScoreTypeToggle, and
//  BuildDataViewer's se_score_type filter) — single source of truth so adding a new type is a
//  one-line change here instead of hunting down every duplicate
//
export const SCORING_TYPES = ['MP', 'VP', 'XIMP'] as const

//
//  The scoring type Rankings starts on
//
export const RANKING_DEFAULT_SCORE_TYPE: (typeof SCORING_TYPES)[number] = 'MP'

//
//  se_day_of_week values — single source of truth so it isn't hand-typed at every filter call
//  site (Home Sessions tab, PlayerPageClient/PartnersTable's FilterDayOfWeek)
//
export const DAYS_OF_WEEK: string[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

//
//  Minimum sessions a player needs, per scoring type, to receive a real precomputed rank
//  (a1_avg_rank/a1_group_total/a1_pct_rank) in statsCompute.ts — below this they get NULL rank
//  rather than a number skewed by low-sample-size averages. XIMP sessions are far rarer than
//  MP/VP, so it needs its own much lower floor.
//
export const MIN_RANKING_SESSIONS_MP = 30
export const MIN_RANKING_SESSIONS_VP = 30
export const MIN_RANKING_SESSIONS_XIMP = 1

//
//  Same idea, but for partnerships (a2_avg_rank/a2_group_total) — a partnership only accumulates
//  a session when the exact same two people play together, so partnerships reach far fewer
//  sessions than an individual player does (confirmed against local data: ~4.5 avg MP sessions
//  per partnership vs. an individual player's much higher volume). Using the player thresholds
//  for partnerships left almost none of them ever ranked, hence separate, much lower constants.
//
export const MIN_RANKING_SESSIONS_PARTNER_MP = 10
export const MIN_RANKING_SESSIONS_PARTNER_VP = 10
export const MIN_RANKING_SESSIONS_PARTNER_XIMP = 1

//
//  Rankings' minimum-sessions choices, per scoring type — MP and VP share the same floor today so
//  one list serves both. The lowest choice is the floor statsCompute.ts ranks from, so every
//  visible row has a real rank
//
export const RANKING_SESSIONS_MIN_OPTIONS = [MIN_RANKING_SESSIONS_MP, 50, 100, 200]
export const RANKING_SESSIONS_MIN_OPTIONS_XIMP = [MIN_RANKING_SESSIONS_XIMP, 3, 5]
export const RANKING_SESSIONS_MIN_OPTIONS_PARTNER = [MIN_RANKING_SESSIONS_PARTNER_MP, 20, 50]
export const RANKING_SESSIONS_MIN_OPTIONS_PARTNER_XIMP = [MIN_RANKING_SESSIONS_PARTNER_XIMP, 3, 5]

//
//  Recognized session-summary types (Home Sessions tab's Summary filter — se_is_summary is a
//  boolean column; both selected = no filter, matching the standard MySelectMulti convention)
//
export const SUMMARY_TYPES = ['Summary', 'Session'] as const

//
//  Value strings longer than this (or any object/array) render behind the Constants page's
//  Show popover button instead of inline
//
export const VALUE_DISPLAY_MAX_LENGTH = 40

//
//  Consistency label bands for the player stats table (PlayerPageClient.tsx) — pct_rank is a
//  player's percentile position by stddev among others in the same group/scoring (0 = most
//  consistent). Ordered ascending by `max`; the first band whose max the value falls under wins,
//  with the last entry (Infinity) as the catch-all.
//
export const CONSISTENCY_LEVELS = [
  { max: 0.25,      text: 'Consistent', cls: 'text-green-600'  },
  { max: 0.50,      text: 'Wobbly',     cls: 'text-yellow-600' },
  { max: 0.75,      text: 'Volatile',   cls: 'text-orange-500' },
  { max: Infinity,  text: 'Wild',       cls: 'text-red-600'    },
] as const

//
//  Minimum height for a table's overflow-x-auto scroll wrapper, so a filter that narrows the
//  table down to few/no rows never leaves too little room below the header for an open
//  MySelectMulti dropdown panel to render into (the wrapper's horizontal scrolling also clips
//  vertically, per the CSS rule that promotes a `visible` overflow axis to `auto` when the other
//  axis isn't `visible`). TABLE_MIN_VISIBLE_ROWS (8) was sized to fully contain rs7-shared's
//  MySelectMulti panel at its capped max-h-60 (~240px); TABLE_ROW_HEIGHT_PX matches these tables'
//  text-sm + row-cell (globals.css) + border row styling; TABLE_HEADER_HEIGHT_PX covers the
//  tallest 2-row filter header among the affected tables (Home Players' stacked
//  NZ#-input-plus-checkbox cell)
//
export const TABLE_MIN_VISIBLE_ROWS = 8
export const TABLE_ROW_HEIGHT_PX = 29
export const TABLE_HEADER_HEIGHT_PX = 90
export const TABLE_MIN_HEIGHT_PX = TABLE_HEADER_HEIGHT_PX + TABLE_MIN_VISIBLE_ROWS * TABLE_ROW_HEIGHT_PX

//
//  Per-dropdown trigger widths for Home page filter-row MySelectMulti/MySelect controls — each
//  named after the dropdown it applies to. Passed as `overrideClass`/merged against the shared
//  per-column default so only the width piece changes. WIDTH_CLUB is shared by both the Players
//  and Sessions tabs' Club dropdown (same value, same DD item, not two independent decisions).
//
export const WIDTH_RANK = 'w-40'
export const WIDTH_GRADE = 'w-40'
export const WIDTH_CLUB = 'w-96'
export const WIDTH_DAY_OF_WEEK = 'w-40'
export const WIDTH_TOURNAMENT_TYPE = 'w-24'
export const WIDTH_SCORING = 'w-24'
export const WIDTH_SESSIONS_MIN = 'w-32'
export const WIDTH_TOURNAMENT_NAME = 'w-96'
export const WIDTH_NZB = 'w-32'
export const WIDTH_PAID = 'w-32'
export const WIDTH_NAME = 'w-40'
export const WIDTH_MY_PLAYER = 'w-16'
export const WIDTH_RATING_MIN = 'w-24'
export const WIDTH_A_POINTS_MIN = 'w-24'
export const WIDTH_DATE = 'w-32'
export const WIDTH_IS_SUMMARY = 'w-40'
export const WIDTH_PLID = 'w-40'
export const WIDTH_RUN_ID = 'w-20'
export const WIDTH_EVENT_TYPE = 'w-24'
