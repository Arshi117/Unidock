---
type: experiment
status: inconclusive
date: 2027-01-02
task: UD-23
scope: Whether the real picture of a video can be shown before the player is loaded, for YouTube, Panopto and Echo360 (E12)
topics: [videos, pictures, echo360, panopto, youtube]
---

# Probe E12: can a video show its real picture before "Play"?

Serves P-37 and D-23. Asked for by the owner on 2027-01-02: "先用spike试试能不能取到视频真实截图". The owner's account was only read. Addresses, names and pictures from it were deleted afterwards and stand in no document.

## Contract, in short

- Question: for each of the three sites, is there a picture that Unidock can show inside its own page without loading the player?
- Supports: the picture of at least three videos loads in the page of a test extension, and by eye it is of that video.
- Refutes: it needs the player, a new sign-in, or a permission that Unidock has ruled out. Then that site gets a cover drawn by Unidock.

## Result

| Site | Where the picture comes from | Without a sign-in | In a test extension's page (Edge) | By eye |
|---|---|---|---|---|
| YouTube | `i.ytimg.com/vi/<id>/mqdefault.jpg` | yes, and no cookie is set | 3 of 3, 320 px wide | real |
| Panopto | `/Panopto/PublicAPI/SessionPreviewImage?id=<id>`, sent on to `s-cloudfront.cdn.au.panopto.com` | yes | 3 of 3, 720 to 740 px wide | real |
| Echo360 | `thumbnailUri` in the list that Unidock reads already, with its host replaced by `content.echo360.net.au` | no (403) | signed out: none. Signed in: not tried | real, 2 looked at |

- Echo360, signed in: 24 of 24 loaded at 1280 x 720, also inside a page of another site. The host that the list itself names refuses everybody (403).
- With the content rules that Unidock had, none loads: the places have to be added to `img-src`.
- For a video that YouTube does not know, its server answers 404 together with a small grey picture, which a page draws like any other.
- For a video that Panopto does not know, it sends the browser on to a drawing at `static-assets-cdn.i.au.panopto.com`. That place stays closed, so Unidock's own cover stands there.
- Unidock uses YouTube's `hqdefault.jpg` (480 x 360, the same place), because 320 px is coarse in the large box. Checked on one public video, which has it.

## Verdict

YouTube: **supports**. Panopto: **supports**. Echo360: **inconclusive**, because its picture was not tried in an extension's page while signed in. All that was seen points to yes.

Not checked: when Echo360's pictures stop after the sign-in ends; Panopto videos that only some may see; Chrome.
