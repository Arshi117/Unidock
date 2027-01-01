---
type: progress
status: done
date: 2027-01-01
task: UD-21
scope: Every mark of a unit, percentages with the course total so far, and new grades on Today; decisions P-34 and P-35, plan 7 and its building
topics: [extension, grades, course-total, today]
---

# UD-21 · Plan 7: grades and the course total

## What was done

- The owner approved [plan 7](../plans/2027-01-01-grades-course-total.md) ("Approve as recommended") and then P-34 and P-35 in [product v4](../product/2026-12-25-product-v4.md) ("Approve P-34 and P-35"), and had it built ("Start building"), all on 2027-01-01.
- Before the plan, a look at the owner's grade pages, reading only ("Yes, look first"). It showed that no unit has Moodle's column of percentages and that most write them into the names, so .4 was left out and P-35 came in.
- UD-21.1: the page of a unit has a part "Grades" with every mark, highest mark and feedback, sorted into parts.
- UD-21.2: "Add percentages", with those from the names filled in to be checked; then the course total so far and how much of the unit is marked.
- UD-21.3: "New grades" on Today shows this semester's assignments graded in the last 24 hours.
- One commit for each part on `claude/ud-21-grades-course-total`.
- Owner sign-off: "Done, go on" (2027-01-01), before a look at real grades.

## Problems met

- Problem: two screen tests about files and lessons ran into their time limit in the full run of UD-21.1.
  - Status: solved.
  - How it was solved: other tests were running at the same time. Both passed alone on exactly that state, and in the two full runs after it, during which less was run beside them.
- Problem: the field of a part with one item was named after the part, such as "Quizzes", while its row had the name of the item.
  - Status: solved.
  - How it was solved: both use the name of the item now, and a screen test holds it.
- Problem: a screen test counted three placeholders while Today loads.
  - Status: solved.
  - How it was solved: S-03 has four lists, so the number in the test was corrected.

## Evidence / checks

- All eleven checks of `python3 scripts/check.py`, run side by side after each part. After the last part: 917 rule tests and 871 of 872 screen tests passed; the one left was the count of placeholders above, and it passed alone once corrected.
- Code broken on purpose in 46 places: 39 were noticed at once and six after a test was added; the last one was a line that did nothing, which was taken out.
- The built extension in Edge and in Chrome with a made-up Moodle on this computer: first sync, New grades, percentages from names, the total as worked out by hand, no request for "Save", a mark and a percentage in a name that change, a restart.
- Not checked: anything with the owner's own marks; the total of a real unit; how long the first sync takes, since it opens the page of every graded assignment once; a real new grade on Today; an update from the version the owner has now, in a browser.

## Still open

- The owner's look: the grades of three units beside Moodle, the total of two units beside their own sum, the time of the first sync, and the next real grade.
- The reasons in `permissions.json` say what is read on Moodle, but name neither the grade page nor the pages of weeks and assignments. No permission is missing; only the words are old.
- How we work: four improvements, noted and put off by the owner ("这些问题先记着，我们先不改我们的工作流，先继续往下走", 2027-01-01). No rule was changed.
  - Look at real data before the next plan: what plans 5 to 7 built has hardly been compared with the owner's own Moodle and Ed, and the time of the first full sync is unchecked in all three.
  - One approval for each plan: it also approves the product decisions written out in the plan, and building starts at once. Draft review in `docs/agents/document-governance.md` would say so.
  - Keep the test program for the built extension in the repository, with an update from the version before. Until now each task wrote its own and threw it away.
  - Run only the screen tests of the pages concerned between the parts of a plan, and all of them before the merge. A full run takes more than ten minutes.

## Next step

The next plan: videos, search and Student support. What the owner's later look finds is repaired as a task of its own.
