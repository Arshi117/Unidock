---
type: progress
status: in progress
date: 2026-12-29
task: UD-17
scope: Past work with a mark on Moodle counts as done, and the student can mark done what Moodle does not track; decisions P-26 and D-20, plan 3 and its building
topics: [extension, deadlines, moodle, marks, done]
---

# UD-17 · Plan 3: work with a mark leaves Overdue

## What was done

- The owner chose among three options (2026-12-29: "A 成绩页＋自己按", "截止后才算") and approved the decisions and the plan as written ("同意，记进文档吧"): P-26 in [product v4](../product/2026-12-25-product-v4.md), D-20 in [architecture v1](../architecture/2026-12-25-architecture-v1.md), [plan 3](../plans/2026-12-29-marks-and-done.md).
- Building began on "开始写" the same day.
- UD-17.1: each unit's job also reads the student's grade page on Moodle, one more page per unit and sync. Only which activities have a number above 0 is kept, never the mark. Once the deadline has passed, such work stands in the done list with "Has a mark on Moodle".
- UD-17.2: an opened deadline has "Mark done" when Moodle keeps no completion for it and it is neither an assignment nor a quiz, or when Moodle no longer lists it. The press is kept in a new table on the device and nothing is sent. "Undo" stands in the done list.

## Problems met

- Problem: after "Mark done" was built, the page of the built extension said that the saved data cannot be opened. All checks had passed.
  - Status: solved.
  - How it was solved: the page watches a fixed list of tables, and the new one was missing there. No test had watched the way the page does; one does now, and it failed before the repair. Found only by loading the built extension in a browser.

## Evidence / checks

- `python3 scripts/check.py`, its 11 checks: all passed, with 470 rule tests and 249 screen tests.
- Rules were broken on purpose one at a time, and the tests failed for each. Two gaps found that way were closed.
- The built extension in a separate Edge with made-up data and no way to any real site: marking done, a browser restart and undoing work, and no request was made for the press.
- Not checked: the new version on the owner's real Moodle.

## Still open

- The owner tries both on their own Deadlines.
- P-26 leaves two cases under Overdue: a quiz whose mark is hidden, and an assignment marked in letters that was never handed in online.

## Next step

The owner's try, then their sign-off. After it, the next development plan (Today, Settings, signing in again by itself).
