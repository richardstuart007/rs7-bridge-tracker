//==============================================================================================
//  1) DESCRIPTION
//    ConstantsPage — the /owner Constants tab. Assembles hardwired display data for every
//    constants.ts export (CONSTANTS_SECTIONS), the relevant .env vars (envSections), and a
//    per-consumer function-description map (FUNCTION_DESCRIPTIONS), then hands them to
//    ConstantsViewer for a read-only tabbed display.
//
//  2) NOTES
//    CONSTANTS_SECTIONS / FUNCTION_DESCRIPTIONS are hand-maintained — add an entry here
//    whenever a constant or a `consumers` reference is added.
//
//  3) CHANGE HISTORY
//    2026-12-14 — new constants (APP_TITLE, RECENT_FORM_SESSIONS, CHART_SMOOTHING_OPTIONS,
//                 CONSISTENCY_MIN_SESSIONS, STATS_PERIOD_ALL / _RECENT, RANKING_RECENT_MONTHS)
//                 and the functions that use them; CRON_SECRET row removed (crons are off)
//    2026-12-15 — PLAYER_SUMMARY_OPEN_STORAGE_KEY added
//    2026-12-25 — SNAPSHOT_EXPORT_* added (Snapshot Export tab)
//    2026-12-30 — SNAPSHOT_EXPORT_DB_* added (its SQLite file)
//    2027-01-02 — SNAPSHOT_EXPORT_FILENAME and _VERSION removed (no JSON file)
//==============================================================================================

import ConstantsViewer, { ConstantSection } from '@/src/ui/owner/ConstantsViewer'
import {
  SCRAPE_DEFAULT_TO_DATE_WINDOW_DAYS,
  BACK_KEY,
  MY_PLAYERS_STORAGE_KEY,
  PLAYER_SUMMARY_OPEN_STORAGE_KEY,
  HOME_LATEST_SESSIONS_LIMIT,
  TOURNAMENT_GROUPS,
  TOURNAMENT_DEFAULT_GROUP,
  TOURNAMENT_GROUP_SQL_EXPR,
  AKBC_CLUB_NZB,
  SCRAPE_MAX_DURATION_SECONDS,
  SCRAPE_FALLBACK_LOOKBACK_DAYS,
  NZB_ORIGIN,
  NZB_SEARCH_ROW_CAP,
  NZB_BOOKMARKLET_DELAY_MS,
  AKBC_BOOKMARKLET_MAX_DAYS,
  TRACKED_BOOKMARKLET_MAX_SESSIONS,
  NO_CLUB_NZB,
  ARCHIVE_CLUB_NZB,
  FORMER_CLUB_LABELS,
  MP_PERCENTAGE_MIN,
  MP_PERCENTAGE_MAX,
  VP_SCORE_SANITY_MAX,
  VP_SCORE_SANITY_RESET,
  SWISS_MATCH_AVERAGE_VP,
  SWISS_AVERAGE_TOLERANCE,
  SCORE_LIMIT_MIN,
  SCORE_LIMIT_MAX,
  DATA_CODE_GOOD,
  BAD_DATA_CODES,
  DATA_CODE_REASONS,
  COUNTED_SESSION_SQL,
  PLAYER_SEARCH_ALL_LIMIT,
  SNAPSHOT_EXPORT_FOLDER,
  SNAPSHOT_EXPORT_DB_FILENAME,
  SNAPSHOT_EXPORT_DB_VERSION,
  SNAPSHOT_EXPORT_TABLES,
  EARLIEST_DATA_DATE,
  CHART_TOP_N_PRESELECTED,
  ROWS_PER_PAGE,
  VALUE_DISPLAY_MAX_LENGTH,
  MIN_RANKING_SESSIONS_MP,
  MIN_RANKING_SESSIONS_VP,
  MIN_RANKING_SESSIONS_XIMP,
  MIN_RANKING_SESSIONS_PARTNER_MP,
  MIN_RANKING_SESSIONS_PARTNER_VP,
  MIN_RANKING_SESSIONS_PARTNER_XIMP,
  WIDTH_RANK,
  WIDTH_GRADE,
  WIDTH_CLUB,
  WIDTH_DAY_OF_WEEK,
  WIDTH_TOURNAMENT_TYPE,
  WIDTH_SCORING,
  WIDTH_SESSIONS_MIN,
  WIDTH_TOURNAMENT_NAME,
  WIDTH_NZB,
  WIDTH_PAID,
  WIDTH_NAME,
  WIDTH_MY_PLAYER,
  WIDTH_RATING_MIN,
  WIDTH_A_POINTS_MIN,
  WIDTH_DATE,
  WIDTH_IS_SUMMARY,
  WIDTH_PLID,
  WIDTH_RUN_ID,
  WIDTH_EVENT_TYPE,
  APP_TITLE,
  RECENT_FORM_SESSIONS,
  CHART_SMOOTHING_OPTIONS,
  CONSISTENCY_MIN_SESSIONS,
  STATS_PERIOD_ALL,
  STATS_PERIOD_RECENT,
  RANKING_RECENT_MONTHS,
  IS_DEV,
  LOCAL_ONLY_MESSAGE,
  CHART_MAX_DATE_LABELS,
  TOURNAMENT_GROUP_ALL,
  PIPELINE_STEPS,
  AKBC_IMPORT_STEP_NAME,
  PLAYER_SEARCH_MIN_LETTERS,
  PLAYER_SEARCH_CLOSE_DELAY_MS,
  NO_PLAYER_NZB_SORT_VALUE,
  RANKING_SESSIONS_MIN_OPTIONS,
  RANKING_SESSIONS_MIN_OPTIONS_XIMP,
  RANKING_SESSIONS_MIN_OPTIONS_PARTNER,
  RANKING_SESSIONS_MIN_OPTIONS_PARTNER_XIMP,
  RANKING_DEFAULT_SCORE_TYPE
} from '@/src/lib/constants'

//----------------------------------------------------------------------------------
//  CONSTANTS_SECTIONS — hardwired display data for every constants.ts export;
//  add an entry here whenever a new constant is added to constants.ts.
//----------------------------------------------------------------------------------
const CONSTANTS_SECTIONS: ConstantSection[] = [
  {
    heading: 'Scrape / Club',
    entries: [
      { name: 'AKBC_CLUB_NZB', value: AKBC_CLUB_NZB, description: 'nzbridge club number (club_nzb) for AKBC — stored as s1_club_nzb / se_club_nzb for AKBC search sessions, and is the club the AKBC bookmark searches.', consumers: ['pipelineScrape.ts: importAkbcPage'] },
      { name: 'SCRAPE_MAX_DURATION_SECONDS', value: SCRAPE_MAX_DURATION_SECONDS, description: 'Canonical value for the hard Vercel `export const maxDuration` on the long-running pipeline routes (stats-player, stats-partner). Next.js route config must be a literal, so each route writes `= 300` directly and keeps it in sync with this — no code imports it.', consumers: [] },
      { name: 'SCRAPE_FALLBACK_LOOKBACK_DAYS', value: SCRAPE_FALLBACK_LOOKBACK_DAYS, description: "Days back the AKBC bookmark starts when no session has ever been built yet.", consumers: ['pipelineScrape.ts: getNextScrapeDay'] },
      { name: 'NZB_ORIGIN', value: NZB_ORIGIN, description: 'nzbridge.co.nz origin — base of every scrape URL, and the only origin allowed (CORS) to call the AKBC bookmarklet routes.', consumers: ['nzbCors.ts: nzbCorsHeaders', 'akbcBookmarklet.ts: buildAkbcBookmarklet'] },
      { name: 'NZB_SEARCH_ROW_CAP', value: NZB_SEARCH_ROW_CAP, description: "nzbridge's results search returns at most this many rows; an imported page with this many is refused as possibly cut off.", consumers: ['pipelineScrape.ts: importAkbcPage'] },
      { name: 'NZB_BOOKMARKLET_DELAY_MS', value: NZB_BOOKMARKLET_DELAY_MS, description: 'nzbridge bookmarklets: pause before every nzbridge fetch after the first.', consumers: ['api/build/bookmark-script/route.ts: GET'] },
      { name: 'AKBC_BOOKMARKLET_MAX_DAYS', value: AKBC_BOOKMARKLET_MAX_DAYS, description: 'AKBC bookmarklet: most days imported per click.', consumers: ['akbcBookmarklet.ts: buildAkbcScript'] },
      { name: 'TRACKED_BOOKMARKLET_MAX_SESSIONS', value: TRACKED_BOOKMARKLET_MAX_SESSIONS, description: 'Tracked bookmarklet: most session pages fetched per click; the next click carries on.', consumers: ['akbcBookmarklet.ts: buildTrackedScript'] },
      { name: 'NO_CLUB_NZB', value: NO_CLUB_NZB, description: 'tcl_clubs number for "No club" — stored in pl_club_nzb / s1_club_nzb / se_club_nzb when a club label matches no tcl_clubs name. Not an nzbridge number; never overwritten by the tcl_clubs refresh.', consumers: ['clubs.ts: matchClubNzb', 'clubs.ts: refreshClubsFromPage', 'buildSteps.ts: buildSessionsFromStaging'] },
      { name: 'ARCHIVE_CLUB_NZB', value: ARCHIVE_CLUB_NZB, description: 'tcl_clubs number for "Archive" — archived players, listed last in the Players admin. A local number, never overwritten by the tcl_clubs refresh.', consumers: ['clubs.ts: refreshClubsFromPage'] },
      { name: 'FORMER_CLUB_LABELS', value: FORMER_CLUB_LABELS.map(f => `${f.label} = ${f.club_nzb}`).join(', '), description: 'Former club names nzbridge still shows on some older sessions, matched to the club number; its dropdown lists only current names.', consumers: ['clubs.ts: getClubNzbByLabel'] },
      { name: 'SCRAPE_DEFAULT_TO_DATE_WINDOW_DAYS', value: SCRAPE_DEFAULT_TO_DATE_WINDOW_DAYS, description: '(Currently unused — the Pipeline page has no "To date" any more. Retained for possible reuse.)', consumers: [] }
    ]
  },
  {
    heading: 'Score Normalization',
    entries: [
      { name: 'MP_PERCENTAGE_MIN', value: MP_PERCENTAGE_MIN, description: 'The lowest MP percentage a real session can have. A session with a lower score is flagged as bad data; the score is stored as shown.', consumers: ['flagBadData.ts: flagBadData'] },
      { name: 'MP_PERCENTAGE_MAX', value: MP_PERCENTAGE_MAX, description: 'The highest MP percentage a real session can have — same treatment as MP_PERCENTAGE_MIN.', consumers: ['flagBadData.ts: flagBadData'] },
      { name: 'VP_SCORE_SANITY_MAX', value: VP_SCORE_SANITY_MAX, description: 'The most VPs one match can give. The import marks a session with a higher VP score as a summary (an event total).', consumers: ['pipelineScrape.ts: isEventTotal', 'flagBadData.ts: flagBadData'] },
      { name: 'VP_SCORE_SANITY_RESET', value: VP_SCORE_SANITY_RESET, description: 'The value the old, deleted scrape reset a VP score above VP_SCORE_SANITY_MAX to. Kept for the reason shown on the sessions it changed.', consumers: ['src/lib/constants.ts (module scope)'] },
      { name: 'SWISS_MATCH_AVERAGE_VP', value: SWISS_MATCH_AVERAGE_VP, description: 'Average VPs per match across the field. A XIMP session with a score above VP_SCORE_SANITY_MAX is an event total only when its field average is a multiple of this.', consumers: ['pipelineScrape.ts: isEventTotal'] },
      { name: 'SWISS_AVERAGE_TOLERANCE', value: SWISS_AVERAGE_TOLERANCE, description: 'How far a XIMP field average may be from a multiple of SWISS_MATCH_AVERAGE_VP and still count as an event total.', consumers: ['pipelineScrape.ts: isEventTotal'] },
      { name: 'SCORE_LIMIT_MIN', value: SCORE_LIMIT_MIN, description: 'The lowest score of any type that Build Results stores; a lower one is cut off here and its session flagged as bad data. Not below -999.99, the most the column can hold.', consumers: ['buildSteps.ts: buildResultsFromStaging', 'flagBadData.ts: flagBadData'] },
      { name: 'SCORE_LIMIT_MAX', value: SCORE_LIMIT_MAX, description: 'The highest score of any type that Build Results stores — same treatment as SCORE_LIMIT_MIN. Not above 999.99.', consumers: ['buildSteps.ts: buildResultsFromStaging', 'flagBadData.ts: flagBadData'] },
      { name: 'DATA_CODE_GOOD', value: DATA_CODE_GOOD, description: 'The se_data_code of a session whose scores are good.', consumers: ['flagBadData.ts: flagBadData'] },
      { name: 'BAD_DATA_CODES', value: Object.values(BAD_DATA_CODES).join(' | '), description: 'The se_data_code values of a session flagged as bad data. F and H are only set by hand.', consumers: ['flagBadData.ts: flagBadData'] },
      { name: 'DATA_CODE_REASONS', value: Object.entries(DATA_CODE_REASONS).map(([code, reason]) => `${code}: ${reason}`).join(' | '), description: 'What each data code means — shown beside the "Bad data" badge and written to the snapshot export.', consumers: ['isCountedResult.ts: badDataReason', 'writeSnapshotDb.ts: writeSnapshotDb'] },
      { name: 'COUNTED_SESSION_SQL', value: COUNTED_SESSION_SQL, description: 'SQL condition for the sessions that count in the stats: not a summary and not flagged as bad data.', consumers: ['statsCompute.ts: computePlayerGroupStats', 'statsCompute.ts: computePartnerGroupStats', 'players.ts: getRecentForm'] }
    ]
  },
  {
    heading: 'Tournament Groups',
    entries: [
      { name: 'TOURNAMENT_GROUPS', value: TOURNAMENT_GROUPS, description: "Tournament group codes — derived from the last character of se_tournament.", consumers: ['BuildDataViewer.tsx: SessionsTab', 'stats.ts: rebuildPlayerStats', 'stats.ts: rebuildPartnerStats'] },
      { name: 'TOURNAMENT_GROUP_ALL', value: TOURNAMENT_GROUP_ALL, description: "The a1_group / a2_group value for every tournament group together.", consumers: ['stats.ts: rebuildPlayerStats', 'stats.ts: rebuildPartnerStats', 'api/admin/players/route.ts: GET', 'api/rankings/route.ts: GET', 'players.ts: getPartnerStats', 'PlayerPageClient.tsx: PlayerPageClient', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'TOURNAMENT_DEFAULT_GROUP', value: TOURNAMENT_DEFAULT_GROUP, description: "Fallback tournament group for every se_tournament value not ending in 'A' or 'B'.", consumers: ['src/lib/constants.ts (module scope)'] },
      { name: 'TOURNAMENT_GROUP_SQL_EXPR', value: TOURNAMENT_GROUP_SQL_EXPR, description: "Shared SQL CASE expression deriving a session's tournament group, kept in one place instead of duplicated per file.", consumers: ['statsCompute.ts: computePlayerGroupStats, computePartnerGroupStats'] }
    ]
  },
  {
    heading: 'Player Search & Identity',
    entries: [
      { name: 'PLAYER_SEARCH_MIN_LETTERS', value: PLAYER_SEARCH_MIN_LETTERS, description: "Letters needed before the player search box searches.", consumers: ['HomeStart.tsx: HomeStart', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'PLAYER_SEARCH_CLOSE_DELAY_MS', value: PLAYER_SEARCH_CLOSE_DELAY_MS, description: "How long the search list stays open after leaving the box, in milliseconds, so a click on a name still counts.", consumers: ['HomeStart.tsx: HomeStart', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'NO_PLAYER_NZB_SORT_VALUE', value: NO_PLAYER_NZB_SORT_VALUE, description: "Stands in for a missing NZ number when a pair is put in NZ number order, so that player comes last.", consumers: ['SessionPageClient.tsx: SessionPageClient'] },
      { name: 'PLAYER_SEARCH_ALL_LIMIT', value: PLAYER_SEARCH_ALL_LIMIT, description: 'Row cap for the all-players (including untracked) search.', consumers: ['players.ts: searchAllPlayers'] },
    ]
  },
  {
    heading: 'Pipeline',
    entries: [
      { name: 'PIPELINE_STEPS', value: Object.entries(PIPELINE_STEPS).map(([name, step]) => `${step}: ${name}`).join(' | '), description: 'The number of each pipeline step in the pipeline log. Stored in every logged row, so not to be changed on its own.', consumers: ['PipelineTable.tsx: PipelineTable', 'PipelineRunsPanel.tsx: PipelineRunsPanel', 'stats.ts: rebuildPlayerStats', 'stats.ts: rebuildPartnerStats', 'buildSteps.ts: buildResultsFromStaging'] },
      { name: 'AKBC_IMPORT_STEP_NAME', value: AKBC_IMPORT_STEP_NAME, description: "How an AKBC import's name in the pipeline log starts. The History tab finds the days searched by it.", consumers: ['AkbcDaysPanel.tsx: AkbcDaysPanel'] },
    ]
  },
  {
    heading: 'Snapshot Export',
    entries: [
      { name: 'SNAPSHOT_EXPORT_FOLDER', value: SNAPSHOT_EXPORT_FOLDER, description: 'Snapshot Export tab: the folder in this project the file is written to. Not in git.', consumers: ['exportSnapshot.ts: exportSnapshot', 'SnapshotExport.tsx: SnapshotExport'] },
      { name: 'SNAPSHOT_EXPORT_DB_FILENAME', value: SNAPSHOT_EXPORT_DB_FILENAME, description: 'Snapshot Export tab: the name of the SQLite file the mobile app opens as it is.', consumers: ['exportSnapshot.ts: exportSnapshot', 'SnapshotExport.tsx: SnapshotExport'] },
      { name: 'SNAPSHOT_EXPORT_DB_VERSION', value: SNAPSHOT_EXPORT_DB_VERSION, description: 'Snapshot Export tab: the format version written as exp_version in the SQLite file. Change it only together with the mobile app.', consumers: ['writeSnapshotDb.ts: writeSnapshotDb'] },
      { name: 'SNAPSHOT_EXPORT_TABLES', value: SNAPSHOT_EXPORT_TABLES, description: 'Snapshot Export tab: the tables and columns in the SQLite file, and its column types, primary keys and indexes. Change them only together with the mobile app.', consumers: ['exportSnapshot.ts: exportSnapshot', 'writeSnapshotDb.ts: writeSnapshotDb'] }
    ]
  },
  {
    heading: 'Rankings',
    entries: [
      { name: 'RANKING_DEFAULT_SCORE_TYPE', value: RANKING_DEFAULT_SCORE_TYPE, description: "The scoring type Rankings starts on.", consumers: ['api/rankings/route.ts: GET', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'RANKING_SESSIONS_MIN_OPTIONS', value: RANKING_SESSIONS_MIN_OPTIONS, description: "Players tab: minimum-sessions choices for MP and VP.", consumers: ['RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'RANKING_SESSIONS_MIN_OPTIONS_XIMP', value: RANKING_SESSIONS_MIN_OPTIONS_XIMP, description: "Players tab: minimum-sessions choices for XIMP.", consumers: ['RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'RANKING_SESSIONS_MIN_OPTIONS_PARTNER', value: RANKING_SESSIONS_MIN_OPTIONS_PARTNER, description: "Partnerships tab: minimum-sessions choices for MP and VP.", consumers: ['RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'RANKING_SESSIONS_MIN_OPTIONS_PARTNER_XIMP', value: RANKING_SESSIONS_MIN_OPTIONS_PARTNER_XIMP, description: "Partnerships tab: minimum-sessions choices for XIMP.", consumers: ['RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'MIN_RANKING_SESSIONS_MP', value: MIN_RANKING_SESSIONS_MP, description: 'Minimum MP sessions a player needs for a real precomputed rank (a1_avg_rank/a1_group_total/a1_pct_rank) — below this the rank is NULL rather than a number skewed by a small sample.', consumers: ['statsCompute.ts: computePlayerGroupStats', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'MIN_RANKING_SESSIONS_VP', value: MIN_RANKING_SESSIONS_VP, description: 'Same as MIN_RANKING_SESSIONS_MP, for VP scoring.', consumers: ['statsCompute.ts: computePlayerGroupStats', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'MIN_RANKING_SESSIONS_XIMP', value: MIN_RANKING_SESSIONS_XIMP, description: 'Same as MIN_RANKING_SESSIONS_MP, for XIMP scoring — much lower since XIMP sessions are far rarer than MP/VP.', consumers: ['statsCompute.ts: computePlayerGroupStats', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'MIN_RANKING_SESSIONS_PARTNER_MP', value: MIN_RANKING_SESSIONS_PARTNER_MP, description: 'Minimum MP sessions a partnership needs for a real precomputed rank (a2_avg_rank/a2_group_total) — separate, much lower floor than the player version, since a partnership only gains a session when the same two people play together.', consumers: ['statsCompute.ts: computePartnerGroupStats', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'MIN_RANKING_SESSIONS_PARTNER_VP', value: MIN_RANKING_SESSIONS_PARTNER_VP, description: 'Same as MIN_RANKING_SESSIONS_PARTNER_MP, for VP scoring.', consumers: ['statsCompute.ts: computePartnerGroupStats', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'MIN_RANKING_SESSIONS_PARTNER_XIMP', value: MIN_RANKING_SESSIONS_PARTNER_XIMP, description: 'Same as MIN_RANKING_SESSIONS_PARTNER_MP, for XIMP scoring.', consumers: ['statsCompute.ts: computePartnerGroupStats', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'STATS_PERIOD_ALL', value: STATS_PERIOD_ALL, description: "a1_period / a2_period value for stats over every session. Every ta1 / ta2 read outside Rankings asks for this period.", consumers: ['statsCompute.ts: computePlayerGroupStats', 'statsCompute.ts: computePartnerGroupStats', 'api/rankings/route.ts: GET', 'api/admin/players/route.ts: GET', 'players.ts: getPlayerAllGroupStats', 'players.ts: getPartnerStats', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'STATS_PERIOD_RECENT', value: STATS_PERIOD_RECENT, description: 'a1_period / a2_period value for stats over the last RANKING_RECENT_MONTHS months (counted back from the newest session date). Rankings\' "Last 12 months" period.', consumers: ['statsCompute.ts: computePlayerGroupStats', 'statsCompute.ts: computePartnerGroupStats', 'api/rankings/route.ts: GET', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'RANKING_RECENT_MONTHS', value: RANKING_RECENT_MONTHS, description: 'Length of the recent stats period, in months, counted back from MAX(se_date) (not from the run date).', consumers: ['statsCompute.ts: computePlayerGroupStats', 'statsCompute.ts: computePartnerGroupStats', 'RankingsPageClient.tsx: RankingsPageClient'] }
    ]
  },
  {
    heading: 'Widths',
    entries: [
      { name: 'WIDTH_RANK', value: WIDTH_RANK, description: 'Shared trigger width for the rk_rank filter dropdown (RankSelect) — one DD item, one width, wherever a rank filter appears.', consumers: ['PlayersAdmin.tsx: PlayersAdmin', 'HomePageClient.tsx: HomePageClient', 'LookupSelects.tsx: RankSelect'] },
      { name: 'WIDTH_GRADE', value: WIDTH_GRADE, description: 'Shared trigger width for the gr_grade filter dropdown (GradeSelect).', consumers: ['HomePageClient.tsx: HomePageClient', 'LookupSelects.tsx: GradeSelect'] },
      { name: 'WIDTH_CLUB', value: WIDTH_CLUB, description: 'Shared trigger width for the club filter dropdown (ClubSelect: value cl_club_nzb, label cl_club) — filters pl_club_nzb / se_club_nzb, the same DD item on every table.', consumers: ['PlayersAdmin.tsx: PlayersAdmin', 'HomePageClient.tsx: HomePageClient', 'PlayerPageClient.tsx: PlayerPageClient', 'LookupSelects.tsx: ClubSelect'] },
      { name: 'WIDTH_DAY_OF_WEEK', value: WIDTH_DAY_OF_WEEK, description: 'Shared width for the se_day_of_week filter (multi-select on Home, single-select FilterDayOfWeek elsewhere).', consumers: ['HomePageClient.tsx: HomePageClient', 'PlayerPageClient.tsx: PlayerPageClient', 'FilterDayOfWeek.tsx: FilterDayOfWeek'] },
      { name: 'WIDTH_TOURNAMENT_TYPE', value: WIDTH_TOURNAMENT_TYPE, description: 'Shared width for the tournament-group (A/B/C) filter/toggle — one value applied everywhere it appears, per explicit confirmation that a shared width change may affect multiple pages at once.', consumers: ['HomePageClient.tsx: HomePageClient', 'PlayerPageClient.tsx: PlayerPageClient', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'WIDTH_SCORING', value: WIDTH_SCORING, description: 'Shared width for the se_score_type filter/toggle (ScoreTypeSelect/ScoreTypeToggle).', consumers: ['HomePageClient.tsx: HomePageClient', 'PlayerPageClient.tsx: PlayerPageClient', 'RankingsPageClient.tsx: RankingsPageClient', 'ScoreTypeSelects.tsx: ScoreTypeSelect'] },
      { name: 'WIDTH_SESSIONS_MIN', value: WIDTH_SESSIONS_MIN, description: "Shared width for a minimum-sessions filter/dropdown (Home's sessions-min filter, Rankings' min-sessions select).", consumers: ['HomePageClient.tsx: HomePageClient', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'WIDTH_TOURNAMENT_NAME', value: WIDTH_TOURNAMENT_NAME, description: 'Width for the se_tournament free-text name filter on Home.', consumers: ['HomePageClient.tsx: HomePageClient'] },
      { name: 'WIDTH_NZB', value: WIDTH_NZB, description: 'Shared width for the pl_player_nzb filter input, wherever an NZ Bridge number filter appears.', consumers: ['PlayersAdmin.tsx: PlayersAdmin', 'HomePageClient.tsx: HomePageClient', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'WIDTH_PAID', value: WIDTH_PAID, description: 'Shared width for the pa_paid filter input on Rankings.', consumers: ['RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'WIDTH_NAME', value: WIDTH_NAME, description: 'Shared width for any *_name text filter (pl_name, se_event_name) via FilterName.', consumers: ['PlayersAdmin.tsx: PlayersAdmin', 'HomePageClient.tsx: HomePageClient', 'PlayerPageClient.tsx: PlayerPageClient', 'FilterName.tsx: FilterName'] },
      { name: 'WIDTH_MY_PLAYER', value: WIDTH_MY_PLAYER, description: 'Width of the My players star column on the Home page Players tab.', consumers: ['HomePageClient.tsx: HomePageClient'] },
      { name: 'WIDTH_RATING_MIN', value: WIDTH_RATING_MIN, description: "Width for Home's minimum-rating filter input.", consumers: ['HomePageClient.tsx: HomePageClient'] },
      { name: 'WIDTH_A_POINTS_MIN', value: WIDTH_A_POINTS_MIN, description: "Width for Home's minimum-A-points filter input.", consumers: ['HomePageClient.tsx: HomePageClient'] },
      { name: 'WIDTH_DATE', value: WIDTH_DATE, description: 'Shared width for a single bounded date input (FilterDate), used twice per date-range filter.', consumers: ['HomePageClient.tsx: HomePageClient', 'PlayerPageClient.tsx: PlayerPageClient', 'FilterDate.tsx: FilterDate'] },
      { name: 'WIDTH_IS_SUMMARY', value: WIDTH_IS_SUMMARY, description: 'Shared width for the se_is_summary filter (multi-select on Home, single-select FilterIsSummary elsewhere).', consumers: ['HomePageClient.tsx: HomePageClient', 'PlayerPageClient.tsx: PlayerPageClient', 'FilterIsSummary.tsx: FilterIsSummary', 'SummaryTypeSelects.tsx: SummaryTypeMultiSelect'] },
      { name: 'WIDTH_PLID', value: WIDTH_PLID, description: 'Shared width for the pl_plid player-picker multi-select (FilterPlid).', consumers: ['PlayerPageClient.tsx: PlayerPageClient', 'FilterPlid.tsx: FilterPlid'] },
      { name: 'WIDTH_RUN_ID', value: WIDTH_RUN_ID, description: 'Shared width for the se_run_id/s1_run_id business-key filter (FilterRunId).', consumers: ['HomePageClient.tsx: HomePageClient', 'PlayerPageClient.tsx: PlayerPageClient', 'FilterRunId.tsx: FilterRunId'] },
      { name: 'WIDTH_EVENT_TYPE', value: WIDTH_EVENT_TYPE, description: 'Shared width for the et_event_type filter dropdown (EventTypeSelect).', consumers: ['PlayerPageClient.tsx: PlayerPageClient', 'LookupSelects.tsx: EventTypeSelect'] }
    ]
  },
  {
    heading: 'UI Display & Navigation',
    entries: [
      { name: 'BACK_KEY', value: BACK_KEY, description: "sessionStorage key (via rs7-shared's saveBackNav/useBackNav) capturing the page the user navigated from, right before entering /session/[id] or /player/[id], so those pages can render a 'back to where you came from' link via MyBackHomeNav.", consumers: ['HomePageClient.tsx: HomePageClient', 'PlayerPageClient.tsx: PlayerPageClient', 'RankingsPageClient.tsx: RankingsPageClient', 'PerformanceChart.tsx: PerformanceChart', 'SessionPageClient.tsx: SessionPageClient', 'PartnersTable.tsx: PartnersTable', 'PlayersAdmin.tsx: PlayersAdmin'] },
      { name: 'PLAYER_SUMMARY_OPEN_STORAGE_KEY', value: PLAYER_SUMMARY_OPEN_STORAGE_KEY, description: 'localStorage key remembering whether the player page\'s "Player summary" box was left open or closed (one setting for every player on this device).', consumers: ['PlayerPageClient.tsx: PlayerPageClient'] },
      { name: 'MY_PLAYERS_STORAGE_KEY', value: MY_PLAYERS_STORAGE_KEY, description: 'localStorage key holding the pl_plids a person has starred (My players) in this browser.', consumers: ['useMyPlayers.ts: useMyPlayers'] },
      { name: 'APP_TITLE', value: APP_TITLE, description: 'The app name: the start of every browser tab title, the Home heading and the player / session page header.', consumers: ['layout.tsx: RootLayout', 'HomePageClient.tsx: HomePageClient', 'AppHeader.tsx: AppHeader', 'player/[id]/page.tsx: generateMetadata', 'session/[id]/page.tsx: generateMetadata'] },
      { name: 'IS_DEV', value: IS_DEV, description: "Running on the user's own PC rather than the live site: shows the Run ID and partnership ID columns, and allows the snapshot export, the page import and the tracked tick.", consumers: ['layout.tsx: RootLayout', 'exportSnapshot.ts: exportSnapshot', 'build/import-akbc-page/route.ts: POST', 'admin/players/[id]/tracked/route.ts: PATCH', 'HomePageClient.tsx: HomePageClient', 'ResultsHistory.tsx: ResultsHistoryTable', 'RankingsPageClient.tsx: RankingsPageClient'] },
      { name: 'LOCAL_ONLY_MESSAGE', value: LOCAL_ONLY_MESSAGE, description: 'The answer from an address that only works when IS_DEV.', consumers: ['build/import-akbc-page/route.ts: POST', 'admin/players/[id]/tracked/route.ts: PATCH'] },
      { name: 'HOME_LATEST_SESSIONS_LIMIT', value: HOME_LATEST_SESSIONS_LIMIT, description: "Number of events in the home page's Latest sessions list (the rounds of one event are one row).", consumers: ['HomeStart.tsx: HomeStart'] },
      { name: 'RECENT_FORM_SESSIONS', value: RECENT_FORM_SESSIONS, description: 'Recent form: how many of the latest sessions (summaries left out) are averaged and shown next to the all-time average. Also the graph\'s starting Smooth setting, so the two match.', consumers: ['players.ts: getRecentForm', 'PlayerPageClient.tsx: recentFormLines', 'formatRecentForm.ts: formatRecentForm', 'PerformanceChart.tsx: PerformanceChart'] },
      { name: 'CHART_SMOOTHING_OPTIONS', value: CHART_SMOOTHING_OPTIONS, description: "The graph's Smooth choices, in sessions (0 = Off).", consumers: ['PerformanceChart.tsx: PerformanceChart'] },
      { name: 'CHART_MAX_DATE_LABELS', value: CHART_MAX_DATE_LABELS, description: "Most date labels along the bottom of the performance graph.", consumers: ['PerformanceChart.tsx: PerformanceChart'] },
      { name: 'CONSISTENCY_MIN_SESSIONS', value: CONSISTENCY_MIN_SESSIONS, description: 'Player Stats tab: the Consistency figure shows only when the player has at least this many sessions in the group.', consumers: ['PlayerPageClient.tsx: PlayerPageClient'] },
      { name: 'EARLIEST_DATA_DATE', value: EARLIEST_DATA_DATE, description: "Earliest date the app's data begins — the min bound on every session/result date picker.", consumers: ['HomePageClient.tsx: HomePageClient', 'PlayerPageClient.tsx: PlayerPageClient'] },
      { name: 'CHART_TOP_N_PRESELECTED', value: CHART_TOP_N_PRESELECTED, description: 'Number of series pre-selected by default on the Partners/Performance charts.', consumers: ['PerformanceChart.tsx: PerformanceChart'] },
      { name: 'ROWS_PER_PAGE', value: ROWS_PER_PAGE, description: 'Default page size for client-side paginated tables across the app.', consumers: ['PipelineRunsPanel.tsx: PipelineRunsPanel', 'AkbcDaysPanel.tsx: AkbcDaysPanel', 'TrackedPlayersPanel.tsx: TrackedPlayersPanel', 'HomePageClient.tsx: HomePageClient', 'SessionPageClient.tsx: SessionPageClient', 'PartnersTable.tsx: PartnersTable', 'DataTableShared.tsx: DataTable', 'PlayerPageClient.tsx: PlayerPageClient'] },
      { name: 'VALUE_DISPLAY_MAX_LENGTH', value: VALUE_DISPLAY_MAX_LENGTH, description: "Value strings longer than this (or any object/array) render behind this page's Show popover button instead of inline.", consumers: ['ConstantsViewer.tsx: renderValue'] }
    ]
  }
]

//----------------------------------------------------------------------------------
//  FUNCTION_DESCRIPTIONS — one-line description per function/module-scope reference shown in
//  the Functions tab, keyed by the exact resolved reference string buildFunctionIndex produces.
//  Add an entry here whenever a new consumers reference is introduced above.
//----------------------------------------------------------------------------------
const FUNCTION_DESCRIPTIONS: Record<string, string> = {
  'PipelineTable.tsx: PipelineTable': 'Owner Pipeline page — the Scrape tab (the steps of a data update) and the History tab (what was scraped, bookmark settings, every run).',
  'pipelineScrape.ts: getNextScrapeDay': 'The day after the latest AKBC session stored, used when no day is waiting to be searched.',
  'api/build/bookmark-script/route.ts: GET': 'Returns the code an nzbridge bookmark runs on each click.',
  'PipelineRunsPanel.tsx: PipelineRunsPanel': 'History tab, Pipeline runs: every logged job, newest first, a page at a time.',
  'AkbcDaysPanel.tsx: AkbcDaysPanel': 'History tab, AKBC days: each day, its sessions and when it was last searched, a page at a time.',
  'TrackedPlayersPanel.tsx: TrackedPlayersPanel': 'History tab, Tracked players: when each was last checked, a page at a time.',
  'flagBadData.ts: flagBadData': 'Checks every session not checked yet and records why its scores cannot be trusted (se_data_code). Runs at the end of Build Results.',
  'pipelineScrape.ts: isEventTotal': 'Decides whether an imported VP / XIMP session is an event total, stored as s1_is_summary.',
  'buildSteps.ts: buildResultsFromStaging': 'wk_s2_results → tpa_partners + tre_results — scores stored as staged, cut off at SCORE_LIMIT_MIN / SCORE_LIMIT_MAX, then flagBadData checks the new sessions.',
  'BuildDataViewer.tsx: SessionsTab': 'Build Data Viewer tab showing raw tse_sessions rows, filterable by tournament group.',
  'stats.ts: rebuildPlayerStats': 'Full recompute of ta1_player_stats for every tournament group plus "all".',
  'stats.ts: rebuildPartnerStats': 'Full recompute of ta2_partner_stats for every tournament group plus "all".',
  'src/lib/constants.ts (module scope)': "Used to build TOURNAMENT_GROUP_SQL_EXPR's fallback branch.",
  'statsCompute.ts: computePlayerGroupStats': "(Re)computes ta1_player_stats for one tournament group or 'all'.",
  'statsCompute.ts: computePartnerGroupStats': "(Re)computes ta2_partner_stats for one tournament group or 'all'.",
  'players.ts: searchAllPlayers': 'Searches all players by name, including untracked ones.',
  'pipelineHistory.ts: getPipelineRunsPaged': 'Returns one page of every logged pipeline job, newest first.',
  'exportSnapshot.ts: exportSnapshot': 'Writes every row of the exported tables to a SQLite file for the mobile app; runs locally only.',
  'writeSnapshotDb.ts: writeSnapshotDb': 'Writes the exported rows to a new SQLite file, with its primary keys and indexes.',
  'SnapshotExport.tsx: SnapshotExport': 'Owner Snapshot Export tab — writes the mobile app\'s data file and shows what was written.',
  'HomePageClient.tsx: HomePageClient': 'Home page — Home / Players / Sessions / Rankings tabs.',
  'AppHeader.tsx: AppHeader': 'Header on the player and session pages: app name, Results up to, Find a player, Home link.',
  'player/[id]/page.tsx: generateMetadata': 'Browser tab title for a player page: APP_TITLE and the player name (and partner, on a partnership page).',
  'session/[id]/page.tsx: generateMetadata': 'Browser tab title for a session page: APP_TITLE, the event name and the date.',
  'api/rankings/route.ts: GET': 'Rankings data: one page of players and of partnerships for a scoring type, group and period.',
  'api/admin/players/route.ts: GET': 'Players list (Home Players tab, My players) with their all-time stats.',
  'players.ts: getPlayerAllGroupStats': "A player's ta1_player_stats rows for every group (all-time period).",
  'players.ts: getPartnerStats': "A partnership's ta2_partner_stats rows (all-time period).",
  'players.ts: getRecentForm': 'My players: all-time and recent-form averages per player and scoring type, from tre_results.',
  'PlayerPageClient.tsx: recentFormLines': "The player heading's recent-form lines, worked out from the results already loaded.",
  'formatRecentForm.ts: formatRecentForm': 'One recent-form line, e.g. "MP: 51.80% all-time · 54.20% last 20 ▲".',
  'PlayerPageClient.tsx: PlayerPageClient': "A player's page — Player History, Partners and Player Stats tabs; also the partnership page (Data / Graph).",
  'RankingsPageClient.tsx: RankingsPageClient': 'Rankings page — sortable/filterable leaderboard of player stats.',
  'PerformanceChart.tsx: PerformanceChart': "Line chart of a player's performance over time, with selectable comparison series.",
  'SessionPageClient.tsx: SessionPageClient': "A single session's results page.",
  'PartnersTable.tsx: PartnersTable': "A player's partners, one row each, with sessions, average and last played.",
  'HomeStart.tsx: HomeStart': "The home page's first tab: player search, My players (with recent form) and the latest events.",
  'useMyPlayers.ts: useMyPlayers': 'Reads and updates the My players list kept in localStorage.',
  'PlayersAdmin.tsx: PlayersAdmin': 'Owner Players page — manage which players are tracked.',
  'DataTableShared.tsx: DataTable': "Shared paginated/filterable table renderer used across the Build Data Viewer's tabs.",
  'ConstantsViewer.tsx: renderValue': "Renders a constant's value inline, or behind a Show popover if it's an object or exceeds the display length limit.",
  'rs7-shared/src/tables/db.ts: createDbQueryHandler': 'Builds the shared Postgres query handler (Neon pool or local Client) once per warm instance.',
  'rs7-shared/next.config.mjs (module scope)': 'Next.js config exposing POSTGRES_URL and POSTGRES_DATABASE_LOCATION as env vars.',
  'layout.tsx: RootLayout': 'Root Next.js layout — sets up fonts, metadata, and the dev header.',
  'rs7-shared/src/UI/OwnerLayout.tsx: OwnerLayout': 'Dev-only guard layout wrapping every /owner page — redirects away in non-dev environments.',
  'ResultsHistory.tsx: ResultsHistoryTable': 'The Player History table, shared by the player and partnership pages; Run ID only when ISDEV.',
  'rs7-shared/src/tables/tableGeneric/write_logging.ts: write_logging': 'Inserts an application log row into xlg_logging (or falls back to console output).',
  'LookupSelects.tsx: RankSelect': 'Lookup-backed rk_rank multi-select, self-loading its options from trk_ranks.',
  'LookupSelects.tsx: GradeSelect': 'Lookup-backed gr_grade multi-select, self-loading its options from tgr_grades.',
  'LookupSelects.tsx: ClubSelect': 'Lookup-backed club multi-select, self-loading its options from tcl_clubs: value cl_club_nzb, label cl_club.',
  'LookupSelects.tsx: EventTypeSelect': 'Lookup-backed et_event_type multi-select, self-loading its options from tet_event_types.',
  'FilterDayOfWeek.tsx: FilterDayOfWeek': 'Single-value se_day_of_week dropdown filter.',
  'FilterName.tsx: FilterName': 'Compact text filter for any *_name column.',
  'FilterDate.tsx: FilterDate': 'Single bounded date input, used twice per date-range filter.',
  'FilterIsSummary.tsx: FilterIsSummary': 'Single-value se_is_summary dropdown filter.',
  'FilterPlid.tsx: FilterPlid': 'Multi-select dropdown over a list of players by pl_plid.',
  'FilterRunId.tsx: FilterRunId': 'Partial-match filter for the externally-visible se_run_id/s1_run_id business key.',
  'ScoreTypeSelects.tsx: ScoreTypeSelect': 'Single-value se_score_type dropdown filter, with an optional "all" option.',
  'SummaryTypeSelects.tsx: SummaryTypeMultiSelect': "Multi-select se_is_summary filter (Home Sessions tab's Summary filter)."
}

export default function ConstantsPage() {
  const envSections: ConstantSection[] = [
    {
      heading: 'Database',
      entries: [
        { name: 'POSTGRES_URL', value: process.env.POSTGRES_URL, description: 'Full Postgres connection string — the only DB var actually read by the app.', consumers: ['rs7-shared/src/tables/db.ts: createDbQueryHandler', 'rs7-shared/next.config.mjs (module scope)'] },
        { name: 'POSTGRES_DATABASE_LOCATION', value: process.env.POSTGRES_DATABASE_LOCATION, description: 'Human-readable environment label (local/dev/prod) shown in the app header and after a snapshot export.', consumers: ['layout.tsx: RootLayout', 'exportSnapshot.ts: exportSnapshot'] }
      ]
    },
    {
      heading: 'Application Environment',
      entries: [
        { name: 'NEXT_PUBLIC_APPENV_ISDEV', value: process.env.NEXT_PUBLIC_APPENV_ISDEV, description: 'Marks this environment as dev; gates every /owner route, is read by the app header, and shows the internal ID columns (Run ID on Player History and Home Sessions, partnership ID on Rankings) for local debugging.', consumers: ['layout.tsx: RootLayout', 'rs7-shared/src/UI/OwnerLayout.tsx: OwnerLayout', 'exportSnapshot.ts: exportSnapshot', 'ResultsHistory.tsx: ResultsHistoryTable', 'HomePageClient.tsx: HomePageClient', 'RankingsPageClient.tsx: RankingsPageClient'] },
        { name: 'NEXT_PUBLIC_APPENV_DBHANDLER', value: process.env.NEXT_PUBLIC_APPENV_DBHANDLER, description: 'Selects the DB connection handler in rs7-shared.', consumers: ['rs7-shared/src/tables/db.ts: createDbQueryHandler'] },
        { name: 'NEXT_PUBLIC_APPENV_LOG_I', value: process.env.NEXT_PUBLIC_APPENV_LOG_I, description: 'Enables/disables Info-level logging.', consumers: ['rs7-shared/src/tables/tableGeneric/write_logging.ts: write_logging'] }
      ]
    }
  ]

  return <ConstantsViewer constantsSections={CONSTANTS_SECTIONS} envSections={envSections} functionDescriptions={FUNCTION_DESCRIPTIONS} />
}
