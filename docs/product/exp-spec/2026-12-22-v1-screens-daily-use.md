---
type: product-spec
status: superseded
superseded_by: 2026-12-22-v2-screens.md
date: 2026-12-22
task: UD-07
scope: Screen states and actions for P-16 to P-22 (time zones, account change, completed units, storage, unread dates, sync check, problem report)
topics: [sync, deadlines, storage, states]
---

# Experience spec v1, daily-use states

Adds to the [experience spec v1](2026-12-17-v1-screens.md) and keeps its IDs. The decisions are in [product v1, daily use](../2026-12-22-product-v1-daily-use.md). **Approved** by the owner 2026-12-22 ("写进仓库"), and again the same day with the changes for P-18 and P-22.

## New shared states

| ID | State | User sees | User can | Accepted by | Affects architecture |
|---|---|---|---|---|---|
| G-08 | a different Moodle or Ed account is signed in (P-17) | no saved data; "You are signed in to Moodle with a different account. The data saved here belongs to the other one." | delete the saved data (asks once more), or keep it hidden | sign in with a second test account | yes: data and unsent marks tied to an account |
| G-09 | some items could not be read after repair (P-21) | "{n} items could not be read", with the names; the rest works as usual | open the list, open each original, sync now (A-02) | block one item, sync | yes: a result kept for every item |
| G-10 | storage nearly full (P-19) | "This browser is almost out of space for Unidock", with the completed units it could clear and how much each frees | clear chosen units, or not now | fill the storage in a test profile | yes: size known per unit |

## New actions

- A-14 see what the last check found, per unit
- A-15 move a unit between "This semester" and "Completed"
- A-16 delete one completed unit's saved data
- A-17 see and copy a problem report (P-22)

## Changed screens

| Screen | State | User sees | User can | Accepted by |
|---|---|---|---|---|
| S-01 | first visit | also: "Sharing this computer? Use your own browser profile." | — | fresh browser profile |
| S-02, S-09 | sorting units (P-18) | all units in two groups, "This semester" and "Completed"; on first use all start in "This semester" | move units between the groups, continue | first run; a unit added later |
| S-03 | empty (replaces "Nothing due in the next 7 days") | "No deadlines found for the next 7 days. Last checked {time}." | open Moodle or Ed to compare, go to S-04 | sample data with no deadlines |
| S-03, S-04 | a date could not be read, or two dates disagree (P-20) | the item above the dated ones: "Check the date on Moodle"; both dates if they disagree | open original | altered page HTML; two sources with different dates |
| S-03, S-04 | the computer is in another time zone (P-16) | the zone after each time, e.g. "20:55 (Malaysia time)"; exams in venue time with its zone | — | computer set to Kuala Lumpur |
| S-04 | empty | "No upcoming deadlines found in Moodle or Ed. Last checked {time}." | open Moodle or Ed to compare | sample data with no deadlines |
| S-06 | completed unit (P-18) | "Completed, updated {time}. It no longer updates by itself." | sync now, move it back (A-15), delete its saved data (A-16) | a unit moved to "Completed" |
| S-06 | an item is waiting for the student (P-21) | "Opens when you view it, because viewing counts on Moodle" | open it | an activity completed by viewing |
| S-06 | an item is gone from the site (P-21) | the saved item, "No longer on Moodle" (or Ed) | keep it | remove an item from test data |
| S-08 | results from completed units | grouped last, marked "Completed" | open result | a word found in a current and a completed unit |
| S-09 | last check | per platform: "All {n} items checked, {time}", or "{m} of {n} could not be read" with a link to the list | A-14, sync now | one clean sync; one with a blocked item |
| S-09, G-03, G-09 | problem report (P-22) | the full text of the report, and "Unidock does not send this. If you post it on GitHub, anyone can read it." | copy, close | a blocked item, then A-17 |
| S-09 | saved data | what cannot be fetched again if the browser is cleared (P-19); space used | delete all (A-09) | open after first sync |

While the check runs, the screen stays in G-05 ("Updating…"). A check that finds and repairs everything shows no message.

All new messages follow P-07 (English and 简体中文) and P-08 (keyboard, contrast, never by colour alone).
