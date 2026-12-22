# Current status

Updated: 2026-12-22 (UD-05 in progress)

This records only the present, not history: at the end of a task, rewrite the affected lines instead of appending. Finished tasks are in the [task index](../plans/task-index.md) and their progress records.

## Where we are

- Project home set up (UD-01): agent rules, docs folders, task IDs. Public-repo basics (UD-02): product invariants in AGENTS.md, document index `docs/README.md`, MIT license, README (en, zh-CN), SECURITY.md; `scripts/check.py` runs document-authority and repo-hygiene. Decision documents and progress records now start with frontmatter, checked by document-authority (UD-05). No stack, no app code. Remote: public GitHub repo https://github.com/Arshi117/Unidock. The intent, product and probe docs written before UD-01 are in `docs/` but not committed yet.

## Waiting on you

- UD-05 (doc frontmatter) on branch `claude/ud-05-doc-frontmatter`, not merged: sign-off, and whether to backfill frontmatter into the 10 baseline files.

## Next steps

1. Decide which pre-UD-01 docs go into this public repo: intent (R-01 to R-14, confirmed), product (P-01 to P-13, approved), design references. The probe doc stays local (owner: "都忽略").
2. Choose the simplest stack that keeps the product promises, in `docs/architecture/` (system-architecture); then scaffold it and add its checks to `scripts/check.py`.
3. Rerun probe E6 (exam timetable) once exams are published, likely January 2027.

## Recent progress records

At most 5, newest first; the full list is in the task index.

- [UD-05 Doc frontmatter](2026-12-22-ud05-doc-frontmatter.md)
- [UD-03 Auto cleanup on sign-off](2026-12-18-ud03-auto-cleanup-on-signoff.md)
- [UD-02 Repo hygiene and public files](2026-12-18-ud02-repo-hygiene-and-public-files.md)
- [UD-01 Project init](2026-12-17-ud01-project-init.md)
