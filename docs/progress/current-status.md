# Current status

Updated: 2026-12-18 (UD-03: auto cleanup on sign-off)

This records only the present, not history: at the end of a task, rewrite the affected lines instead of appending. Finished tasks are in the [task index](../plans/task-index.md) and their progress records.

## Where we are

- Project home set up (UD-01): agent rules, docs folders, task IDs. Public-repo basics (UD-02): product invariants in AGENTS.md, document index `docs/README.md`, MIT license, README (en, zh-CN), SECURITY.md; `scripts/check.py` runs document-authority and repo-hygiene. No stack, no app code. Remote: public GitHub repo https://github.com/Arshi117/Unidock. The intent, product and probe docs written before UD-01 are in `docs/` but not committed yet.

## Waiting on you

- Whether UD-03 is done (branch `claude/ud-03-auto-cleanup-on-signoff`, not merged).

## Next steps

1. Decide which pre-UD-01 docs go into this public repo: intent (R-01 to R-14, confirmed), product (P-01 to P-13, approved), design references. The probe doc stays local (owner: "都忽略").
2. Choose the simplest stack that keeps the product promises, in `docs/architecture/` (system-architecture); then scaffold it and add its checks to `scripts/check.py`.
3. Rerun probe E6 (exam timetable) once exams are published, likely January 2027.

## Recent progress records

At most 5, newest first; the full list is in the task index.

- [UD-03 Auto cleanup on sign-off](2026-12-18-ud03-auto-cleanup-on-signoff.md)
- [UD-02 Repo hygiene and public files](2026-12-18-ud02-repo-hygiene-and-public-files.md)
- [UD-01 Project init](2026-12-17-ud01-project-init.md)
