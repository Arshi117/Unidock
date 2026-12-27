---
type: progress
status: done
date: 2026-12-27
task: UD-15
scope: Development plan 2 written and built in five parts, from sorting units to one page with the staff announcements of Moodle and Ed
topics: [extension, announcements, moodle, ed, units, sync, screens]
---

# UD-15 · Plan 2: announcements and this semester's units

## What was done

The [plan](../plans/2026-12-27-announcements.md) and all five parts of it. What each part does and how it was checked stands there; "Found on the way" lists every choice made while building.

- .1: Manage units sorts units into "This semester" and "Completed". Completed ones leave Deadlines, the icon and the sync.
- .2: Ed is connected through the sign-in its own page keeps. A unit on both sites is shown once.
- .3: staff announcements from Ed, to read in full. Opening one marks nothing read.
- .4: Moodle's announcements on the same page. A forum is opened only when it is the one with every sign, and read only when its page says that it holds announcements (owner, 2026-12-27: "打开后再核对").
- .5: the page as in the mock, with filters, days, every state and the letters; the icon adds unread announcements to what is due in 7 days.
- Owner sign-off: "UD-15 完成" (2026-12-27)

## Problems met

- Problem: in the owner's first try Moodle's announcements "could not be read". The reader wanted the forum's number in every row of the list, as Moodle's source has it; on the real page that field is empty. The made-up page in the tests had copied the source, so no test could notice.
  - Status: solved.
  - How it was solved: an empty field is accepted, the made-up page is now like the real one, and the reader was run on the real pages of one unit with the owner's yes.
- Problem: the same failure was shown in two lines.
  - Status: solved.
  - How it was solved: Announcements shows only the one that names the units.
- Problem: emoji that a teacher had pasted stood there as many lines "Opens on Moodle".
  - Status: solved.
  - How it was solved: a picture that cannot be shown and is named by an emoji is shown as that emoji.
- Problem: after a new build the owner still saw the old version.
  - Status: solved.
  - How it was solved: an extension loaded from a folder takes new files only when it is loaded again with the round arrow on its card in `chrome://extensions`.
- Problem: a screen test ran out of time while another project's tests used the computer.
  - Status: solved.
  - How it was solved: one shorter test for each look of a state, with the same checks.
- Problem: work with a mark on Moodle can still stand under Overdue.
  - Status: open, put off by the owner (2026-12-27: "先记录这待讨论吧").
  - How it was solved: not yet; the plan holds a proposal under "To discuss later with the owner".

## Evidence / checks

- `python3 scripts/check.py`: all 11 checks passed after the last change, with 410 rule tests and 207 screen tests.
- The built extension in Edge and Chrome with a made-up Moodle and Ed, by a test program that is not in the repository. It ran before the letters and the three corrections above; those were checked by the tests.
- On the owner's account, reading only and each time with their yes: how Ed and Moodle answer, before .2, .3 and .4, and one unit's forum after the first try.
- By the owner in Chrome: Moodle's announcements are read and shown. For the rest they said that the task is done and did not say what they tried.
- Not checked: that Ed's sign-in lasts from day to day, long lists on the real Ed, an announcement unread on the real Moodle, and the loaded extension with real data in Edge.

## Still open

- Graded work under Overdue, together with how to make the reading more accurate.
- The icon always shows "?" for a student who never opens Ed (D-08). Another rule needs a new version.
- `SECURITY.md` still says that Unidock is in the design stage.
- Small leftovers in the code: plan, "Found on the way".

## Next step

Talk about graded work and the accuracy of the reading, then the next development plan (Today, Settings), in a new session.
