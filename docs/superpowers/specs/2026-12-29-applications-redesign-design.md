# Applications: apply, track, manage and update status

The owner sent five designs on 2026-12-29 for the job application flow. The pages exist; they get a new layout on the same data, and three gaps in the API are closed.

## Goals
- A builder applies from one page, then follows each application on a dated timeline with the interview link in it.
- A company sees every role's candidates by stage, opens a role as a table, and moves a candidate with one popup.
- The builder is told when an interview is scheduled, moved or cancelled. Before this, nobody told them.

## Owner's decisions
- **Notes in the popup are for the candidate**, and the box says so. Private notes stay on the candidate's page.
- **Hired only after the Interview stage.** It cannot be undone, so a wrong click must not hire someone.
- **A rejection needs no reason.** The popup says it cannot be undone.
- **Bell, company and account move to the top right** on every company page.

## Pages
| Page | Becomes |
|---|---|
| Builder: job | Role header, facts and Job Details on the left; Apply for this Job on the right |
| Builder: My Applications | Selectable cards on the left; timeline and recent updates on the right |
| Company: Applications | Five stage boxes that filter, then role cards with stage numbers |
| Company: one role | Role header, stage tabs, search, filter and a table with numbered pages |
| Company: Update status | One popup for all five outcomes, also used on the candidate's page |

## Rules
- Text a candidate can read lives in its own columns (`meetingUrl`, `instructions`, the stage event's `candidateMessage`). The older `notes` and `note` columns hold private text and are never shown to a candidate.
- A meeting link is only accepted as `https://`.
- Sharing proofs still needs the consent tick box, because the company gets a copy of the files.
- Moving a candidate back one stage still needs a private reason.
- "Action Required" is a label for an interview that is coming up. There is nothing to accept or decline.
- Every page keeps its loading, empty, error and phone versions.

## Approaches considered
- *Reuse `notes` for the candidate's instructions*: no migration, but it would show old private notes to candidates. Not chosen.
- *A separate "Google Meet" interview type*: not needed. It is a video interview, and the link says which service it is.

## Delivery
Three pull requests: API, builder pages, company pages. Merging deploys, so each one waits for the owner's word.
