---
type: experiment
status: supports
date: 2026-12-24
task: UD-12
scope: Whether the YouTube, Panopto and Echo360 players play inside an extension's own page, with real recordings and by keyboard (E9, E9b)
topics: [video, extension, embedding]
---

# Probe E9: do the video players work inside an extension page?

Serves D-01 (extension only, or website plus extension) and P-09. Earlier probes: E3b, E7 (both played videos inside an https site, not an extension page).

## Contract (written before running)

```
Question: Can an extension's own page show the YouTube, Panopto and Echo360 players in place? (serves D-01, P-09)
If a player loads, as it is or with one header rule limited to our own page -> P-09 stands in an extension-only Unidock.
If a player is blocked even with the rule -> that player opens on its original site, and P-09 needs a new version, or D-01 goes to website plus extension.
Hypothesis: YouTube fails with error 153 until a Referer is set; Panopto is blocked by "frame-ancestors 'self' https:" until that header is changed; Echo360 loads as it is.
Control: the same extension page without the rules; the same players in an ordinary https page.
Measure: per player: did the frame commit or was it blocked; for YouTube, the player's error text and whether the video's current time advances.
Success means: YouTube's current time passes 1 second; the Panopto and Echo360 frames commit their own page.
Failure means: an error page, a blocked frame, or a time that stays at 0 with the rule on.
Stop when: one run per case, two repeats if a result is unclear, 30 minutes in all.
Real: Edge (installed), the three live player hosts, Monash's own Panopto address: that is the question.
Fake: the page around the player; a Panopto and an Echo360 address with an empty video ID, because the framing rule is sent with every answer.
Skipped: anything that needs the owner's account: real Monash Panopto and Echo360 videos, sign-in inside the frame, captions and keyboard.
```

## Result (run 2026-12-24, Edge 159.0.4402.78, headless, new empty profile, no account signed in)

| Player | Extension page, no rule | Extension page, with a header rule | Ordinary https page (control) |
|---|---|---|---|
| YouTube (public videos) | error 153, no playback | **plays**: 23.3 s reached after 25 s, on youtube-nocookie.com and youtube.com | plays |
| Panopto (Monash's own address, empty video ID) | blocked by `frame-ancestors 'self' https:` | **loads** its own page ("this presentation link is invalid", as in the control) | loads the same message |
| Echo360 (empty video ID) | **loads** its own page (404 message) | same | same |

- The rules use `declarativeNetRequestWithHostAccess` and apply only to frames that our own extension page opens. YouTube: set `Referer` to `https://<extension id>/`. Panopto: replace the `Content-Security-Policy` answer header; naming our own page in `frame-ancestors` is enough, but this rule also replaces the rest of Panopto's policy in that frame.
- Cost: site permission for the YouTube and Panopto addresses.
- In the first two runs YouTube showed no error with the rule on, but its time stayed at 0. In the third run each case had its own window and was started as if by a click; all three extension cases played. Cause found in E9b below: the page was not on screen, and an ordinary web page does the same.

# Follow-up E9b: real recordings, keyboard and captions

Owner, 2026-12-24: "再继续测", "测" (their own account may be used for this).

## Contract (written before running)

```
Question: Do a real Monash Echo360 lecture and a real Panopto video play inside the extension page in the student's signed-in browser, and do keyboard and captions work in the three players? (serves D-01, P-09, H-06)
If they play -> P-09 stands as written. If one does not -> that player opens on its original site and P-09 needs a new version.
If the keyboard cannot reach or start a player -> that player fails H-06 in place and gets the original link as its keyboard way.
Hypothesis: both play once signed in; the keyboard reaches all three with Tab.
Control: the same recording opened on its own site in the same window.
Measure: the video's current time before and after 5 seconds; after Tab into the frame, whether a key press pauses and starts it; whether a captions control exists and switches on.
Success means: current time passes 1 second in the frame. Failure means: a sign-in page, an error or a time of 0 that repeats twice.
Stop when: one recording per tool, two repeats, 30 minutes after sign-in.
Real: a new, visible Edge window; the owner signs in themselves; one real recording per tool.
Fake: the page around the player.
Skipped: Chrome; downloads; every other content of the account.
Side effects: one view in Echo360 and one in Panopto, as a normal click makes. No done or read mark is sent. No Moodle activity that completes on viewing is opened.
Changed before any sign-in (owner, 2026-12-24: "能不能在google里打开？"): the window is Chrome instead of Edge.
Privacy: the test program never attaches to a sign-in page (Okta), prints no addresses with keys, names or titles, and keeps no recording.
```

## Result (run 2026-12-24 and 2026-12-25)

Without an account, Chrome 159.0.8154.113 gave the same outcome as Edge in the first table.

With the owner signed in to Moodle and Ed, in a visible Chrome window, inside the extension page:

| Player | Plays | Start and pause by keyboard | Captions | Tab leaves the player |
|---|---|---|---|---|
| Echo360, a real lecture | yes, signed in | yes, Enter | the button switches; no caption text was seen | yes |
| Panopto, a real video from an Ed lesson | yes, no second sign-in | yes, Enter | on and off, text shown and gone | yes |
| YouTube, a public video | yes (Edge and Chrome, headless) | Enter starts, K pauses (Edge, headless) | the button switches; no caption text was seen (E10 saw it later) | yes, except in one headless run with the list of other videos open: 35 presses did not leave it |

- **Echo360 sign-in:** Moodle's own recording link was opened once in a tab, as in E3b; after that the player in the extension page was signed in. It worked with and without a site permission for echo360.net.au.
- **Page not on screen:** YouTube does not load the video while its page is hidden (time 0, one media request). Eight tries in visible windows covered by other windows, four in the extension page and four in an ordinary https page, all behaved so; it is not caused by the extension. All four headless tries in the extension page played.
- **More views than the contract said:** the Echo360 lecture was opened in two extension windows and played several times, up to about three minutes in, so Echo360 may count more than one view. The Panopto video was opened once and played twice. The control (the same recording played on its own site) was not run; it was not needed, since both played.
- **Finding the Panopto video** took reading several Ed lessons through Ed's own API (read requests only), and the course list and page outlines of several Moodle units.
- **YouTube on screen:** no run showed YouTube playing in a visible window. The one try during the signed-in run stayed at 0 s with the window's visibility not recorded, so "hidden page" is the likely cause there, not a proven one.
- After the run the test browser's cookies and the sites' stored data were cleared and the window was closed. No done or read mark was sent.

## Not checked

- Echo360 without that first launch, and a launch in the background without a visible tab.
- Real recordings in Edge; other lectures and videos than the one of each kind.
- Browsers set to block third-party cookies. Chrome's documentation says they are never blocked in frames of an extension page (page last updated 2023).
- Full screen; screen readers; caption text in Echo360 and YouTube.
- Whether store reviewers accept the Panopto rule. It does not matter while Unidock is only on GitHub.

## Verdict

**Supports.** Echo360 and Panopto play inside an extension's own page in a visible Chrome window and can be started, paused and left by keyboard. YouTube did the same without a visible window; probe E10 of 2026-12-25 saw it play in a visible one. P-09 stands in an extension-only Unidock, and video gives no reason to add a website (D-01). Needed: the YouTube and Panopto header rules, site permission for both, and one Echo360 launch through Moodle per session.
