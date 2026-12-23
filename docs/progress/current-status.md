# Current status

Updated: 2026-12-23 (UD-10 waiting for sign-off)

This records only the present, not history: at the end of a task, rewrite the affected lines instead of appending. Finished tasks are in the [task index](../plans/task-index.md) and their progress records.

## Where we are

- Project home set up (UD-01): agent rules, docs folders, task IDs. Public-repo basics (UD-02): product invariants in AGENTS.md, document index `docs/README.md`, MIT license, README (en, zh-CN), SECURITY.md; `scripts/check.py` runs document-authority and repo-hygiene. Decision documents and progress records now start with frontmatter, checked by document-authority; documents written before UD-05 stay as they are (UD-05). No stack, no app code. Remote: public GitHub repo https://github.com/Arshi117/Unidock.
- UD-04 committed the intent, product, probe-conclusion and design-reference docs, with the owner's study data taken out, and stopped `.gitignore` from hiding `docs/architecture/prototype/`. It also split the product doc (visual style and experience spec have their own files), gave architecture decisions D- IDs, and added the [terms and privacy check](../research/2026-12-19-terms-and-privacy.md): no rule read bans v1 by name, none clearly allows it. P-10's keep-alive stays (owner: no bypass); Monash is to be asked about it before a public release. On 2026-12-22 the owner confirmed changed scope: Ed staff announcements are in, and the student's own done and read marks sync with Moodle and Ed (R-09, P-14, P-15), based on probe E7.
- UD-07 adds P-16 to P-22 ([product v2](../product/2026-12-22-product-v2.md)): time zones, account change, units the student sorts into "This semester" and "Completed", storage, unread dates, a check after every sync that fetches missing items again, and a problem report the student copies. Probe E8 checked Moodle's dates on the real site. Test data rules are in [validation](../agents/validation.md).
- Since UD-09 every product decision needs a record against the hard gates, and a finished document is never edited, only replaced by a new version; the check command enforces both. [Product v2](../product/2026-12-22-product-v2.md), with hard gates H-01 to H-08, and [experience spec v2](../product/exp-spec/2026-12-22-v2-screens.md) are approved, and [intent v2](../intent/2026-12-23-intent-v2.md) is confirmed; they replace the v1 files. R-15 to R-17 replace R-05a, R-05c and R-14: completed and hidden units are left out.
- Design is the current stage. The owner picked the layout of Today (S-03), drawn in the [Today mock](../product/design-explorations/2026-12-23-today-mock.html), and approved [visual style v2](../product/design-decisions/2026-12-23-visual-style.md) (P-11): a side panel with sources and a grouped menu, and a soft press. The other eight screens have no mock yet.

## Waiting on you

- Is UD-10 (Today layouts) done? Its branch `claude/ud-10-today-layouts` is committed, not merged.
- May the done and read marks be tried once on your own Moodle and Ed account (P-15, P-06)? On Ed it may not be reversible.
- Turn on private vulnerability reporting on GitHub (repo Settings, the security page): `SECURITY.md` sends people there, and it was off on 2026-12-22.
- When should v1 be ready, and how many hours a week can you give it? Dates were proposed in chat (UD-07), none decided.

## Next steps

1. Finish the design (product-design): mocks of the other screens (S-01, S-02, S-04 to S-09) and of the remaining states of Today, light and dark, in the style of the Today mock, until the owner calls them final.
2. Only then choose the simplest stack that keeps the promises and can build those mocks, in `docs/architecture/` (system-architecture); scaffold it, add its checks to `scripts/check.py`, and make the made-up test data set before the first feature. Rerun probe E6 (exam timetable) once exams are published.
3. Before any public release: ask Monash and Ed in writing, read the terms listed as not read in the terms and privacy check, and do the trademark search for the name Unidock (AU and MY; Assumptions and risks in the [intent doc](../intent/2026-12-23-intent-v2.md)).

## Recent progress records

At most 5, newest first; the full list is in the task index.

- [UD-10 Today layouts](2026-12-23-ud10-today-layouts.md)
- [UD-09 Hard-gate records](2026-12-22-ud09-hard-gate-records.md)
- [UD-08 Design before architecture](2026-12-22-ud08-design-before-architecture.md)
- [UD-07 Daily use and sync check](2026-12-22-ud07-daily-use-and-sync-check.md)
- [UD-06 Fix outdated lines](2026-12-22-ud06-fix-outdated-lines.md)
