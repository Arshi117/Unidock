---
type: progress
status: done
date: 2026-12-30
task: UD-18
scope: Today as the first page, Settings with language and time zone, Ed connecting and renewing by itself, and why Moodle does not; decisions P-28, P-29 and D-21, experiment E11, plan 4 and its building
topics: [extension, today, settings, language, time-zone, sign-in]
---

# UD-18 · Plan 4: Today, language and time zone, signing in again by itself

## What was done

- The owner approved [plan 4](../plans/2026-12-29-today-settings-sign-in.md) on 2026-12-29 ("批准计划"). Its tasks were built in the order .3, .4, .5, .2, because .1 waited for experiment E11.
- UD-18.3: Settings, with the language. One press turns all of Unidock's own words into 简体中文 or English, the icon's words included.
- UD-18.4: the time zone, "Same as Moodle" or a place. Times name their zone when computer, Moodle and choice differ, and a notice switches with one press.
- UD-18.5: the icon opens Today: what is overdue, doubtful or due in the next 7 days, and the unread announcements. "Undo" stays on Deadlines ("只在“截止日期”里撤销"). Overdue work stood latest first under "Due in the next 7 days"; seeing it with their own data, the owner found both wrong ("Today这里时间线反了，而且这些也不是Due in next 7 days 吧？"). It now has its own box and runs from the oldest to the latest, also on Deadlines and in a [new file of the mock](../product/design-explorations/2026-12-30-all-screens-mock.html) (P-29, "批准 P-29，按 A").
- UD-18.1, Moodle signing in again by itself, is dropped and was not built. In [E11](../architecture/prototype/2026-12-30-moodle-sign-in-again.md) Monash asked, and the owner stopped after one try of three ("不测三次了，就这一次就够了"). P-28 in [product v4](../product/2026-12-25-product-v4.md) and D-21 in [architecture v1](../architecture/2026-12-25-architecture-v1.md) take the place of that rule: Unidock asks at once ("批准 P-28 和 D-21，写进文档吧").
- UD-18.2: without a sign-in to Ed, or with less than 2 days left of it, Unidock opens Ed once in a tab behind and closes it again. A look at the two end times, with the owner's yes ("可以看"), showed first that opening Ed renews its sign-in.
- Owner sign-off: "UD-18 完成" (2026-12-30)

## Problems met

- Problem: in made-up data a date was written wrongly, and the page crashed in a test.
  - Status: solved.
  - How it was solved: the date was corrected.
- Problem: Escape in the card of an announcement on Today lost the place of the keyboard.
  - Status: solved.
  - How it was solved: the card is emptied after it has closed, not before. The test now also notices when nothing has the focus.
- Problem: the owner saw no Settings after .3.
  - Status: solved.
  - How it was solved: the browser had loaded another folder. The extension comes from the worktree's `output/chrome-mv3` and needs the reload arrow after each build.
- Problem: a sign-in to Ed that was refused opened a tab, although a newer one had come meanwhile.
  - Status: solved.
  - How it was solved: the newer one is used first. An earlier test had found it.
- Problem: a screen test on Moodle's announcements failed, also with the code of before.
  - Status: solved.
  - How it was solved: it read the page before it was drawn, and now waits for it.

## Evidence / checks

- `python3 scripts/check.py`, its 11 checks: all passed, with 529 rule tests and 415 screen tests.
- Each "Done when" of the plan:

| Task | Shown by tests and in a separate Edge with made-up data | Seen by the owner in their own browser, Chrome |
|---|---|---|
| .2 connects, and asks only after one try | yes, with a made-up Ed | not tried |
| .3 language, also after a restart | yes | Settings opens; the switch and the Chinese were not reported on |
| .4 time zone | yes | "时间方面没问题"; choosing another place was not reported on |
| .5 Today | yes | yes, 2026-12-30, with data of a real sync, before P-29; not yet as it is now, nor beside the mock |

- The code was broken on purpose in every task, and the tests failed for each fault, but for one in .2: that line was needless and is gone.
- The owner's own browser is Chrome, so what they saw was seen there. The runs with made-up data were in Edge.
- Not checked: .2 in Chrome; whether the real Ed also renews in a tab behind, since in the look its tab was in view; coming back from a real sign-in to Moodle; half a day of normal use.

## Still open

- Whoever never signs in to Ed gets the tab behind for 20 seconds at each opening of Unidock.
- After more than about 4 hours with the browser closed or the computer asleep, the student signs in to Moodle once.
- `npm audit` names known faults in packages, `cheerio` among them. They concern slowness or a stop on pages built for that. Nothing was changed.

## Next step

Development plan 5: a unit can be opened and its material read, Ed lessons included, and "New materials" joins Today.
