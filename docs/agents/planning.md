# Planning

How a task runs: its ID, branch, commits, progress record and the current-status snapshot. AGENTS.md links here for any task work.

## Task IDs and commits

- Task IDs are `UD-NN`, two digits, sequential. UD-01 is project init. Never infer the next number from branches or the index; claim it (below) before first use.
- Commit locally at each checkpoint, message `UD-NN: <summary>`.
- A plan whose tasks follow one another runs under one ID, on one branch: its tasks are `UD-NN.1`, `UD-NN.2` and so on, and each gets its own commit, `UD-NN.1: <summary>` (owner, 2026-12-25, UD-13). The numbers are never reused or reordered. Only the `UD-NN` is claimed.

## Claiming a task ID

- Command: `python3 scripts/task_id.py claim --title "<short title>" --slug <short-name> [--branch-prefix <prefix>]`
- Run it from the main checkout while on branch `main`; it refuses to run on any other branch, so every session sees the claim.
- What it does: appends a row to `docs/plans/task-index.md` (ID, title, branch, date, status `in progress`), commits only that file on `main` with message `UD-NN: Claim task ID (<slug>)`, then creates the branch `<branch-prefix>/ud-NN-<slug>` in a new worktree at `.claude/worktrees/ud-NN-<slug>` (ignored by git). The main checkout stays on `main`.
- `--branch-prefix` defaults to `claude`. Slugs are lowercase words joined by hyphens.
- The index is the only source of task numbers. A row's status changes only as Task lifecycle below says; never edit its ID or branch.

## Task lifecycle

A task is done only when the owner says so; saying so also approves merging it into `main`, pushing `main` once a remote exists, and removing the task's worktree and merged local branch. Do all of it without asking again.

- Statuses: `in progress` and `done`. Approving a draft, confirming R items, approving a merge or a commit is not sign-off.
- When the requested work is finished: commit locally, then ask the owner one question with two answers: keep changing, or the task is done. Do not mark it done, merge it or push it before the answer.
- On "done" (for example "完成", "UD-NN 完成", "done"), in order:
  1. Set the status to `done` in the task index, the progress record (its frontmatter `status`, plus an "Owner sign-off" line quoting the owner's words) and current status; commit.
  2. If `origin/main` has commits `main` lacks, merge it into `main`. Then merge the task branch into `main`, as a merge commit when it cannot fast-forward.
  3. Run the checks in [validation.md](validation.md) on `main`.
  4. If a remote exists, push `main` to `origin`. Push nothing else.
  5. Clean up: if the task's worktree has no uncommitted or untracked changes, `git worktree remove <path>`; then `git branch -d <task branch>` (`-d` refuses an unmerged branch). A task done on `main` itself has neither.
  6. Tell the owner what was merged and pushed (the commit range, and any commits from other tasks that went with it) and what was removed.
- Stop and ask instead of going on when a merge conflicts outside the task index and current status, a check fails, the push is rejected, or the worktree has uncommitted changes or the branch will not delete with `-d`. Never force a removal (`--force`, `-D`).
- Do not commit after the push only to record it; the remote is the evidence.
- Every other push (a task branch, deleting a remote branch, force push) still needs the owner's explicit approval each time.

## Branches

- One branch per task, named by the claim command.
- Merge `origin/main` into an in-flight branch to pick up new work; do not rebase it.
- One worktree per task, made by the claim command; the task's work, checks and commits happen inside it. It sits inside the repo folder, so the Claude app's file pane can open its files.
- The main checkout stays on `main`: several sessions share it, and switching its branch changes the files every one of them sees. Use it only to claim IDs and to merge a done task (Task lifecycle). If it is not on `main` or has uncommitted changes, ask the owner instead of switching it.
- A change to AGENTS.md or `docs/agents/` made in a task's worktree reaches other sessions only after that branch is merged into `main`; say so when such a change matters now.
- A task's worktree and branch are removed only as step 5 of Task lifecycle; removing any other worktree or branch needs the owner's word.

## Current status

`docs/progress/current-status.md` is a snapshot of now, not a log. History lives in `docs/plans/task-index.md` and the progress records.

- Sections, in this order: Where we are (stage, key state, active plan), Waiting on you (only items still open: unmerged branches, drafts, pending confirmations), Next steps (at most 3), Recent progress records (at most 5, newest first).
- A question only the owner can answer (a choice, an approval, whether a file goes public) is listed under Waiting on you, never only under Next steps.
- At the end of a task, rewrite the lines the task affects; never append a line per task. Remove an item once it is done and no longer shapes what comes next: its progress record keeps the details.
- Limits: at most 30 non-blank lines. `scripts/verify_ai_document_authority.py` enforces the line limit and the counts above.

## Progress records

Every task ends with a progress record `docs/progress/YYYY-MM-DD-udNN-<short-name>.md` (completion date, kebab-case name). Owner-facing. It starts with the frontmatter and first heading in [document-governance.md](document-governance.md) (Frontmatter); its `status` follows the task index. Sections, in this order:

- What was done — what was done, with links.
- Problems met — every problem met during the task, even ones solved on the spot. One block each:
  - Problem: what went wrong.
  - Status: solved / open.
  - How it was solved: the method, or what was tried.
  Write "None" when there were none.
- Evidence / checks — checks run and their result; checks not run.
- Still open — open items.
- Next step — the next step.

## Recoveries

A recovery found during a task (a workaround, a fix for a broken tool or environment) goes into the doc that owns that area, not only into the task's progress record. Record which doc it went to in the progress record.
