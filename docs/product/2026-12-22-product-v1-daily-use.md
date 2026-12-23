---
type: product
status: superseded
superseded_by: 2026-12-22-product-v2.md
date: 2026-12-22
task: UD-07
scope: What v1 does about time zones, shared computers, new semesters, lost data, missed deadlines, checking each sync and problem reports
topics: [sync, deadlines, time-zone, storage, privacy]
---

# Product v1, daily use: P-16 to P-22

Adds to [product v1](2026-12-17-product-v1.md); nothing there is replaced. Screens and states: [daily-use states](exp-spec/2026-12-22-v1-screens-daily-use.md). Owner, 2026-12-22: "可以可以" to each of P-16 to P-20 as proposed in chat; P-21 is the owner's own request. **Approved** by the owner 2026-12-22 ("写进仓库"), after seeing both drafts. The same day P-16, P-18 and P-20 were changed after probe E8 and P-22 was added; approved again ("写进仓库").

## Decisions

**P-16 Every time says which time zone it is in when that could be unclear** (R-05a, R-14)
- Decision:
  1. Deadlines are shown in the computer's time zone, and "today" and "tomorrow" follow it.
  2. When the computer's time zone differs from the one set in the student's Moodle account, which stands in for the campus, each time names the zone it is shown in. A deadline of 23:55 in Melbourne reads "20:55 (Malaysia time)" on a computer in Malaysia in summer.
  3. Exams are always shown in the local time of the exam venue, with the zone named under the same condition.
- Why: Melbourne is 2 or 3 hours ahead of Malaysia, depending on daylight saving. A time read in the wrong zone can mean a late submission.
- Known ([E8](../architecture/prototype/2026-12-22-moodle-dates.md)): calendar dates are Unix timestamps, with no zone problem. Dates in Moodle's page text matched the zone set in the student's Moodle account, so page text is read in that zone, never in the computer's.
- To check before building: how Ed and Allocate+ write their times.
- Rejected: always showing campus time (wrong for a student who is travelling and does not notice the label).
- Revisit when: a student misreads a time.

**P-17 Stored data belongs to the account it came from** (R-06, P-02)
- Decision:
  1. Unidock keeps the Moodle and Ed account ID with the data. When either site is signed in to a different account, all stored data is hidden at once and the student chooses: delete it, or keep it hidden until the first account is back.
  2. Done and read marks still waiting to be sent are never sent to another account.
  3. Being signed out is not a change of account: G-02 applies and saved data stays visible.
  4. The install page tells people who share a computer to use their own browser profile.
- Cost, said plainly on the privacy page: anyone who can use the student's browser profile can see what Unidock saved.
- Rejected: a password lock (PN-12).
- Revisit when: students ask for it, or Unidock is used on lab computers.

**P-18 The student sorts units into "This semester" and "Completed"** — *owner, 2026-12-22: "让使用者自己去分就好了"* (R-05b)
- Decision:
  1. Every unit is in one of two groups, "This semester" or "Completed". Only the student moves a unit, either way, at any time. Unidock never moves one by itself.
  2. On first use the student sorts the units once. A unit not sorted yet, or one that appears later, is in "This semester", so nothing is missed.
  3. A completed unit stays readable and searchable. It leaves Today's lists and automatic sync; "Sync now" inside it still updates it. If Moodle's calendar shows a deadline still to come in it, that deadline is shown all the same.
  4. Nothing is deleted by age. The student deletes one completed unit's saved data, or everything (A-09).
- Why not by end date, as first proposed: most of the owner's units have no end date in Moodle, and Moodle still lists units from a year ago as in progress ([E8](../architecture/prototype/2026-12-22-moodle-dates.md)).
- Cost: the student sorts by hand; old units stay in "This semester" until then. A grade released later in a completed unit shows only after "Sync now" there.
- Rejected: moving units after 30 days (E8); Unidock suggesting which units look finished (owner chose sorting by hand).
- Revisit when: students leave old units unsorted and Today fills up with them.

**P-19 Losing or running out of storage is never silent** (P-05, R-10)
- Decision:
  1. Unidock asks the browser to protect its data from automatic clean-up.
  2. S-09 says what cannot be fetched again after the browser is cleared or the computer is changed: done and read marks that exist only in Unidock, hidden units, corrected unit matches, settings, and marks not sent yet.
  3. When storage is nearly full, Unidock says so and asks before removing anything. It offers the saved text of completed units, oldest first. Deadlines and the student's marks are never offered.
- Cost: on a new computer the student sets those items again.
- Rejected: a backup file in v1 (PN-13).
- Revisit when: a student loses marks they cared about.

**P-20 "Nothing due" is never claimed without proof** (R-05a, P-01)
- Decision:
  1. Moodle deadlines are read from two places where both exist: the calendar, and each unit's assignment list and quiz list. The lists show every date on one page and open no single activity, so nothing is ticked as viewed (P-15 rule 4). Every assignment and quiz ends up in one of three groups: has a date, has no date set, or date could not be read.
  2. If a date could not be read, or the two places disagree, the item is still listed, with "Check the date on Moodle" and a link. When they disagree, both dates are shown and the earlier one counts.
  3. An empty list says "No deadlines found", never "Nothing due", with the last successful check and links to Moodle and Ed. This replaces "Nothing due in the next 7 days" in S-03.
  4. One assignment can have two calendar entries: the general date and the student's own (an override). The student's own date is the one shown.
- Why: a missing deadline that looks like a free week is the worst mistake Unidock can make. E8 met a real case of rule 4 where the general date was days later than the student's own; showing it would have meant a late submission.
- Cost: more pages to read, so a slower first sync, and now and then a needless warning.
- Rejected: trusting the calendar alone (E8).
- Limit: a deadline a teacher mentions only in text or in class is in neither place and cannot be found.

**P-21 Every sync is checked, and what is missing is fetched again** — *owner, 2026-12-22: "在同步的时候，我觉得后台应该加一个脚本之类的去 check 是否每项都同步到了。没有同步到的内容咱们需要检测到，然后去修复"* (P-04, R-05a, R-05c)
- Decision: a sync is finished only after a check in the background, about every 30 minutes while the browser is open (P-04) and after "Sync now".
  1. **Compare.** For each unit, the check takes the list of items Moodle and Ed show now and compares it with what is saved. Every item gets exactly one result:

| Result | Meaning | What happens |
|---|---|---|
| synced | saved, and its details were read | nothing |
| missing | listed on the site, not saved | fetched again |
| failed | reading it gave an error or an unreadable page | fetched again |
| waiting for you | reading it would tick "viewed" on Moodle (P-15 rule 4) | read when the student opens it; not an error |
| link only | a type Unidock does not show (P-14) | name and link; not an error |
| gone from the site | saved, no longer listed | kept, marked "No longer on Moodle" (or Ed); a deadline follows P-15 rule 6 |

  2. **Repair.** Missing and failed items are fetched again once in the same sync, then in each later sync. Deadlines come first, then announcements, then material. If the site answers "too many requests", repair stops and continues in the next sync.
  3. **Tell the student.** A deadline or announcement still not read after the repair is shown at once; other material after 3 failed syncs. The message names the item and links to the original.
  4. **Marks.** The check also compares done and read marks. A mark the student pressed that is not on the site yet is sent again (G-07). A mark the student did not press is never sent.
- Safety rules:
  - A list that could not be read, or came back incomplete, never counts as "everything is gone" and never removes saved data.
  - If a unit that had items suddenly lists none, it is treated as a failed read, not as an empty unit.
  - Checking and repairing only read. No request is made only to keep a session alive (P-10).
- What it cannot do:
  - Repair a changed page. If Moodle or Ed changes its layout, fetching again fails the same way until Unidock is updated. The student is told; the developer is not, because nothing leaves the device (P-02).
  - Notice every edit. Moodle's list of activities carries no "last changed" time (public 4.5 source), so an edited page can look synced. The calendar and the announcement lists are therefore read in full every sync; how often assignment pages and material are read again is for the architecture to decide.
  - Run while the browser is closed. The check runs at the next start.
- Rejected: downloading everything every 30 minutes (Ed refused about 250 quick reads, E7; needless load on Moodle); a check on our server (R-11).
- Revisit when: real use shows false alarms, or items missed that the check called synced.

**P-22 A student can copy a problem report; Unidock never sends one** — *owner, 2026-12-22: "可以"* (P-02, R-08)
- Decision:
  1. "Copy problem report" is in S-09 and in every message that something could not be read (G-03, G-09).
  2. The student sees the whole text first, then copies it and decides whether and where to send it. Unidock sends nothing.
  3. The report is built only from this list: Unidock, browser and system version; platform (Moodle, Ed, Echo360, Allocate+); what was being read, by type (e.g. "quiz date"); error type and HTTP status; how many items were affected; date and time.
  4. It never holds names, account IDs, unit codes, titles, grades, page text, web addresses, tokens or cookies.
  5. It says that a GitHub issue is public.
- Why: data stays on the device (P-02), so without this nobody learns that Moodle or Ed changed a page.
- Cost: problems are heard of only when a student reports them, and a short report may not be enough to find the cause.
- Rejected: automatic error reports (R-08 check 1: no crash upload); copying the full log (it would hold study data).
- Revisit when: reports are too thin to fix problems with.

## Non-goals

| ID | Left out of v1 | Why | Revisit when |
|---|---|---|---|
| PN-12 | A password lock inside Unidock | Anyone who can use the browser profile can often open Moodle itself, so a lock would promise more than it gives | Students on shared computers ask |
| PN-13 | A backup file to export and import | Little is lost that cannot be fetched again (P-19); a file with grades is one more thing to protect | A student loses marks they cared about |

## Order

P-16, P-20 and P-21 protect against missed deadlines and belong in the first usable version. P-17's hiding and its rule on unsent marks must work before anyone but the owner uses Unidock. P-22 is needed before anyone but the owner uses Unidock. P-18 and P-19 can follow within v1.

## Acceptance

| ID | Accepted when | How it is checked |
|---|---|---|
| P-16 | with the computer set to Kuala Lumpur, a deadline of 23:55 Melbourne time shows the right local time and names the zone, on both sides of a daylight-saving change | automated test |
| P-17 | after signing in to a second test account, nothing of the first is visible and no waiting mark is sent | automated test; once by hand |
| P-18 | a unit changes group only when the student moves it; a new unit starts in "This semester"; a completed unit with a deadline still to come shows that deadline | automated test |
| P-19 | with storage nearly full, nothing is removed before the student agrees | automated test |
| P-20 | an assignment with an unreadable date is listed with "Check the date on Moodle" | automated test with altered page HTML |
| P-20 | an assignment with a general date and an earlier date of the student's own shows the student's own | automated test |
| P-21 | with one item removed from storage and one read blocked, the next sync restores the first and reports the second; an empty or cut-off list removes nothing | automated test |
| P-22 | with made-up names, unit codes, grades and tokens in storage, none of them appears in any report | automated test |
| P-21 | for one real unit, the check's item count equals what the owner counts on Moodle and Ed | by hand, owner's account; only the result is recorded |
