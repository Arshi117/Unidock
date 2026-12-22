# UD-01 · Project init

- Date: 2026-12-17
- Status: done
- Owner sign-off: "完成了" (2026-12-18)

## What was done

- Set up the project home with the init-project skill: [AGENTS.md](../../AGENTS.md) (red lines and routes), `CLAUDE.md` (imports AGENTS.md), `.gitignore`, the [project profile](../agents/project-profile.md), [planning](../agents/planning.md), [validation](../agents/validation.md) and [document governance](../agents/document-governance.md) rules, the [task index](../plans/task-index.md), [current status](current-status.md), and one README per docs folder.
- Task-ID prefix `UD`, chosen by the owner.
- Scripts: `scripts/check.py` is the one check command (today it runs the doc check, `scripts/verify_ai_document_authority.py`); `scripts/task_id.py` claims task IDs.

## Problems met

- The rendered `.gitignore` rule `prototype/` ignores both the root experiment-code folder and `docs/architecture/prototype/`, where probe conclusions live. Owner, 2026-12-18: "都忽略". So the probe doc `docs/architecture/prototype/2026-12-17-lms-access.md` stays local only: no history, no GitHub copy, and links to it from other docs will not open on GitHub. Reversed in UD-04: the rule became `/prototype/` (root only) and the probe doc is committed.

## Evidence / checks

- `python3 scripts/check.py` before the first commit: passed (document-authority: 58 references checked in 5 files).

## Still open

- No stack or app code yet. Remote: public GitHub repo https://github.com/Arshi117/Unidock (origin). The intent, product and probe docs written before UD-01 stay uncommitted until the owner decides.

## Next step

The intent doc (R-01 to R-14, confirmed) and product doc (P-01 to P-13, approved) were written before UD-01 and are not committed. Next: decide which of them go into this public repo (they hold probe details and the owner's study data), then write the architecture doc (system-architecture), each in a task claimed with `scripts/task_id.py`.
