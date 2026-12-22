# Current status

Updated: 2026-12-22 (UD-07 in progress)

This records only the present, not history: at the end of a task, rewrite the affected lines instead of appending. Finished tasks are in the [task index](../plans/task-index.md) and their progress records.

## Where we are

- Project home set up (UD-01): agent rules, docs folders, task IDs. Public-repo basics (UD-02): product invariants in AGENTS.md, document index `docs/README.md`, MIT license, README (en, zh-CN), SECURITY.md; `scripts/check.py` runs document-authority and repo-hygiene. Decision documents and progress records now start with frontmatter, checked by document-authority; documents written before UD-05 stay as they are (UD-05). No stack, no app code. Remote: public GitHub repo https://github.com/Arshi117/Unidock.
- UD-04 committed the intent, product, probe-conclusion and design-reference docs, with the owner's study data taken out, and stopped `.gitignore` from hiding `docs/architecture/prototype/`. It also split the product doc (visual style and experience spec have their own files), gave architecture decisions D- IDs, and added the [terms and privacy check](../research/2026-12-19-terms-and-privacy.md): no rule read bans v1 by name, none clearly allows it. P-10's keep-alive stays (owner: no bypass); Monash is to be asked about it before a public release. On 2026-12-22 the owner confirmed changed scope: Ed staff announcements are in, and the student's own done and read marks sync with Moodle and Ed (R-09, P-14, P-15), based on probe E7.
- UD-07 adds P-16 to P-22 ([product v1, daily use](../product/2026-12-22-product-v1-daily-use.md)): time zones, account change, units the student sorts into "This semester" and "Completed", storage, unread dates, a check after every sync that fetches missing items again, and a problem report the student copies. Probe E8 checked Moodle's dates on the real site. Test data rules are in [validation](../agents/validation.md).

## Waiting on you

- May the done and read marks be tried once on your own Moodle and Ed account (P-15, P-06)? On Ed it may not be reversible.
- UD-07 (daily-use decisions P-16 to P-22): committed on its branch; say whether it is done.

## Next steps

1. Choose the simplest stack that keeps the product promises, in `docs/architecture/` (system-architecture); then scaffold it and add its checks to `scripts/check.py`.
2. Make the made-up test data set before the first feature. Rerun probe E6 (exam timetable) once exams are published.
3. Before any public release: ask Monash and Ed in writing, and read the terms listed as not read in the terms and privacy check.

## Recent progress records

At most 5, newest first; the full list is in the task index.

- [UD-07 Daily use and sync check](2026-12-22-ud07-daily-use-and-sync-check.md)
- [UD-05 Doc frontmatter](2026-12-22-ud05-doc-frontmatter.md)
- [UD-04 Commit pre-init docs](2026-12-18-ud04-commit-pre-init-docs.md)
- [UD-03 Auto cleanup on sign-off](2026-12-18-ud03-auto-cleanup-on-signoff.md)
- [UD-02 Repo hygiene and public files](2026-12-18-ud02-repo-hygiene-and-public-files.md)
