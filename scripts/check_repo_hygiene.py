#!/usr/bin/env python3
"""Repo hygiene: what may be committed to this public repo.

Usage:
    python3 scripts/check_repo_hygiene.py

Scans what is committed or about to be: tracked files plus staged new files
(`git ls-files --cached`); stage a file (`git add`) and run the check before
committing it. Fails when a file under docs/ is neither tracked, staged nor
git-ignored: drafts live outside the repo until approved
(docs/agents/document-governance.md, Draft review), so such a file is a
document someone forgot to commit or to ask about. Fails when any scanned file
  - has a forbidden type (secrets, keys, logs, archives, browser captures);
  - contains a personal machine path, a private email address, or a token;
  - has a relative Markdown link that does not resolve, or that points at a
    git-ignored file (such a link works on this computer but breaks on GitHub).

What it cannot see: private study data written in plain words (grades,
unit codes, names). That still needs the owner's answer before committing
(docs/agents/document-governance.md, Public or private).

Exit code 0 when clean, 1 when anything is found.
"""

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SELF = Path(__file__).resolve()

FORBIDDEN_SUFFIXES = (".env", ".pem", ".key", ".pfx", ".p12", ".log", ".zip", ".har", ".sqlite", ".db")
TEXT_SUFFIXES = (".md", ".py", ".html", ".css", ".js", ".mjs", ".ts", ".tsx", ".json", ".toml", ".yml", ".yaml", ".txt", ".svg")

# Patterns are assembled from parts so this file does not match itself.
USER_PATH = re.compile(r"[a-z]:[\\/]+" + "users" + r"[\\/]", re.IGNORECASE)
APPDATA = re.compile(r"[\\/]" + "app" + r"data[\\/]", re.IGNORECASE)
TOKENS = [
    re.compile("gh" + r"[pousr]_[A-Za-z0-9]{20,}"),
    re.compile("github" + r"_pat_[A-Za-z0-9_]{20,}"),
    re.compile("sk" + r"-ant-[A-Za-z0-9_-]{20,}"),
    re.compile("ey" + r"J[A-Za-z0-9_-]{10,}\.ey" + r"J[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}"),
    re.compile("BEGIN " + r"[A-Z ]*PRIVATE KEY"),
]
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}")
ALLOWED_EMAIL_HOSTS = ("users.noreply.github.com", "anthropic.com", "example.com", "example.org")
LINK = re.compile(r"\]\(([^)\s]+)\)")


def git(*args):
    out = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True)
    return out.stdout


def files_to_commit():
    names = git("ls-files", "-z", "--cached").split("\0")
    return sorted({n for n in names if n and (ROOT / n).is_file()})


def is_ignored(path):
    rel = path.resolve().relative_to(ROOT).as_posix()
    return subprocess.run(["git", "check-ignore", "-q", "--no-index", rel], cwd=ROOT).returncode == 0


def check_text(name, text, hits):
    if USER_PATH.search(text) or APPDATA.search(text):
        hits.append(f"{name}: personal machine path")
    for pattern in TOKENS:
        if pattern.search(text):
            hits.append(f"{name}: token or private key")
            break
    for match in EMAIL.finditer(text):
        address = match.group(0)
        if not address.lower().endswith(ALLOWED_EMAIL_HOSTS):
            hits.append(f"{name}: email address")
            break


def check_links(name, text, hits):
    folder = (ROOT / name).parent
    for target in LINK.findall(text):
        target = target.split("#", 1)[0]
        if not target or "://" in target or target.startswith("mailto:"):
            continue
        path = (folder / target)
        if not path.exists():
            hits.append(f"{name}: broken link {target}")
        elif ROOT in path.resolve().parents and is_ignored(path):
            hits.append(f"{name}: link to a git-ignored file {target}")


def uncommitted_docs():
    names = git("ls-files", "-z", "--others", "--exclude-standard", "--", "docs").split("\0")
    return sorted(n for n in names if n)


def main():
    hits = [f"{name}: in docs/ but not committed or staged; commit it, or ask the owner and list it under Waiting on you"
            for name in uncommitted_docs()]
    names = files_to_commit()
    for name in names:
        path = ROOT / name
        base = Path(name).name
        if name.lower().endswith(FORBIDDEN_SUFFIXES) or base == ".env" or (base.startswith(".env.") and base != ".env.example"):
            hits.append(f"{name}: forbidden file type")
            continue
        if path.resolve() == SELF or not name.lower().endswith(TEXT_SUFFIXES):
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        check_text(name, text, hits)
        if name.endswith(".md"):
            check_links(name, text, hits)
    if hits:
        print("\n".join(hits))
        print(f"repo hygiene: {len(hits)} problem(s) in {len(names)} file(s)")
        sys.exit(1)
    print(f"ok: {len(names)} file(s) clean")


if __name__ == "__main__":
    main()
