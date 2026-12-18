# UD-03 · Auto cleanup on task sign-off

- Date: 2026-12-18
- Status: done
- Owner sign-off: "完成了" (2026-12-18)

## What was done

- Owner, 2026-12-18: "我说完成了，就直接自动push和删分支". The owner's "done" now also approves removing the task's worktree and merged local branch, with no further question.
- [AGENTS.md](../../AGENTS.md): the sign-off red line lists the cleanup.
- [planning.md](../agents/planning.md), Task lifecycle: new step 5 removes the worktree (only when it has no uncommitted or untracked changes) and deletes the branch with `git branch -d`, which refuses an unmerged branch; never `--force` or `-D`. Branches section: other worktrees and branches still need the owner's word.
- Pushing `main` on sign-off was already the rule; it did not happen at once for UD-02 because the check failed on `main` first.

## Problems met

None.

## Evidence / checks

- `python3 scripts/check.py`: passed (document-authority; repo-hygiene).

## Still open

- None.

## Next step

Decide which pre-UD-01 docs go into the public repo; then the architecture doc.
