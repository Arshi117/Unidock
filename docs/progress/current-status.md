# Current status

Updated: 2026-12-30 (UD-18 built)

This records only the present, not history: at the end of a task, rewrite the affected lines instead of appending. Finished tasks are in the [task index](../plans/task-index.md) and their progress records.

## Where we are

- Project home set up (UD-01): agent rules, docs folders, task IDs. Public-repo basics (UD-02): product invariants in AGENTS.md, document index `docs/README.md`, MIT license, README (en, zh-CN), SECURITY.md; `scripts/check.py` runs document-authority and repo-hygiene. Decision documents and progress records now start with frontmatter, checked by document-authority; documents written before UD-05 stay as they are (UD-05). Remote: public GitHub repo https://github.com/Arshi117/Unidock.
- UD-04 committed the intent, product, probe-conclusion and design-reference docs, with the owner's study data taken out, and stopped `.gitignore` from hiding `docs/architecture/prototype/`. It also split the product doc (visual style and experience spec have their own files), gave architecture decisions D- IDs, and added the [terms and privacy check](../research/2026-12-19-terms-and-privacy.md): no rule read bans v1 by name, none clearly allows it. P-10's keep-alive stays (owner: no bypass); Monash is to be asked about it before a public release. On 2026-12-22 the owner confirmed changed scope: Ed staff announcements are in, and the student's own done and read marks sync with Moodle and Ed (R-09, P-14, P-15), based on probe E7.
- UD-07 adds P-16 to P-22 ([product v4](../product/2026-12-25-product-v4.md)): time zones, account change, units the student sorts into "This semester" and "Completed", storage, unread dates, a check after every sync that fetches missing items again, and a problem report the student copies or opens on GitHub. Probe E8 checked Moodle's dates on the real site. Test data rules are in [validation](../agents/validation.md).
- Since UD-09 every product decision needs a record against the hard gates, and the words of a finished document never change: since UD-16 a small change is a new decision in it, a large one a new version; the check command enforces both. In force: [intent v4](../intent/2026-12-25-intent-v4.md) (R-01 to R-19, confirmed), [product v4](../product/2026-12-25-product-v4.md) (P-01 to P-29, H-01 to H-08) and [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md), both approved.
- Unidock becomes a browser extension only, with no website and no server (owner, 2026-12-25, UD-12). [Architecture v1](../architecture/2026-12-25-architecture-v1.md) (D-01 to D-21) is accepted. Two experiments support the form in Chrome: videos (E9) and background reading (E10).
- Finished plan: [Development plan 1: deadlines first](../plans/2026-12-25-deadlines-first.md), approved 2026-12-25 (UD-13). Five tasks, one after another, built as UD-14. All five are built and passed by the owner: a sync reads the calendar and every unit's assignment and quiz lists, compares their dates, and sorts them into doubtful, coming, past, without a date and done. Unidock syncs every 30 minutes and on opening, goes on after an interruption, reads again what failed, and shows on its icon what is due in the next 7 days, or "?". The Deadlines page is as in the mock, by day and by night (version 0.5.0). `python3 scripts/check.py` also checks the code, the screens in Edge, the build and the permissions.
- Finished plan: [Development plan 2: announcements, and only this semester's units](../plans/2026-12-27-announcements.md), approved and built 2026-12-27 (UD-15). Units are sorted into "This semester" and "Completed"; Ed is connected; one page shows the staff announcements of Moodle and Ed, with filters; the icon adds unread ones to what is due.
- Finished plan: [Development plan 3: work with a mark leaves Overdue](../plans/2026-12-29-marks-and-done.md), approved and built 2026-12-29 (UD-17). After a deadline, a mark above 0 on Moodle's grade page counts as done, and the student can mark done what Moodle does not track, overdue quizzes and assignments included (P-26, P-27, D-20).
- Active plan: UD-18, [Development plan 4: Today, two settings, and signing in again by itself](../plans/2026-12-29-today-settings-sign-in.md), approved 2026-12-29. Five tasks: .2 to .5 are built (Ed connects and renews its sign-in by itself, in a tab behind; Settings with the language, English or 简体中文, and with the time zone; Today as the first page). .1 (Moodle signs in again by itself) is dropped, because Monash asked in [experiment E11](../architecture/prototype/2026-12-30-moodle-sign-in-again.md), and Unidock asks at once instead (P-28, D-21). The screens are filled in step by step until they equal the mock.
- Every screen is drawn in its states in the [mock of all screens](../product/design-explorations/2026-12-30-all-screens-mock.html), called final by the owner, in [visual style v4](../product/design-decisions/2026-12-25-visual-style.md) (P-11), now with Unidock's own icon. The interface in Chinese is not drawn.

## Waiting on you

- May the done and read marks be tried once on your own Moodle and Ed account (P-15, P-06)? On Ed a done mark cannot be undone, on Moodle a read mark cannot. The "Mark read" button waits for it.
- Is UD-18 (plan 4) done? What was not checked stands in its [progress record](2026-12-30-ud18-today-settings-sign-in.md).
- Turn on private vulnerability reporting on GitHub (repo Settings, the security page): `SECURITY.md` sends people there, and it was off on 2026-12-22.
- When should v1 be ready, and how many hours a week can you give it? Dates were proposed in chat (UD-07), none decided.

## Next steps

1. After your sign-off on UD-18: write development plan 5, the page of a unit with its material by week and Ed lessons, and "New materials" on Today.
2. Rerun probe E6 (exam timetable) once exams are published.
3. Before any public release: open every Student support link (P-24), ask Monash and Ed in writing, read the terms listed as not read in the terms and privacy check, and do the trademark search for the name Unidock (AU and MY; Assumptions and risks in the [intent doc](../intent/2026-12-25-intent-v4.md)).

## Recent progress records

At most 5, newest first; the full list is in the task index.

- [UD-18 Plan 4: Today, language and time zone, signing in again by itself](2026-12-30-ud18-today-settings-sign-in.md)
- [UD-17 Plan 3: work with a mark leaves Overdue](2026-12-29-ud17-marks-and-done.md)
- [UD-16 Show Moodle's pictures that lie on its file store](2026-12-29-ud16-moodle-pictures.md)
- [UD-15 Plan 2: announcements and this semester's units](2026-12-27-ud15-announcements.md)
- [UD-14 Build plan 1: deadlines first](2026-12-27-ud14-build-deadlines-first.md)
