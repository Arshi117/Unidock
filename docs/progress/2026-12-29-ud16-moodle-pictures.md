---
type: progress
status: in progress
date: 2026-12-29
task: UD-16
scope: Pictures in Moodle's announcements are shown although Moodle keeps them on another address, and a picture that does not come is named
topics: [extension, announcements, moodle, pictures, security]
---

# UD-16 · Show Moodle's pictures that lie on its file store

## What was done

- Pictures may also be loaded from `d25zr1xy094zys.cloudfront.net`, where Moodle sends the browser on to. Only this one address, only pictures (owner, 2026-12-28: "修好图片").
- A picture that does not come is replaced by its name and "Opens on Moodle" (or Ed). When the network is back, it is tried again.
- `permissions.json` lists every address pictures may come from, and the permissions check compares it with the built extension. Both READMEs name the new address.
- The made-up Moodle in the screen tests sends the browser on, as the real one does. The browser of these tests can no longer reach any real site.

## Problems met

- Problem: pictures in Moodle's announcements were blocked, and only a broken picture was left (seen in the owner's Chrome, 2026-12-28). The made-up Moodle had given pictures out itself, so no test noticed.
  - Status: solved in the tests; the owner's try is open.
  - How it was solved: the two points above.

## Evidence / checks

- `python3 scripts/check.py`: all 11 checks passed, with 410 rule tests and 234 screen tests. The new tests failed before the change.
- The built extension in Edge and Chrome with a made-up Moodle: the version before the change blocks the picture, the new one shows it, and a picture on another part of `cloudfront.net` stays blocked.
- Not checked: the real Moodle.

## Still open

- The owner's try in Chrome.
- Architecture v2, which writes the new address into D-13 and D-06: drafted in the session, not in `docs/` before the owner's word.

## Next step

The owner tries it and decides on the draft.
