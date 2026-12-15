# Follow-ups from the December 2026 review

Found while reviewing the fork's own code (`review-fixes`, `a11y-fixes`,
`blocker-store`) and left alone on purpose: each needs a decision, a real
Todoist account, or belongs upstream. Pick one up as its own change.

## Needs a decision

1. **Malformed focus log rows are dropped on the next write.** A row this
   version cannot read (a rating of 6, say) is skipped, so the next rewrite of
   its week leaves it out and it is gone from Todoist. `log.test.ts` asks for
   the skip on purpose. The other choice: read the core fields (start, minutes,
   title, source) and set a bad optional one (rating, lane, task) to null.
2. **Columns a later version adds are read but not kept.** Since this review,
   a row with columns after the eighth reads (see `isCompactEntry`), but a
   rewrite by this version writes it back without them. Carrying them through
   `FocusEntry` (an `extra` field written back as it came) would make the format
   fully forward-compatible.
3. **The settings comment keeps growing.** Time off has no cap (about 1.3 kB a
   year at 35 days), and the settings comment is one line of JSON with no size
   check (upstream's design). Todoist limits a comment's length. Either cap time
   off (the year grid shows 52 weeks; the longest run reads further back), or
   check the size before writing.

## Needs a real account

4. **Planning a block on a task with a fixed time zone.** The plan dialog
   starts from the task's own due time, which Todoist gives in UTC (`…Z`) for
   such a task. Scheduling without changing the time writes that date back with
   `timezone: null`. Check what Todoist does with it, and write the local time
   if it moves the task.

## Small

5. **The blocker's host permission.** `<all_urls>` is what lets the extension
   block any site the user lists, and the store reviews it slowly. Optional host
   permissions, asked for from the popup when the list changes, would narrow it,
   at the cost of one more click.

## Upstream's, to report there

6. **Flaky tests under load.** In `e2e/fixes-1.14.spec.ts`, the Move menu
   (⇧⌘M, and the selection test at line 78) sometimes does not open when the
   whole suite runs; alone it passes nearly every time. Two more fail now and
   then on upstream's own code too: `hotfix-pomodoro.spec.ts:3` (two tabs; 1 in
   9 on main) and `release-1.19.spec.ts:310` (Shift+K). Each waits 5 seconds for
   something a busy machine draws later. A trace from a failing run would show
   whether a longer wait or a real fix is due.
7. **Accessibility in the task rows** (axe, light and dark): a row is a
   `role="button"` with buttons inside it (`nested-interactive`); the project
   name in a row is 4.2:1 against the 4.5:1 small text needs; the count and
   time in the Late and Quick group headers are about 4.0:1.
