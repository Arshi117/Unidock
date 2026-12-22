---
type: experiment
status: supports
date: 2026-12-22
task: UD-07
scope: Which time zone Moodle's dates use, whether course end dates are usable, and whether the calendar and the unit lists agree (E8)
topics: [moodle, deadlines, time-zone]
---

# Probe E8: Moodle dates, time zones and course end dates

Serves P-16, P-18 and P-20 in [product v1, daily use](../../product/2026-12-22-product-v1-daily-use.md). Earlier probes: [E0 to E7](2026-12-17-lms-access.md).

## Contract (written before running)

```
Question: (a) which zone do dates in Moodle page text use; (b) are course end dates usable for P-18; (c) do the calendar and the per-unit assignment and quiz lists agree (P-20)?
Decides: (a) how page dates are parsed; (b) whether P-18's 30-day rule stands or needs another signal; (c) whether two sources add anything over the calendar.
Measure: Unix time vs page text for the same item; end dates per unit; items in one source and not the other. Printed: counts and offsets, no names or grades.
Success: at least one item with both a Unix time and page text; an end date on most units.
Failure: no such item, or end dates empty or in the wrong year.
Stop when: one pass over the listed units; 20 minutes; at once on a rate-limit answer.
Real: Monash Moodle in the owner's session. Fake: nothing.
Skipped: any write; opening single activity pages (can tick "viewed"); only the per-unit list pages are read.
```

## Result (run 2026-12-22, owner's own session in ego-browser, read-only)

Counts read from the owner's account are left out.

| Question | Result | Verdict |
|---|---|---|
| (a) Zone of dates in page text | The assignment and quiz lists matched the calendar's Unix times exactly when read in the zone set in the owner's Moodle account | supports: read page text in the account's zone. Account and computer had the same zone, so which of the two Moodle follows rests on Moodle's design, not on this run |
| (b) Course end dates | Empty for most units; units from a year ago are still listed as in progress | **refutes** the end-date rule; the student sorts units instead (P-18) |
| (c) Calendar vs lists | From October 2026, the first month compared, no dated assignment or quiz in the lists was missing from the calendar. One assignment had two calendar entries: a general date, and one for the student that was days earlier. The list showed the student's own date | supports two sources: the calendar read carelessly gives the wrong date |

Also seen:

- `/mod/assign/index.php?id=` and `/mod/quiz/index.php?id=` list every item of a unit with its date on one page, without opening any activity. This is lighter and safer than the single pages E5 read.
- Other activity types carry deadlines too: SCORM packages, forums and group selection. The calendar has them; the two lists do not.
- The zone of the account can be read from the account's settings page.

Not checked: a deadline still to come (none was listed on the day); an account whose zone differs from the computer's; Ed and Allocate+ times; whether another cause than an override can give two calendar entries.
