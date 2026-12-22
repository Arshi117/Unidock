---
type: product-spec
status: approved
date: 2026-12-22
task: UD-07
scope: Screen states and actions for P-16 to P-21 (time zones, account change, past units, storage, unread dates, sync check)
topics: [sync, deadlines, storage, states]
---

# Experience spec v1, daily-use states

Adds to the [experience spec v1](2026-12-17-v1-screens.md) and keeps its IDs. The decisions are in [product v1, daily use](../2026-12-22-product-v1-daily-use.md). **Approved** by the owner 2026-12-22 ("写进仓库").

## New shared states

| ID | State | User sees | User can | Accepted by | Affects architecture |
|---|---|---|---|---|---|
| G-08 | a different Moodle or Ed account is signed in (P-17) | no saved data; "You are signed in to Moodle with a different account. The data saved here belongs to the other one." | delete the saved data (asks once more), or keep it hidden | sign in with a second test account | yes: data and unsent marks tied to an account |
| G-09 | some items could not be read after repair (P-21) | "{n} items could not be read", with the names; the rest works as usual | open the list, open each original, sync now (A-02) | block one item, sync | yes: a result kept for every item |
| G-10 | storage nearly full (P-19) | "This browser is almost out of space for Unidock", with the past units it could clear and how much each frees | clear chosen units, or not now | fill the storage in a test profile | yes: size known per unit |

## New actions

- A-14 see what the last check found, per unit
- A-15 open or close "Past units"
- A-16 delete one past unit's saved data

## Changed screens

| Screen | State | User sees | User can | Accepted by |
|---|---|---|---|---|
| S-01 | first visit | also: "Sharing this computer? Use your own browser profile." | — | fresh browser profile |
| S-03 | empty (replaces "Nothing due in the next 7 days") | "No deadlines found for the next 7 days. Last checked {time}." | open Moodle or Ed to compare, go to S-04 | sample data with no deadlines |
| S-03, S-04 | a date could not be read, or two dates disagree (P-20) | the item above the dated ones: "Check the date on Moodle"; both dates if they disagree | open original | altered page HTML; two sources with different dates |
| S-03, S-04 | the computer is in another time zone (P-16) | the zone after each time, e.g. "20:55 (Malaysia time)"; exams in venue time with its zone | — | computer set to Kuala Lumpur |
| S-04 | empty | "No upcoming deadlines found in Moodle or Ed. Last checked {time}." | open Moodle or Ed to compare | sample data with no deadlines |
| S-06 | past unit (P-18) | "Past unit, updated {time}. It no longer updates by itself." | sync now, delete its saved data (A-16) | a unit 31 days past its end date |
| S-06 | an item is waiting for the student (P-21) | "Opens when you view it, because viewing counts on Moodle" | open it | an activity completed by viewing |
| S-06 | an item is gone from the site (P-21) | the saved item, "No longer on Moodle" (or Ed) | keep it | remove an item from test data |
| S-08 | results from past units | grouped last, marked "Past unit" | open result | a word found in a current and a past unit |
| S-09 | last check | per platform: "All {n} items checked, {time}", or "{m} of {n} could not be read" with a link to the list | A-14, sync now | one clean sync; one with a blocked item |
| S-09 | saved data | what cannot be fetched again if the browser is cleared (P-19); space used | delete all (A-09) | open after first sync |

While the check runs, the screen stays in G-05 ("Updating…"). A check that finds and repairs everything shows no message.

All new messages follow P-07 (English and 简体中文) and P-08 (keyboard, contrast, never by colour alone).
