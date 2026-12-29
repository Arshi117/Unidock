---
type: progress
status: done
date: 2026-12-29
task: UD-16
scope: Pictures in Moodle's announcements are shown although Moodle keeps them on another address, a picture that does not come is named, nothing is underlined any more, and a finished document can grow by a new decision
topics: [extension, announcements, moodle, pictures, security]
---

# UD-16 · Show Moodle's pictures that lie on its file store

## What was done

- Pictures may also be loaded from `d25zr1xy094zys.cloudfront.net`, where Moodle sends the browser on to. Only this one address, only pictures (owner, 2026-12-28: "修好图片").
- A picture that does not come is replaced by its name and "Opens on Moodle" (or Ed). When the network is back, it is tried again.
- `permissions.json` lists every address pictures may come from, and the permissions check compares it with the built extension. Both READMEs name the new address.
- The made-up Moodle in the screen tests sends the browser on, as the real one does. The browser of these tests can no longer reach any real site.
- Nothing is underlined any more (owner, 2026-12-29: "全都不要下划线"). The titles in the closed lists are bold like those under Overdue (owner, 2026-12-29). Links in a sentence are bold too, and the name of a part that is not shown is small and grey; the owner keeps both, but as no rule. In the closed lists the whole row is the link and brightens under the mouse. A word that a teacher underlined is in italics. The screen tests refuse an underline in any state.
- A small change to a finished document is now a new decision in it that names the ID it replaces, in place of a whole new version (owner, 2026-12-29: "在新加的那行decision那里写好，是替代哪个编号的decision就好了", "两处都改"). [document-governance.md](../agents/document-governance.md) holds the rule, `scripts/check_finished_docs.py` enforces it. The global skills product-design and init-project (its app template) say the same; product-design also names underlines among the decoration to leave out.
- First two such decisions: D-19 in the [architecture](../architecture/2026-12-25-architecture-v1.md) (Moodle's file store, replaces one sentence of D-13) and P-25 in the [visual style](../product/design-decisions/2026-12-25-visual-style.md) (nothing is underlined).
- Owner sign-off: "UD-16 完成" (2026-12-29)

## Problems met

- Problem: pictures in Moodle's announcements were blocked, and only a broken picture was left (seen in the owner's Chrome, 2026-12-28). The made-up Moodle had given pictures out itself, so no test noticed.
  - Status: solved; the owner sees the pictures in Chrome (2026-12-29: "可以看到图片了").
  - How it was solved: the first two points above.
- Problem: titles in the closed lists were underlined, and rows above them that can be pressed as well were not. The mock had drawn it so, and the visual style said nothing about underlines.
  - Status: solved; P-25 says it now.
  - How it was solved: the underlines are gone, as above.

## Evidence / checks

- `python3 scripts/check.py`: all 11 checks passed, with 410 rule tests and 234 screen tests. The new tests failed before the change.
- The built extension in Edge and Chrome with a made-up Moodle: the version before the change blocks the picture, the new one shows it, and a picture on another part of `cloudfront.net` stays blocked.
- The owner's try on the real Moodle: the pictures come. On the pages without underlines they said nothing in particular before the sign-off.

## Still open

- The global skill system-architecture still tells to write a separate amendment for a changed decision. In a repo with the new rule the repo's rule wins.

## Next step

Talk about graded work and the accuracy of the reading, then the next development plan (Today, Settings), in a new session.
