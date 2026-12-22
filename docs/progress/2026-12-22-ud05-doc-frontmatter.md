---
type: progress
status: done
date: 2026-12-22
task: UD-05
scope: Adopt the doc frontmatter standard from the init-project skill and enforce it in the doc check
topics: [docs, frontmatter, checks]
---

# UD-05 · Adopt doc frontmatter standard

- Owner sign-off: "完成" (2026-12-22)

## What was done

- [document-governance.md](../agents/document-governance.md): new section "Frontmatter", copied from the init-project skill template: keys, the type and status table, the quoted pointer line for partial changes, the progress record heading. Adapted to this repo: the table names `docs/product/` subfolders (design decisions: product; experience specs: product-spec), drops `docs/decisions` (this repo has none), says pre-UD-05 documents sit in a shrinking baseline, and the last line points at this repo's own Maintaining agent docs test.
- [planning.md](../agents/planning.md): a progress record starts with that frontmatter and heading, its `status` follows the task index; on sign-off its frontmatter `status` changes too.
- [validation.md](../agents/validation.md): one line under document-authority for the new check.
- `scripts/verify_ai_document_authority.py`: check 7 copied from the skill (FRONTMATTER_* constants, parse_frontmatter, task_ids, frontmatter_failures) plus the FENCE change in references(), so the example in a fenced block is not read as a link. Only difference from the skill: no `decisions` folder. FRONTMATTER_BASELINE lists 10 files.
- Owner, 2026-12-22, on starting before UD-04 is merged: "现在就开始". So the baseline already lists the documents UD-04 adds, and the standard is adopted unchanged; existing documents keep their inline `State:` / `Status:` lines.

## Problems met

- Problem: the repo already marks status with an inline line (`- Date: … · State: **confirmed**`), the probe doc holds about 10 experiments with mixed verdicts, and `docs/README.md` uses "Status" for canonical / historical / reference.
  - Status: solved.
  - How it was solved: shown to the owner before starting; existing documents go into the baseline unedited, `docs/README.md` is left alone.
- Problem: UD-04 (in progress) edits the same three agent docs and adds the documents the baseline must cover.
  - Status: open.
  - How it was solved: baseline lists UD-04's paths ahead of time; whichever task merges second resolves the conflict in the agent docs and current status. If UD-04 renames its progress record at completion, its baseline entry must follow.

## Evidence / checks

- `python3 scripts/check.py`: passed (document-authority 66 references in 5 files; repo-hygiene).
- Check 7 run against the UD-04 worktree and the main checkout: every failing file there is in the baseline.
- Check 7 on sample files in the scratchpad: a valid record passes; missing frontmatter, a wrong status for the type, a date differing from the file name, an unknown task, `topics` not a list and a missing `supersedes` target each fail.

## Still open

- Whether to backfill frontmatter into the 10 baseline files (owner's call).
- Merge order with UD-04.

## Next step

Owner decides on backfill; after UD-04 and UD-05 are both merged, run the check on `main`.
