# Probe: can we get a student's own Monash Moodle and Ed data?

- Serves: RA-01 → Q-06 (website vs browser extension), R-01, R-02, R-09, R-13 (E5 also serves product P-12) in [the intent doc](../../intent/2026-12-17-intent-v1.md)
- State: run 2026-12-17: E0, E1b, E2b–E2d, E3, E3b, E4, E5, E6 (E1 cancelled by E0; E2 not needed; E6 to rerun when exams are published); E7 run 2026-12-22
- Owner approval: Q-09 "可以" (2026-12-17), own accounts only, no password stored, nothing posted publicly

## Evidence contract (written before any code)

### E0 — Moodle public config (no login)

```
Question: Does Monash Moodle offer the official mobile-app web service, and how does it log in?
If enabled → go on to E1 (token route). If disabled → skip E1, the only route is a browser extension reading pages.
Hypothesis: enabled with browser SSO login, since Monash promotes the Moodle app.
Control: none needed; a public, read-only endpoint (tool_mobile_get_public_config).
Measure: the JSON returned: whether the call works, typeoflogin, launchurl, identity providers.
Success means: valid JSON with a launch URL.
Failure means: error "web service not available" or the endpoint refused.
Stop when: one request per candidate URL.
Real: Monash's live public endpoint — that is the question.
Fake: nothing.
Skipped: login — not needed for this part.
```

### E1 — Moodle token via the mobile SSO launch (owner logs in)

```
Question: After the owner logs in with Monash SSO in their own browser, does the launch flow hand back a token that can read their courses, contents, deadlines and announcements?
If yes → a website can work (Q-06 leans website + one-time SSO handoff). If no → Q-06 = browser extension that reads pages in the student's own logged-in session.
Hypothesis: yes; it is the same route the official Moodle app uses.
Control: what the owner sees on learning.monash.edu in the browser.
Measure: (1) token obtained yes/no; (2) from core_webservice_get_site_info, which functions the token may call; (3) counts returned by enrol/course-contents/assignments/forum calls vs what the owner sees.
Success means: token works and counts match for at least one course.
Failure means: launch blocked, no token, or calls refused.
Stop when: 2 attempts or 30 minutes of the owner's time.
Real: Monash SSO, the token, the read calls — that is the question.
Fake: nothing stored; results printed as counts and names only.
Skipped: any write call on Moodle — the allowed-functions list from site_info answers "can we act" without changing anything.
```

### E2 — Ed user token (owner copies it)

```
Question: Can a student create an Ed API token, and can it read their courses and threads, and is it authorized to write?
If read works → R-02 feasible as a website. If no token page for students → Ed needs the browser-extension route too.
Hypothesis: read works; write is authorized because it is the user's full token.
Control: what the owner sees on edstem.org.
Measure: token page exists yes/no; /user returns courses; thread count for one course vs the site; write check (below).
Success means: courses and threads match.
Failure means: no token page, or 401/403 on reads.
Stop when: 30 minutes.
Real: Ed's live API with the owner's token — that is the question.
Fake: nothing.
Skipped: real posting — nothing public is posted. Write authorization is checked by a deliberately empty create request (expect 400 "invalid", not 401/403), only with the owner's extra OK.
```

### Data handling

Tokens live only in `prototype/.env.local` on this machine, never in chat or git; the owner revokes them after the probe (Moodle: Preferences → Security keys; Ed: Settings → API tokens).

## Results

### E0 (run 2026-12-17)

POST to `/lib/ajax/service-nologin.php` with `tool_mobile_get_public_config` on both Monash hosts:

| Host | enablewebservices | enablemobilewebservice | typeoflogin | Login |
|---|---|---|---|---|
| learning.monash.edu | 1 | **0** | 1 | SAML2 SSO |
| lms.monash.edu | 1 | **0** | 1 | SAML2 SSO |

`moodle.monash.edu` did not answer.

**E0 verdict: refutes** the token route. The mobile web service is switched off, so the launch flow cannot issue a student token. Per the contract, E1 is cancelled.

What this does not rule out: Moodle's own web pages fetch data from `/lib/ajax/service.php` using the logged-in browser session and its `sesskey`. A browser extension (or code running in the student's own logged-in tab) can call the same AJAX functions. That route needs its own contract → E1b.

### E1b — Moodle via the student's own logged-in session (contract, not run)

```
Question: In the owner's own logged-in Moodle tab, can the AJAX endpoint return enrolled courses, upcoming deadlines, course contents and announcements?
If yes → Moodle connector = browser extension using the student's session (Q-06: extension, site UI can still be a web page). If no → Moodle data only by reading HTML pages (fragile) or R-01 is infeasible.
Hypothesis: yes for courses and deadlines (core_course_get_enrolled_courses_by_timeline_classification, core_calendar_get_action_events_by_timesort are AJAX-enabled in core Moodle); contents and forum posts uncertain.
Control: what the owner sees on the Moodle dashboard and one course page.
Measure: for each function: allowed yes/no, item count vs the page.
Success means: courses + deadlines work and counts match.
Failure means: AJAX calls refused for these functions.
Stop when: one pass over the function list, 20 minutes.
Real: Monash's live AJAX endpoint in the owner's session.
Fake: nothing stored; only counts and names printed.
Skipped: write calls; whether a function is writable is noted from its name only.
```

### E1b (run 2026-12-17, owner's own logged-in tab on learning.monash.edu, read-only)

| Need (R-) | Route | Result |
|---|---|---|
| Enrolled courses | AJAX `core_course_get_enrolled_courses_by_timeline_classification` | works: every in-progress course listed |
| Deadlines (R-05a) | AJAX `core_calendar_get_action_events_by_timesort` | works: 10 events in the past 200 days, 0 upcoming (semester over in December) |
| Course contents (R-05b) | AJAX `core_courseformat_get_state` | works: every activity of a unit, by type (files, folders, assignments, quizzes, LTI tools) |
| Course contents, old API | AJAX `core_course_get_contents` | refused (`servicenotavailable`) |
| File download (R-05b) | fetch the resource URL with the session | works: PDF, HTTP 200 |
| Announcements (R-05c) | AJAX `mod_forum_get_forums_by_courses` | refused (`servicenotavailable`) |
| Announcements, fallback | fetch and parse the forum's HTML page | works: discussions found in one unit; none in two others (not cross-checked: they may have none or use another tool) |
| Notifications | AJAX `message_popup_get_popup_notifications` | works: 0 |

Not checked: counts against what the owner sees (control), write calls (none made), Echo360/LTI tools, the Open Forum plugin (`hsuforum`).

**E1b verdict: supports.** Inside the student's own logged-in browser, Moodle gives courses, deadlines, contents and files through its AJAX endpoint; announcements need HTML parsing, which is more fragile.

### E2b — Ed via the student's own logged-in session (contract, written 2026-12-17 before running)

```
Question: In the owner's own logged-in Ed tab, can the API the Ed web app uses return their courses, threads and search results, with no separate API token?
If yes → Ed connector can run in the same browser extension as Moodle (one connector style). If no → fall back to E2 (user-created API token) or HTML parsing.
Hypothesis: yes; Ed's web app is a single-page app calling a JSON API with a session token kept in the browser.
Control: what the owner sees on edstem.org.
Measure: /user returns courses yes/no and count; thread count for one course; search returns results yes/no. Token values are never printed.
Success means: courses and threads return.
Failure means: 401/403 or no usable session.
Stop when: one pass, 20 minutes.
Real: Ed's live API in the owner's session.
Fake: nothing stored; counts and course codes only.
Skipped: any write (posting, liking) — not approved for this run; noted as not tested.
```

### E2b (run 2026-12-17, owner's own logged-in Ed tab, region AU, read-only)

The Ed web app keeps a session token in the browser (`localStorage`, region-specific key). Sent as the `x-token` header to `https://edstem.org/api`, it worked; `au.edstem.org` refused the cross-origin call, and `edstem.org/au/api` returned the web page, not JSON.

| Need (R-) | Endpoint | Result |
|---|---|---|
| Courses | `GET /user` | works: active and archived courses, role `student` |
| Threads (R-02) | `GET /courses/{id}/threads` | works: newest threads of a unit, types `announcement` and `question` |
| Unread state (R-05c) | `is_seen` field on threads | present |
| Search (R-05d) | `GET /courses/{id}/threads/search` | works: 4 hits for "assignment" |

Not checked: counts against the site (control); any write (posting, liking): not approved, not tested; whether a user-created API token (E2) is offered to students, which is no longer needed for the extension route.

**E2b verdict: supports.** Ed's courses, threads, announcements, unread state and search are readable in the student's own session, by the same extension approach as Moodle. Ed's API is unofficial and may change without notice.

### E2c — Ed learning materials (contract, written 2026-12-17 before running)

```
Question: In the owner's Ed session, can we read Ed Lessons and Resources (the "learning materials" the owner wants from Ed, Q-07)?
If yes → Ed connector covers materials + staff announcements as Q-07 asks. If no → Ed v1 = announcements only; materials need HTML parsing or are dropped.
Hypothesis: yes, the web app loads them from JSON endpoints like threads.
Control: owner's view of Ed Lessons/Resources.
Measure: status and item counts from /courses/{id}/lessons and /courses/{id}/resources for active courses; staff-announcement count from threads.
Success means: lessons or resources return for at least one course that has them.
Failure means: 401/403/404 for courses that visibly have materials.
Stop when: one pass over active courses.
Real: Ed's live API in the owner's session. Fake: nothing stored. Skipped: writes.
```

### E2c (run 2026-12-17)

| Active course | Lessons (modules) | Resources | Announcements (in newest ≤100 threads) |
|---|---|---|---|
| Unit A | yes (by module) | 0 | yes |
| Unit C | yes (by module) | 0 | yes |
| Unit B | 0 (lessons feature off) | 0 | yes |
| Unit E | yes (by module) | 0 | yes |
| Unit D | yes (by module) | 0 | yes |

All calls returned 200. Not checked: the body of a lesson (slides, code, files inside it), only the lesson list; announcement counts are lower bounds (first 100 threads only); no course used the Resources feature, so its format is unseen.

**E2c verdict: supports.** Ed Lessons and staff announcements are readable for every active course that has them.

### E2d — Ed lesson content (contract, written 2026-12-17 before running)

```
Question: Can we read what is inside an Ed lesson: its slides (text, code, PDF, video, quiz) and the attached files?
If yes → R-02 can show full materials in our site. If only partly → show what works and link back to Ed for the rest. If no → our site lists lessons and links to Ed.
Hypothesis: slide text and code are in the JSON; PDFs and attachments are files on Ed's file host reachable with the session.
Control: the same lesson opened in Ed.
Measure: per lesson: status of GET /lessons/{id} (without view=1, to avoid marking it viewed); slide count by type; whether text slides carry content; whether file URLs answer 200. No content is printed.
Success means: slides with content come back for most sampled lessons and files answer 200.
Failure means: 401/403, empty slide content, or files refused.
Stop when: up to 8 lessons across 2 courses.
Real: Ed's live API and file host in the owner's session. Fake: nothing stored. Skipped: quiz answers and code runs (no submissions).
```

### E2d (run 2026-12-17, 8 lessons from two units)

All 8 `GET /lessons/{id}` calls returned 200, including one lesson still `scheduled`.

| Slide type | Seen | Where the content is | Result |
|---|---|---|---|
| document (text) | 10 | `content` field of the slide | works, content present in every one |
| pdf | 1 | file on Ed's file host (`edusercontent`) | works: HTTP 200, `application/pdf` |
| code | 2 | slide `content` (instructions) + `GET /challenges/{challenge_id}` (starter code) | works: both 200 |
| quiz | 8 | `GET /lessons/slides/{id}/questions` | works: 200, returns questions |

Not checked: video and webpage slides (none in the sample); file attachments embedded inside document slides (none found); whether the slide's `response`/`correct` fields expose the student's own answers (not read). Code runs and quiz answers were not submitted.

**E2d verdict: supports.** The full content of Ed lessons (text, code tasks, quiz questions, PDFs) is readable in the student's session; answering quizzes and running code stay on Ed (R-09).

### E3 — Embedded videos (contract, written 2026-12-17 before running)

```
Question: Where do videos sit in Monash Moodle units and Ed lessons, and can Unidock reach a playable source for them from the student's session? (serves R-12, PQ-04)
If a playable source or embeddable player is reachable → show and play videos inside Unidock. If only behind an LTI launch Unidock cannot follow → list the video and open the original player. If not even findable → R-12 is infeasible as worded.
Hypothesis: Ed video slides point to a file or a YouTube/Vimeo link; Moodle videos are mostly LTI tools (e.g. lecture-recording systems) or iframes inside pages and labels.
Control: the same unit viewed in Moodle and Ed.
Measure: Moodle: per unit, count of LTI items (tool domain from the launch form, not submitted), iframes/video tags in the course page and page modules (by domain). Ed: count of video slides and other embeds in lessons, the fields that hold the source, HTTP status of a source URL.
Success means: at least one video source per platform is found and answers with a playable type or an embeddable player URL.
Failure means: no videos found, or every source refused.
Stop when: 4 Moodle units and all active Ed courses, 20 minutes.
Real: the owner's live sessions. Fake: nothing stored, no video content saved.
Skipped: LTI launches are not submitted (that would record a view in the tool); no downloads.
```

### E3 (run 2026-12-17)

**Moodle** (4 units: Units A, B, F, G; course page HTML scanned, LTI launch forms read but not submitted):

| Where | Found |
|---|---|
| LTI "Learning Capture" → `echo360.net.au` (lecture recordings) | in Units A and B; not in Units F and G |
| iframes in the course page | only `monash.bluera.com` (unit surveys), no video |
| `<video>` / media-plugin tags | 0 |
| URL items that look like video | 0 |

Other LTI tools seen: Leganto readings, Studiosity, Ed Discussion.

**Ed** (115 lessons across 5 active courses):

| Where | Found |
|---|---|
| YouTube links/embeds in lesson text | about 50 (youtube.com, youtu.be) |
| Video slides (`type: video`, field `video_url`) | 1, pointing to `monash.au.panopto.com` |
| Panopto links in text | 1 more |
| `edusercontent` files | 264 (mostly images and attachments, not checked one by one) |

Playability:
- YouTube: the one link checked with YouTube's public oEmbed returned 404 (that video is private, removed or not embeddable). Other YouTube embeds not checked.
- Panopto: fetching the `video_url` from the Ed page was blocked by the browser's cross-origin rule; an extension with host permission is not bound by it, so this is **not tested**, not refused.
- Echo360: needs the LTI launch, which the contract did not allow; **not tested**.

Not checked: sections Moodle loads on demand (if any), Moodle `resource` files that are video, embeds inside Moodle labels in collapsed sections, H5P.

**E3 verdict: inconclusive.** Finding videos works on both platforms (Echo360 recordings in Moodle, YouTube and Panopto in Ed). Whether Unidock can play Echo360 and Panopto inside its own page is not settled; it needs one LTI launch and one Panopto embed test (E3b), which record a view in those tools like a normal click.

### E3b — Can Echo360 and Panopto play inside Unidock? (contract, written 2026-12-17 before running; owner approved: "测测")

```
Question: After opening Echo360 (via a unit's "Learning Capture" link) and one Panopto video (from Ed) in the owner's browser, can another site embed their player, or can an extension get a playable stream?
If the player page allows embedding by other sites → Unidock shows the original player in a frame. If not, but a stream URL is reachable in the session → Unidock plays it in its own player. If neither → one-click link to the original player.
Hypothesis: both block embedding by unknown sites (frame-ancestors); both serve HLS streams reachable with the session.
Control: the same video playing normally in Echo360/Panopto.
Measure: (1) launch lands signed in yes/no; (2) X-Frame-Options and CSP frame-ancestors of the player page (same-origin fetch in that tab); (3) whether the tool's own JSON gives a stream URL and it answers 200 with a video/HLS type. URLs and tokens are not printed.
Success means: (2) allows any origin, or (3) works.
Failure means: (2) blocks and (3) is unreachable.
Stop when: one video per tool, 20 minutes.
Real: owner's live sessions. Recorded side effect: one view in Echo360 and one in Panopto, as a normal click would.
Skipped: downloading video; any write.
```

### E3b (run 2026-12-17)

The "other site" was the owner's edstem.org tab: a temporary frame was added to it, then removed. That is a different origin from both tools, as Unidock's site will be.

| Tool | Opened signed in | Player page embedding rule | Plays inside another site | Other findings |
|---|---|---|---|---|
| Echo360 (a unit's Learning Capture) | yes, via the Moodle LTI launch | `/lesson/{id}/classroom`: no X-Frame-Options, no frame-ancestors | **yes**: loaded signed in and played (0:04 of 1:55:06) | `/section/{id}/syllabus` returns JSON: the unit's lectures, with video, titles and dates |
| Panopto (an Ed video slide) | yes, the viewer opened at once | `Embed.aspx`: `frame-ancestors 'self' https:` (any https site may embed) | **yes**: played (0:09 of 11:51) | — |

Not checked: a first visit with no Echo360 session yet (the Moodle LTI launch was needed once to sign in to Echo360); how long that session lasts; whether Chrome settings that block third-party cookies break the framed player; Echo360's stream API (`player-properties` returned 404, not needed since the frame works).

**E3b verdict: supports.** Echo360 recordings and Panopto videos play inside another site in the student's browser. Unidock can show them in place (P-09). Echo360 needs one LTI launch per session to sign in; the extension can do that the way the "Learning Capture" link does.

### E4 — How long do the logins last? (contract, written 2026-12-17 before running)

```
Question: How long do the owner's Moodle, Ed and Echo360 sessions last, and does activity extend them? (serves P-10 login handling)
If sessions are idle-based and long enough → background sync keeps them alive and the student rarely signs in. If they are short or fixed → Unidock must handle frequent re-sign-in (silent SSO redirect, then banner).
Hypothesis: Moodle has an idle timeout of a few hours, extended by activity; Ed's browser token lasts weeks.
Control: none; read the values the sites expose.
Measure: Moodle: `core_session_time_remaining` (AJAX) before and after one AJAX call; whether the session cookie is a browser-session cookie (not visible to scripts if HttpOnly; noted). Ed: if the stored token is a JWT, its expiry claim only (token never printed).
Success/failure: values read or "not exposed".
Stop when: one reading each.
Real: live sessions. Fake: nothing. Skipped: letting a session expire (would take hours).
```

### E4 (run 2026-12-17)

| Site | Reading | Meaning |
|---|---|---|
| Moodle | `sessiontimeout` 14400 s; `core_session_time_remaining` 14400 s before and after `core_session_touch` | idle timeout of 4 hours, reset by activity; a sync every 30 min (P-04) keeps it alive while the browser is open |
| Moodle cookie | not visible to scripts (HttpOnly) | whether it survives closing the browser is not known from here |
| Ed | browser token is a JWT: expires 14 days after issue, issued today | Ed appears to renew it while used (INFERRED: issued today although the owner signed in earlier); unused for 14 days → sign in again |
| Echo360 | no reading; its session comes from the Moodle LTI launch | can be renewed silently whenever Moodle is signed in |

Not checked: Monash SSO (SAML2/Okta) session length, which decides whether a Moodle re-sign-in is silent or needs password and MFA; letting a session actually expire.

SSO follow-up (same day): opening Moodle's SAML2 sign-in link went straight to the dashboard (Moodle session still valid, so the identity provider was not contacted). `https://monash.okta.com/api/v1/sessions/me` answered 404 "session not found": Monash has an Okta tenant, but this browser has no live Okta session there, while Moodle is still signed in. Either Moodle does not use that tenant, or the Okta session already ended (shorter than or separate from Moodle's). Not confirmed which.

**E4 verdict: supports** idle-based sessions that background sync can keep alive. The SSO session is shorter-lived or separate: when Moodle's session ends, a silent renew may not be possible and the student may have to sign in with password and MFA. Real use must measure how often.

### E5 — Data added by Q-10 (contract, written 2026-12-17 before running; owner: "跑 E5 探针")

```
Question: In the owner's own logged-in sessions, which of the items Q-10 added can Unidock read, and by which route (AJAX/JSON or HTML page)? (serves R-02, R-13, product P-12)
Per item: readable by AJAX/JSON → keep it in v1 as planned. Readable only by parsing HTML → keep it, marked fragile (like announcements). Not readable → drop it from P-12 or show a link to the original page.
Hypothesis: calendar and completion work by AJAX (Moodle's own blocks use them); assignment, quiz and grade functions are refused like mod_forum, so their pages must be parsed; Ed lesson dates and own answers are fields of JSON the Ed app already loads.
Control: the same items as the owner sees them on the Moodle and Ed pages.
Measure: per item: route tried, allowed yes/no (or HTTP status), item count, and which fields are present (field names only). No grades, feedback, answers or code are printed.
Success means (per item): data returns for at least one course that has it.
Failure means (per item): refused or empty for a course that visibly has it.
Stop when: one pass over the list below, 2 Moodle units and 2 Ed courses each, 40 minutes.
Real: Monash Moodle and Ed in the owner's sessions — that is the question.
Fake: nothing stored; counts and field names only.
Skipped: any write; any Ed thread endpoint (N-05); Moodle messages, forums other than announcements, participants (R-13 exclusions); Ed `?view=1` (marks lessons viewed).
Recorded side effect: one Leganto LTI launch (records a visit, like a normal click).
```

Items:

- Moodle: assignment details and own submission status; quiz details and own attempts/review; own grades and feedback (overview and per course); calendar events incl. exams (site/course events, not only action events); activity completion; Leganto reading list (via the LTI launch).
- Ed: lesson due/availability dates; Resources (an archived course may use them); own quiz answers; own code submissions.

### E5 (run 2026-12-17, owner's own sessions in ego-browser, read-only)

Both sites were signed out when the run began (see "Sessions" below); the owner signed in again, then the run went on.

**Moodle** (Units A and B; AJAX tried first, the HTML page only when AJAX was refused):

| Item | AJAX | HTML page | Result |
|---|---|---|---|
| Assignment details + own submission status | `mod_assign_get_assignments`, `mod_assign_get_submission_status`: refused (`servicenotavailable`) | `/mod/assign/view.php`: 200 in both units; status table rows: attempt number, submission status, grading status, time remaining, last modified, submission comments; due date, description and feedback section present | **HTML only** |
| Quiz details + own attempts and review | `mod_quiz_get_quizzes_by_courses`, `mod_quiz_get_user_attempts`: refused | `/mod/quiz/view.php` (Unit A): 200, dates shown, a review link; the review page: 200, questions shown. Unit B has no quizzes. The old attempts-table selector found nothing (Moodle 4 layout), so the parser must target the current markup | **HTML only** |
| Own grades and feedback | `gradereport_overview_get_course_grades`, `gradereport_user_get_grade_items`, `gradereport_user_get_grades_table`: refused | per-unit `/grade/report/user/index.php`: 200, columns Grade item / Grade / Range / Feedback; graded items and feedback present in both units. The overview page lists the units but shows no course total for any | **HTML only**, per unit |
| Calendar events | `core_calendar_get_calendar_monthly_view`: works; Aug–Nov 2026: 96 events (assignment due 30, quiz close 21 / open 6, SCORM close 17 / open 8, quiz expected-completion 4, site outage notices 8, other 2). `core_calendar_get_calendar_upcoming_view`: works (0 now) | — | **works**, and richer than the action events of E1b (adds open dates and site notices) |
| Exams | no calendar event and no activity named "exam" in either unit | — | **not in Moodle** for these units (INFERRED: Monash publishes exam timetables outside Moodle) |
| Activity completion | `core_completion_get_activities_completion_status`: refused | not needed: `core_courseformat_get_state` carries it; completion state present in both units | **works** |
| Leganto reading list | — | Unit A's "Leganto Reading List" LTI opened `readings.monash.edu` signed in, inside Moodle's own frame, but showed "This link is no longer available" (semester over). Launched once, as the contract allowed | list contents **not seen** |
| System notifications | E1b: works, 0 items | — | not repeated |

**Ed** (5 active courses; all 11 for Resources):

| Item | Endpoint | Result |
|---|---|---|
| Lesson due/availability dates | fields on `GET /courses/{id}/lessons`: `due_at`, `available_at`, `locked_at`, `solutions_at` and their `effective_*` versions | **works**: fields on every lesson; `due_at` set on no lesson, `available_at` on some. These units do not use Ed due dates |
| Resources | `GET /courses/{id}/resources` | 200 for all 11 courses, 0 items in each; the format is still unseen |
| Own quiz answers | slide fields `status`, `response`; `GET /lessons/slides/{id}/questions/responses` | **works**: for a completed quiz, responses with `question_id`, `data`, `correct`, `mark_status`, `points`. Slide status distinguishes completed, seen and unseen |
| Own code submissions | `GET /users/{uid}/challenges/{cid}/submissions`; `GET /challenges/submissions/{id}` | **works** for results: each submission on completed tasks, with status, test results (`passed`, test cases, pass/total counts), feedback and time. The code files themselves: not found by REST (`/workspaces/{id}` 404); the Ed app appears to load them over a live workspace connection (`/challenges/submissions/{id}/connect`), **not tested** |

Endpoints were found by scanning the Ed app's own script for path patterns; only GET requests were sent. Guessed routes (`/challenges/{id}/submissions`, `/attempts`, `/results`, `/completions`) answered 404.

**Sessions** (adds to E4): a few hours after E4, both sites were signed out. Moodle fits its 4-hour idle timeout. Ed's 14-day token was gone too; the cause is unknown (browser closed, sign-out, or Ed ends sessions sooner). After the owner signed in, a tab still holding the old sign-in request showed "SAML2 exception: Unsolicited Response MUST NOT contain InResponseTo"; loading the dashboard again went through without a prompt. The extension must retry once on that error.

Not checked: the code text of Ed submissions; Ed Resources (none exist); a live Leganto list; quiz pages in a second unit; counts against what the owner sees (control); whether HTML layouts differ between units.

**E5 verdict: supports**, with exceptions. Every Moodle item except exams and Leganto is readable, but assignments, quizzes and grades only by parsing pages (fragile, like announcements); calendar and completion come by AJAX. Ed lesson dates, own quiz answers and own code results are readable by JSON. Exceptions: exams refute (not in Moodle); Leganto inconclusive; Ed Resources inconclusive; Ed code text not tested.

### E6 — Monash exam timetable (contract, written 2026-12-17 before running; owner: "跑 E6 探针")

Monash publishes each student's final assessments in **Allocate+** (Timetable tab, all weeks, light blue entries), also in the Student Portal and the Monash Study app, about four weeks before the exam period ([Monash: view your final assessments in Allocate+](https://www.monash.edu/students/admin/exams/dates-timetables/view-exam-timetable)).

```
Question: In the owner's own browser, can the extension read the owner's exam entries (unit, date, time, place) from Allocate+, and by which route? (serves R-14, P-13)
If readable by JSON or a calendar feed → exams in v1 as P-13 says. If only by parsing HTML → keep them, marked fragile. If unreachable (other sign-in the extension cannot follow, or blocked) → exams fall back to Moodle calendar events only (P-13 revisit).
Hypothesis: Allocate+ sits behind the same Monash SSO and its web app loads the timetable as JSON; exams for S2 2026 (November) are still listed.
Control: the Timetable tab as the owner sees it.
Measure: sign-in path (silent SSO yes/no); route found (JSON endpoint, calendar feed, HTML); count of exam entries and their field names; whether past exams are still listed. No values printed beyond counts, unit codes and field names.
Success means: at least one exam entry with date and time comes back.
Failure means: sign-in needs something the extension cannot do, or no route returns the entries the page shows.
Stop when: one pass, 30 minutes.
Real: Allocate+ in the owner's session. Fake: nothing stored.
Skipped: any write (preference changes, class swaps); creating a calendar subscription link if that would register anything on the server (noted, not done).
```

### E6 (run 2026-12-17, owner's own session in ego-browser, read-only)

| Check | Result |
|---|---|
| Sign-in | `my-timetable.monash.edu/even/student` (2026 uses the "even" instance) sent the browser to the same Monash Okta tenant as Moodle (`monashuni.okta.com`, app "Allocate Plus MUA"). It was **not silent**: Okta asked for the email again, although Moodle had been signed in earlier the same day. The owner signed in |
| Route 1: page data | the student page embeds one JSON object (`data.student`) with fields including `allocated`, `student_enrolment`, `planned`, **`exams`** and `alerts`. `exams` was **empty** (0 entries) |
| Route 2: calendar feed | the page already holds the student's personal iCalendar URL (no subscription had to be created). It returned the current classes as events (`DTSTART`, `DTEND`, `SUMMARY`, `LOCATION`, `DESCRIPTION`); **0 exam entries** |
| Feed without a session | the same URL fetched with no cookies: HTTP 200, the same events. The URL itself is the key: anyone holding it can read the timetable |

Why no exams: the 2026 S2 final assessments (November) are over and no longer listed; later final assessments, if any, are not published yet (Monash publishes about four weeks before the assessment period).

Not checked: the fields of an exam entry (none exist now); whether exams also appear in the calendar feed or only in `data.student.exams`; Student Portal and Monash Study app (not needed if Allocate+ works).

**E6 verdict: inconclusive.** Both routes are readable (the page data after Okta sign-in, the calendar feed even without a session), and the page data has an `exams` field, but there were no exam entries to read, so whether exams come through, and in which fields, is unseen. Rerun when an exam timetable is published (about four weeks before the next final assessment period).

### E7 — Every information type on Moodle and Ed (contract, written 2026-12-22 before running; owner: "把所有种类信息列出来，然后去查我们是否能拿到")

```
Question: Which types of information do Monash Moodle and Ed hold for a student, and which can Unidock read in the student's own session? (serves R-02, R-12, R-13, product P-09, P-12)
If a type is readable → the owner may choose it for v1, with its route and fragility known. If not readable → it is left out, or shown as a link to the original.
Hypothesis: the Q-10 list misses several types (activity types other than file/assignment/quiz, groups, badges, Ed features outside lessons and threads); page-like Moodle activities need HTML parsing.
Control: completeness is checked against sources, not memory: Moodle's public source (activity modules, functions a browser session may call), the activity types and menus on the owner's own site, and the API paths and course feature flags in Ed's own web app.
Measure: per type: route, status, item count, field names. No text, grades, answers, code or names are printed or stored.
Success means (per type): data comes back from at least one place that has it.
Failure means (per type): refused, or empty where the site visibly has it. A type that exists nowhere in the owner's courses is "not seen".
Stop when: one pass over the list; 60 minutes of running time.
Real: both live sites in the owner's sessions; YouTube's own player inside another https site.
Fake: nothing.
Skipped: any write; submitting an assignment, quiz, form or code run; the content of Ed threads and chat, Moodle messages, discussion forums and participant lists (N-05): their route is noted from source only.
Side effects avoided: Ed `?view=1` (marks viewed). Moodle activity pages record a view and can tick "viewed" completion, so only activities with no completion tracking, or already complete, are opened.
```

### E7 (run 2026-12-22, owner's own sessions in ego-browser, read-only)

Counts read from the owner's account are left out here. "Seen empty" means the route answered but the owner's courses hold nothing of that type.

**Where the type list comes from.** Ed: every read endpoint and feature flag in Ed's own web app. Moodle: the activity modules and browser-callable functions in the public 4.5 source, plus the activity types, menus and blocks on Monash's site. Monash's site has modules the public source lacks: `cms`, `shadow`, `attendance`, `groupselect`, `hvp`, `questionnaire`, `hsuforum`. Monash's exact Moodle version was not confirmed.

**Moodle**

| Type | Route | Result |
|---|---|---|
| Courses: name, dates, summary, image, progress, favourite, last opened | AJAX | works |
| Sections and activity list, with "has restrictions" and completion state | AJAX `core_courseformat_get_state` | works |
| Text on section pages: labels, Monash `cms` blocks, tables, images | section page HTML | works; a course page shows only some sections, so each section page is read |
| Videos in section pages and assignment descriptions: YouTube, Panopto, files on Moodle | section and activity HTML | works; **corrects E3**, which found none because it read only course front pages |
| Files | link with the session | works: PDF, text, zip |
| Folders | page HTML, then file links | works: list and file |
| Pages, web links | page HTML | works |
| H5P, both kinds (`h5pactivity`, `hvp`) | content JSON in the embed page | works: content readable; playing it inside another site not tested |
| Assignments: description, dates, status, own submitted files, grade, rubric, feedback, feedback files | page HTML | works |
| Quizzes: dates, rules, grade; own review where the quiz allows it | page HTML | works (E5 for the review) |
| Grades: item, grade, range, feedback; unit total in some units | per-unit report HTML | works in units with a report; some units refuse it; the overview page shows no totals |
| Attendance: date, session, status, points, remarks | page HTML | works |
| Feedback forms, questionnaires, choices | page HTML | page opens; own answers not checked |
| Group selection | page HTML | works, but the page lists other students' names |
| `shadow` (a link to an activity elsewhere) | redirect | leads to the real quiz or assignment |
| External tools: Leganto, Studiosity, Echo360, Ed | launch form read, not sent | tool names readable; content is each tool's own |
| SCORM | page HTML | page opens with open and close dates; every package seen is past its close date, content not seen. Launching one records an attempt, so Unidock should link to it |
| Calendar, outage notices, notifications, recent items, starred courses | AJAX | works |
| Course info page, own profile, private files, badges, session list | page HTML | page opens; private files and badges looked empty |
| Calendar export link | page HTML | page opens; link not made, not tested |
| Blogs, competencies, learning plans, course badges | AJAX and page | switched off by Monash |
| Notes, group overview, activity and completion reports | page | refused for students |
| Book, lesson, workshop, wiki, glossary, database, BigBlueButton, chat, IMS package, survey | module index page of one unit | installed on Monash's site (a made-up module name gives 404), but no unit of the owner's uses them; content not tested |
| Messages, discussion forums, participant lists | — | not fetched (N-05) |

**Ed**

| Type | Result |
|---|---|
| Courses, modules, lessons; dates, attempts left, timer, prerequisites, status | works |
| Slides: text, images, code samples, runnable web samples, maths, tables, links, PDF, video, web page | works |
| File attachments in slides | seen; download not tested |
| Quiz questions, own answers, correctness, points | works |
| Code tasks: instructions, limits, own score, submissions, feedback | works |
| Text of own submitted code (open since E5) | **works in part**: `/workspaces/{id}/diff/{hash1}/{hash2}` names the files changed between two own submissions, `/workspaces/{id}/contents/{hash}?path=` returns a file; with one submission no plain request was found that lists the file names |
| Own workspaces | list and details work; files not tested; the list also names other people who share theirs |
| Own activity totals, notifications | works; notifications are mostly about threads |
| Resources, standalone challenges, assessments, events, check-ins, labs, lesson grades, live quizzes | seen empty |
| AI chats, bots, course groups | refused for students |
| Announcements | works: `GET /courses/{id}/threads?filter=staff` returns staff-written threads only, with full text; keep `type: announcement`, drop the rest. There is no announcement-only filter. Reading the list did not change any seen mark |
| Other threads | readable (E2b); the filter tests returned some question threads, of which only the type was counted (N-05) |
| Chat, user lists | not fetched (N-05) |

**YouTube.** The YouTube videos found in Ed lessons were embedded in an unrelated https site with YouTube's no-cookie player: 12 of 15 played; the other 3 are removed or private (error 150, and YouTube's public lookup says 404). An embed from an extension page was not tested.

**Findings the product and architecture must handle**

1. **Reading a Moodle page is not free of traces.** In the public 4.5 source, opening an activity page logs a view and can tick "viewed" completion, and opening a discussion marks its posts read. This worked against R-09 as worded then ("no request in v1 changes anything on Moodle"); R-09 was changed the same day. Only activities without completion tracking, or already complete, were opened here; completion state before and after the main pass was identical. The tick itself was not provoked.
2. **Ed limits request rate.** About 250 lesson reads at 4 in parallel ended in HTTP 429 `rate_limit`. The first sync must be slow and resumable.
3. Reading Ed lessons without `view=1` left every lesson's status unchanged.

**Follow-up the same day** (owner: test reading lists in units that are still listed; Ed announcements are wanted)

- **Leganto: inconclusive.** The reading-list link was launched in several units that are still open, one of them also by opening its normal Moodle page. All gave Leganto's own message "This link is no longer available". Leganto was signed in, and its "My lists" and "Lists catalog" were both empty for the student. So the failure is on the list side, not the route; whether a working list can be read is still unseen.
- **Moodle completion has two kinds**, readable per activity on the section page. *Manual*: the student presses "Mark as done". *Automatic*: Moodle ticks it on a condition: receive a grade, receive a passing grade, make a submission, make an attempt, or view. In the sampled sections about half of the tracked activities were manual, mostly pages, labels and files; nearly all automatic ones were assignments and quizzes; "view" was rare. This narrows finding 1: the activities that a page read could tick can be recognised beforehand and skipped.
- **Both sites keep a read state for announcements.** Moodle: Monash has forum read tracking on (an "Unread posts" column in the units checked; a student can switch it off in their forum preferences). Ed: `is_seen` on each thread.
- **Moodle announcement text by AJAX works:** `mod_forum_get_discussion_posts` returns the full post with an `unread` field. Its public source contains no call that marks posts read, unlike opening the page. This replaces E1b's page parsing for the text; the list of announcements still comes from the forum page.
- **What can be undone**, read from both code bases and, for Moodle, from the live permission field; nothing was sent:

| Mark | Undo |
|---|---|
| Moodle completion with "Mark as done" | yes: the same call takes done or not done |
| Moodle automatic completion | no: the call refuses anything not manual |
| Moodle announcement read | not at Monash: Moodle has "mark unread" only if the site switches on manual read marking; in all six units checked `controlreadstatus` was false and no unread link was given |
| Ed slide completed | no: the app has a "complete" call and no opposite |
| Ed announcement read | yes: the thread menu has "Mark as Read" and "Mark as Unread" |
| Ed "mark all as read" | no: Ed's own warning says it cannot be undone; it covers every thread of the course |

- Moodle treats posts older than a site-set number of days as read, whether or not they were opened. Monash's number is not known.
- Sending a read mark was not tried. With manual marking off, Moodle marks a discussion read when it is opened or through its mark-read page; Ed has a read and an unread call per thread.
- Completion state was the same before and after this follow-up.

Not checked: counts against what the owner sees; layouts in every unit; a live Leganto list; an open SCORM package; whether pressing Moodle's "Mark as done" from outside works (a write, not tried).

**E7 verdict: supports**, with exceptions. Most types the owner's courses contain are readable; the exceptions are the refused, switched-off, empty and untested rows above.

## Verdict

- E0: refutes. The token route is closed: a server cannot read Monash Moodle by itself.
- E1b: supports. The browser-session route works, so the Moodle connector must run in the student's browser (an extension). → Q-06
- E2b (Ed): supports. Reading works in-session; writing not tested.
- E3 (videos): inconclusive alone; E3b: supports. Echo360 and Panopto play inside another site; YouTube embeds play unless the video is private or removed.
- E2c/E2d (Ed lessons): supports. Lesson lists and full lesson content (text, code tasks, quiz questions, PDFs) are readable.
- E5 (Q-10 data): supports with exceptions. Grades, submission status, assignment and quiz details only by parsing Moodle pages; calendar and completion by AJAX; exams are not in Moodle; Leganto and Ed Resources unseen; Ed code text not tested.
- E6 (exam timetable): inconclusive. Allocate+ is readable (page data with an `exams` field; a personal calendar feed that works without a session), but no exams were published to read.
- Overall for RA-01: **supports** building v1 for Monash Moodle + Ed, on the condition that the connectors run in the student's browser. Still open: write actions (Q-07), and the policy check (RA-02).
- E7 (all types): supports with exceptions. Most types in the owner's courses are readable; opening Moodle activity pages leaves a view record and may tick completion; Ed limits request rate.
