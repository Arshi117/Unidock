#!/usr/bin/env python3
"""The built extension asks for exactly what permissions.json lists.

Usage:
    npm run build
    python3 scripts/check_permissions.py

Reads the manifest that was built, not the config, so a permission added by a
tool or a content script counts too (invariant 4 in the architecture; D-06).
Also checks that the extension's ID is still the one the saved data belongs to
(D-02), that no web page may talk to Unidock (D-01), that scripts come only
from the package, pictures from there and the listed addresses, frames from
what is listed (D-13), that requests reach only the listed sites (D-22), and
that the header rules change only the two players, only in frames on Unidock's
own pages (D-13).

Exit code 0 when equal, 1 with the differences otherwise.
"""

import base64
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "output" / "chrome-mv3" / "manifest.json"
ALLOWED = ROOT / "permissions.json"
LISTS = ("permissions", "host_permissions", "optional_permissions", "optional_host_permissions")
# Each opens a way in or out that no decision has asked for yet.
NOT_USED = ("externally_connectable", "web_accessible_resources", "sandbox")


def extension_id(key):
    digest = hashlib.sha256(base64.b64decode(key)).hexdigest()[:32]
    return "".join(chr(ord("a") + int(c, 16)) for c in digest)


def sources(policy, kind):
    for rule in policy.split(";"):
        words = rule.split()
        if words and words[0] == kind:
            return words[1:]
    return None


def rule_problems(manifest, allowed):
    """One rule for each site under "headers", and none for anything else."""
    files = [r.get("path", "") for r in manifest.get("declarative_net_request", {}).get("rule_resources", [])]
    rules = [rule for name in files for rule in json.loads((MANIFEST.parent / name).read_text(encoding="utf-8"))]
    found, sites = [], []
    for rule in rules:
        action, where = rule.get("action", {}), rule.get("condition", {})
        name = f"header rule {rule.get('id')}"
        if set(action) not in ({"type", "requestHeaders"}, {"type", "responseHeaders"}) or action["type"] != "modifyHeaders":
            found.append(f"{name}: may only change headers of a question or of an answer")
        if set(where) != {"initiatorDomains", "requestDomains", "resourceTypes"}:
            found.append(f"{name}: must say for which page, site and kind it holds, and nothing else")
        if where.get("initiatorDomains") != [allowed["extension_id"]] or where.get("resourceTypes") != ["sub_frame"]:
            found.append(f"{name}: must hold only for frames on Unidock's own pages")
        sites += [f"https://{site}/*" for site in where.get("requestDomains", [])]
    if sorted(sites) != sorted(allowed["headers"]):
        found.append("header rules: must be for the sites under headers in permissions.json only")
    return found


def problems(manifest, allowed):
    found = []
    built = {name: set(manifest.get(name, [])) for name in LISTS}
    built["content_scripts"] = {m for s in manifest.get("content_scripts", []) for m in s.get("matches", [])}
    for name, have in built.items():
        want = set(allowed[name])
        found += [f"{name}: {x} is asked for but not in permissions.json" for x in sorted(have - want)]
        found += [f"{name}: {x} is in permissions.json but not asked for" for x in sorted(want - have)]
    found += [f"{name}: not allowed" for name in NOT_USED if name in manifest]
    if "key" not in manifest or extension_id(manifest["key"]) != allowed["extension_id"]:
        found.append("key: the extension ID changed; data saved under the old ID would be lost")
    policy = manifest.get("content_security_policy", {}).get("extension_pages", "")
    if sources(policy, "script-src") != ["'self'"]:
        found.append("content_security_policy: scripts must come from the package only")
    if sorted(sources(policy, "img-src") or []) != sorted(["'self'", *allowed["pictures"]]):
        found.append("content_security_policy: pictures must come from the addresses in permissions.json only")
    if sorted(sources(policy, "frame-src") or []) != sorted(allowed["frames"]):
        found.append("content_security_policy: frames must show what permissions.json lists only")
    found += rule_problems(manifest, allowed)
    # The browser holds requests that a site sends on elsewhere to this list.
    # Of a site with a header rule, nothing is asked.
    hosts = [host.removesuffix("/*") for host in allowed["host_permissions"] if host not in allowed["headers"]]
    if sorted(sources(policy, "connect-src") or []) != sorted(hosts):
        found.append("content_security_policy: requests must reach the sites in permissions.json only")
    return found


def main():
    if not MANIFEST.is_file():
        print("no built extension; run: npm run build")
        sys.exit(1)
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    found = problems(manifest, json.loads(ALLOWED.read_text(encoding="utf-8")))
    if found:
        print("\n".join(found))
        sys.exit(1)
    print("ok: the built extension asks for what permissions.json lists")


if __name__ == "__main__":
    main()
