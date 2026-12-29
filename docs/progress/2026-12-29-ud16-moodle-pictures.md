---
type: progress
status: in progress
date: 2026-12-29
task: UD-16
scope: Pictures in Moodle's announcements are shown although Moodle keeps them on another address, a picture that does not come is named, and nothing is underlined any more
topics: [extension, announcements, moodle, pictures, security]
---

# UD-16 · Show Moodle's pictures that lie on its file store

## What was done

- Pictures may also be loaded from `d25zr1xy094zys.cloudfront.net`, where Moodle sends the browser on to. Only this one address, only pictures (owner, 2026-12-28: "修好图片").
- A picture that does not come is replaced by its name and "Opens on Moodle" (or Ed). When the network is back, it is tried again.
- `permissions.json` lists every address pictures may come from, and the permissions check compares it with the built extension. Both READMEs name the new address.
- The made-up Moodle in the screen tests sends the browser on, as the real one does. The browser of these tests can no longer reach any real site.
- Nothing is underlined any more (owner, 2026-12-29: "全都不要下划线"). What can be pressed is bold like the titles under Overdue, and small grey words cannot be pressed (owner, 2026-12-29). In the closed lists the whole row is the link and brightens under the mouse. A word that a teacher underlined is in italics. The screen tests refuse an underline in any state.

## Problems met

- Problem: pictures in Moodle's announcements were blocked, and only a broken picture was left (seen in the owner's Chrome, 2026-12-28). The made-up Moodle had given pictures out itself, so no test noticed.
  - Status: solved; the owner sees the pictures in Chrome (2026-12-29: "可以看到图片了").
  - How it was solved: the two points above.
- Problem: titles in the closed lists were underlined, and rows above them that can be pressed as well were not. The mock had drawn it so, and the visual style said nothing about underlines.
  - Status: solved in the code; the visual style does not say it yet.
  - How it was solved: the third point above.

## Evidence / checks

- `python3 scripts/check.py`: all 11 checks passed, with 410 rule tests and 234 screen tests. The new tests failed before the change.
- The built extension in Edge and Chrome with a made-up Moodle: the version before the change blocks the picture, the new one shows it, and a picture on another part of `cloudfront.net` stays blocked.
- The owner's try on the real Moodle: the pictures come. Not tried by the owner yet: the pages without underlines.

## Still open

- The owner's look at the pages without underlines.
- In an announcement, a link looks like a word that the teacher made bold; only under the mouse does it differ.
- On the timeline, work that is handed in is grey and can still be pressed; the filter "Moodle" / "Ed" as well.
- How small changes to finished documents are made: the owner wants them in the document itself, with what replaced what (2026-12-29). The rule is to be agreed; the visual style and D-13 wait for it.
- Architecture v2, which writes the new address into D-13 and D-06: drafted in the session, not in `docs/` before the owner's word.

## Next step

The owner tries it and decides on the draft.
