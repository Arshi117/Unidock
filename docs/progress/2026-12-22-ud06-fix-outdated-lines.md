---
type: progress
status: done
date: 2026-12-22
task: UD-06
scope: Correct outdated lines in SECURITY.md, the project profile and current status
topics: [docs, security, status]
---

# UD-06 · Fix outdated safety, profile and status lines

- Owner sign-off: "都完成" (2026-12-22)

## What was done

Found while comparing the repo with the owner's course notes; owner: "改这 4 处".

- [SECURITY.md](../../SECURITY.md): the red line on changing Moodle and Ed now names the one exception, the student's own done and read marks (R-09, confirmed 2026-12-22).
- [Project profile](../agents/project-profile.md): Unknowns lists four open facts instead of "None open"; the `verified:` line names the commit it was checked against.
- [Current status](current-status.md), Next steps: the trademark search, until now only in the intent doc's change log, is part of the work before a public release.
- [Current status](current-status.md), Waiting on you: GitHub's private vulnerability reporting, open since UD-02 but never listed there.

## Problems met

None.

## Evidence / checks

- GitHub's API on 2026-12-22: private vulnerability reporting is off for this repo.
- `python3 scripts/check.py`: passed (document-authority; repo-hygiene).

## Still open

- The owner turns on private vulnerability reporting.

## Next step

None for this task.
