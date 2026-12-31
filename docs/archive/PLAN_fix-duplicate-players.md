# PLAN_fix-duplicate-players — rs7-bridge-tracker

## Title
Fix the duplicate players

## Plan

Checked on locallocal 2027-01-01 (read-only): 219 players are stored twice, because one copy's name has extra spaces.
In 218 of them one copy has an NZ number and the other has none; in 1 (Gerald Johnstone) neither has. 3,469 results are
on the copies to be removed. The copies hold no other details (no club, grade or tracked flag), and moving
their results never puts the same pair in a session twice.

- [x] Agree the capitals rule: only names wholly in capitals or wholly in lower case (41) are changed to "First Last";
  every other name keeps its capitals (McLeod, de Wiljes)
- [x] Code: `getOrCreatePlayer` (`pipelineScrape.ts`) compares names with the extra spaces removed on both sides, as well as
  ignoring capitals; when more than one matches it takes the one with an NZ number, then the lowest `pl_plid`. The lookup
  also gets `skipCache: true`, so it can't return a player that has since been removed
- [x] Data, on locallocal (SQL given in chat; run by Claude 2027-01-01):
  1. Back up `tpl_players`, `tpa_partners`, `tre_results`, `ts2_results`, `ta1_player_stats`, `ta2_partner_stats` as `bk2_`
  2. List each copy and the player to keep (the one with the NZ number, else the lowest `pl_plid`)
  3. Create any partnership the kept player doesn't have yet, move the results to it, then delete the copies' partnerships
  4. Point the 12 staging rows in `ts2_results` at the kept players
  5. Delete the copies' statistics (a rebuild only adds and updates rows, it never removes them), then the copies
  6. Remove the extra spaces from every name
  7. Change the 41 names to "First Last"; KATHARINE MCHARDIE becomes Katharine McHardie
- [ ] User: restart the local server, so nothing cached refers to a removed player
- [ ] User: rebuild the statistics: `/owner/pipeline`, Scrape tab, Run All
- [x] Check on locallocal: no name is stored twice, no result or partnership points at a missing player, the number of
  results is unchanged, and Rob Davies and Elaine Ford have one row each
- [x] One style for every name (user, 2027-01-01: McHardie → Mchardie, O'brien → Obrien; approved the same day):
  - the style: apostrophes (straight or curly) and extra spaces removed, then a capital at the start of each part and lower case
    after it. McLeod → Mcleod, O'brien → Obrien, Nick de Boursac → Nick De Boursac. Hyphens stay: Baker-Smith
  - data, locallocal: merge Colleen O’Brien (no number, 15 results) into Colleen O'brien (NZ 49612, 62 results), then restyle every name
    (116 have an apostrophe)
  - code: `getOrCreatePlayer` puts the name from the page in this style before storing it, and matches on the letters
    only, so a merged spelling such as Mary Cave Palmer is not added again
  - code: `searchAllPlayers` (Rankings name search) and the name filters on the Players and Rankings tabs ignore capitals and
    apostrophes in what is typed
  - also merged (user, 2027-01-01: same people): Mary Cave Palmer (no number, 24 results) and Mary Cave-Palmer (NZ 49964, 52 results);
    Carolann Bradford (3 results) and Carol Ann Bradford (6 results), neither with a number

### How Rob Davies came to be stored twice (user asked 2027-01-01; checked on locallocal and in git)

- His player with NZ 3089 was stored as "Rob  Davies" (two spaces). The later import removed the extra space from the name on the page but
  compared it with the stored name as it was, so it found nobody and added "Rob Davies" without a number
- Up to 8 May 2026 or so, results went to the first player (406); every later import, including catch-up of older sessions, went to the second (372)
- The same happened to all 219: in 218 the player with the number had the extra spaces. Import and data are both corrected above
- Nothing was lost by this: 406 + 372 = 778, all on NZ 3089 now
- Not a duplicate matter: his stored history is uneven. 25 sessions in January–March 2025, 107 in July–September 2025. Loading seems to have been
  much wider for May 2025 to May 2026; outside it, only AKBC sessions and those of tracked players are loaded, and he is not tracked
- [ ] User decides whether Rob Davies should be a tracked player, so all his sessions are loaded

### Correct the remaining data (proposed 2027-01-01, waiting for a yes)

Checked on locallocal (read-only). nzbridge's results pages are read by name only, so these can't be matched by NZ number.

**A. The 21 missing players (ids 1–21).** Their 61 results are in 44 sessions, 16 May to 24 July 2026 (919 results in all: AKBC 565, the
rest at 5 other clubs). No table or backup holds their names, but nzbridge's page for each session does.
- [ ] User agrees A
- [ ] Back up the six tables as `bk5_`
- [ ] Try one session first: delete its results, load its page again, compare. Every pair and score must be the same as before,
  except that the missing player now has a name
- [ ] Then the other 43 the same way. The import rebuilds a session's results when it has none, so the app's code does not change.
  Claude gives the user a one-off bookmark that loads the 44 pages from the user's own nzbridge tab; Claude runs the SQL
- [ ] Any session whose page doesn't load, or differs in more than the name, is put back from `bk5_` and listed for the user
- [ ] Delete what is left of ids 1–21: 33 partnerships, 86 player statistics rows, 128 partner statistics rows

**B. Misspelt names.** 125 no-number players have a name one letter different from another player's, or first and last names swapped, and
were never in the same session as them. 23 of these also share a partner with the other player, so are very likely the same person:

| Merge (no number, results) | Into (NZ number, results) |
|---|---|
| Sanson Phil (23) | Phil Sanson (26950, 219) |
| Catherine Mckibbon (21) | Catherine Mckibbin (57368, 55) |
| Patsy Rigg (16) | Patty Rigg (48248, 58) |
| Ann Beets (11) | Anne Beets (28608, 65) |
| Dianne Radcliffe (11) | Diane Radcliffe (57971, 41) |
| Leslie Muir (10) | Lesley Muir (13394, 56) |
| Neils Olsen (10) | Niels Olsen (16848, 120) |
| Jude Lipanovic (9) | Jude Lipanovich (2410, 106) |
| Girish Udard (7) | Girish Udare (56180, 46) |
| Lyndsay Kitson (6) | Lindsay Kitson (54674, 29) |
| Werner Leiger (6) | Werner Lieger (3753, 24) |
| Thomas Knoetges (6) | Thomas Koentges (60153, 10) |
| Rosie Van Der Velden (5) | Rose Van Der Velden (31597, 101) |
| Elizabeth Barlett (5) | Elizabeth Bartlett (52374, 44) |
| Rosemary A Taylor (5) | Rosemary Taylor (16715, 85) |
| Brendon Smith (5) | Brendan Smith (54028, 92) |
| John Livingston (3) | John Livingstone (57351, 8) |
| Linda Williams (3) | Lynda Williams (55992, 7) |
| Julie Symthe (3) | Julie Smythe (54784, 20) |
| Isobel Macalister (3) | Isabel Macalister (54776, 24) |
| Louise Mccrae (2) | Louise Mccrea (21065, 5) |
| Pauline Simpson (1) | Pauline Stimpson (57941, 10) |
| Teresa Pauu (1) | Tereasa Pauu (59358, 36) |

- [x] User agrees the list (2027-01-01: "yes merge the 23")
- [x] Merge them the same way as the earlier duplicates, with the same checks
- The other 102 stay as they are: they may be different people (Ian Ross and Ann Ross)
- A merged misspelling comes back as a new player if nzbridge uses it again; the same check can then be repeated

**C. Finish**
- [ ] User: restart the local server, then Run All at `/owner/pipeline`, Scrape tab
- [ ] Check: every partnership and statistics row has its players, each session has the same number of results as before, and
  everyone not merged or repaired has the same number of results
- Club, rank, grade, rating and points: separate, item 32 of PLAN_cleanup-2027-01-01

## Changes

### src/lib/actions/pipelineScrape.ts
- `getOrCreatePlayer`: the stored name is compared with its extra spaces removed, ignoring capitals; a player with an NZ
  number is preferred, then the lowest `pl_plid`; the lookup is no longer cached. Type-check and build passed

### Data on locallocal
- 219 copies removed (13,205 → 12,986 players); 3,469 results moved; 914 old partnerships replaced, 475 of them by new rows
- 289 names had extra spaces removed; 36 names changed from all capitals or all lower case (the other 5 of the 41 were copies)
- Statistics rows of the copies deleted: 995 player, 2,485 partner. 12 staging rows updated
- Checked against the backups: 385,416 results before and after, each in the same session, and every person has the same number of
  results as their two copies had together. Rob Davies has 778 sessions, Elaine Ford 573
- Backups kept: `bk2_tpl_players`, `bk2_tpa_partners`, `bk2_tre_results`, `bk2_ts2_results`, `bk2_ta1_player_stats`, `bk2_ta2_partner_stats`

### One style for every name (this replaces the capitals rule above)
- `src/lib/playerName.ts` (new): the stored style, the text to search for, and the SQL that compares two names by their letters
- `src/lib/actions/pipelineScrape.ts`: `getOrCreatePlayer` stores the standard style and matches on letters only
- `src/lib/actions/players.ts`: `searchAllPlayers` ignores capitals and apostrophes (it missed names such as McLeod)
- `src/app/api/admin/players/route.ts`, `src/app/api/rankings/route.ts`: the name filters ignore apostrophes
- `src/lib/Data flow.md`: how players are matched and stored
- Data on locallocal: 3 players merged (12,986 → 12,983), 42 results moved, 220 names restyled. Checked: 385,416 results before
  and after, every person's number of results unchanged, no two names with the same letters. Backups: `bk3_` copies of
  `tpl_players`, `tpa_partners`, `tre_results`, `ta1_player_stats`, `ta2_partner_stats`

### Misspelt names
- Data on locallocal: the 23 agreed players merged into the ones with an NZ number (12,983 → 12,960 players), 172 results moved, 73 old
  partnerships replaced (32 new). Checked: 385,416 results before and after with the same session and score, and everyone has the
  right number of results. Backups: `bk4_` copies of the six tables

### Found, not changed
- 33 partnerships, with 61 results, point at 21 players who no longer exist. They were like this before the fix (same count in the backup)

## Testing
- [ ] Restart the local server, then `/owner/pipeline`, Scrape tab, Run All: Partners, Player Stats and Partner Stats finish without an error
- [ ] `/`, Players tab: Rob Davies appears once with NZ# 3089, and still once with "Members only" off
- [ ] Rob Davies' page shows one history from January 2024 to December 2026; the same for Elaine Ford
- [ ] `/`, Rankings tab: each of them appears once
- [ ] `/`, Players and Rankings tabs: typing O'Brien or obrien finds the same players, and McLeod finds the Mcleods
- [ ] `/`, Players tab: Colleen Obrien, Mary Cave-Palmer and Carol Ann Bradford each appear once with "Members only" off
- [ ] `/`, Players tab, "Members only" off: Lipanovich and Sanson each show one player, Jude Lipanovich and Phil Sanson
- [ ] At the next scrape, neither of them is added again without a number
