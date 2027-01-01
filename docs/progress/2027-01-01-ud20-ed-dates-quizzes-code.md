---
type: progress
status: done
date: 2027-01-01
task: UD-20
scope: Dates of Ed lessons as deadlines, and quizzes and the results of code tasks on Ed read inside Unidock; decision P-32, plan 6 and its building
topics: [extension, ed-lessons, deadlines, quizzes, code-tasks]
---

# UD-20 · Plan 6: Ed's dates, quizzes and code, and fixing a match

## What was done

- The owner approved [plan 6](../plans/2026-12-31-ed-dates-quizzes-match.md) on 2026-12-31 ("按建议批准计划 6") and the same day P-32 in [product v4](../product/2026-12-25-product-v4.md). Fixing a match with Ed (.4) was dropped ("同意 P-32，取消 P-33 和 .4").
- UD-20.1: a lesson of Ed with a date stands in Deadlines, on Today and in the number on the icon; one without has "Mark done".
- UD-20.2: a quiz of Ed shows its questions, the own answers, and what was right where Ed says so. The solution that Ed sends with an answered question is dropped.
- UD-20.3: a code task of Ed shows the last submission, how many tests passed, and the feedback. The code stays on Ed ("写代码去ed，结果反馈这些可以在unidock上看").
- Merged into the local `main` before the owner's look: "先合并，测验和代码题以后再测" (2027-01-01).
- Owner sign-off: "完成，推送并清理" (2027-01-01), before a look at real quizzes and code tasks.

## Problems met

- Problem: about half of all loads said that the saved data cannot be opened.
  - Status: solved.
  - How it was solved: many reads one after another lost their transaction in the browser; the overview is now read in one step.
- Problem: the starter code of a code task cannot be read, although probe E2d says so.
  - Status: open.
  - How it was solved: not solved. It comes over a connection that starts with a request which may change something on Ed, so the code is left to Ed. The plan says more under "Found on the way".

## Evidence / checks

- All 11 checks of `python3 scripts/check.py`, run one by one: passed, with 808 rule tests and 791 screen tests.
- Code broken on purpose was noticed by the tests, after some were added.
- The built extension in Edge and in Chrome, with a made-up Moodle and Ed: dates, a quiz and a code task, without a network and over many loads.
- Two looks at the owner's Ed, each with their yes ("同意查看"), reading only: three quizzes and one code task. No lesson's status changed. Only names and kinds of fields were recorded.
- Not checked: Deadlines, a quiz and a code task with the owner's own data; real feedback and real test results of a code task; how long the first full sync takes.

## Still open

- The owner compares a quiz and a code task with Ed once there are some ("目前没有ed题，我们之后再测吧").
- The starter code (above).

## Next step

The next plan: grades with the course total. What the owner's later look finds is repaired as a task of its own.
