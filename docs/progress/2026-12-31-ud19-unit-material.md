---
type: progress
status: done
date: 2026-12-31
task: UD-19
scope: The page of a unit week by week, Moodle's texts and PDFs and Ed's lessons read inside Unidock, and the material still to do on Today; decisions P-30, P-31 and D-22, plan 5 and its building
topics: [extension, units, material, moodle, ed-lessons, pdf, today]
---

# UD-19 · Plan 5: the page of a unit, its material and Ed lessons

## What was done

- The owner approved [plan 5](../plans/2026-12-30-unit-material.md) on 2026-12-30 ("批准计划"), and the same day P-30 and P-31 in [product v4](../product/2026-12-25-product-v4.md) and D-22 in [architecture v1](../architecture/2026-12-25-architecture-v1.md).
- UD-19.1: a unit opens from the menu, with its weeks, items, progress, announcements and deadlines.
- UD-19.2: Moodle's texts stand in the weeks and open inside Unidock, also offline. What Moodle ticks by viewing is never opened by the background.
- UD-19.3: a PDF of Moodle opens in the browser's own viewer inside the page and is not saved. Other files are offered for download.
- UD-19.4: Ed's lessons open with their slides beside them. A timed lesson is never asked for. An open lesson has its own address, so a reload and "Back" stay in it; the owner allowed `src/pages/App.tsx` for this ("允许").
- UD-19.5: Today lists the material still to do. What Moodle does not track has "Mark done" and "Undo", kept on the device ("同意，开始做").
- Owner sign-off: "签字，合并到 main" (2026-12-31)

## Problems met

- Problem: some faults put in on purpose went unnoticed by the tests, in .2, .5 and the lesson's address.
  - Status: solved.
  - How it was solved: tests were added, and a needless line was removed.
- Problem: screen tests of files and of the keyboard's place failed now and then.
  - Status: solved.
  - How it was solved: they read the page too early, and now wait for it.
- Problem: all screen tests in three browsers at once used up the memory of the computer.
  - Status: solved.
  - How it was solved: no more than two at once; written in [validation](../agents/validation.md).
- Problem: the page of a refused PDF cannot name the site the PDF lies on, as D-22 says it does.
  - Status: open.
  - How it was solved: not solved. The page says that Unidock may not read that site; naming it needs the permission `webRequest`.

## Evidence / checks

- `python3 scripts/check.py`, its 11 checks: all passed, with 745 rule tests and 667 screen tests.
- The built extension in Edge and in Chrome, with a made-up Moodle and Ed: a sync, texts, PDFs, lessons and Today's list worked.
- Two looks at the owner's account, each with their yes ("可以看"), reading only: a section page and a text page of Moodle; the lesson list of one unit and one untimed lesson of Ed. Only the structure was recorded.
- Not checked: the page of a unit, its texts and Today's list beside the real Moodle; a real PDF from Moodle or Ed; a real lesson beside Ed, and that its status there stays the same; how long the first full sync takes; the address of one slide on Ed. The owner signed off without reporting on these.

## Still open

- Whether to ask for `webRequest` (above).
- What the plan names under "Not in this plan" and "Found on the way", such as a date set on an Ed lesson, which Unidock does not show yet.

## Next step

The next development plan; plan 5 lists the candidates under "Later plans".
