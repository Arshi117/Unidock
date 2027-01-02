# Current status

Updated: 2027-01-02 (UD-23 waits for the owner's look)

This records only the present, not history: at the end of a task, rewrite the affected lines instead of appending. Finished tasks are in the [task index](../plans/task-index.md) and their progress records.

## Where we are

- Project home set up (UD-01): agent rules, docs folders, task IDs. Public-repo basics (UD-02): product invariants in AGENTS.md, document index `docs/README.md`, MIT license, README (en, zh-CN), SECURITY.md; `scripts/check.py` runs document-authority and repo-hygiene. Decision documents and progress records now start with frontmatter, checked by document-authority; documents written before UD-05 stay as they are (UD-05). Remote: public GitHub repo https://github.com/Arshi117/Unidock.
- UD-04 committed the intent, product, probe-conclusion and design-reference docs, with the owner's study data taken out, and stopped `.gitignore` from hiding `docs/architecture/prototype/`. It also split the product doc (visual style and experience spec have their own files), gave architecture decisions D- IDs, and added the [terms and privacy check](../research/2026-12-19-terms-and-privacy.md): no rule read bans v1 by name, none clearly allows it. P-10's keep-alive stays (owner: no bypass); Monash is to be asked about it before a public release. On 2026-12-22 the owner confirmed changed scope: Ed staff announcements are in, and the student's own done and read marks sync with Moodle and Ed (R-09, P-14, P-15), based on probe E7.
- UD-07 adds P-16 to P-22 ([product v4](../product/2026-12-25-product-v4.md)): time zones, account change, units the student sorts into "This semester" and "Completed", storage, unread dates, a check after every sync that fetches missing items again, and a problem report the student copies or opens on GitHub. Probe E8 checked Moodle's dates on the real site. Test data rules are in [validation](../agents/validation.md).
- Since UD-09 every product decision needs a record against the hard gates, and the words of a finished document never change: since UD-16 a small change is a new decision in it, a large one a new version; the check command enforces both. In force: [intent v4](../intent/2026-12-25-intent-v4.md) (R-01 to R-19, confirmed), [product v4](../product/2026-12-25-product-v4.md) (P-01 to P-37 without P-33, H-01 to H-08) and [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md), both approved.
- Unidock becomes a browser extension only, with no website and no server (owner, 2026-12-25, UD-12). [Architecture v1](../architecture/2026-12-25-architecture-v1.md) (D-01 to D-23) is accepted. Two experiments support the form in Chrome: videos (E9) and background reading (E10).
- Finished plans: [plan 1, deadlines first](../plans/2026-12-25-deadlines-first.md) (UD-14) and [plan 2, announcements and only this semester's units](../plans/2026-12-27-announcements.md) (UD-15). Unidock syncs every 30 minutes and on opening, compares the dates of the calendar and of each unit's lists, shows the staff announcements of Moodle and Ed, and counts on its icon what is due in the next 7 days and unread, or shows "?". Units are sorted into "This semester" and "Completed". `python3 scripts/check.py` also checks the code, the screens in Edge, the build and the permissions. Finished since: [plan 3](../plans/2026-12-29-marks-and-done.md) (UD-17: work with a mark leaves Overdue, and the student can mark done what Moodle does not track; P-26, P-27, D-20), [plan 4](../plans/2026-12-29-today-settings-sign-in.md) (UD-18: Today as the first page, language and time zone, Ed renews its sign-in by itself; Moodle does not, see [E11](../architecture/prototype/2026-12-30-moodle-sign-in-again.md), so Unidock asks at once; P-28, D-21), [plan 5](../plans/2026-12-30-unit-material.md) (UD-19: a unit week by week, with Moodle's texts and PDFs and Ed's lessons read inside Unidock, and the material still to do on Today) and [plan 6: Ed's dates, quizzes and code, and fixing a match](../plans/2026-12-31-ed-dates-quizzes-match.md) (UD-20), signed off 2027-01-01 before a look at real quizzes and code tasks. Its part .4, fixing a match, was dropped by the owner. Dates of Ed lessons are deadlines, and lessons without one have "Mark done" (P-32). Quizzes on Ed show their questions, own answers and results. Code tasks on Ed show the last result and its feedback; the code itself stays on Ed (owner). These parts of plan 6 were tried on made-up data only.
- UD-23 is built on its branch `claude/ud-23-video-covers` and not merged: every video shows its real picture before "Play", or a cover of Unidock's own (P-37, D-23). No active plan. Last finished: [plan 8: videos, search and Student support](../plans/2027-01-01-videos-search-support.md) (UD-22), signed off 2027-01-02: lecture recordings and the videos of lessons and pages play inside Unidock, a search covers all units, and Student support has 38 links (P-36). Tried on made-up data only, and with one public YouTube video. Before it: [plan 7: grades and the course total](../plans/2027-01-01-grades-course-total.md), signed off 2027-01-01 before a look at real grades (UD-21). Built: every mark of a unit, percentages and the total so far, and new grades on Today. Tried on made-up data only.
- Every screen is drawn in its states in the [mock of all screens](../product/design-explorations/2026-12-30-all-screens-mock.html), called final by the owner, in [visual style v4](../product/design-decisions/2026-12-25-visual-style.md) (P-11), now with Unidock's own icon. The interface in Chinese is not drawn.

## Waiting on you

- UD-23: load the build from its worktree in Chrome, open "Videos" of one unit and say whether the lectures show their pictures, then what to change or that it is done. Echo360's pictures inside Unidock while signed in are the one thing not tried.
- From UD-20 to UD-22, no hurry (the course totals, the videos and the time of a sync, 9 s, were fine on 2027-01-02): compare Deadlines with Moodle, open Student support, look at the next new grade on Today, and once Ed has some again, open a finished and an open quiz and a code task you handed in beside Ed. What you find becomes a small task of its own.
- May the extension ask for one more permission, `webRequest`, only to name the site a refused PDF lies on (D-22)? Without it the page says only that Unidock may not read that site.
- May the done and read marks be tried once on your own Moodle and Ed account (P-15, P-06)? On Ed a done mark cannot be undone, on Moodle a read mark cannot. The "Mark read" button waits for it.
- Turn on private vulnerability reporting on GitHub (repo Settings, the security page): `SECURITY.md` sends people there, and it was off on 2026-12-22.
- When should v1 be ready, and how many hours a week can you give it? Dates were proposed in chat (UD-07), none decided.

## Next steps

1. Choose the next plan. Plan 8 names what is left under "Later plans", now with joining a unit on Moodle and Ed by hand. Four improvements to how we work are noted under "Still open" in the record of UD-21; the owner put them off.
2. Rerun probe E6 (exam timetable) once exams are published.
3. Before any public release: open every Student support link (P-24), ask Monash and Ed in writing, read the terms listed as not read in the terms and privacy check, and do the trademark search for the name Unidock (AU and MY; Assumptions and risks in the [intent doc](../intent/2026-12-25-intent-v4.md)).

## Recent progress records

At most 5, newest first; the full list is in the task index.

- [UD-23 Real pictures on videos before Play](2027-01-02-ud23-video-covers.md)
- [UD-22 Plan 8: videos, search and Student support](2027-01-02-ud22-videos-search-support.md)
- [UD-21 Plan 7: grades and the course total](2027-01-01-ud21-grades-course-total.md)
- [UD-20 Plan 6: Ed's dates, quizzes and code, and fixing a match](2027-01-01-ud20-ed-dates-quizzes-code.md)
- [UD-19 Plan 5: the page of a unit, its material and Ed lessons](2026-12-31-ud19-unit-material.md)
