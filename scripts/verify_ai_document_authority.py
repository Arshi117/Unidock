#!/usr/bin/env python3
"""Check that agent guidance points at files that exist.

Usage:
    python3 scripts/verify_ai_document_authority.py

Checks:
1. Every relative Markdown link and every backticked repo path (one that
   contains '/' and ends with '/' or a file extension) in AGENTS.md, DESIGN.md
   (when it exists), docs/agents/*.md and docs/design/*.md exists. Links
   resolve from the file's folder; backticked paths resolve from the repo root.
2. CLAUDE.md contains only the line `@AGENTS.md`.
3. Every docs/agents/*.md and docs/design/*.md file (folder READMEs aside) is
   reachable from AGENTS.md by following references through the files in 1;
   it need not be referenced from AGENTS.md directly.
4. AGENTS.md is at most AGENTS_MAX_BYTES bytes, so detailed rules move down
   to their owner docs (docs/agents/document-governance.md, Maintaining
   agent docs).
5. docs/progress/current-status.md stays a short snapshot (rules in
   docs/agents/planning.md, Current status): its sections appear in order,
   it has at most 30 non-blank lines, Next steps has at most 3 items,
   Recent progress records lists at most 5 records, and its relative links exist.
6. docs/agents/project-profile.md stays a short fact sheet: at most 60 lines,
   with a `verified:` line naming when it was last checked against the repo.
7. Every decision document and progress record (the folders in
   FRONTMATTER_FOLDERS) starts with the frontmatter block in
   docs/agents/document-governance.md (Frontmatter): required keys, a type
   allowed in its folder, a status allowed for its type, an ISO date that
   matches a dated file name, a task in the task index, existing supersedes
   and superseded_by targets, and for a progress record a first heading
   that starts with its task ID. Files in FRONTMATTER_BASELINE are skipped.

Fenced code blocks are ignored when looking for references in 1.
This is static discovery evidence, not a promise of host auto-loading.
Exit code 0 when all checks pass, 1 otherwise.
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AGENTS = ROOT / "AGENTS.md"
CLAUDE = ROOT / "CLAUDE.md"
DESIGN = ROOT / "DESIGN.md"
AGENT_DOCS = ROOT / "docs" / "agents"
DESIGN_DOCS = ROOT / "docs" / "design"
AGENTS_MAX_BYTES = 4500
STATUS = ROOT / "docs" / "progress" / "current-status.md"
STATUS_SECTIONS = ["Where we are", "Waiting on you", "Next steps", "Recent progress records"]
STATUS_MAX_LINES = 30
STATUS_MAX_ITEMS = {"Next steps": 3, "Recent progress records": 5}
ITEM = re.compile(r"^(?:[-*]|\d+\.)\s")
PROFILE = AGENT_DOCS / "project-profile.md"
PROFILE_MAX_LINES = 60

DOCS = ROOT / "docs"
TASK_INDEX = DOCS / "plans" / "task-index.md"
# Folder under docs/ -> types allowed there; subfolders included, the longest match wins.
FRONTMATTER_FOLDERS = {
    "intent": {"intent"},
    "product": {"product", "product-spec"},
    "architecture": {"architecture"},
    "architecture/prototype": {"experiment"},
    "progress": {"progress"},
}
FRONTMATTER_STATUSES = {
    "intent": {"proposed", "confirmed", "compiled", "superseded"},
    "product": {"proposed", "approved", "superseded"},
    "product-spec": {"proposed", "approved", "superseded"},
    "architecture": {"proposed", "accepted", "superseded"},
    "experiment": {"supports", "refutes", "inconclusive", "not tested"},
    "progress": {"in progress", "done"},
}
FRONTMATTER_REQUIRED = ["type", "status", "date", "task", "scope", "topics"]
FRONTMATTER_SKIP_NAMES = {"README.md", "current-status.md"}
# Repo-relative paths of documents written before this check existed. They are not backfilled;
# never add a new document here. An entry follows its file when renamed and goes when it is removed.
FRONTMATTER_BASELINE = {
    # On main when UD-05 was claimed.
    "docs/progress/2026-12-17-ud01-project-init.md",
    "docs/progress/2026-12-18-ud02-repo-hygiene-and-public-files.md",
    "docs/progress/2026-12-18-ud03-auto-cleanup-on-signoff.md",
    # Added by UD-04 (in progress when UD-05 was claimed).
    "docs/architecture/prototype/2026-12-17-lms-access.md",
    "docs/intent/2026-12-17-intent-v1.md",
    "docs/product/2026-12-17-product-v1.md",
    "docs/product/design-decisions/2026-12-17-visual-style.md",
    "docs/product/exp-spec/2026-12-17-v1-screens.md",
    "docs/progress/2026-12-18-ud04-commit-pre-init-docs.md",
    # Untracked owner draft in the main checkout, renamed to intent-v1 by UD-04.
    "docs/intent/2026-12-17-lms-hub.md",
}
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")
BACKTICK = re.compile(r"`([^`]+)`")
PLACEHOLDER = re.compile(r"[<>*{}\s\\:…]")
FENCE = re.compile(r"^```.*?^```[^\n]*$", re.S | re.M)


def read(path):
    return path.read_text(encoding="utf-8-sig")


def references(path):
    """Yield (shown text, resolved path) for each file reference in path."""
    text = FENCE.sub("", read(path))
    for target in LINK.findall(text):
        if re.match(r"^[a-z][a-z0-9+.-]*:", target) or target.startswith("#"):
            continue
        target = target.split("#", 1)[0]
        if target:
            yield target, (path.parent / target).resolve()
    for token in BACKTICK.findall(text):
        if "/" not in token or PLACEHOLDER.search(token):
            continue
        if not (token.endswith("/") or Path(token).suffix):
            continue
        yield token, (ROOT / token).resolve()


def status_failures():
    """Check that current-status.md stays a short snapshot, not a log."""
    rel = STATUS.relative_to(ROOT).as_posix()
    if not STATUS.is_file():
        return [f"missing file: {rel}"]
    lines = read(STATUS).splitlines()
    failures = []

    non_blank = sum(1 for line in lines if line.strip())
    if non_blank > STATUS_MAX_LINES:
        failures.append(f"{rel}: {non_blank} non-blank lines, limit {STATUS_MAX_LINES}")

    headings = [line[3:].strip() for line in lines if line.startswith("## ")]
    if headings != STATUS_SECTIONS:
        failures.append(f"{rel}: sections must be {' / '.join(STATUS_SECTIONS)}, found {' / '.join(headings)}")

    counts, section = {}, None
    for line in lines:
        if line.startswith("## "):
            section = line[3:].strip()
        elif section and ITEM.match(line):
            counts[section] = counts.get(section, 0) + 1
    for name, limit in STATUS_MAX_ITEMS.items():
        if counts.get(name, 0) > limit:
            failures.append(f"{rel}: {name} has {counts[name]} items, limit {limit}")

    for target in LINK.findall("\n".join(lines)):
        if re.match(r"^[a-z][a-z0-9+.-]*:", target) or target.startswith("#"):
            continue
        target = target.split("#", 1)[0]
        if target and not (STATUS.parent / target).resolve().exists():
            failures.append(f"{rel}: broken link {target}")
    return failures


def unquote(value):
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
        return value[1:-1]
    return value


def parse_frontmatter(text):
    """Return (fields, body) of a leading --- block; raise ValueError if absent or unreadable."""
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        raise ValueError("missing frontmatter: the file must start with a --- block")
    fields, key = {}, None
    for i, line in enumerate(lines[1:], start=1):
        if line.strip() == "---":
            return fields, lines[i + 1:]
        if not line.strip():
            continue
        item = re.match(r"^\s*-\s+(.*)$", line)
        if item and key and isinstance(fields.get(key), list):
            fields[key].append(unquote(item.group(1)))
            continue
        pair = re.match(r"^([A-Za-z_][\w-]*):\s*(.*)$", line)
        if not pair:
            raise ValueError(f"unreadable frontmatter line {i + 1}: {line.strip()}")
        key, value = pair.group(1), pair.group(2).strip()
        if value.startswith("[") and value.endswith("]"):
            fields[key] = [unquote(v) for v in value[1:-1].split(",") if v.strip()]
        elif value == "":
            fields[key] = []
        else:
            fields[key] = unquote(value)
    raise ValueError("frontmatter is not closed by a --- line")


def task_ids():
    """Task IDs in the first column of the task index table."""
    ids = set()
    if TASK_INDEX.is_file():
        for line in read(TASK_INDEX).splitlines():
            if line.startswith("|"):
                first = line.strip("|").split("|")[0].strip()
                if first and first != "ID" and not set(first) <= set("-: "):
                    ids.add(first)
    return ids


def frontmatter_failures():
    """Check the frontmatter of decision documents and progress records."""
    failures, known_tasks = [], task_ids()
    folders = sorted(FRONTMATTER_FOLDERS, key=len, reverse=True)
    for path in sorted(DOCS.rglob("*.md")) if DOCS.is_dir() else []:
        rel = path.relative_to(ROOT).as_posix()
        under = path.relative_to(DOCS).as_posix()
        folder = next((f for f in folders if under.startswith(f + "/")), None)
        if folder is None or path.name in FRONTMATTER_SKIP_NAMES or rel in FRONTMATTER_BASELINE:
            continue
        try:
            fields, body = parse_frontmatter(read(path))
        except ValueError as error:
            failures.append(f"{rel}: {error}")
            continue
        problems = [f"missing key {k}" for k in FRONTMATTER_REQUIRED if not fields.get(k)]
        kind, status, date, task = (fields.get(k) for k in ("type", "status", "date", "task"))
        if kind and kind not in FRONTMATTER_FOLDERS[folder]:
            problems.append(f"type {kind} not allowed in docs/{folder}/ (use {', '.join(sorted(FRONTMATTER_FOLDERS[folder]))})")
        allowed = FRONTMATTER_STATUSES.get(kind, set())
        if status and kind in FRONTMATTER_STATUSES and status not in allowed:
            problems.append(f"status {status} not allowed for {kind} (use {', '.join(sorted(allowed))})")
        if date and not (isinstance(date, str) and ISO_DATE.match(date)):
            problems.append(f"date {date} is not YYYY-MM-DD")
        named = re.match(r"^(\d{4}-\d{2}-\d{2})-", path.name)
        if named and isinstance(date, str) and ISO_DATE.match(date) and named.group(1) != date:
            problems.append(f"date {date} differs from the file name's {named.group(1)}")
        if task and TASK_INDEX.is_file() and task not in known_tasks:
            problems.append(f"task {task} is not in {TASK_INDEX.relative_to(ROOT).as_posix()}")
        if fields.get("topics") and not isinstance(fields["topics"], list):
            problems.append("topics must be a list, e.g. [setup]")
        if status == "superseded" and not fields.get("superseded_by"):
            problems.append("status superseded needs superseded_by")
        for link in ("supersedes", "superseded_by"):
            targets = fields.get(link) or []
            for target in [targets] if isinstance(targets, str) else targets:
                if not (path.parent / target).resolve().exists():
                    problems.append(f"{link} {target} does not exist")
        if kind == "progress" and task:
            heading = next((line for line in body if line.startswith("# ")), "")
            if not heading.startswith(f"# {task}"):
                problems.append(f"first heading must start with '# {task}'")
        failures.extend(f"{rel}: {p}" for p in problems)
    return failures


def main():
    failures = []
    checked = 0
    routed = sorted(AGENT_DOCS.glob("*.md")) + sorted(DESIGN_DOCS.glob("*.md"))
    # DESIGN.md is optional: a project adds it when its first visual rule is decided.
    sources = [AGENTS] + ([DESIGN] if DESIGN.is_file() else []) + routed
    edges = {}

    for source in sources:
        if not source.is_file():
            failures.append(f"missing file: {source.relative_to(ROOT).as_posix()}")
            continue
        edges[source.resolve()] = set()
        for shown, resolved in references(source):
            checked += 1
            edges[source.resolve()].add(resolved)
            if not resolved.exists():
                rel = source.relative_to(ROOT).as_posix()
                failures.append(f"{rel}: broken reference {shown}")

    reachable, queue = set(), [AGENTS.resolve()]
    while queue:
        node = queue.pop()
        if node in reachable:
            continue
        reachable.add(node)
        queue.extend(edges.get(node, ()))

    if not CLAUDE.is_file() or read(CLAUDE).strip() != "@AGENTS.md":
        failures.append("CLAUDE.md must contain only the line @AGENTS.md")

    for doc in routed:
        if doc.name != "README.md" and doc.resolve() not in reachable:
            failures.append(f"not reachable from AGENTS.md: {doc.relative_to(ROOT).as_posix()}")

    if AGENTS.is_file():
        size = len(AGENTS.read_bytes())
        if size > AGENTS_MAX_BYTES:
            failures.append(f"AGENTS.md is {size} bytes, limit {AGENTS_MAX_BYTES}: move detailed rules to their owner docs")

    failures.extend(status_failures())
    failures.extend(frontmatter_failures())

    if PROFILE.is_file():
        lines = read(PROFILE).splitlines()
        rel = PROFILE.relative_to(ROOT).as_posix()
        if len(lines) > PROFILE_MAX_LINES:
            failures.append(f"{rel}: {len(lines)} lines, limit {PROFILE_MAX_LINES}: keep facts only, rules go to their owner docs")
        if not any(line.startswith("verified:") for line in lines):
            failures.append(f"{rel}: needs a 'verified:' line saying when it was last checked against the repo")

    # Messages may contain Chinese section names; a cp1252 console cannot print them.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    for failure in failures:
        print(f"FAIL {failure}")
    if failures:
        print(f"{len(failures)} problem(s); {checked} reference(s) checked")
        sys.exit(1)
    print(f"ok: {checked} reference(s) checked in {len(sources)} file(s)")


if __name__ == "__main__":
    main()
