#!/usr/bin/env python3
"""Which folder of src/ may use which (D-17).

Usage:
    python3 scripts/check_layers.py

Reads the import lines of every .ts and .tsx file in src/. Fails when a folder
uses one it may not, when a folder is not in the table below, when `core` or
`university` uses a package, and when anything but an entry file uses WXT
(D-03). Test files may use any package. Also fails when any file but the gate
makes requests (invariant 5); the background program hands `fetch` to the gate.
The sign-in to Ed has two places (D-06): only the script on Ed's site reads what
a web page stored, and only the background program uses the extension's storage.
Text written by someone else is shown by one component, which cleans it, and
one makes frames and addresses for what they show (D-13, D-22).

What it cannot see: an import whose path is put together while running. Such
an import is refused.

Exit code 0 when clean, 1 when anything is found.
"""

import posixpath
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"

MAY_USE = {
    "core": set(),
    "university": set(),
    "connectors": {"core", "university"},
    "store": {"core"},
    "sync": {"core", "connectors", "store", "university"},
    "pages": {"core", "university", "store"},
    # Entry files start a page or the background program and join the parts.
    "entrypoints": {"core", "university", "connectors", "store", "sync", "pages"},
}
NO_PACKAGES = {"core", "university"}

REQUEST = re.compile(r"\b(fetch|XMLHttpRequest|WebSocket|WebTransport|EventSource|sendBeacon|importScripts)\b")
MAY_REQUEST = {"connectors/gate.ts", "entrypoints/background.ts"}

STORAGE = {
    "entrypoints/ed.content.ts": re.compile(r"\b(localStorage|sessionStorage)\b"),
    "entrypoints/background.ts": re.compile(r"\bstorage\s*\.\s*(local|session|sync|managed)\b|\{[^}]*\bstorage\b[^}]*\}\s*=\s*(browser|chrome)\b"),
}

# Every way to turn a text into parts of a page.
OUTSIDE_TEXT = re.compile(
    r"\b(dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|setHTML|setHTMLUnsafe"
    r"|parseHTMLUnsafe|createContextualFragment|DOMParser|srcdoc|srcDoc)\b"
    r"|\bdocument\s*\.\s*write|['\"]dompurify['\"]"
)
MAY_SHOW_OUTSIDE_TEXT = "pages/Cleaned.tsx"

# What such an address holds runs as a page of the extension, unless it is a PDF.
FRAME = re.compile(r"\bcreateObjectURL\b|\bcreateElement\(\s*['\"](?:iframe|frame|embed|object)")
FRAME_TAG = re.compile(r"<(?:iframe|frame|embed|object)[\s/>]")
# A PDF that the gate fetched, and a player whose address comes from a checked number.
MAY_SHOW_FRAMES = ("pages/Viewer.tsx", "pages/Player.tsx")

COMMENT = re.compile(r"/\*.*?\*/|(?<![:'\"])//[^\n]*", re.DOTALL)
IMPORT = re.compile(
    r"\bfrom\s*['\"]([^'\"]+)['\"]"
    r"|\bimport\s*['\"]([^'\"]+)['\"]"
    r"|\b(?:import|require)\s*\(\s*['\"]([^'\"]+)['\"]"
)
UNREADABLE = re.compile(r"\b(?:import|require)\s*\(\s*(?!['\"])|\bimport\.meta\.glob\b")


def target_folder(name, path):
    """The folder of src/ an import leads to, or None for a package."""
    if path.startswith("."):
        full = posixpath.normpath(posixpath.join(posixpath.dirname(name), path))
    elif path.startswith(("@/", "~/")):
        full = path[2:]
    elif path.startswith(("@@/", "~~/")):
        return "outside src"
    else:
        return None
    return "outside src" if full.startswith("..") else full.split("/")[0]


def problems(name, text):
    """name: the file's path below src/, with forward slashes."""
    folder = name.split("/")[0]
    if "/" not in name or folder not in MAY_USE:
        return [f"src/{name}: not in one of the folders of D-17"]
    test = ".test." in name
    text = COMMENT.sub("", text)
    found = []
    if UNREADABLE.search(text):
        found.append(f"src/{name}: an import whose path cannot be read here")
    if not test and name not in MAY_REQUEST and REQUEST.search(text):
        found.append(f"src/{name}: only the gate makes requests, uses {REQUEST.search(text).group(1)}")
    if not test and name != MAY_SHOW_OUTSIDE_TEXT and OUTSIDE_TEXT.search(text):
        found.append(f"src/{name}: only {MAY_SHOW_OUTSIDE_TEXT} shows text from outside, uses {OUTSIDE_TEXT.search(text).group(0)}")
    frame = FRAME.search(text) or (name.endswith(".tsx") and FRAME_TAG.search(text))
    if not test and name not in MAY_SHOW_FRAMES and frame:
        found.append(f"src/{name}: only {' and '.join(MAY_SHOW_FRAMES)} show frames, uses {frame.group(0).strip()}")
    for owner, use in STORAGE.items():
        if not test and name != owner and use.search(text):
            found.append(f"src/{name}: only {owner} may use {use.search(text).group(0)}")
    for match in IMPORT.finditer(text):
        path = next(group for group in match.groups() if group)
        target = target_folder(name, path)
        if target is None:
            if not test and folder in NO_PACKAGES:
                found.append(f"src/{name}: {folder} may use no package, uses {path}")
            elif folder != "entrypoints" and re.match(r"(wxt|@wxt-dev|#imports)(/|$)", path):
                found.append(f"src/{name}: only entry files may use WXT, uses {path}")
        elif target != folder and target not in MAY_USE[folder]:
            found.append(f"src/{name}: {folder} may not use {target} ({path})")
    return found


def main():
    files = sorted(p for p in SRC.rglob("*") if p.suffix in (".ts", ".tsx"))
    if not files:
        print("no source files in src/")
        sys.exit(1)
    found = []
    for path in files:
        found += problems(path.relative_to(SRC).as_posix(), path.read_text(encoding="utf-8"))
    if found:
        print("\n".join(found))
        sys.exit(1)
    print(f"ok: {len(files)} file(s) use only what they may")


if __name__ == "__main__":
    main()
