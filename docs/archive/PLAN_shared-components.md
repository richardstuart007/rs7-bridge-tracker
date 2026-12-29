# PLAN_shared-components — rs7-bridge-tracker

## Title
Replace raw native controls with rs7-shared components (FilterPlid)

## Plan
- [x] 1. Plan file with the replacement table (below)
- [x] 2. Replace FilterPlid's raw checkboxes with MyToggle (user update 2026-12-11: rs7-shared is not changing; a row checkbox → MyToggle)
- [x] 3. npx tsc --noEmit — clean
- [x] (closed, see Closed) 4. STOP: user tests every page using FilterPlid
- [x] (closed, see Closed) 5. STOP: user types #commit

### Replacement table

| file:line | raw control now | replacement |
|---|---|---|
| src/ui/shared/FilterPlid.tsx:86 | `<input type='checkbox'>` "All" (checked = every plid selected; ticking selects every plid) | MyToggle |
| src/ui/shared/FilterPlid.tsx:97 | `<input type='checkbox'>` per player: name (green if tracked) + grey "(count)"; shown unticked while All; clicking one while All narrows to that plid | MyToggle per row (name/count/green kept as row text) |
| src/ui/admin/PipelineTable.tsx:1201 | hidden `<input type='file'>` driven by a MyButton | leave alone (correct) |
| src/ui/shared/ScoringTypeSelects.tsx | "<select>" only in a comment | leave alone |

Callers of FilterPlid: src/ui/player/PartnersTable.tsx:264, src/ui/player/PlayerPageClient.tsx:542.

### Gap — MyCheckbox vs FilterPlid (rs7-shared MyCheckbox.tsx as installed) — superseded: rs7-shared is not changing, MyToggle used instead

1. No "All" row or select-all. The only rows are the options themselves.
2. No "All ⇒ every row shown unticked, clicking one narrows to it" behaviour — MyCheckbox ticks exactly what is in selectedOptions.
3. Labels are plain strings and rendered in one span (`text-xs text-gray-900`): "name (count)" can be one string, but not the grey count, and there is no per-option class for the green tracked name.
4. No "● Select tracked (N)" shortcut slot.
5. Always expanded (CONSUMING_PROJECTS.md: "for dedicated form space; use MySelectMulti instead for a collapsed filter-bar control"). FilterPlid is a dropdown sitting above a table column.
6. Adds a "Show Selected First" button and an "N items selected" line (both can be turned off with props).

## Closed
Closed 2026-12-29 at the user's request:
- Committed 2026-12-12 (`66bf6fe`). `src/` has no raw button, input, select or textarea left.
- FilterPlid is now used only in the player results (ResultsHistory). The test list below was never reported back.

## Changes
### src/ui/shared/FilterPlid.tsx
- The "All" box and every player row are now an rs7-shared MyToggle (switch) instead of a raw `<input type='checkbox'>`. The handlers are unchanged (toggleAll, toggle, selectTracked), so the behaviour is the same: All = full Set, rows show off while All is on, clicking a row from All narrows to that player.
- Row data (toggle id, checked state, green row class for tracked) is prepared above the JSX in `playerRows`; shared row classes are in the `ROW_CLASS` const.
- Toggle ids come from `useId()`, because MyToggle uses inputName as the element id and two FilterPlids can be on one page.
- One difference: the row was a `<label>`, so clicking the name used to tick the box. MyToggle renders its own `<label>`, and labels can't be nested, so now only the switch itself toggles.
- CHANGE HISTORY entry added to the header.

## Testing
- [ ] Player page (PlayerPageClient — partner filter): open the dropdown. "All" shows switched on and every player row off; names of tracked players are green with grey counts
- [ ] Switch a player on while All is on: the filter narrows to that one partner and the trigger shows "1 / N"; the results table shows only that partner
- [ ] Switch on a second and a third player: the trigger shows "3 / N" and the table shows those three; switch one off and it drops out
- [ ] Switch "All" on: the trigger goes back to "All" and the table shows every partner
- [ ] "● Select tracked (N)" still selects only the tracked players
- [ ] Partners table (PartnersTable — player filter): repeat the same checks
- [ ] Clicking outside the dropdown still closes it
