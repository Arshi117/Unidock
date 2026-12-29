# Development plan 3: work with a mark leaves Overdue

- State: approved by the owner 2026-12-29 ("同意，记进文档吧", UD-17); building allowed the same day ("开始写").
- Goal: Overdue shows only work that is really open, and the owner can tick off what Moodle does not track.
- Builds on: P-26, P-27, P-15, P-20 in [product v4](../product/2026-12-25-product-v4.md); D-20, D-08, D-11 in [architecture v1](../architecture/2026-12-25-architecture-v1.md); S-04 in the [experience spec](../product/exp-spec/2026-12-25-v4-screens.md); the "Mark done" button and the undo as the [mock](../product/design-explorations/2026-12-25-all-screens-mock.html) draws them.
- Takes over "To discuss later with the owner" of [plan 2](2026-12-27-announcements.md). It overturns nothing there.
- Branch `claude/ud-17-marks-and-done`, from commit `1a84d85`, in its own worktree. The ID UD-17 covers the decisions, this plan and its building; each task is one commit, `UD-17.1: …`.

## For the owner to decide

Nothing is missing. Approving the plan also decided that it comes before Today, Settings and signing in again by itself: that plan stays next.

## The tasks

| | Task | Priority | What can be seen | Waits for | Status |
|---|---|---|---|---|---|
| .1 | Read the marks | P0 | past work with a mark stands under done instead of Overdue | nothing | built, waits for the owner's look |
| .2 | "Mark done" | P1 | a group selection or forum can be ticked off, and that undone | .1 | built, waits for the owner's look |
| .3 | "Mark done" on overdue quizzes and assignments | P1 | a finished quiz without a mark can be ticked off | .2 | built, waits for the owner's look |

.1 comes first because it is the riskier: it reads a page Unidock has never read in use. .2 changes the same rule.

**Rules for all**: every request only reads; nothing is sent for a press; no mark is saved or logged; made-up data in all tests, written before the code; all text in English and 简体中文; everything by keyboard; `python3 scripts/check.py` green after each task.

## .1 · Read the marks

1. **Status**: built 2026-12-29.
   - Checked with made-up data: all of 6 except the last sentence. The tests were also run against rules broken on purpose, and failed.
   - Not checked: the loaded extension in a browser, and the owner's own Deadlines.
2. **Waits for**: nothing.
3. **Files**: new `src/connectors/moodle-grades.ts` with tests. Changed: `src/connectors/gate.ts`, `moodle.ts`, `moodle.fixture.ts`; `src/core/deadlines.ts`, `boxes.ts`, `jobs.ts`; `src/store/moodle.ts`; `src/pages/Deadlines.tsx`, `texts.ts`; their tests; `tests/screens/`.
4. **Change**: the gate allows the grade page; each unit's job reads it last (D-20); a number above 0 counts as done after the deadline (P-26 rules 1 to 4 and 6).
5. **Done when**: after a sync, the owner's SCORM packages with a mark stand in the done list with "Has a mark on Moodle", and nothing still to be handed in has left the page.
6. **Checked by**: tests for the cases under "Accepted when" in P-26, and for a grade page that is normal, refused, changed, or of another account; a test that no mark is in the store. By hand: the owner's Deadlines before and after.
7. **At the same time as another**: no, .2 changes the same files.

## .2 · "Mark done"

1. **Status**: built 2026-12-29.
   - Checked with made-up data: all of 6 except the last sentence. The tests were also run against rules broken on purpose, and failed.
   - Not checked: a press in the owner's own browser.
2. **Waits for**: .1.
3. **Files**: `src/core/commands.ts`, `deadlines.ts`; `src/connectors/moodle.ts` (whether Moodle keeps completion); `src/core/jobs.ts`; `src/store/database.ts` (a new table), a new file in `src/store/`; `src/entrypoints/background.ts`; `src/pages/Deadlines.tsx`, `texts.ts`, styles; their tests; `tests/screens/`.
4. **Change**: the button on an opened deadline and the undo in the done list, for the two cases of P-26 rule 5. The press is saved on the device.
5. **Done when**: the owner opens an overdue group selection, presses "Mark done", and it moves to the done list; it is still there after a sync and a browser restart; "Undo" brings it back. An assignment, a quiz and anything Moodle tracks have no such button.
6. **Checked by**: tests for each of these, for no request being sent, and for the press leaving with the data of another account (P-17); the screens by day and night. By hand: one real item, done and undone.
7. **At the same time as another**: no.

## .3 · "Mark done" on overdue quizzes and assignments

Added 2026-12-29 after the owner's first try: two finished quizzes stayed under Overdue without a button ("加上").

1. **Status**: built 2026-12-29. Checked with made-up data; not checked: the owner's two quizzes.
2. **Waits for**: .2.
3. **Files**: `src/core/deadlines.ts`, `src/store/ticks.ts`, `src/pages/Deadlines.tsx`; their tests; `tests/screens/`.
4. **Change**: P-27.
5. **Done when**: the owner opens an overdue quiz without a mark, presses "Mark done", and it moves to the done list; "Undo" brings it back.
6. **Checked by**: tests for the cases under "Accepted when" in P-27. By hand: one of the owner's two quizzes.
7. **At the same time as another**: no.

## Not in this plan

- Sending a done mark to Moodle or Ed: waits for the owner's yes to one real try (D-10).
- Showing grades (P-23): its own later plan; it will read the same page.
- Taking quizzes with a hidden mark, and assignments marked in letters, out of Overdue without a press: P-27 leaves them to the student.

## What could go wrong

- Monash changes the grade page: marks are no longer found, and work stays under Overdue as today. Nothing is hidden by it.
- A sync gets slower by one page per unit. If one regularly takes over 5 minutes, D-08 is looked at again.

## Found on the way

- .1: the icon needed no change: it counts only what is still to come, and a mark counts only after the deadline.
- .1: when Moodle answers the grade page with an error of its own, the unit still counts as read. Only "signed out" and "too many requests" stop the sync there.
- .2: work that had left Moodle, was marked done and is listed there again is open again, because Moodle can then say itself whether it is done.
- .2: until a sync has read a unit's contents after the update, nothing in it has the button: Unidock does not know yet what Moodle tracks.
- Not from this plan: the title in a card opened from Overdue is small, grey and set in, because a rule for a heading of that box reaches it. Left as it is.
