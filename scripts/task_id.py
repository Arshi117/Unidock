#!/usr/bin/env python3
"""Claim the next UD-NN task ID.

Usage:
    python3 scripts/task_id.py claim --title "Intent doc v1" --slug intent [--branch-prefix claude]

Run it from the main checkout while on branch `main`. It appends one row to
docs/plans/task-index.md, commits only that file on `main`, then creates the
branch `<branch-prefix>/ud-<NN>-<slug>` in a new worktree at
.claude/worktrees/ud-<NN>-<slug>. The main checkout stays on `main`, so
sessions working in parallel never switch each other's files; the task's
session works inside its worktree.
"""

import argparse
import datetime
import re
import subprocess
import sys
from pathlib import Path

TASK_PREFIX = "UD"  # fixed at project init; never change it after the first claim
INDEX_REL = "docs/plans/task-index.md"
WORKTREES_REL = ".claude/worktrees"
ROW_ID = re.compile(r"^\|\s*" + re.escape(TASK_PREFIX) + r"-(\d{2,})\s*\|")
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
BRANCH_PREFIX = re.compile(r"^[A-Za-z0-9._-]+$")
NEW_STATUS = "in progress"


def git(*args, cwd=None):
    result = subprocess.run(
        ["git", *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8"
    )
    if result.returncode != 0:
        fail(f"git {' '.join(args)} failed: {result.stderr.strip()}")
    return result.stdout.strip()


def fail(message):
    print(f"error: {message}", file=sys.stderr)
    sys.exit(1)


def claim(args):
    if not SLUG.match(args.slug):
        fail("slug must be lowercase words joined by hyphens, e.g. intent-doc")
    if not BRANCH_PREFIX.match(args.branch_prefix):
        fail("branch prefix may contain only letters, digits, '.', '_' and '-'")
    title = " ".join(args.title.split()).replace("|", "/")
    if not title:
        fail("title must not be empty")

    root = Path(git("rev-parse", "--show-toplevel"))
    branch = git("rev-parse", "--abbrev-ref", "HEAD", cwd=root)
    if branch != "main":
        fail(f"run claim on branch main (current: {branch}) so the claim is visible to every session")
    if git("status", "--porcelain", "--", INDEX_REL, cwd=root):
        fail(f"{INDEX_REL} has uncommitted changes; commit or discard them first")

    index = root / INDEX_REL
    if not index.is_file():
        fail(f"{INDEX_REL} not found")
    with open(index, encoding="utf-8", newline="") as f:
        text = f.read()

    numbers = []
    for line in text.splitlines():
        match = ROW_ID.match(line)
        if match:
            numbers.append(int(match.group(1)))
    if not numbers:
        fail(f"no {TASK_PREFIX}-NN rows found in {INDEX_REL}")
    number = max(numbers) + 1
    task_id = f"{TASK_PREFIX}-{number:02d}"
    short = f"{TASK_PREFIX.lower()}-{number:02d}-{args.slug}"
    new_branch = f"{args.branch_prefix}/{short}"

    if git("branch", "--list", new_branch, cwd=root):
        fail(f"branch {new_branch} already exists")
    worktree = root / WORKTREES_REL / short
    if worktree.exists():
        fail(f"{worktree.relative_to(root).as_posix()} already exists")

    newline = "\r\n" if "\r\n" in text else "\n"
    if not text.endswith(newline):
        text += newline
    today = datetime.date.today().isoformat()
    text += f"| {task_id} | {title} | `{new_branch}` | {today} | {NEW_STATUS} |{newline}"
    with open(index, "w", encoding="utf-8", newline="") as f:
        f.write(text)

    git("commit", "--quiet", "-m", f"{task_id}: Claim task ID ({args.slug})", "--", INDEX_REL, cwd=root)
    git("worktree", "add", "--quiet", "-b", new_branch, str(worktree), "main", cwd=root)
    print(f"claimed  {task_id}")
    print(f"branch   {new_branch}")
    print(f"worktree {worktree}")


def main():
    parser = argparse.ArgumentParser(description=f"Claim {TASK_PREFIX}-NN task IDs.")
    sub = parser.add_subparsers(dest="command", required=True)
    claim_parser = sub.add_parser("claim", help="claim the next task ID and create its branch")
    claim_parser.add_argument("--title", required=True, help="short task title")
    claim_parser.add_argument("--slug", required=True, help="lowercase-hyphenated short name")
    claim_parser.add_argument("--branch-prefix", default="claude", help="branch prefix (default: claude)")
    args = parser.parse_args()
    if args.command == "claim":
        claim(args)


if __name__ == "__main__":
    main()
