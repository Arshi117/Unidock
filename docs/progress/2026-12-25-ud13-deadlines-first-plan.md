---
type: progress
status: done
date: 2026-12-25
task: UD-13
scope: The first development plan, from an empty repository to a Deadlines page fed by the owner's own Moodle
topics: [plan, deadlines, moodle, scaffold]
---

# UD-13 · Development plan 1: deadlines first

## What was done

- [Development plan 1](../plans/2026-12-25-deadlines-first.md): five tasks, one after another. Scaffold; read Moodle's calendar; nothing missing, nothing wrong; sync by itself; the Deadlines page as designed. Each says where it stands, what it waits for, its files, its change, when it is done, how it is checked and whether it can run beside another.
- Approved by the owner: "批准计划" (2026-12-25), for the second draft.
- Decided with it: Deadlines is built before Today; made-up test data is written task by task ([validation](../agents/validation.md)); a plan whose tasks follow one another runs under one ID with numbered parts ([planning](../agents/planning.md)).
- The [document index](../README.md) and [current status](current-status.md) name the plan.
- Owner sign-off: "UD-13 完成" (2026-12-25)

## Problems met

- Problem: the first draft, already approved, built the whole page with made-up data before reading anything real, gave each task its own branch, and called tasks parallel that change the same folders. The owner asked whether the split made sense.
  - Status: solved.
  - How it was solved: the plan was split again before anything was written into `docs/`. Real dates now come right after the scaffold, the finished look comes last, and all tasks share one branch with one commit each. The owner approved the new draft.

## Evidence / checks

- `python3 scripts/check.py`: all 4 checks passed (2026-12-25).
- By script: every link in the plan leads to a file, every P-, D-, S- and G-ID in it exists in the documents in force, and each task has all seven points.
- Not checked: whether the tasks are the right size. Building shows it.

## Still open

- Whether Moodle's assignment list says "submitted" is not known; task .3 looks first.
- Whether WXT 0.21 works with TypeScript 7 is not proven; task .1 tries it first.

## Next step

Claim a task ID and build task .1, the scaffold.
