---
type: progress
status: done
date: 2027-01-02
task: UD-23
scope: Videos show their real picture before Play, or a cover of Unidock's own; decisions P-37 and D-23, experiment E12 and the building
topics: [videos, pictures, echo360, panopto, youtube]
---

# UD-23 · Real pictures on videos before Play

## What was done

- The owner tried UD-22 and found the boxes of videos blank before "Play" ("video那个画面很单调啊，就是全是白的"). On their word an experiment came first ("先用spike试试能不能取到视频真实截图"): [E12](../architecture/prototype/2027-01-02-video-pictures.md).
- The owner chose real pictures for all three sites ("三个都用真实截图"), and approved P-37 in [product v4](../product/2026-12-25-product-v4.md), D-23 in [architecture v1](../architecture/2026-12-25-architecture-v1.md) and the [mock](../product/design-explorations/2027-01-02-video-pictures-mock.html) with "批准，开始写".
- The box and the card of every video show the picture that YouTube, Panopto or Echo360 has of it. Where there is none, a cover stands there with the unit code and the date or the site.
- Of each lecture one more field is kept, the path of its picture. Lectures saved before have a cover until their list is read again, which opening "Videos" does; for a completed unit its "Sync now" does.
- Settings and both READMEs say that the three sites see a request before the press.
- New addresses for pictures only: `i.ytimg.com`, Panopto's preview address, `s-cloudfront.cdn.au.panopto.com` and `content.echo360.net.au`. No new permission and no new site in the manifest.
- Two smaller choices beyond the mock: YouTube's 480 px picture in place of the 320 px one, which is coarse in the large box; and a picture that is there already stays when the network goes.

## Problems met

- Problem: YouTube and Panopto answer with a grey picture of their own for a video that has none.
  - Status: solved.
  - How it was solved: YouTube's is known by its width, and Panopto's comes from an address that stays closed. The cover stands there in both cases.
- Problem: when the sign-in to Echo360 has ended, the pictures are asked for before Unidock has signed in again, and would have stayed away.
  - Status: solved on made-up sites.
  - How it was solved: they are asked for once more as soon as the list was read.
- Problem: a long date in Chinese took two lines on a cover and touched the sign to play.
  - Status: solved.
  - How it was solved: each line of a cover stays one line, and a test measures the gap at four widths.

## Evidence / checks

- All eleven checks of `python3 scripts/check.py`, run as its separate parts: 1060 rule tests and 1113 screen tests passed, the screen tests in two halves side by side. After the screen tests one rule was widened, which characters the path of a picture at Echo360 may hold; the other checks ran again after it.
- Code broken on purpose in 17 places, each of which made a test fail.
- The built extension in Edge with a new profile: a public YouTube picture is drawn; the picture addresses of Panopto and Echo360 pass the content rules, and two other addresses are blocked.
- Loaded from another folder, the extension keeps what it has saved (Edge, made-up data).
- The owner's own look at the build on 2027-01-02: "截图都有了" (the pictures are all there). That answers what E12 left open for Echo360: its pictures show inside Unidock while signed in. Which units and videos were opened was not said.
- Not checked: what happens to the pictures of Echo360 when the sign-in ends on the real site (tried on made-up sites only).
- Owner sign-off: "完成，合并并推送" (2027-01-02).

## Still open

- Panopto videos that only some may see.

## Next step

The owner chooses the next plan; what is left stands in [current status](current-status.md).
