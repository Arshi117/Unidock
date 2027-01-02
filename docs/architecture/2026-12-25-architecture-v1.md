---
type: architecture
status: accepted
date: 2026-12-25
task: UD-12
scope: The form, stack, storage, sync, sign-in, marks, checks and release of Unidock's first release (D-01 to D-18)
topics: [extension, stack, storage, sync, sign-in, privacy, testing, release]
---

# Unidock architecture v1

- State: **accepted** by the owner 2026-12-25, D-01 to D-18. Asked for "接受 D-01 到 D-18" as the second of four numbered points, the owner answered "四件都同意".
- Builds on: [intent v4](../intent/2026-12-25-intent-v4.md) (R-01 to R-19, N-01 to N-05), [product v4](../product/2026-12-25-product-v4.md) (P-01 to P-24, H-01 to H-08), [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md) (S-, A-, F-, G-items), [visual style v4](../product/design-decisions/2026-12-25-visual-style.md), the [mock of all screens](../product/design-explorations/2026-12-25-all-screens-mock.html), probes [E0 to E7](prototype/2026-12-17-lms-access.md) and [E8](prototype/2026-12-22-moodle-dates.md), experiments E9 on [videos](prototype/2026-12-24-video-in-extension-page.md) and E10 on [a real extension](prototype/2026-12-25-extension-background.md), [terms and privacy check](../research/2026-12-19-terms-and-privacy.md).
- D-01 replaces the form in the old R-04 ("a website plus a browser extension"); R-19, confirmed the same day, says extension only. What changed elsewhere is under [Other documents](#other-documents-this-changed).
- "Not proven" marks what nobody has tried. A decision that rests on such a fact has a line **If it turns out false**.

## Starting facts

| Fact | Source |
|---|---|
| €0 a month; at most one store fee of about US$5, only if a store is used later | assumption told to the owner 2026-12-24, not confirmed |
| Chrome and Edge on a computer; no phone, Safari or Firefox | P-02, PN-08 |
| Monash's Moodle cannot be read by a server or by a website: its mobile service is off, it sends no cross-site permission header, and its session cookie is `HttpOnly` and `SameSite=Lax` | E0; public header check, 2026-12-24 |
| Unidock is given out on GitHub first, not in a store | owner, 2026-12-24: "我们先放github吧" |
| The language is open: "之后决定" (owner, 2026-12-24). D-03 chooses one | owner |
| No release date and no hours per week are set; most code will be written by agents | not answered; assumption |
| No reference project to follow | owner, 2026-12-24: "没有" |
| Nothing may leave the device; no account, statistics or crash upload | H-04, R-08 |
| Monash and Ed are to be asked in writing before a public release | terms and privacy check |

## Trust boundaries

Each decision below names the boundary (B1 to B6) it follows from.

| | Part | May read | May send |
|---|---|---|---|
| B1 | **The extension's background program** (service worker): the only part that reads or changes learning data on Moodle, Ed and Echo360, in the student's signed-in browser | what the student can see there and P-12 lists | reads, and the student's own done and read marks, each on their press |
| B2 | **The extension's pages** (what the student sees): hold power, because any script running in them could read everything saved | the local store | commands to B1; nothing to the network except the pictures of the text on the screen, and the files and players the student opens |
| B3 | **Content from Moodle and Ed**: written by others, so never trusted | nothing | nothing: it is cleaned before it is shown and never runs a script |
| B4 | **Monash's sign-in page** (Okta): password and MFA code | Unidock has no access to that site at all | nothing |
| B5 | **The student's device**: the store holds grades, texts and the Ed sign-in token | the student, and anyone who can use the browser profile | nothing |
| B6 | **Our side**: the GitHub repository and its releases | no student data, ever | the program itself. Whoever can publish a release can reach every student's data, so this is the most valuable target |

There is no server.

## The system in one picture

```mermaid
flowchart LR
  subgraph Browser["The student's own Chrome or Edge"]
    subgraph Ext["Unidock extension"]
      W["Background program: connectors, sync, check, marks"]
      DB[("Local store")]
      P["Pages in a tab: Today, Deadlines, Units…"]
    end
    O["Monash sign-in page"]
  end
  M["Monash Moodle"] -->|reads| W
  E["Ed"] -->|reads| W
  X["Echo360 lecture list"] -->|reads| W
  W -->|"done and read marks, on the student's press"| M
  W -->|"done and read marks, on the student's press"| E
  W --> DB
  DB --> P
  P -->|"commands: sync now, done, read"| W
  V["YouTube, Panopto, Echo360 players"] -->|in a frame| P
  O -.->|"no access"| Ext
  G["GitHub release"] -->|"the student downloads and installs"| Ext
```

Reading: the student clicks the Unidock icon and a normal tab opens with the screens of the mock. The screens show only what is saved on this computer, so they open at once and also work offline. In the background the extension reads Moodle and Ed in the student's own signed-in browser and saves the result; the open screen updates by itself. Pressing "Done" or "Read" saves the mark here and sends it to Moodle or Ed. No server exists, so no data can reach one.

## Decisions

### D-01 · Form: a browser extension whose own pages are the product (R-04, R-11, P-02, H-04, H-08)

- Context: R-04 said website plus extension. The owner reopened it on 2026-12-24 ("一定要做插件吗？").
- Guarantee: what Unidock reads never leaves the student's browser, and the student needs one thing only.
- Options: see the comparison below.
- Why: Moodle can be read only in the student's signed-in browser (B1), so an extension is needed in every form that passes the gates. Its own pages can show everything; a website would add a second program, a passage between the two through which student data flows, and a place to host.
- Where the data is and how it reaches the screen: the background program writes to the extension's own store; the pages of the same extension read that store. No website, message channel or server is involved. The manifest names no website that may connect (`externally_connectable` is left out), so no web page can ask for the data.
- Rejected: (A) website plus extension: passes the gates, but costs more for the same screens; (C) website with a server that signs in for the student: fails H-04 and H-08, and H-05 where it stores the password; (D) desktop program with a browser inside: the student would sign in to Monash inside our program, which puts B4 in our hands. Also dropped: a userscript (needs another extension), a bookmarklet (no background, no store), an official Monash interface (needs an approval nobody has).
- Revisit when: phone use is wanted (PQ-01), or Monash offers an interface for students.
- Consequences: there is no web address to open Unidock from; it exists only in the browser where it is installed. Nobody can look at it before installing, except in pictures. A website added later is extra work, kept small by D-17.
- Owner: chosen 2026-12-25 ("只做插件"), after the comparison and the video test. Accepted 2026-12-25, after R-19.

| | A Website + extension | **B Extension only** | C Website with a server | D Desktop program |
|---|---|---|---|---|
| Data lives in | the extension, and the page of our site while open | the extension | our server | the program |
| Who could reach it | whoever controls our site's code or address, or the extension's release | whoever controls the extension's release | us, and anyone who breaks in | whoever controls the program's release |
| Student installs / opens | the extension / our address | the extension / its icon | nothing / our address | the program / the program |
| Running cost | €0 on a free host, plus a domain if wanted | €0 | grows with students | €0; whether signing the program costs money was not checked |
| Updates | site at once, extension separately; the two versions must fit | one | at once | one |
| Phone later | needs P-02 option B in both | same | works | no |
| More universities later | a connector (R-03) | a connector (R-03) | a server connector per university | a connector |
| Items that change | none | R-04; S-01, G-01; wording in N-01 | R-04, R-10, R-11, P-02, P-10, N-02 | R-04, R-11, P-02, P-10, PN-08 |
| Hard gates | pass | pass | **fails H-04, H-08** (and H-05 with a stored password) | **fails H-08** |

### D-02 · Delivery: a zip on GitHub, loaded by hand; stores later (R-07, R-08)

- Context: B6. The owner wants GitHub first. A student can install an extension that is in no store only by "Load unpacked" with developer mode on, in Chrome and in Edge, and the browser does not update it (checked 2026-12-24 and 2026-12-25). Edge also describes ways through the Windows registry or a preferences file; they are meant for bundled software and administrators and need changes to the computer.
- Guarantee: a student can see which version they have and check that the download is what we published; saved data survives an update.
- Options: (a) GitHub release only; (b) Chrome Web Store and Edge Add-ons; (c) both.
- Decision: (a) now. The manifest carries a fixed `key`, so the extension's ID, and with it the saved data, stays the same after an update (E10: the data was the same after loading a new version from another folder). Releases are made immutable, which GitHub signs. An update is: download, replace the folder, press reload.
- Why: no fee, no review, and the owner is the first user. Nothing in the build ties Unidock to GitHub, so a store can follow.
- Rejected: (b) now: review takes days, the store wants a privacy policy, and a public listing needs Monash's and Ed's answers first; (c) two routes to look after for one user.
- Revisit when: anyone but the owner is to use it, or students fail at the installing steps.
- Consequences: installing takes about six steps, developer mode stays on, and Chrome describes this route as meant for development. Chrome switches such extensions off when developer mode is switched off. That Unidock is still there after a restart, and that replacing the folder and pressing reload works, is tried by hand with the first real build. **If it turns out false**: a new version is loaded from a new folder, which kept the data in E10; and if Unidock were gone after a restart, a store (b) would be needed before anyone but the owner uses it. Students do not get a fix unless they fetch it; when Moodle changes a page, old copies stay broken. Unidock does not ask GitHub for new versions by itself, because that would be a request the student did not press; Settings gets a link "See the latest version". The key in the manifest is a public one; its private half stays out of the repository. An ID from our own key may differ from the ID a store gives; then the data saved under the old ID does not move over.
- Owner: GitHub first, 2026-12-24 ("我们先放github吧"). The rest: accepted 2026-12-25.

The repository is public, so **any published release is a public release**. The written answers from Monash and Ed come first. Until both exist, a build stays on the owner's computer or in an unpublished draft.

### D-03 · Language and build: TypeScript, built with WXT, on npm (R-03, R-05e)

- Context: an extension runs JavaScript. The choice is what it is written in and what packs it. No code may be loaded from elsewhere at run time (B2, B6).
- Guarantee: every value from Moodle or Ed has a checked shape before the rest of the program sees it, and the package is built from the repository alone.
- Options: (a) TypeScript with WXT; (b) TypeScript with plain Vite; (c) plain JavaScript without a build.
- Decision: (a). TypeScript 7, WXT 0.21 (it uses Vite), npm as it comes with the Node.js 24 already on this computer. Exact versions are locked when the project is set up.
- Why: TypeScript finds mistakes before the program runs, which matters most where pages of unknown shape are read. WXT writes the manifest and packs background program, pages and content script, each of which needs its own form.
- Rejected: (b) works, but the manifest, the three outputs and reloading while building would be our own scripts to maintain; (c) no types between parser and screen, in the place where mistakes hide deadlines.
- Revisit when: WXT gets no release for six months, or blocks an update of TypeScript or Vite.
- Consequences: WXT is not yet at version 1.0, so an update can break the build. Only the entry files may use it, so it can be replaced by plain Vite. Whether WXT 0.21 works with TypeScript 7 is not proven and is tried first when the project is set up; if it does not, TypeScript 6 is used.
- Owner: accepted 2026-12-25.

### D-04 · Screens: React with our own styles (P-07, P-08, P-11)

- Context: B2, B3. Eleven screens with many states, all drawn; light and dark; English and 简体中文; everything by keyboard.
- Guarantee: each screen is a picture of the saved data, so it cannot show something the store does not hold.
- Options: (a) React; (b) Preact; (c) Svelte; (d) no framework, as in the mock.
- Decision: (a) React 19 with plain CSS taken over from the mock. No component library. Moving between screens uses the part of the address after `#`. All text is in two typed tables, one per language, so a missing translation fails the check. The font files are part of the package.
- Why: the best known of the four, so agents and later helpers make the fewest mistakes. Its size does not matter: it is loaded from the disk, not from the network.
- Rejected: (b) its current main version is three months old (2026-09-30), and what it saves is download size; (c) fewer people know it, no gain here; (d) partial updates while a sync runs (G-05) would be written by hand on eleven screens. The browser's own translation system for extensions was also dropped: it follows the browser's language and cannot be switched in Settings (P-07).
- Revisit when: opening Today misses the time in E10, and measuring shows React is the cause.
- Consequences: the mock's code is not reused, only its styles and drawings. Every control is our own, so its keyboard use and its words for screen readers are ours to test (D-18).
- Owner: accepted 2026-12-25.

### D-05 · Storage: the browser's own database in the extension (P-02, P-05, P-17, G-04, G-08)

- Context: B5. Text for all units, for years, with a history of what changed. Files and videos are not copied (PN-06).
- Guarantee: what was saved survives closing, restarting and updating, stays on this computer, and is hidden from the first check that sees another account.
- Options: (a) IndexedDB through Dexie; (b) the extension's simple key-value store; (c) SQLite compiled for the browser.
- Decision: (a) Dexie 4.
  - **One database per pair of accounts** (Moodle user, Ed user). A sync first reads both account IDs. An account not known yet is filled in on the database that exists, so connecting Ed later keeps everything. Only a known and different one counts as another account: then the current database is hidden at once, its unsent marks stay in it, and the student chooses (G-08). "Keep hidden" leaves it closed until that account is back; "delete" removes the whole database.
  - Tables: units and their matches, items (each with its check result, P-21), deadlines with every date found, announcements, texts, grades, marks waiting to be sent, sync jobs, settings.
  - Dates are kept as points in time together with where they came from; the zone is applied only on the screen (D-11).
  - The extension asks for `unlimitedStorage`, which by Chrome's documentation exempts it from the browser's quota and clean-up. `persist()` is asked for too, but was refused in Chrome and Edge in E10. Clean-up under pressure was not tried.
  - Each version of the tables has a step that brings older data along.
- Why: built into the browser, made for this amount, readable from the background program and the pages alike. Dexie tells an open page when the background program has changed something, which is what G-05 needs.
- Rejected: (b) reads and writes whole values, no search by date or unit; (c) a second database program inside the package, for queries we do not need.
- Revisit when: the saved text of one student passes 500 MB, or a list takes over 200 ms to read.
- Consequences: opening Unidock shows saved data at once, before the account check has answered. If someone else has signed in to Moodle in the same browser profile, the first student's data is visible for those seconds, and for longer when offline. P-17 rule 1 allows it: hidden "as soon as Unidock sees" the other account. The data is not encrypted: anyone who can use the browser profile can read it (P-17, PN-12). By Chrome's documentation clearing browsing data does not remove an extension's storage (not tried for this database). Removing the extension does. No copy exists on another computer (P-19).
- Tested in E10 (supports): a large set of made-up records was the same after the background program stopped, after a restart and after an update, in Chrome and Edge.
- Owner: accepted 2026-12-25.

P-05 is answered here: kept are deadlines with instructions, announcements, unit structure, file names, page and lesson text, grades. Pictures inside a text are loaded when it is shown and are missing offline.

### D-06 · Reading Moodle, Ed and Echo360: only from the background program, only named addresses (R-01, R-02, R-11, R-13, P-12, H-02, H-05)

> Replaced in part by D-19 (UD-16, 2026-12-29): one more address in the list of sites, for pictures only.

- Context: B1, B4. In a page of the site itself, Moodle answers its own data calls and pages with the student's session, and Ed answers with the token its web app keeps (E1b, E2b). E10 shows the same from an extension.
- Guarantee: nothing outside P-12's list is requested, with one named exception (the time zone, below), and no request except a mark changes anything.
- Options: (a) the background program asks the sites directly; (b) a hidden Moodle or Ed tab in which our script asks; (c) reading only while the student has the site open.
- Decision: (a).
  - One connector per site, each a list of named requests. All of them go through **one gate** that knows every allowed address and whether it reads or marks. Only pictures, files and players are loaded by the pages themselves; there the content policy is the gate (D-13). Anything not on the list is refused.
  - **Moodle**: its data calls for units, items, completion, calendar and announcement text; pages for announcement lists, assignment and quiz lists, grades, attendance, own quiz reviews and texts. The account's settings page is read for one value, the time zone (P-16). Nothing else on that page is kept (P-12; owner, 2026-12-25: "确认"). It is read at the first sync and then once a day.
  - **Ed**: `edstem.org/api` with the token. A small script on `edstem.org`, and only there, copies the token when the student has Ed open; it reads nothing else. The token is kept in extension storage closed to such scripts, and is deleted by "Delete all" and when Ed refuses it. Of staff threads only type "announcement" is kept (P-12). Lessons are read without `view=1`, which would mark them viewed. Own quiz and code results are read with them.
  - **Echo360**: the lecture list, after the sign-in of D-09. Until then a unit's Videos part shows its recording link as one entry.
  - **Exam timetable**: not built and not asked for until probe E6 is rerun with published exams (P-13).
  - Sites named in the manifest: `learning.monash.edu`, `edstem.org`, Ed's file host, `echo360.net.au`, `monash.au.panopto.com`, `www.youtube-nocookie.com`. Not named: Monash's sign-in page, "all sites", the reading of tabs or history, cookies.
- Why: it works. In E10 the background program read account, units, calendar, assignment list, grade page and Ed's lesson list with no Moodle or Ed tab open, and every count equalled the one on the sites.
- Rejected: (b) opens tabs the student did not ask for, every half hour; kept as the way out below; (c) fails P-04: announcements would be missed.
- Revisit when: Moodle or Ed refuses requests that come from an extension.
- Consequences: when loaded by hand, the browser shows **no** warning about these sites (a store install would). So the installing steps on GitHub and the first page must name every site Unidock can read and change, and release notes must name a new one. A token that lets anyone act as the student on Ed lies in the extension's storage, as it already does in the browser's storage for Ed. Ed's interface is not documented and can change any day.
- Tested in E10 (supports), in Chrome only: the first read, four half-hourly ones, and two more with third-party cookies blocked. Not proven in Edge, which needs one more sign-in, and for the kinds of page E10 did not read ([open questions](#open-questions-and-risks)).
- **If it turns out false** (P-04), for example in Edge: option (b), one inactive tab per site, only while Unidock is open. P-04's "about every 30 minutes" would then need a new version.
- Owner: accepted 2026-12-25.

### D-07 · Understanding pages: separate readers that say "I can't read this" (H-03, P-12, P-20, G-03)

- Context: B3. Grades, assignment details and announcement lists exist only as Moodle pages (E1b, E5), which can change without notice.
- Guarantee: a page that is not understood is never taken for an empty page.
- Options: (a) reading the text of the page in the background program with a parser library; (b) an invisible extra page of the extension that uses the browser's own parser; (c) letting a script in an open Moodle tab read it.
- Decision: (a) cheerio, in its small build. Each page type has one reader: page text in, checked records out, or one of "signed out", "not allowed", "changed". A page that answers without an error is no proof: signed out, Moodle still sent an answer for the assignment and grade pages (E10). So every reader first looks for marks that must be there, such as the heading of the table; without them the answer is "changed". Data calls are checked in the same way with Valibot.
- Why: a reader is then a pure function that can be tested on made-up pages without a browser. The background program has no parser of its own.
- Rejected: (b) an extra page to start, feed and close for the same result, and tests would need a browser; (c) fails P-04.
- Revisit when: the reader for a page breaks more than twice in a semester.
- Consequences: when Moodle changes a page, that part stops with a message until Unidock is updated and the student has fetched the update. Only Monash's page layout is covered.
- Tested in E10: cheerio's small build ran in the background program and read Moodle's pages there.
- Owner: accepted 2026-12-25.

### D-08 · Sync: small saved jobs, then a check (P-04, P-21, G-03, G-05, G-11, S-02)

> Replaced in part by D-20 (UD-17, 2026-12-29): the grade page is read with the unit's lists, not after the announcements

- Context: B1. By Chrome's documentation the browser stops a background program 30 seconds after the last event or extension call, any single task after 5 minutes, and one whose request gets no answer for 30 seconds. Requests and saving do not keep it alive: in E10 a run of only these was stopped in Chrome and in Edge, while one with an extension call at each step ran to its end in both. Ed refused about 250 quick requests (E7).
- Guarantee: a sync that is interrupted goes on where it stopped, and every item ends with exactly one of P-21's six results.
- Options: (a) a list of small jobs in the store; (b) one long run kept alive by tricks; (c) syncing only while a Unidock page is open.
- Decision: (a).
  - **When**: opening Unidock, "Sync now", and a browser alarm every 30 minutes. An alarm does not survive an update, so each start of the background program sets it again if it is missing. Only one sync runs at a time, by a browser-wide lock.
  - **How**: each job is one request with its result. Before the first job an alarm for going on is set, and it is removed when the list is empty; so a sync goes on however early the browser stops it. Each job makes one small extension call, which keeps the program alive. A run ends itself after 4 minutes. Every request gives up after 25 seconds. Moodle and Ed have separate lists, so one can fail alone (G-03).
  - **Order**: account IDs, the time zone when it is due, unit lists, deadlines, announcements, grades, item lists, then material. Everything is saved as it arrives, so S-03 can open early (S-02).
  - **Speed**: at most 2 requests at a time to Moodle and 1 to Ed with a pause of 0.5 seconds (a start value). "Too many requests" stops that site until the next sync; other errors wait longer each time.
  - **The check** compares the lists with the store, fetches what is missing once, and gives the results. A list that is unreadable, incomplete or suddenly empty changes nothing saved. A unit counts as dropped (G-11) only when both unit lists were read completely and it is on neither; if all are gone, that is a failed read. A unit gone from only one site stays, without the deadlines of that site (P-18 rule 5).
  - **The badge** counts unread announcements and what is due soon, of this semester's units and of Moodle pages without a unit code (P-03). When the last complete check is older than 2 hours, failed, or a site is signed out or has another account, it shows "?" instead of a number, so that an old number never says "nothing due" (H-03).
- What is read again, and how often (P-21 leaves this to the architecture):

| What | Read again |
|---|---|
| Unit lists, item lists, calendar, assignment and quiz lists, announcement lists, grades, attendance, Ed lesson lists | every sync, for units of this semester; calendar, assignment and quiz lists also for Moodle pages without a unit code (P-03) |
| Own results of Ed quiz and code slides | when Ed's list shows a changed status, and when the student opens the lesson |
| Echo360's lecture list | the first time in a browser session that the student opens a unit's Videos part or a recording |
| One assignment's or quiz's own page | when it is new, when its line in a list changed, when the student opens it, and once a day while it is due within 14 days |
| Page and lesson text | when it is new, when its name or a change time in the list changed, when the student opens it, and otherwise once a week |
| Anything that Moodle ticks when viewed | only when the student opens it (P-15 rule 4) |
| Completed units | only by "Sync now" inside them (P-18) |

- Why: the browser decides when the background program ends, so progress has to be on the disk, not in memory.
- Rejected: (b) goes against the browser's rules and still ends when the browser wants; (c) fails P-04 and the badge.
- Revisit when: a sync of this semester's units regularly takes over 5 minutes, or a site refuses requests in normal use.
- Consequences: nothing is read while the browser is closed. A first sync with many units takes many minutes. An edited text can look up to date for a week unless it is opened. Requests repeat every half hour even when nothing is new; for four units that is an estimated 30 to 40.
- Tested in E10 (supports), in Chrome: alarms came on time, each started a background program that had been stopped, and each read everything.
- **If it turns out false** (P-04): if alarms do not run as documented, sync runs when Unidock is opened and by "Sync now", and P-04 needs a new version.
- Owner: accepted 2026-12-25.

### D-09 · Staying signed in without touching the sign-in page (P-10, N-02, PN-11, G-02, H-05)

> Replaced in part by D-21 (UD-18, 2026-12-30): "Renewing Moodle" is not built

- Context: B4. Moodle ends a session after 4 idle hours; Ed's token lasts up to 14 days (E4). How long Monash's own sign-in lasts is not known.
- Guarantee: Unidock cannot see the Monash password or code, because it has no access to the page where they are typed.
- Options: (a) no access to the sign-in page; renewing through an inactive tab; (b) access to the sign-in page, to follow it in the background; (c) no renewing.
- Decision: (a).
  - **Signed out** is recognised per site: Moodle's data call says a login is required; Ed is expected to answer 401 (not proven; any other refusal counts as "can't be read right now", G-03, and the token is kept). A Moodle page that cannot be fetched proves nothing: signed out, Moodle sends the request on to the sign-in site, which Unidock may not read, and that looks the same as being offline (E10).
  - **Renewing Moodle**: when a sync finds Moodle signed out, the background program opens Moodle's address in an inactive tab, whether or not a Unidock page is open (owner, 2026-12-25: "在后台续，页面可以不开"). It does so at most once per 4 hours (opening Unidock lifts that limit), only when the browser already has a normal window open, and never takes the front. After a renewal that failed it does not try again by itself until Moodle answers as signed in or the student opens Unidock. The renewal worked only when the background program's next data call returns the account ID; arriving at Moodle's address is not enough, because a sign-in error can stand there too (E5). If the tab is at Moodle and the call fails, the address is loaded once more. After that, or after 20 seconds, the tab is closed, the badge shows "?" and the banner asks (G-02). If the student has clicked on the tab, it is theirs and stays open. The browser shows Unidock the address of a tab only on sites it has permission for, so it sees only whether Moodle was reached.
  - **Echo360**: the unit's recording link in Moodle is opened the same way, once per browser session, when the student opens the Videos part or a recording. The link is called with `triggerview=0`, which by Moodle's public source records no view and so ticks nothing. In E10 this signed Echo360 in with no input and with third-party cookies blocked, and the lecture list could then be read, once, from a page of the extension.
  - **Ed**: the token is taken again whenever Ed is open. When it is missing or has less than 2 days left, Ed is opened once in an inactive tab, under the same limits; that is also how the first run finds out whether the student is signed in to Ed. If it is refused, the banner asks.
- Why: asking for permission on the sign-in page would make the guarantee rest on our promise instead of the browser's rule.
- Rejected: (b) puts password and code within reach (H-05); (c) the student would sign in several times a day (P-10).
- Revisit when: real use shows how often the banner appears.
- Consequences: a tab can appear for a few seconds and close again, also while the student is doing something else in the browser. This is what P-10 rule 2 in product v4 says. A browser left open and unattended can be signed in to Moodle again without anyone there, as long as Monash's own sign-in is still valid; that is the reading of clause 2.6.13 that P-10 names, so the question to Monash must say so. Regular reads keep the Moodle session alive (P-10).
- **Not proven, and E10 does not settle it**: that an inactive tab completes *Monash's* sign-in once Moodle has logged out (for Echo360, with Moodle signed in, it worked), and that Ed renews its token there. Real use shows it. **If it turns out false**: no silent renewing; G-02 appears after each 4 idle hours, and for Ed at the latest every 14 days.
- Owner: accepted 2026-12-25.

### D-10 · Marks: saved first, sent once, only on a press (P-06, P-15, R-09, H-02, G-07)

- Context: B1. Marks are the only thing Unidock changes. Sending was never tried on either site.
- Guarantee: a mark goes out only for a press the student made, only to the account it was pressed for, and the press is never lost.
- Options: (a) a waiting list in the store that the background program works off; (b) sending straight from the page; (c) no sending, the original site opens instead.
- Decision: (a).
  - A press is written to the waiting list with item, account, wanted state and time, shown at once and sent at once. If it fails it is tried again with each sync; after 3 failures the item offers the link (G-07).
  - Before each sending the signed-in account is compared; another account sends nothing (P-17).
  - Only the "Done" and "Read" buttons can write to the list. "Mark all as read" writes one entry per listed announcement that is unread in Unidock.
  - Afterwards the item is read again. While a press waits, it wins; otherwise the site's state wins, except over the note "by age" of the first sync (below).
  - Where the site keeps no mark (Moodle material without completion, announcements without read tracking), the mark is Unidock's own: never sent, never overwritten by a sync, and it can be undone (P-06, P-15).
  - Calls found in public code, none tried:

| Mark | Call | Undo |
|---|---|---|
| Moodle material done | `core_completion_update_activity_completion_status_manually`, open to the web page's own calls in Moodle 4.5 | the same call |
| Moodle announcement read | `mod/forum/markposts.php` with the discussion's number. **Without that number it marks the whole forum**, so the gate refuses it | none at Monash |
| Ed slide done | the "complete" call of Ed's web app | none; Unidock says so first |
| Ed announcement read, unread | Ed's read and unread calls per thread | yes |

- **Moodle posts that only grew old**, after the first sync (P-06): Moodle shows posts older than a set age as read by itself. The standard is 14 days; Monash's value is not known. Rule: every post Moodle still shows as unread proves that posts of that age are not hidden by age yet. "Read" is taken over from Moodle only for posts no older than the oldest age proved this way; an older one stays unread here until the student presses. 
- **First sync** (P-06): for announcements posted in the last 7 days the site's own state is taken; older ones are saved as read with the note "by age", which is never sent. A later sync does not turn them back to unread. For the last 7 days the rule above is not used. If Monash's age value were below 7 days, a recent post that only grew old would come in as read; that risk is accepted. "First sync" is meant per account and site, and lasts for each unit until its announcement list has been read completely once.
- Why: a press must survive a closed browser and a signed-out site, which only a list on the disk gives.
- Rejected: (b) lost when the tab closes; (c) the owner wants both directions (P-15).
- Revisit when: Monash or Ed objects, or a test shows that a mark changes more than itself.
- Consequences: a mark can reach the site minutes or days after the press. An older announcement that the student read on Moodle can need one more press here; this concerns only posts that turned old before Unidock saw them read. P-06 asks for both "read on Moodle → read in Unidock" and not taking over "read" from a post that is merely old; Moodle does not show which of the two it was. After the first sync this choice never hides an unread announcement. At the first sync an announcement older than 7 days that the student never read is not pointed out; the owner chose this (P-06).
- **If it turns out false** (P-06, P-15): each of the four rows stands alone. One that does not work, or changes more than itself, is switched off; its button then opens the original site (P-15), and for announcements the mark is kept in Unidock only, which needs a new version of P-06.
- Owner: accepted 2026-12-25. **No row is built as sending before one real try, with the owner's yes for each.**

### D-11 · Deadlines and times: one pure calculation from every date found (P-16, P-18, P-20, H-03, G-06)

- Context: B3. Dates come as points in time from the calendar and as text on pages, in the zone of the Moodle account (E8).
- Guarantee: a deadline Unidock has found is shown with its date, or as "Check the date on Moodle"; it never disappears silently.
- Options: (a) save all dates found and work out the shown one each time; (b) save only the winning date; (c) trust the calendar.
- Decision: (a), as one function without side effects.
  - For each item: the calendar entry, the line in the unit's assignment or quiz list, and for Ed the lesson's date. The student's own date (an override) wins. Two sources that disagree are both shown and the earlier one counts. Earlier values are kept, for "changed from".
  - Page text is read in the zone of the student's Moodle account, which is read from their settings page (D-06). How Ed writes times is not proven; until it is looked at, a time without a zone counts as "could not be read". The same holds for Moodle's page text while the account's zone is not known or may not be read; the calendar's points in time need no zone.
  - A Moodle page without a unit code stays under Student support, as P-03 says. If it has a deadline, that deadline still stands in Today and Deadlines, under the page's name (P-03; owner, 2026-12-25: "可以").
  - Zones and daylight saving are worked out by the browser's own `Temporal`; the lowest supported version is Chrome and Edge 144.
  - Moodle's outage notices come from the same calendar (G-06).
- **P-15 rule 6, how Moodle drops submitted items** (public 4.5 source, 2026-12-25): the *timeline* leaves out an assignment once it is submitted or ticked, and a quiz once it is attempted, ticked or closed. The *month view* keeps them. But it leaves out what the student has switched off in Moodle's own calendar filter, and Moodle's reminders to tick something off once that is ticked. So Unidock reads the month view, never the timeline, and trusts its silence only this far:
  - An assignment or quiz that has a date in the unit's list but is missing from the calendar means the calendar is incomplete, most likely by that filter: its silence changes nothing, and Sources says so and points to the filter (S-09). The assignments and quizzes themselves still come from the unit's lists, so the badge goes on counting.
  - "Moodle no longer lists this" is shown only when the item is missing from the calendar *and* from the unit's list, both were read completely, and the unit is still on Moodle.
  - An item still in the list without a date has "no date set" (P-20).
  - Other kinds of deadline (SCORM, forum, group selection) are only in the calendar. One that disappears there is kept, with the hint, as P-15 rule 6 says. One that a filter hid from the start is not found.
  - That Monash's Moodle behaves like the public source is INFERRED. **If it turns out false** and the month view drops submitted items too, nothing is lost: they stay saved and are in the unit's lists; only the hint would then never be shown for them.
- Why: P-20 needs both dates to notice a disagreement, and a pure function can be tested with every case in the experience spec.
- Rejected: (b) cannot show a disagreement or a change; (c) E8 met a general date days later than the student's own.
- Revisit when: a real deadline was shown wrong or not at all.
- Consequences: more is read than one calendar call. Sometimes a needless "Check the date". A deadline mentioned only in a text is not found.
- **If it turns out false** (P-03 is unproven: units are recognised by their code): an unmatched Ed course stands as its own unit with its own deadlines, and a deadline on a Moodle page without a code is still listed (P-03).
- Owner: accepted 2026-12-25.

### D-12 · Grades: Moodle's percentages first, the student's own on the device (P-23)

- Context: B3, B5. Grades are read from each unit's grade page (E5). A percentage was never seen there.
- Guarantee: a total is shown only when every part has a percentage, and Moodle's always wins.
- Options: (a) read the percentage column when it is there, otherwise ask the student; (b) always ask the student; (c) work out percentages from the maximum marks.
- Decision: (a). The reader finds columns by their headings, not their position. The total is a pure function over parts, each with its percentage and where that came from. "New for 1 day" (P-13 rule 1) counts from "Graded on" on the assignment's own page. A grade without that time, a quiz included, is not pointed out as new and no time is made up for it; it stands in its unit like every other (owner, 2026-12-25: "那就不写"). A page that Moodle ticks when viewed is not opened for this.
- Why: it follows P-23 as approved and works whether or not the column exists.
- Rejected: (b) ignores what teachers publish; (c) a guess shown as a fact.
- Revisit when: more units have been read, or a student finds a total wrong.
- Consequences: units with "best 8 of 10", hurdles or bonus marks show a total that differs from Moodle's (P-23). The grade page has no time (E5). The assignments' own pages say "Graded on" (E10). That is when the teacher graded, not always when it was released. So a grade that was given more than a day before it was released is never pointed out as new. P-13 rule 1 says so.
- **If it turns out false** (P-23): if Monash never shows percentages, every total rests on what the student typed. The screens for that are already drawn, so nothing else changes.
- Owner: accepted 2026-12-25.

### D-13 · Showing texts, files and videos: cleaned text, players in frames (P-09, R-12, H-06, H-07)

> Replaced in part by D-19 (UD-16, 2026-12-29): where pictures may come from.

- Context: B2, B3. Texts from Moodle and Ed are shown in pages that can reach everything saved.
- Guarantee: nothing written by someone else can run inside Unidock.
- Options: (a) clean the text and place players ourselves; (b) show each text in a sealed frame; (c) show the original page in a frame.
- Decision: (a), with two locks.
  - **Lock 1**: DOMPurify with a short list of allowed elements: no scripts, styles, forms or frames. Only one component may show such text; the check refuses any other.
  - **Nothing vanishes** (P-14): before cleaning, every frame, video, sound, object or form that is not one of the three players is replaced by a line with its name and "Opens on Moodle" (or Ed).
  - **Lock 2**: the extension's own content policy: scripts only from the package, frames only from the three players and the browser's PDF viewer, pictures only from Moodle and Ed's file host. A picture from anywhere else becomes a line with its link.
  - **Videos** are found by the reader and kept as "YouTube, number so-and-so". The page puts our own frame at that place. YouTube plays from `youtube-nocookie.com`.
  - Two header rules, for frames inside Unidock only: YouTube is told which program shows the video, which it requires; Panopto's rule about who may frame it is replaced by one that names Unidock. This replaces Panopto's whole content policy in that frame, not only the framing rule (E9).
  - **Past the player**: a link "Skip this video" stands before each player, because YouTube's list of other videos can hold the keyboard for a long time.
  - **PDF files** are fetched when opened and shown in the browser's own viewer; not saved.
- Why: E9 (2026-12-24 and 2026-12-25) supports it: a real Echo360 lecture and a real Panopto video played in an extension page in Chrome, signed in, and were started, paused and left by keyboard. YouTube played in both browsers, in Chrome also in a visible window with E10. A made-up PDF opened in the browser's viewer, and Tab left it.
- Rejected: (b) a sealed frame also seals the players inside it, so page and videos could not stay in their order (P-09); (c) Moodle's page brings its own scripts, and opening it can tick "viewed".
- Revisit when: a player stops working in a frame, or a store objects to the Panopto rule.
- Consequences: a page with unusual parts looks simpler than on Moodle. Unidock drops the protections in Panopto's own content policy, inside its own page only; a reviewer of a store may ask about it. Each site can end the framing at any time.
- **If it turns out false** (P-09): a player that fails shows the original link instead, as the experience spec already draws. Seen: caption text in YouTube and Panopto. Open: Echo360 and Panopto recordings in Edge; caption text in Echo360; pictures and videos stored on Moodle itself; playing with third-party cookies blocked (E10: a signed-in Echo360 page did open in a frame that way; no recording was played, tried once; YouTube and Panopto were not tried).
- Owner: accepted 2026-12-25.

### D-14 · Search: an index in memory, built from the store (R-05b, R-05d, S-08, PN-05)

- Context: B5. Search as the student types, over all units, offline.
- Guarantee: search finds everything that is saved, and says when it is not finished yet.
- Options: (a) MiniSearch in the page; (b) searching the database directly; (c) SQLite full-text search.
- Decision: (a). The index is built from the store in small steps ("Still indexing {n} items"), saved, and kept up to date from what each sync changed. Chinese is split into words by the browser's own function. If the index is damaged it is built again.
- Why: small, no other parts, works offline, finds beginnings of words and small typing mistakes.
- Rejected: (b) finds only beginnings of a field, not words inside a text; (c) see D-05.
- Revisit when: a search takes over 100 ms, or the index passes 100 MB of memory.
- Consequences: the text exists twice on the disk, once as index. Text inside files is not found (PN-05).
- Owner: accepted 2026-12-25.

### D-15 · A full disk is noticed from the browser's own number (P-19, G-10)

- Context: B5. For an extension with `unlimitedStorage` the browser's estimate gives the free space of the disk. In E10 it was equal to the real free space on two disks in Chrome, and gave the same on one of them in Edge; without that permission it was a fixed number.
- Guarantee: the student is warned while saving still works, and a failed save is never silent.
- Options: (a) the browser's estimate; (b) a trial save of a large block; (c) waiting for the first error.
- Decision: (a). Before each sync, limit minus use is compared with 500 MB (a start value). Below it, G-10 is shown. A save that fails for lack of space also shows G-10, stops the sync and keeps what was there.
- Why: it costs nothing and is asked often enough to notice a disk that fills up during the day.
- Rejected: (b), the first idea: writes for nothing, several times a day; (c) too late, the update is already lost.
- Revisit when: a browser update makes the number differ from the real free space.
- Consequences: that the number means free space is how Chrome and Edge behave today, not a promise in their documentation.
- **If it turns out false**: the message at the first failed save remains, and (b) can be added. A disk that is really full was not tried.
- Owner: accepted 2026-12-25.

### D-16 · Problem reports: built from a fixed list, sent by the student (P-22, H-04, R-08)

- Context: B5, B6.
- Guarantee: no text from Moodle, Ed or the student can get into a report, and nothing is sent without a press.
- Options: (a) a form with fixed fields; (b) a filtered log; (c) an error service.
- Decision: (a). A report has a type of its own whose fields are lists of allowed values, numbers and versions; it has no free text field, so nothing else fits in. "Open on GitHub" opens the new-issue address with that text filled in; "Copy" copies it. The last results of each request type are kept on the device: type, time, status, never address or content.
- Why: what cannot be put in cannot leak out.
- Rejected: (b) a filter forgets something one day; (c) sends data by itself and needs a service.
- Revisit when: reports are too thin to find the fault (P-22).
- Consequences: we learn of a changed Moodle page only if a student reports it.
- Owner: accepted 2026-12-25.

### D-17 · Inside: one package, with the reading kept apart from the screens (R-03, P-24, PN-09)

- Context: B1, B2. A second university, and perhaps a website, may come later; the owner asked whether a website would be easy to add (2026-12-24).
- Guarantee: a new platform is a new connector, and a new form of the screens does not touch the connectors.
- Options: (a) one package with folders and one rule about who may use whom; (b) several packages; (c) no rule.
- Decision: (a).

| Folder | Holds | May use |
|---|---|---|
| `core` | pure rules: dates, matching, grades, the check, marks | nothing |
| `connectors` | per site: requests, readers, address list | `core`, `university` |
| `store` | tables, updates of old data | `core` |
| `sync` | jobs, order, sending marks | the three above, `university` |
| `pages` | screens, texts, styles | `core`, `university`, `store` for reading, and the commands; the search index is the one thing they write (D-14) |
| `university` | Monash: addresses, unit code form, support links (P-24) | nothing |

  Pages change nothing themselves. They send one of a short typed list of commands (sync now, set mark, move unit, …) to the background program.
- Why: the deletion test. Without the wall between pages and connectors, tests of screens would need Moodle; with it, they need only a filled store. Without the `university` folder nothing gets simpler, because the values have to stand somewhere.
- Rejected: (b) more set-up for one program; (c) the first shortcut from a screen to Moodle would break H-02's single gate.
- Revisit when: a second program (a website, a phone app) is really built.
- Consequences: a website later reuses screens and rules, but still needs the extension, a safe passage between the two, hosting, and a new decision on who can reach the data (D-01, option A). A second university needs more than its folder: each has its own Moodle pages and its own answer about permission.
- Owner: accepted 2026-12-25.

### D-18 · Checks: one command, made-up data, no real site (R-08, H-02, H-06)

- Context: B1, B6. The checks run on this computer; no CI unless the owner asks.
- Guarantee: no automatic test ever reaches Moodle, Ed or a real account.
- Options: (a) small tests in Node.js plus a few in a real browser; (b) everything in a browser; (c) by hand only.
- Decision: (a). Vitest for rules, readers and the store (with a stand-in for the browser's database, and one for `Temporal`, which Node.js has only from version 26; a few zone and daylight-saving cases run again in the real browser); Playwright with axe for the screens, in a browser that has the extension loaded and every outside address blocked; Biome for form and common mistakes; TypeScript's own check. All join `scripts/check.py`.
- Why: almost everything that can hide a deadline is a pure function, which is tested in milliseconds.
- Rejected: (b) slow, so it would be skipped; (c) does not notice what a change breaks.
- Revisit when: the whole check takes over 2 minutes.
- Consequences: tests prove that readers understand *made-up* pages. That real pages still look like that is seen only by using Unidock. Playwright needs its own browser on this computer, a download of a few hundred megabytes that needs the owner's yes; without it the installed Edge is driven as in E9.
- Owner: accepted 2026-12-25.

### D-19 · Pictures also from Moodle's file store (R-12, P-14, H-07)

> Replaced in part by D-22 (UD-19, 2026-12-30): the store may give PDFs too, not pictures only

- Replaces one sentence of D-13, Lock 2: "pictures only from Moodle and Ed's file host". Adds one address to the sites in D-06. The rest of both stands.
- Context: B3. Moodle answers a request for a picture by sending the browser on to `d25zr1xy094zys.cloudfront.net`, which the content policy blocked (seen in the owner's Chrome, 2026-12-28).
- Guarantee: a picture in a Moodle text is shown, or its name and the way to it.
- Decision: pictures may come from the address under which Moodle gives out files, from `d25zr1xy094zys.cloudfront.net` and from Ed's file host. Pictures only, no scripts, frames or data. A text that names the file store by itself gets a line, not a picture. A picture that does not come is replaced by its name and "Opens on Moodle" (or Ed).
- Why: it is Monash's own part of that storage service, and Moodle itself names it.
- Rejected: all of `cloudfront.net`, where anybody can keep files; only a link in place of each picture, which sends the student to Moodle for what belongs to the text.
- Revisit when: Moodle's pictures turn into links again, because Moodle uses another store.
- Consequences: one more address in the installing steps (D-06). `permissions.json` lists every address for pictures, and the permissions check compares it with the built extension.
- Owner: accepted 2026-12-28 ("修好图片").

### D-20 · The grade page is read together with a unit's lists (P-26, H-03)

- Replaces one word of D-08, Order: "grades" no longer come after the announcements. Adds to D-11: the grade page is one more source for "done", never for a date.
- Guarantee: whether work is overdue or done is worked out from one read of the unit, not from two of different age.
- Decision: the job that reads a unit's contents and lists also reads its grade page, as the last step. The reader finds the columns by their headings, takes the activity from the link in the row, and passes on only which activities have a number above 0. If the page is refused or changed, the unit still counts as read, and what was known of its marks before stays.
- Why: some units have no grade page (E7), and that must not show as an error in every sync.
- Rejected: Moodle's own list of SCORM packages (that kind only); asking only when something is overdue (saves a few requests until P-23, which needs every unit).
- Revisit when: P-23 is built, which reads the same page for more.
- Consequences: about 43 instead of 39 requests to Moodle per sync with four units (counted in the code, without the texts of new announcements).
- Owner: accepted 2026-12-29 ("同意，记进文档吧").

### D-21 · No renewing of Moodle (P-28, H-05)

- Replaces in part D-09: "Renewing Moodle". The limits written there (at most once in 4 hours, only with a normal window open, never in front, closed after 20 seconds, no new try after a failure) stay for Ed's tab. The rest of D-09 stands.
- Guarantee: Unidock opens no tab to sign in to Moodle by itself.
- Decision: a sync that finds Moodle signed out saves that and stops. The next one starts when the student comes back to Unidock's page, presses "Try again", or at the next regular time.
- Why: Monash asked for a sign-in in E11, so a tab would only appear and close again. D-09 foresaw this case.
- Rejected: building it all the same, for the case that Monash lets it through some day (code that nobody could check).
- Revisit when: P-28 is.
- Consequences: no code for it. The question to Monash about clause 2.6.13 no longer has to name renewing Moodle in an unattended browser, only the regular reads.
- Owner: accepted 2026-12-30 ("批准 P-28 和 D-21，写进文档吧").

### D-22 · PDFs also from Moodle's file store (P-05, P-14, H-07)

- Adds to D-13 ("PDF files"). Replaces in part D-19 ("Pictures only"), and adds one address to the sites the gate may read (D-06).
- Guarantee: a PDF in a unit on Moodle that the student may see opens inside Unidock, or its name stands there with the way to it.
- Decision: a PDF may come from `learning.monash.edu`, and from `d25zr1xy094zys.cloudfront.net` when Moodle sends the request on to it. It is fetched only when the student opens it, and is not saved. The full address is not kept, because it may hold a key. Any other address is refused, and the page names that site.
- Why: Moodle already keeps its pictures in this store, so its PDFs may lie there too. Allowing both makes the look at a PDF's address unnecessary.
- Rejected: every address (Unidock could then read any site the student visits); all of `cloudfront.net` (anybody can keep files there); a link only (sends the student back to Moodle, H-07).
- Revisit when: a PDF of a unit comes from a third address.
- Consequences: the extension asks for one more site, named in the installing steps. A PDF needs a connection each time.
- Not tried: a real PDF of Monash. The owner opens one at the end of UD-19.3.
- Owner: accepted 2026-12-30 ("只要能全部pdf都读取到，啥都可以", then "批准 D-22").

### D-23 · Where the pictures of videos come from (P-37, D-13)

- Adds to D-13, Lock 2 (pictures), and to the sites in D-06.
- Guarantee: a picture can only ever be a picture, from a place that is named here.
- Decision: pictures may also come from `i.ytimg.com`, from Panopto's preview address and the store it sends the browser on to (`s-cloudfront.cdn.au.panopto.com`), and from `content.echo360.net.au`. The address is made by Unidock from the number of the video. For Echo360 it is made from the path that its list names for each lecture; its host is never taken over.
- Why: YouTube and Panopto give theirs without a sign-in. Echo360 gives it to a signed-in browser, and the list that holds the path is read already.
- Experiment: [E12](prototype/2027-01-02-video-pictures.md). YouTube and Panopto: supports. Echo360: inconclusive, not tried inside an extension's page while signed in.
- Rejected: saving the pictures (storage, P-19, and a copy of course content); the address that Echo360's list gives as it is (refused by its store).
- Consequences: one more saved field for each lecture. Lectures saved before have none until their list is read again. Whether Echo360 needs its picture host among the sites in the manifest is the first thing the building tries.
- Revisit when: pictures of one site stop coming.
- Owner: accepted 2027-01-02 ("批准，开始写").

## Blueprint

### Invariants (each holds once its test exists)

| | Unidock never | Held by |
|---|---|---|
| 1 | sends a request that is not on the gate's list, or a mark without a press by the student (H-02) | types (only a waiting mark can be sent) and tests on the gate |
| 2 | marks a whole forum, sends a mark to another account, or uses Ed's "read all" | tests |
| 3 | takes an unreadable, incomplete or suddenly empty list for "nothing there" (H-03) | types (a reader returns records *or* a reason) and tests per reader |
| 4 | asks for access to Monash's sign-in page, all sites, cookies or history (H-05) | check: the manifest's permissions equal a list in the repository |
| 5 | sends learning data anywhere (H-04) | the gate, the content policy, and a check that no other file makes requests |
| 6 | shows text from Moodle or Ed without cleaning it | check: one component only; tests with hostile text |
| 7 | shows saved data after a check has seen a different account, or sends its marks | test |
| 8 | shows an announcement as read without a press or the site's own mark, except one more than 7 days old at the first sync (P-06) | test |

### Contracts

| Between | Source of truth | Drift is noticed by |
|---|---|---|
| Pages and background program | the typed list of commands in `core` | TypeScript, on both sides |
| Program and store | the table definitions with their version | a test that opens a store of every earlier version |
| Connector and Moodle | our reader's expected shape; Moodle's public source explains it, but Monash's site decides | at run time: "changed", G-03. Our tests cannot notice it |
| Connector and Ed | our expected shape; Ed publishes none | at run time: "changed", G-03 |
| Connector and Echo360's lecture list | our expected shape; Echo360 publishes none | at run time: "changed", the original link instead |
| Unidock and GitHub's new-issue address | GitHub's documentation (`title`, `body`) | opened by hand before each release |
| Unidock and Monash's support links | the list in `university` | each opened before each release (P-24) |

If a request never left the background program, the fault is ours; if it left and the answer was refused or changed, the job's saved result says so.

### Seams

| Side effect | Behind | Stand-in for tests | The real one |
|---|---|---|---|
| Requests to Moodle, Ed, Echo360 | the gate | made-up answers | the owner's account, read-only, by hand |
| **Sending marks** | a sender of its own, switched off per row (D-10) | one that writes down what it would send | only with the owner's yes, each time |
| Opening tabs to renew a sign-in | one function | a pretend tab that arrives or does not | by hand |
| Clock, zone, alarms | one clock | a clock set by the test | — |
| Full disk | one function that asks for the free space, and the store's own error | a small number; a save that fails | — |
| Opening GitHub | one function | writes down the address | by hand |

### Tests

| Kind | Proves | Invariants |
|---|---|---|
| Rules: dates, zones, matching, grades, read marks and the first sync, the check | every case under "Accepted by" that is about data | 3, 8 |
| Readers on made-up pages: normal, empty, altered, signed out | records or a reason, never a false "empty" | 3 |
| Gate and sender | only listed requests; marks only from presses | 1, 2, 5 |
| Store | updates keep data; accounts stay apart; connecting Ed later keeps everything | 7 |
| Screens in a browser, light and dark, both languages | states of the experience spec, keyboard, contrast (axe) | 6, 7 |

Not proved by tests: real pages, real sending, a screen reader.

### Gates

`python3 scripts/check.py` gets, in this order: form (Biome), types (TypeScript), small tests (Vitest), the permission list, build. All can be green on the day the project is set up. Later, listed under "Not yet" in the validation document: screen tests (with the first screen) and the check of texts in both languages (with the first text). It runs before every commit, as now.

### Observability

On the device only: for each request type the last result, status and time; for each sync its start, end and counts; the age of the oldest waiting mark. Settings, Sources shows from it what S-09 lists; the report takes only what P-22 rule 3 lists (D-16). Never recorded: addresses, titles, names, IDs, unit codes, grades, texts, tokens.

### Release

0. **Both written answers, from Monash and from Ed, are there.** Without them nothing is published.
1. The version in the manifest equals the tag; the check passes; every support link and the report's address are opened by hand.
2. The zip is built from the tagged commit and attached to a **draft** release with its SHA-256 number.
3. The owner publishes it by hand. With GitHub's immutable releases switched on, tag and file cannot be changed afterwards and GitHub signs them.
4. Going back: the student loads the older zip. Tables only ever gain fields within a main version, so an older program can still read them.

### States that affect the architecture

| Item | Answered by |
|---|---|
| G-01 extension missing | D-01: cannot happen inside the extension; goes with the new experience spec |
| G-02 signed out | D-09 |
| G-03 one site fails | D-07, D-08 |
| G-04 offline, P-05 | D-05 |
| G-05 syncing, S-02 partial first sync | D-05, D-08 |
| G-06 outage | D-11 |
| G-07 unsent marks, P-06, P-15 | D-10; rule 6 in D-11 |
| G-08 other account | D-05 |
| G-09 unreadable items, P-21 how often to read again | D-08 |
| G-10 full disk | D-15 |
| The badge (PN-03) | D-08 |
| G-11 dropped unit | D-08 |
| P-12 noticing a changed page | D-07 |
| P-16 zone of the Moodle account | D-11 |
| P-23 percentages | D-12 |
| S-08 index | D-14 |

## Riskiest decision and its test

**D-06 with D-08: reading Moodle and Ed from the background of a real extension.** All earlier probes ran in browser tabs. If this were wrong, the 30-minute sync, the badge, D-08 and D-09 would have to be redone, and P-04 would need a new version.

**Tested on 2026-12-25 with a small throwaway extension: supports, in Chrome.** Contract, numbers and what was not checked are in [E10](prototype/2026-12-25-extension-background.md). The test also changed these decisions: D-08 (a long sync is stopped after 30 seconds unless each step calls the browser), D-09 (how "signed out" looks) and D-15 (the browser's own number instead of a trial save).

What is now the least certain: **D-10, sending marks.** Nobody has tried it on either site. If it fails, the buttons open the original site instead, which P-15 already allows, and P-06 needs a new version; the rest stays.

Sending a mark is a separate test, with a separate yes: one Moodle item with "Mark as done" (and back), one Moodle announcement, one Ed announcement (and back), one Ed slide (cannot be undone).

## Other documents this changed

The product, screen and style documents and the README were approved on 2026-12-25 ("批准这些草稿"). R-19 was confirmed and the change to AGENTS.md allowed later the same day ("四件都同意"). All rows below are done, except those marked "later".

"Must" contradicted this document. "Words" was only outdated or unclear. "Agreed" is an addition the owner accepted. On 2026-12-25 the owner agreed to the product rows below, one by one. A product item changes only with the new version.

| Document | Item | | Change |
|---|---|---|---|
| **Intent v4** | R-04 | must | "Delivered as a browser extension whose own pages show everything" (R-19 replaces it) |
| | title, "One line", N-01, Q-06, the diagram and its reading | words | "site" becomes "place" or "Unidock" |
| **Product v4** | P-12 | must | the time zone is read from the account's settings page, nothing else there (D-06, needed by P-16) |
| | P-10 rule 2 | must | Moodle is renewed also while no Unidock page is open; a tab may appear; no new try after a failure (D-09) |
| | P-02, P-17 rule 4 | words | there is no website and no server; the installing steps on GitHub and the first page name the own browser profile (D-01) |
| | P-13 rule 1 | must | the time is Moodle's "Graded on"; a grade without it is not pointed out as new (D-12) |
| | P-17 rule 1, and how it is accepted | must | hidden as soon as Unidock has seen the other account; until then, and offline, saved data shows (D-05) |
| | P-06 | words | an old announcement whose reading Unidock did not see stays unread until pressed (D-10) |
| | P-19 rule 2 | words | removing the extension also deletes what is saved (D-05) |
| | gate table, facts still open | words | P-04 tested in Chrome only; P-09 and P-19 in part |
| | P-03 | agreed | a deadline on a Moodle page without a unit code is still listed (D-11); then S-03 and S-04 too |
| | P-06 | agreed | at the first sync, announcements more than 7 days old start as read, in Unidock only (D-10) |
| | P-06 | later | again, only if the marks test refutes it |
| **Experience spec v4** | S-01 | must | no longer a website: its words and picture move to the first page after installing, with the list of sites Unidock can read and change. "Unsupported browser" and "already installed" go |
| | A-01, F-01, "Add to Chrome", "Add to Edge" | must | the steps for downloading and loading from GitHub |
| | G-01 | must | goes |
| | S-02, S-09 | must | the exam timetable is left out as a source until probe E6 passes |
| | S-07 | must | "Skip this video" before a player; "Opens on Moodle" for parts that cannot be shown (D-13) |
| | S-09 | must | a link "See the latest version" (D-02); in Sources "Moodle's calendar hides some events" (D-11); removing the extension deletes everything (D-05) |
| | S-02, S-09 | words | "our servers" becomes "Unidock has no server" |
| **Mock** | S-01, S-02, S-07, S-09, and the state G-01 on S-03 to S-06 | must | the same changes; the rest stays |
| **README**, both languages | "A website plus a browser extension"; "our servers"; the exam timetable as something it reads | must | an extension; there is no server; exams are planned |
| | new | must | the installing steps, and what must be read *before* installing: which sites Unidock can read and change; use your own computer, not a University one, and your own browser profile; not made or approved by Monash or Ed |
| **AGENTS.md** | the product invariant "Read and done marks come only from the student's own press or from the state Moodle or Ed holds; never from opening or syncing an item" | must | add the one exception: at the first sync, announcements more than 7 days old start as read, in Unidock only (P-06) |
| | the route "Choosing a language, framework, platform or service", now "(none yet)" | words | drop "(none yet)" once this document is accepted |

No change is needed in R-10 and R-11: they stay true without a server.

## Open questions and risks

| Question or risk | Settled by | Until then |
|---|---|---|
| Background reading in Edge | the same read there, after a sign-in by the owner | tested in Chrome only (D-06) |
| Does an inactive tab renew Moodle after Monash's idle limit? | real use | the banner (D-09) |
| What happens when the disk is really full | a small test disk (needs administrator rights) | the warning comes earlier (D-15) |
| Updating by replacing the folder, and still being there after a restart | by hand, with the first real build | data survives by test (D-02, D-05) |
| Reading from the background what E10 did not read: announcements of both sites, item lists with completion, quiz lists, texts, attendance, own quiz reviews, the time zone, Echo360's list | the first build of each reader | each has "changed" as its answer (D-07) |
| Monash's Moodle behaves like the public 4.5 source | a submitted item, looked at read-only | the calendar's silence is never trusted alone (D-11) |
| How Ed answers when signed out | a read-only look | only 401 counts as signed out (D-09) |
| Do the four marks work, and change nothing else? | the marks test | sending stays switched off (D-10) |
| Exam dates, reading lists, Ed Resources | probe E6 again; a unit that has them | not promised (P-14) |
| How Ed and the exam timetable write times | a read-only look | "could not be read" (D-11) |
| Percentages on more units | a read-only look | the student types them (D-12) |
| How long Monash's own sign-in lasts | real use | the banner (D-09) |
| Do Monash and Ed accept Unidock, keep-alive and the marks included? | written answers | no public release |
| Terms of Echo360 and Panopto, now with a changed header | reading them | no public release |
| GitHub names the owner of the repository; whoever takes over that account can publish a harmful version | two-factor sign-in on GitHub (the owner's to check) | the owner is the only user |
| Budget | the owner's word | €0 is assumed |

## Sources

All checked on the date given; versions are those marked latest that day.

- 2026-12-25, npm registry: TypeScript 7.1.2 (7.0 since 2026-07-08), WXT 0.21.5, Vite 8.4.6, React 19.3.1, Preact 11.3.0, Dexie 4.4.7, MiniSearch 7.3.0, cheerio 1.2.0, DOMPurify 3.5.2, Valibot 1.6.0, Vitest 5.1.2, Playwright 1.66.1, axe-core 4.14.1, Biome 2.6.12. Licences: MIT or Apache-2.0; DOMPurify MPL-2.0 or Apache-2.0; axe-core MPL-2.0 (tests only).
- 2026-12-25, Chrome for Developers: [service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle), [alarms](https://developer.chrome.com/docs/extensions/reference/api/alarms), [storage and cookies](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies), [storage](https://developer.chrome.com/docs/extensions/reference/api/storage), [network requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests), [tabs](https://developer.chrome.com/docs/extensions/reference/api/tabs), [content policy](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy), [sandbox](https://developer.chrome.com/docs/extensions/reference/manifest/sandbox), [header rules](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest), [key](https://developer.chrome.com/docs/extensions/reference/manifest/key), [offscreen page](https://developer.chrome.com/docs/extensions/reference/api/offscreen).
- 2026-12-24, Chrome for Developers: [permissions](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions) and [their warnings](https://developer.chrome.com/docs/extensions/develop/concepts/permission-warnings); installing from outside a store; store review and fee.
- 2026-12-25, Microsoft Edge: [loading an unpacked extension](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/getting-started/extension-sideloading), [ways to distribute outside the store](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/alternate-distribution-options).
- 2026-12-25, MDN: [storage limits](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [Temporal](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal) (Chrome 144, from MDN's compatibility data).
- 2026-12-25, [WXT](https://wxt.dev/guide/essentials/frontend-frameworks.html), [Dexie liveQuery](https://dexie.org/docs/liveQuery()), [MiniSearch](https://lucaong.github.io/minisearch/), [Playwright on extensions](https://playwright.dev/docs/chrome-extensions).
- 2026-12-25, GitHub: [immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases), [new issue from an address](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-an-issue).
- 2026-12-25, Moodle's public source, branch `MOODLE_405_STABLE`: `mod/assign/lib.php`, `mod/quiz/lib.php`, `calendar/lib.php`, `calendar/classes/local/event/data_access/event_vault.php`, `calendar/classes/local/event/container.php`, `mod/forum/markposts.php`, `mod/forum/settings.php`, `mod/forum/db/services.php`, `lib/db/services.php`, `mod/lti/launch.php`.
- 2026-12-24, YouTube: [required minimum functionality](https://developers.google.com/youtube/terms/required-minimum-functionality).
