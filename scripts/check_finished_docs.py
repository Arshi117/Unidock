#!/usr/bin/env python3
"""Check that the words of a finished document are never changed or removed.

Usage:
    python3 scripts/check_finished_docs.py

Covers the Markdown files in FOLDERS, folder READMEs and current-status.md
aside. A document is finished when its frontmatter status is in FINISHED, or
when it has no frontmatter (written before the frontmatter rule, or research).

For each covered file that differs from `main`, it takes the first finished
version, on `main` or in this branch's commits, and compares it with the file
now. Only this may differ:
- marking the document superseded: `status:` (to another finished status) and
  `superseded_by:` in frontmatter, or a line that starts with
  `> Superseded by [` in a document without it;
- in GROWING folders, new lines below the frontmatter, when they hold a
  decision ID that the document did not have (`D-19`): a small change is a new
  decision that names the one it replaces.
Blank lines are ignored. A finished document may not be deleted or moved
either. The rule: docs/agents/document-governance.md, Finished documents.

On `main` itself only changes not committed yet can be seen.
Exit code 0 when all checks pass, 1 otherwise.
"""

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FOLDERS = ["docs/intent", "docs/product", "docs/architecture", "docs/research", "docs/progress"]
GROWING = ("docs/product/", "docs/architecture/")
SKIP_NAMES = {"README.md", "current-status.md"}
FINISHED = {"confirmed", "compiled", "approved", "accepted", "superseded",
            "supports", "refutes", "inconclusive", "done"}
MARK = re.compile(r"^> Superseded by \[")
DECISION = re.compile(r"\b[A-Z]{1,4}-\d{2,}\b")


def git(*args, stdin=None):
    return subprocess.run(["git", *args], cwd=ROOT, input=stdin, capture_output=True)


def split(text):
    """Return (status or None without frontmatter, the lines that must not change)."""
    lines = [line.rstrip() for line in text.lstrip("\ufeff").splitlines()]
    if not lines or lines[0] != "---" or "---" not in lines[1:]:
        return None, [line for line in lines if line and not MARK.match(line)]
    end = lines.index("---", 1)
    status, kept = "", []
    for line in lines[1:end]:
        if line.startswith("status:"):
            status = line.split(":", 1)[1].strip().strip("'\"")
        elif not line.startswith("superseded_by:"):
            kept.append(line)
    return status, [line for line in kept + ["---"] + lines[end + 1:] if line]


def is_finished(text):
    status = split(text)[0]
    return status is None or status in FINISHED


def added(before, after):
    """Return the lines that `after` has more, or None when one of `before` is changed, moved or gone."""
    rest, new = iter(after), []
    for line in before:
        for other in rest:
            if other == line:
                break
            new.append(other)
        else:
            return None
    return new + list(rest)


def problem(versions, now, may_grow):
    """versions: earlier texts, oldest first; now: the text on disk, or None when the file is gone."""
    first = next((text for text in versions if is_finished(text)), None)
    if first is None:
        return None
    if now is None:
        return "a finished document was deleted or moved"
    if not is_finished(now):
        return f"a finished document went back to '{split(now)[0]}'"
    before, after = split(first)[1], split(now)[1]
    if before == after:
        return None
    if not may_grow:
        return "a finished document was edited"
    body = before.index("---") + 1 if "---" in before and split(first)[0] is not None else 0
    new = added(before[body:], after[body:]) if before[:body] == after[:body] else None
    if new is None:
        return "words of a finished document were changed, moved or removed"
    if not set(DECISION.findall("\n".join(new))) - set(DECISION.findall("\n".join(before))):
        return "something was added to a finished document without a new decision ID"
    return None


def blobs(specs):
    """Return the text of each `commit:path`, None where it does not exist, with one git call."""
    out = git("cat-file", "--batch", stdin="".join(f"{s}\n" for s in specs).encode("utf-8")).stdout
    texts, at = [], 0
    for _ in specs:
        end = out.index(b"\n", at)
        header, at = out[at:end], end + 1
        if header.endswith(b" missing"):
            texts.append(None)
            continue
        size = int(header.rsplit(b" ", 1)[1])
        texts.append(out[at:at + size].decode("utf-8", errors="replace"))
        at += size + 1
    return texts


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if git("rev-parse", "--verify", "-q", "HEAD").returncode != 0:
        print("ok: no commit yet, nothing is finished")
        return
    found = git("merge-base", "HEAD", "main")
    if found.returncode != 0:
        print("FAIL no common commit with a local branch named main, so nothing can be compared")
        sys.exit(1)
    base = found.stdout.decode().strip()
    changed = git("diff", "-z", "--name-only", "--no-renames", base, "--", *FOLDERS)
    names = [n for n in changed.stdout.decode("utf-8").split("\0")
             if n.endswith(".md") and n.rsplit("/", 1)[-1] not in SKIP_NAMES]
    failures = []
    if names:
        commits = [base] + git("rev-list", "--reverse", f"{base}..HEAD").stdout.decode().split()
        texts = blobs([f"{commit}:{name}" for name in names for commit in commits])
        for i, name in enumerate(names):
            versions = [t for t in texts[i * len(commits):(i + 1) * len(commits)] if t is not None]
            path = ROOT / name
            now = path.read_text(encoding="utf-8-sig") if path.is_file() else None
            found_problem = problem(versions, now, name.startswith(GROWING))
            if found_problem:
                failures.append(f"{name}: {found_problem}; restore it and see Finished documents in docs/agents/document-governance.md")
    for failure in failures:
        print(f"FAIL {failure}")
    if failures:
        sys.exit(1)
    print(f"ok: {len(names)} changed document(s), no words of a finished one changed")


if __name__ == "__main__":
    main()
