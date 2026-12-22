#!/usr/bin/env python3
"""Check that every product decision records the six hard gates.

Usage:
    python3 scripts/check_product_gates.py

A decision is a line in docs/product/ (subfolders included) that starts with
its ID, in bold or as a heading, e.g. `**P-23 ...` or `### P-23 ...`. Each one
needs exactly one row in a table whose header is GATE_HEADER, in any file
there. Each gate cell is `pass: <evidence>` or `open: <what would settle it>`.
A decision that fails a gate does not stand, so `fail` is refused; failed
options go in the decision's Rejected line. The rule and its reasons:
docs/agents/document-governance.md, Hard-gate record.

It proves a record exists, not that the judgement is right.
IDs in GATE_BASELINE have no record yet and are listed in the output.
Exit code 0 when all checks pass, 1 otherwise.
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRODUCT = ROOT / "docs" / "product"
GATE_HEADER = ["ID", "Intent", "Safety", "Privacy", "Accessibility", "Commitments", "Feasibility"]
# Decisions approved before this check existed. Only ever remove entries.
GATE_BASELINE = {f"P-{n:02d}" for n in range(1, 23)}

DECISION = re.compile(r"^(?:#{2,6}\s+|(?:[-*]\s+)?\*\*)(P-\d+)\b")
CELL = re.compile(r"^(pass|open):\s*\S")
FENCE = re.compile(r"^```.*?^```[^\n]*$", re.S | re.M)


def cells(line):
    return [c.strip() for c in re.split(r"(?<!\\)\|", line.strip().strip("|"))]


def scan(folder):
    """Return ({decision ID: file}, [(ID, gate cells, file)]) for the Markdown files in folder."""
    decisions, rows = {}, []
    for path in sorted(folder.rglob("*.md")):
        name = path.relative_to(folder).as_posix()
        in_table = False
        for line in FENCE.sub("", path.read_text(encoding="utf-8-sig")).splitlines():
            found = DECISION.match(line)
            if found:
                decisions.setdefault(found.group(1), name)
            if not line.startswith("|"):
                in_table = False
                continue
            row = cells(line)
            if row == GATE_HEADER:
                in_table = True
            elif in_table and not set("".join(row)) <= set("-: "):
                rows.append((row[0], row[1:], name))
    return decisions, rows


def gate_failures(decisions, rows, baseline):
    failures, seen = [], {}
    for item, gates, name in rows:
        if item in seen:
            failures.append(f"{name}: {item} has a second gate row (first in {seen[item]})")
            continue
        seen[item] = name
        if item not in decisions:
            failures.append(f"{name}: gate row {item} matches no decision")
        if len(gates) != len(GATE_HEADER) - 1:
            failures.append(f"{name}: {item} has {len(gates)} gate cells, needs {len(GATE_HEADER) - 1}")
            continue
        for gate, cell in zip(GATE_HEADER[1:], gates):
            if not CELL.match(cell):
                failures.append(f"{name}: {item} {gate}: write 'pass: <evidence>' or 'open: <what would settle it>'")
    for item in sorted(set(decisions) - set(seen) - baseline):
        failures.append(f"{decisions[item]}: {item} has no hard-gate row; run the product-design skill")
    for item in sorted(baseline & set(seen)):
        failures.append(f"{item} now has a gate row: remove it from GATE_BASELINE")
    return failures


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    decisions, rows = scan(PRODUCT)
    failures = gate_failures(decisions, rows, GATE_BASELINE)
    for failure in failures:
        print(f"FAIL {failure}")
    if failures:
        print(f"{len(failures)} problem(s) in {len(decisions)} decision(s)")
        sys.exit(1)
    waiting = sorted(set(decisions) & GATE_BASELINE)
    still_open = sum(cell.startswith("open:") for _, gates, _ in rows for cell in gates)
    print(f"ok: {len(rows)} of {len(decisions)} decision(s) have a gate record, {still_open} gate(s) open")
    if waiting:
        print(f"no record yet: {', '.join(waiting)}")


if __name__ == "__main__":
    main()
