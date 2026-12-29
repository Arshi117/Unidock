---
type: progress
status: done
date: 2026-12-29
task: UD-17
scope: Past work with a mark on Moodle counts as done, and the student can mark done what Moodle does not track; decisions P-26, P-27 and D-20, plan 3 and its building
topics: [extension, deadlines, moodle, marks, done]
---

# UD-17 · Plan 3: work with a mark leaves Overdue

## What was done

- The owner chose among three options (2026-12-29: "A 成绩页＋自己按", "截止后才算") and approved the decisions and the plan as written ("同意，记进文档吧"): P-26 in [product v4](../product/2026-12-25-product-v4.md), D-20 in [architecture v1](../architecture/2026-12-25-architecture-v1.md), [plan 3](../plans/2026-12-29-marks-and-done.md).
- Building began on "开始写" the same day.
- UD-17.1: each unit's job also reads the student's grade page on Moodle, one more page per unit and sync. Only which activities have a number above 0 is kept, never the mark. Once the deadline has passed, such work stands in the done list with "Has a mark on Moodle".
- UD-17.2: an opened deadline has "Mark done" when Moodle keeps no completion for it and it is neither an assignment nor a quiz, or when Moodle no longer lists it. The press is kept in a new table on the device and nothing is sent. "Undo" stands in the done list.
- UD-17.3, after the owner's first try ("没有markdone和undo", then "加上"): P-27 gives the button also to an overdue assignment or quiz that Moodle keeps no completion for. When its deadline is moved to later, it is open again.
- Owner sign-off: "UD-17 完成" (2026-12-29)

## Problems met

- Problem: after "Mark done" was built, the page of the built extension said that the saved data cannot be opened. All checks had passed.
  - Status: solved.
  - How it was solved: the page watches a fixed list of tables, and the new one was missing there. No test had watched the way the page does; one does now, and it failed before the repair. Found only by loading the built extension in a browser.

- Problem: finished quizzes without a mark stayed under Overdue, and the rule of P-26 gave them no button.
  - Status: solved.
  - How it was solved: P-27, as above.
- Problem: on the owner's computer an overdue quiz "could not be saved", while a group selection and a forum could.
  - Status: solved; no change to the code.
  - How it was solved: the new page was talking to the background program of the version before, which refused quizzes. A new build in the same folder reaches the background only through the reload arrow at `chrome://extensions`, not by reloading the page. The same fault was made with made-up data, and the reload repaired it. An installed update replaces both at once.

## Evidence / checks

- `python3 scripts/check.py`, its 11 checks: all passed, with 480 rule tests and 258 screen tests.
- Rules were broken on purpose one at a time, and the tests failed for each. Two gaps found that way were closed.
- The built extension in a separate Edge with made-up data and no way to any real site: marking done, a browser restart and undoing work, and no request was made for the press.
- The owner's first try on the real Moodle: the finished packages with a mark stand in the done list.
- The owner's second try: a group selection and a forum were marked done. The owner signed off after the advice to reload; they did not say in words how the quizzes went.

## Still open

- A quiz whose mark is hidden and an assignment marked in letters leave Overdue only by the student's own press.

## Next step

The next development plan (Today, Settings, signing in again by itself).
