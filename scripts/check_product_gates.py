#!/usr/bin/env python3
"""Check that every product decision was held against the hard gates.

Usage:
    python3 scripts/check_product_gates.py

Reads the Markdown files in docs/product/, subfolders included, except those
whose frontmatter says `status: superseded` (their new version holds the tables):
- a hard gate is a row H-NN in a table with the header GATE_HEADER;
- a decision is a line that starts with its ID, in bold or as a heading,
  e.g. `**P-23 ...` or `### P-23 ...`;
- a record is a row in a table with the header RECORD_HEADER.

Each decision needs exactly one record: the hard gates it touches (existing
IDs, comma-separated, or `none`) and a result, `pass: <why>` or
`unproven: <what was not tried>`. A decision that fails a gate does not
stand, so no other result is accepted. The rule and its reasons:
docs/agents/document-governance.md, Hard gates.

It proves a record exists, not that the judgement is right.
IDs in RECORD_BASELINE have no record yet and are listed in the output.
Exit code 0 when all checks pass, 1 otherwise.
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRODUCT = ROOT / "docs" / "product"
# The owner picks the letters; keep these in step with the ID letters in use.
DECISION_LETTER, GATE_LETTER = "P", "H"
GATE_HEADER = ["ID", "Kind", "Line", "From"]
RECORD_HEADER = ["Decision", "Hard gates touched", "Result"]
# Decisions approved before this check existed. Only ever remove entries.
RECORD_BASELINE = set()

DECISION = re.compile(r"^(?:#{2,6}\s+|(?:[-*]\s+)?\*\*)(" + DECISION_LETTER + r"-\d+)\b")
RESULT = re.compile(r"^(pass|unproven):\s*\S")
SUPERSEDED = re.compile(r"---\n(?:(?!---\n).*\n)*?status:\s*superseded\s*\n")
FENCE = re.compile(r"^```.*?^```[^\n]*$", re.S | re.M)


def cells(line):
    return [c.strip() for c in re.split(r"(?<!\\)\|", line.strip().strip("|"))]


def scan(folder):
    """Return ({decision: file}, [(decision, touched, result, file)], [gate ID]) for a folder."""
    decisions, records, gates = {}, [], []
    for path in sorted(folder.rglob("*.md")):
        name = path.relative_to(folder).as_posix()
        text = path.read_text(encoding="utf-8-sig")
        if SUPERSEDED.match(text):
            continue
        table = None
        for line in FENCE.sub("", text).splitlines():
            found = DECISION.match(line)
            if found:
                decisions.setdefault(found.group(1), name)
            if not line.startswith("|"):
                table = None
                continue
            row = cells(line)
            if row in (GATE_HEADER, RECORD_HEADER):
                table = row
            elif table and not set("".join(row)) <= set("-: "):
                if table == GATE_HEADER:
                    gates.append(row[0])
                else:
                    records.append((*(row + ["", ""])[:3], name))
    return decisions, records, gates


def gate_failures(decisions, records, gates, baseline):
    failures, seen = [], {}
    for gate in sorted({g for g in gates if gates.count(g) > 1}):
        failures.append(f"hard gate {gate} is defined twice")
    for gate in gates:
        if not re.fullmatch(GATE_LETTER + r"-\d+", gate):
            failures.append(f"hard gate ID '{gate}': use {GATE_LETTER}-NN")
    for item, touched, result, name in records:
        if item in seen:
            failures.append(f"{name}: {item} has a second record (first in {seen[item]})")
            continue
        seen[item] = name
        if item not in decisions:
            failures.append(f"{name}: record {item} matches no decision")
        if touched != "none":
            for gate in (g.strip() for g in touched.split(",")):
                if gate not in gates:
                    failures.append(f"{name}: {item} names hard gate '{gate}', which does not exist")
        if not RESULT.match(result):
            failures.append(f"{name}: {item}: write 'pass: <why>' or 'unproven: <what was not tried>'")
    for item in sorted(set(decisions) - set(seen) - baseline):
        failures.append(f"{decisions[item]}: {item} was not held against the hard gates; run the product-design skill")
    for item in sorted(baseline & set(seen)):
        failures.append(f"{item} now has a record: remove it from RECORD_BASELINE")
    return failures


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    decisions, records, gates = scan(PRODUCT)
    failures = gate_failures(decisions, records, gates, RECORD_BASELINE)
    for failure in failures:
        print(f"FAIL {failure}")
    if failures:
        print(f"{len(failures)} problem(s) in {len(decisions)} decision(s)")
        sys.exit(1)
    unproven = [item for item, _, result, _ in records if result.startswith("unproven:")]
    print(f"ok: {len(records)} of {len(decisions)} decision(s) held against {len(gates)} hard gate(s)")
    if unproven:
        print(f"unproven: {', '.join(unproven)}")
    waiting = sorted(set(decisions) & RECORD_BASELINE)
    if waiting:
        print(f"no record yet: {', '.join(waiting)}")


if __name__ == "__main__":
    main()
