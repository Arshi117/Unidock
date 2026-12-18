# UD-02 · Repo hygiene check, product invariants, docs index, public repo files

- Date: 2026-12-18
- Status: done
- Owner sign-off: "完成了" (2026-12-18)

## What was done

Four practices borrowed from the public repo [Nongfsq/uac-maintenance-tray](https://github.com/Nongfsq/uac-maintenance-tray) (owner: "四项都做"):

- Repo hygiene check: `scripts/check_repo_hygiene.py`, now the second step of `python3 scripts/check.py` and described in [validation.md](../agents/validation.md). It scans every file git would commit for forbidden file types, personal machine paths, private emails, tokens and private keys, and Markdown links that are broken or point at a git-ignored file.
- Product invariants: a new section in [AGENTS.md](../../AGENTS.md) listing what Unidock must never do (read-only, no passwords or MFA, only the extension reads the platforms, data stays on the device, learning content only, marks set only by the student), with the owning R-, N- and P-IDs.
- Document index: [docs/README.md](../README.md), one row per question with its document and status (canonical, historical, local only); [document-governance.md](../agents/document-governance.md) now says to update it whenever a document is created, moved, superseded or committed.
- Public repo files: [LICENSE](../../LICENSE) (MIT, owner's choice), [README.md](../../README.md) (English, canonical), [README.zh-CN.md](../../README.zh-CN.md), [SECURITY.md](../../SECURITY.md). The README states that Unidock is not affiliated with Monash, Moodle or Ed.
- Project profile: license, check list and unknowns updated.

## Problems met

- Problem: the new hygiene check failed on its first run. The UD-01 progress record linked to the probe doc, which is git-ignored, so the link worked on this computer but would break on GitHub (the drift found in UD-01).
- Status: solved.
- How it was solved: the link became a plain path. Run against the owner's main checkout, the check also flags the same link in the uncommitted intent and product docs; they must be fixed when those docs are committed.

- Problem: after the merge, the check failed on `main` because it also scanned untracked local files: the uncommitted intent and product docs link to the git-ignored probe doc. Those links work locally and are not on GitHub, so nothing was broken yet.
- Status: solved.
- How it was solved: owner, 2026-12-18: "改检查，然后推送". The check now scans only tracked and staged files; the links are caught when those docs are staged for commit.

## Evidence / checks

- `python3 scripts/check.py`: passed (document-authority; repo-hygiene).
- Not run: the hygiene check cannot detect private study data written in plain words; that still needs the owner's answer per file.

## Still open

- SECURITY.md points to GitHub's private vulnerability reporting, which works only after the owner turns it on in the repo settings (Settings → Code security → Private vulnerability reporting).
- The intent, product and design-reference docs are still uncommitted.

## Next step

Decide which pre-UD-01 docs go into the public repo, fixing their links to the git-ignored probe doc; then the architecture doc.
