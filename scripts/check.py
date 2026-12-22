#!/usr/bin/env python3
"""The project's one check command: run it before saying "checked".

Usage:
    python3 scripts/check.py

Runs every check in CHECKS in order and stops at the first failure.
Only checks that pass today belong here; a check that cannot pass yet is
listed in docs/agents/validation.md (Not yet) with why and when it is added.
When the stack is chosen, add its format, type and test commands here, so
people, agents and any later CI all run this same file.

Exit code 0 when every check passes, otherwise the failing check's code.
"""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# (name, command). Commands run from the repo root.
CHECKS = [
    ("document-authority", [sys.executable, "scripts/verify_ai_document_authority.py"]),
    ("finished-docs", [sys.executable, "scripts/check_finished_docs.py"]),
    ("product-gates", [sys.executable, "scripts/check_product_gates.py"]),
    ("repo-hygiene", [sys.executable, "scripts/check_repo_hygiene.py"]),
]


def main():
    for name, command in CHECKS:
        print(f"== {name}", flush=True)
        code = subprocess.run(command, cwd=ROOT).returncode
        if code != 0:
            print(f"FAILED: {name} (exit {code})")
            sys.exit(code)
    print(f"all {len(CHECKS)} check(s) passed")


if __name__ == "__main__":
    main()
