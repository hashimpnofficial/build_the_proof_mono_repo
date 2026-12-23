# Redesign of the pages that still look plain

The owner compared three designs on 2026-12-22 and picked **B, "Work First"**, for every page: https://claude.ai/artifact/RFQM5aRzzCeyJEffDBDy4B (private to the owner).

## The design
- **Cover:** the company's cover photo reaches the panel edges, with the logo overlapping it, then the role title and its actions. No cover photo: a plain blue wash.
- **Work is large:** proof pictures sit on a coloured mat. No picture: the proof's title on the same mat.
- **Facts are tiles:** icon, value, small label. A fact that is not stored is left out, never shown as empty.
- **One main action per page.** Review pages keep decisions in a panel at the side.
- Colours, type sizes, sidebar and logo do not change.

## Pages
| Pull request | Page | Becomes |
|---|---|---|
| 1 Builder | Application | Cover, stage bar, next interview, message from the company, the work sent, note, dated history |
| | Job + apply | Cover, fact tiles, role text, then a picture picker with the note, consent and Send |
| | Following | Cards with a large photo and the Follow button |
| | Notifications | Grouped by day, with an icon for what each one is about |
| | Onboarding | Stage bar, large choices, the app's own form fields |
| | Two-step sign-in, change email | The Settings page's own cards and fields |
| | Confirm email | The sign-in card |
| 2 Company | Job | Cover, fact tiles (pay, place, openings, closing date, hiring manager), candidates' work |
| | Applications + review | Large proof pictures, candidate and decisions at the side |
| | Notifications, Offices, Settings, Onboarding, Confirm email, Invite | Same treatment as the builder pages |
| 3 Public | Terms, Privacy, Find companies, 404 and error pages (all three apps) | Real page title, menu, and a way forward |
| 4 Challenges | Builder challenge + submit; company create and manage | Same parts as the job pages |

## Rules
- Same actions, permissions and addresses. No database change.
- **The API gains one field:** a picture link for each proof in an application, taken from the copy that was sent. It is not the live proof, which may have changed since.
- **The company's message exists only on rejected applications.** That is the only time the company can write one.
- Private recruiter notes and the internal rejection reason never reach the builder.
- An interview place that is a web address becomes an "Open meeting link" button. Anything else is shown as text.
- Every page keeps its loading, empty, error and phone versions.
- Names used by browser tests stay: "View applications", "Recruiter notes", "Save notes", "Review Work", `#apply`.

## Approaches considered
- *A, Guided Journey*: next step first. Weaker on lists and on showing work. Not chosen.
- *C, Focus Workspace*: list beside detail. Best for reviewing many people, but reads as a tool. Not chosen, also not for candidate review.
