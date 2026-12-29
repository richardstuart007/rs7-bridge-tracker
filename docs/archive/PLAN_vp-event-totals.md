# PLAN_vp-event-totals — rs7-bridge-tracker

## Title
VP event totals: mark them as summaries (at import, and in the existing data for all VP events)

## Plan

Problem (checked on local, 2026-12-29): nzbridge publishes a final-standings page for a multi-match
event as well as a page per match. The totals are stored like ordinary sessions. A single VP match
is capped at 20, so:
- 63 sessions (1,983 results) hold totals over 20 but are not marked as summaries, so stats count them.
- The current import resets any VP over 20 to 10 and never marks the session. 42 sessions (2,185
  results, 2026-03-28 to 2026-11-14) are all or nearly all 10.00 because of this.

Agreed: mark as summaries, no re-import. Stats already skip `se_is_summary = true`.

- [x] 1. Import fix, `src/lib/actions/pipelineScrape.ts`:
  - `persistSessionsFromPage`: a VP session with any score above `VP_SCORE_SANITY_MAX` (existing
    constant, 20) is written with `s1_is_summary` true, otherwise false. Build Sessions already
    copies it to `se_is_summary`.
  - `normaliseScore`: no longer resets VP, so the real total is kept.
  - `VP_SCORE_SANITY_RESET` stays: the old unlinked `scrape/raw/nzb-by-date` route still uses it.
    The old unlinked scrape routes are not changed.
- [x] 2. Update the wording to match: the `constants.ts` comment, `ConstantsPage.tsx` (both VP_SCORE_SANITY rows),
  `dataflow/sections.tsx` (two "VP over 20 defaults to 10" lines)
- [x] 3. `npx tsc --noEmit`
- [x] 4. User runs the SQL given in chat on local: backup `bk1_tse_sessions`, then mark the 63 sessions
  (any VP over 20) and the 42 listed sessions as summaries
- [x] 5. Check on local (SELECT): no unmarked VP session has a score over 20; 105 sessions newly marked
- [x] 6. User runs Player Stats and Partner Stats on local (/owner/pipeline, Finish tab)
- [ ] 7. (after step 12) User copies local to prod in rs7-dbadmin ("Bridge Tracker → Prod" tab)

XIMP has the same problem (raised by user 2026-12-29, checked on local; import rule agreed 2026-12-29):
- 10 of the 82 XIMP sessions are event totals not marked as summaries: 239706, 174504, 237391, 251155,
  238086, 250050, 236800, 244888, 236799, 236798. Their scores were kept (no reset to 10).
- 7 other XIMP sessions with scores over 20 look like real cross-IMP scores and must not be marked:
  227128, 225894, 192787, 225292, 239373, 226457, 164822. So "over 20" alone can't be the XIMP rule.
- [x] 8. User ran SQL: marked the 10 sessions with SQL, before step 6 rebuilds the stats
- [x] 9. (agreed) Import rule for XIMP: a summary when a score is over 20 AND the session average is
  within 0.1 of a multiple of 10. No existing constant covered these, so two were added:
  `SWISS_MATCH_AVERAGE_VP` = 10, `SWISS_AVERAGE_TOLERANCE` = 0.1
- [x] 10. (decided: flag as bad, see PLAN_bad-data-flag.md) Swiss matches labelled XIMP are on the 0–20 VP scale: should they count as VP?

Leftover stats rows (found on local after the step 6 rebuild; fix agreed 2026-12-29):
- The rebuild zeroes old rows first only for the 12m period. For the 'all' period, a player or pair whose
  only VP/XIMP results were totals keeps the old average: 40 VP and 87 XIMP players in group 'all'.
- [x] 11. `statsCompute.ts`: zero the old rows for both periods, for players and partners
- [x] 12. User runs Player Stats and Partner Stats on local again; then check no leftover rows remain

Bad data (raised by user 2026-12-29): moved to its own plan, PLAN_bad-data-flag.md. It also settles step 10
(XIMP on the 0–20 scale is flagged as bad) and the items below.

Left alone, not clearly totals (user to decide):
- Six interclub sessions, partly 10s: 169751, 169758, 203093, 203098, 207311, 207315
- Knockout matches and Butler pairs that look like IMP scores labelled VP (e.g. NZ Open Teams
  QF/SF, Lowe and Co Premier Teams, Monday Butler Pairs): some have negative scores, and any margin
  over 20 was reset to 10. After step 1, new ones with a score over 20 are marked as summaries, so
  they drop out of the VP averages.

## Changes
### src/lib/actions/pipelineScrape.ts
- New `isEventTotal`: a VP session with a score over 20, or a XIMP session with a score over 20 and a
  field average within 0.1 of a multiple of 10, is an event total
- `persistSessionsFromPage` stores the result as `s1_is_summary`; `normaliseScore` no longer resets VP to 10

### src/lib/constants.ts
- Added `SWISS_MATCH_AVERAGE_VP` and `SWISS_AVERAGE_TOLERANCE`; updated the `VP_SCORE_SANITY_MAX` comment

### src/ui/owner/ConstantsPage.tsx, src/ui/dataflow/sections.tsx
- Wording matches the new import behaviour; the two new constants are listed

### src/lib/actions/statsCompute.ts
- Old rows are zeroed before the recalculation for both periods (was 12m only), for players and
  partners, so nobody keeps an average made only of results that no longer count

## Testing
- [ ] After running Player Stats and Partner Stats again on local: the all-time XIMP rankings no longer
  show averages of 60 or more from event totals
- [ ] Import a day or tracked player with a multi-match VP event: its final-standings session shows as
  Summary with the real totals (not 10.00), and the match sessions show as ordinary sessions
- [ ] /owner Constants: Score Normalization lists the two SWISS_ constants
- [ ] After the SQL and the stats rebuild on local: Blair Fisher and Elizabeth Fisher's 2024 totals
  (e.g. 82.13 on 24 Aug) show as Summary and their all-time VP averages have dropped
