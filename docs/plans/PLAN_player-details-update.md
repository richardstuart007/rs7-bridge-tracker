# PLAN_player-details-update — rs7-bridge-tracker

## Title
Players details update

## Plan

Update the club, rank, grade, rating and A/B/C points of the tracked players (27 on locallocal) from the player page that the Players scrape
already reads, so with no extra nzbridge requests. Everyone else keeps their stored details: updating them would take thousands of
requests (user, 2027-01-01).

The page read for each tracked player is /online-points.html?mpsr=1&mp_user=NUMBER. Today only its session links are used.

- [x] Check first that this page shows the details: it does (user's saved page for 38456, 2027-01-01). No extra requests needed

  | Detail | Where on the page | Stored now | On the page |
  |---|---|---|---|
  | Number | top block, `.mpuser .number` | 38456 | 38456 |
  | Club | top block, `.mpuser .club`, with " Club" added to the name | RBB Auckland (106) | RBB Auckland Club |
  | Rank | Yearly Rankings, row "Current" | National Master | National Master |
  | Grade | same row | Open | Restricted (changed by nzbridge 1 January 2027) |
  | Rating | same row | 207 | 258 |
  | A / B / C points | top block, "Total A / B / C Points" (blank in the "Current" row) | 201.56 / 355 / 77 | 236.58 / 366 / 36 |

- [x] User decided yes 2027-01-01, run by Claude on locallocal: add the grade "Restricted" to `tgr_grades`, which has only Junior, Intermediate, Open and Unknown. Without it the grade filter
  on Players and Rankings can't select these players. On locallocal:
  INSERT INTO tgr_grades (gr_grade) VALUES ('Restricted');
- [x] `parseHtml.ts`: new function reading the details from the places above. The old `parsePlayerTable` read a different page, so it isn't reused.
  The club is looked up by its name as shown, then without the final " Club"
- [x] `pipelineScrape.ts`, `checkTrackedPlayerPage`: save the details to that player's `tpl_players` row, in the same step that finds the missing
  sessions. No new route, bookmark change, table or column
  - the row is found by `pl_plid`, and the NZ number on the page must be the player's own
  - `pl_name`, `pl_player_nzb` and `pl_tracked` are never changed
  - details that can't be read leave the stored ones as they are, log a warning, and don't stop the scrape
  - a club name that isn't recognised leaves the stored club as it is
- [x] Update `src/lib/Data flow.md`, the dataflow page and the pipeline help page: the Players scrape also updates these details
- [x] Type-check and build
- [ ] User runs the Players scrape bookmark; Claude compares the 27 players on locallocal before and after

## Changes

### src/lib/scrape/parseHtml.ts
- `parsePlayerDetails` (new): number, club and total points from the top block, rank, grade and rating from the "Current" row. `parseNumber` helper

### src/lib/actions/pipelineScrape.ts
- `savePlayerDetails` (new), called by `checkTrackedPlayerPage`: saves those details to the tracked player. Nothing is saved if the page's NZ number
  isn't the player's; anything unreadable keeps its stored value and logs a warning

### src/app/api/build/tracked-missing/route.ts, src/ui/admin/pipelineHelp.ts, src/lib/Data flow.md, src/ui/dataflow/sections.tsx
- Wording: the Players scrape also updates these details

### Data on locallocal
- `tgr_grades`: "Restricted" added (5 grades)

Checked: the user's saved page reads as Restricted, 258, 236.58 / 366 / 36, club 106; a results page reads as nothing, so would change nothing.
Type-check and build passed. Saving has not been run yet: it happens at the next Players scrape.

## Testing
- [ ] Click the "Players scrape" bookmark on nzbridge.co.nz: every tracked player is checked as before, without an error
- [ ] `/`, Players tab: Richard Stuart shows grade Restricted and rating 258
- [ ] `/`, Players and Rankings tabs: the grade filter lists Restricted, and picking it shows him
- [ ] `/owner`, Logging tab: no warnings from savePlayerDetails
- [ ] Claude compares the 27 tracked players on locallocal before and after
