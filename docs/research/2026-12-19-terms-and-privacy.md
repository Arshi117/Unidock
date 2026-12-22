# Terms and privacy check for v1 (RA-02)

- Date: 2026-12-19 · Serves: RA-02, R-08, R-09 and R-11 in [the intent doc](../intent/2026-12-17-intent-v1.md); P-02, P-04, P-10 and PN-11 in [product v1](../product/2026-12-17-product-v1.md)
- Question: may a student run Unidock, an extension in their own signed-in browser that copies their own Moodle, Ed and exam data to their own device, and sends back only their own done and read marks?
- This is a reading of published documents, not legal advice.
- Changed 2026-12-22 (UD-04): v1 is no longer fully read-only. It sends the student's own done and read marks to Moodle and Ed (R-09, P-15, P-06) and reads Ed staff announcements (N-05). Lines that relied on "read-only" were updated; whether any clause treats sending these marks differently was not checked again.

## Answer

**No rule read here bans Unidock by name, and none clearly allows it.** Building v1 for the owner's own use can go on. A public release needs written answers from Monash and Ed first. One product decision, keeping the Moodle session alive (P-10), could be read against Monash's rules; the owner reads it as no bypass and kept it (2026-12-22).

| Source | Verdict |
|---|---|
| Monash IT rules | Unclear. No clause on automated access; three clauses could be read against Unidock (below) |
| Ed terms | Silent. Nothing on automation, scraping, reverse engineering or its API |
| Australian Privacy Act | Very likely does not bind v1, because nothing reaches the developer |
| Malaysian data protection act | Likely does not bind v1, for the same reason; less certain |

## Monash

Source: [Information Technology Acceptable Use Procedure](https://publicpolicydms.monash.edu/Monash/documents/1909280), version 11.2, in effect since 30 July 2024, last amended 19 November 2025. It covers students at all Monash campuses, including Malaysia. Its parent is the [Cyber Security Management Policy](https://publicpolicydms.monash.edu/Monash/documents/1909278), version 1.4.

It does not mention scraping, bots, browser extensions, reverse engineering or request limits. "Automated scripts" appear once, in the definition of a user, as something that can be granted access.

| Clause | What it says | Unidock v1 |
|---|---|---|
| 1.3, 2.8.2 | Keep passwords and MFA codes to yourself; let no third party into your access | Fits: no password or code is ever asked for or stored (N-02, PN-11), and nothing is sent to us (P-02) |
| 2.6.2 | No collecting other people's personal information against the privacy procedure | Fits: only staff announcements are kept, no student threads, messages or participant lists (N-05). Staff names in announcements do appear |
| 2.6.3, 2.6.4 | No unauthorised sharing of course material, no infringing copyright | Fits: no sharing of any kind (N-04) |
| 2.6.8 | No extracting or copying University information for a purpose other than the authorised one | **Unclear.** Reading your own course data is the authorised purpose; whether an automatic local copy is too, the clause does not say |
| 2.6.11 | No degrading or interfering with systems | Fits if requests stay few and back off on errors |
| 2.6.12 | No unauthorised software in University IT environments | **Unclear** on a personal computer; clearly a problem on a University-owned one |
| 2.6.13 | No attempt to bypass security measures or user restrictions | **Unclear.** P-10 keeps Moodle's idle timeout from running out. The owner's view: no bypass, since every request is a real read in the student's own session. Monash could see the timeout as a security measure that automatic requests defeat |
| 2.1.1, 2.6.14 | Third-party services' own terms also apply | Ed is read below; Echo360, Panopto and Allocate+ are not |
| 2.7 | No commercial use, no benefit to a third party without permission | Fits while free, with no ads and no data leaving the device (R-07) |

If Monash decides a rule was broken, it can restrict the student's access (1.4) and take disciplinary action under the Student Code of Conduct (parent policy 6.2). The person at risk is each student who uses Unidock, not only the developer.

## Ed

Sources: [Terms of Service](https://edstem.org/au/terms), updated 1 August 2019, and [Privacy Policy](https://edstem.org/au/privacy), updated 2 January 2025.

- The terms give a limited licence to use the platform (section 2) and say the site's materials are protected by copyright (section 1). They set no rule on automated access, copying for yourself, or calling the web app's API.
- The licence also depends on the agreement between Ed and the university, which is not public.
- Ed can change the terms without notice (section 10), so this must be read again before release.
- No official API documentation was found. The endpoints Unidock uses are internal and can change or close at any time.

## Privacy law

**Australia.** [Privacy Act 1988](https://www.legislation.gov.au/C2004A03712/latest/text), compilation of 10 December 2026.

- The privacy principles bind agencies and "organisations" (section 15). An operator with turnover of A$3 million or less is not an organisation (6C, 6D), unless it trades in personal information, provides health services, is a Commonwealth contractor or is a credit reporting body.
- "Holding" data means having possession or control of the record (section 6). In v1 the data stays in the student's browser, where the developer has neither. — INFERRED
- The student's own copy is for personal affairs, which section 16 leaves out of the principles. — INFERRED
- The newer right to sue for a serious invasion of privacy (Schedule 2) can apply to any person and has no small-business exception, but the invasion must be intentional or reckless, and serious. An honest, local-only v1 is far from that. — INFERRED

**Malaysia**, because Monash's rules cover that campus too. [Act 709](https://www.pdp.gov.my/wp-content/uploads/2026/10/Akta-709-cetakan-semula-2026-BM.pdf), 2026 reprint, in Malay.

- It applies to whoever processes, or controls the processing of, personal data in a commercial transaction (section 2). "Commercial" includes supplying a service, with or without a contract (section 4), so being free does not settle the question by itself.
- Data a person processes only for their own personal affairs is exempt (section 45).

**What would change this:** any server copy, account, analytics, crash report with personal data, advertising or sale. Each one makes the developer a holder of student data and reopens this section.

## What v1 must do

These are the checks R-08 refers to.

1. Nothing about the student leaves the device: no analytics, no crash upload, no account.
2. Every request is a read, except a done or read mark sent on the student's own press (R-09), and the request rate is low: back off on errors, and stop when a platform refuses.
3. No request is made only to keep a session alive: sync sends only reads the student's screens need (P-10 keeps the session alive through those reads, by the owner's choice).
4. The install page says to use a personal computer, not a University-owned one, and says plainly that Monash and Ed have not approved Unidock.
5. A short privacy page says what is stored, where, and how to delete it (S-09).
6. No course material, student data or sign-in token is ever put in the public repo.

## Before a public release

1. Ask Monash (the content-enquiries contact on the procedure's last page) whether an extension on a student's own computer that reads their content and sets only their own done and read marks is acceptable under clauses 2.6.8, 2.6.12 and 2.6.13, naming the keep-alive in P-10.
2. Ask Ed (the contact in section 12 of its terms) whether reading one's own lessons and staff announcements, and setting one's own done and read marks, through the web app's API is acceptable.
3. If either says no, that platform is dropped from the release.
4. Read what is listed below as not read.

## Not read

- Monash's Data Protection and Privacy Procedure and Student Code of Conduct.
- Terms of Echo360, Panopto and Allocate+.
- The Chrome Web Store and Edge Add-ons rules on user data.
- The regulator's own guidance pages (oaic.gov.au refused automated reading). Whether the small-business exception will be removed was not checked in an official source.
