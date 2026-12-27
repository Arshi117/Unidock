---
type: progress
status: done
date: 2026-12-27
task: UD-14
scope: Development plan 1 built in five parts, from the scaffold to the Deadlines page fed by the owner's own Moodle
topics: [extension, moodle, deadlines, sync, screens]
---

# UD-14 · Build plan 1: deadlines first

## What was done

All five parts of the [plan](../plans/2026-12-25-deadlines-first.md), each passed by the owner. What each part does and how it was checked stands there; "Found on the way" lists every choice made while building.

- .1: the extension loads in Chrome and Edge, with its icon, page and database.
- .2: "Sync now" reads Moodle's calendar.
- .3: every unit's assignment and quiz lists are read too and compared with the calendar; what is doubtful is shown as doubtful.
- .4: Unidock syncs every 30 minutes and on opening, goes on after an interruption, and shows on its icon what is due in the next 7 days, or "?".
- .5: the Deadlines page as in the mock, by day and by night, by keyboard, with screen tests in Edge.
- Both READMEs say what works so far and that the rest is the plan (owner, 2026-12-27: "先改 README").
- Owner sign-off: "UD-14 完成" (2026-12-27)

## Problems met

- Problem: the owner signed in to Monash's older Moodle, and Unidock only said "Sign in to Moodle".
  - Status: solved.
  - How it was solved: the page links to the right Moodle and names both.
- Problem: Moodle counts some assignments as done although nothing was submitted.
  - Status: solved.
  - How it was solved: they stay under done, with a note; the owner decided this.
- Problem: in the built extension the faint marks on the page's ground did not load, because its rules refuse images written into the style sheet. The first screen tests did not notice.
  - Status: solved.
  - How it was solved: the marks are files now, and the screen tests run under the extension's own rules.
- Problem: a window of the screen tests crashed once, while two other browser trials ran on the same computer. The cause was not found; memory was short.
  - Status: open, not seen again.
  - How it was solved: each test now closes its windows. The runs after that passed.
- Problem: all five parts were built in one session, which ran out of room and was summarised three times. The owner asked whether so much in one session is good.
  - Status: open.
  - How it was solved: proposed: one session for each part from the next plan on. Nothing is written into the rules yet.

## Evidence / checks

- `python3 scripts/check.py`: all 11 checks passed on 2026-12-26, with 208 rule tests and 38 screen tests.
- By a test program that is not in the repository, Chrome and Edge 159 with a made-up Moodle, version 0.5.0: update from 0.3.0, first sync, alarm without a page, going on after being stopped, signed out, a changed Moodle page, offline.
- On the owner's Moodle: .2 and .3 were compared with the real site, reading only. For .4 and .5 the owner said they pass and did not say what they tried.
- Not checked: a real half hour of waiting by the test program.

## Still open

- `SECURITY.md` still says that Unidock is in the design stage.
- cheerio's open security notices (plan, "Found on the way"): look again at each update.
- What the plan leaves out: its table "Not in this plan".

## Next step

The next development plan, in a new session: Today, Ed announcements, sorting units, Settings.
