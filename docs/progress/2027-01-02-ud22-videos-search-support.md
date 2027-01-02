---
type: progress
status: done
date: 2027-01-02
task: UD-22
scope: Videos play inside Unidock, search across all units, and the links of Student support; decision P-36, plan 8 and its building
topics: [extension, videos, search, student-support]
---

# UD-22 · Plan 8: videos, search and Student support

## What was done

- The owner approved [plan 8](../plans/2027-01-01-videos-search-support.md) with its three questions as recommended, and P-36 in [product v4](../product/2026-12-25-product-v4.md), on 2027-01-01 ("按推荐全部批准").
- One look at the owner's own pages, reading only (question 2, the owner signed in to Moodle). Only structure was kept; it stands in the plan under "Found on the way".
- UD-22.1: "Videos" on the page of a unit lists the lectures of Echo360 and plays them.
- UD-22.2: videos of YouTube, Panopto and Echo360 in lessons, pages and announcements play where the teacher put them, after a press.
- UD-22.3: "Videos" also lists those of lessons and pages; under an open slide with more than one stand its own.
- UD-22.4: a search box at the top of the side panel, over units, deadlines, materials, the text of pages and lessons, and announcements.
- UD-22.5: "Student support" with the student's Moodle pages that are no units and 38 links to Monash.
- New, as approved: the permission `declarativeNetRequestWithHostAccess`, the sites `echo360.net.au`, `monash.au.panopto.com` and `www.youtube-nocookie.com`, and the package MiniSearch 7.3.0.
- After the owner's first try (2027-01-02): the current week stands first and all others in order, and a text that is empty on Moodle is no longer named as not read, and a summer unit that stood in the menu twice is one. All three are in the plan under "Found on the way".
- One commit for each part on `claude/ud-22-videos-search-support`. `main` has not moved since the branch began, so there was nothing to take in.
- Owner sign-off: "完成" (2027-01-02), after trying the extension and the repairs that followed. Which of the points under "Still open" were tried was not said.

## Problems met

- Problem: a fault put in on purpose, "no videos" said too early, was counted as caught because the test failed for another reason.
  - Status: solved.
  - How it was solved: the faults are now put in only after the same test has passed; a test of its own holds this sentence.
- Problem: a text was made anew when the network went or came, which would have stopped a video that plays.
  - Status: solved.
  - How it was solved: links and pictures are changed where they stand.
- Problem: the first word of a Chinese input, typed in the search box on another page, would have vanished from the box.
  - Status: solved.
  - How it was solved: the box keeps what is typed until the results are open, and a test types that way.
- Problem: a folder that was opened from Today or the search left the keyboard at the title of the unit.
  - Status: solved.
  - How it was solved: the keyboard goes to the folder, and a test holds it.

- Problem: two texts stayed "could not be read" after every sync.
  - Status: solved in the code, not confirmed on the owner's data.
  - How it was solved: a look at the owner's Moodle, with their yes, showed that both are empty there. Empty and not read are now told apart by the place on the page that Moodle leaves for the text.

- Problem: a unit of the summer semester stood in the menu twice, once from Moodle and once from Ed.
  - Status: solved in the code, not confirmed on the owner's data.
  - How it was solved: where Ed's code and its own field name no semester, the name of the course does. What is then still unmatched is matched by unit code and year, if only one on each site fits.

## Evidence / checks

- All eleven checks of `python3 scripts/check.py`, run as its separate parts after each task. After the last one, and again after the repairs of 2027-01-02: 1046 rule tests and 1093 screen tests passed, the screen tests in two halves side by side.
- Code broken on purpose in 70 places (12, 10, 7, 16 and 6 in the five parts, 19 in the repairs), each of which made a test fail.
- The built extension in Chrome and Edge with made-up sites on this computer: the first sync, the list of lectures through a tab behind, all three players, the search, its index after a reload, and that other pages keep the rules of YouTube and Panopto. A real public YouTube video played in both. Student support stands there with its 38 links and a made-up page on Moodle that is no unit.
- Search measured with 3,000 made-up entries: at most 54 ms for a search (limit of D-14: 100) and 9 MB of memory (limit 100).
- The 38 addresses of Student support were opened twice; each page answers, and its title fits the name of the link.
- Not checked: a real lecture and a real Panopto video inside Unidock; whether a lecture starts by itself after the press; the search on the owner's own units; the page behind the sign-in of WES; how long the next sync takes, which reads all Ed lessons once more; an update from the version the owner has now, in a browser.

## Still open

- The owner's look, no hurry: play one lecture and one Panopto video, open "Videos" of one unit beside Moodle and Ed, search for five words, and open Student support.
- `npm audit` names known weaknesses in `css-what` and `domutils`, which came with cheerio (D-07) before this task. A page nested very deeply could make a sync slow or fail. A newer version inside the same cheerio has to be tried, as a small task of its own.
- Joining or parting a unit on Moodle and Ed by hand (A-10) is a later task, by the owner's word; the plan has it under "Later plans".

## Next step

The owner chooses the next plan from "Later plans" in plan 8. What a later look finds is repaired as a task of its own.
