# Company portal redesign

Source: the owner's review document "Company Signup" (2026-12-19). Two pull requests: the portal pages, then the sign-in and sign-up pages.

## Decisions by the owner
- The new sign-in design goes on company sign-in, builder sign-in and sign-up.
- Find Talent shows one card per builder, styled like Explore Proofs. Filters keep their fields and place.

## Portal pages
| Page | Change |
|---|---|
| Home | No "Create challenge" shortcut; "Messages" added (needs the capability and recruiting rights). Three recent jobs as cards. |
| Post a job | Skills are searched and kept as chips (20 at most). Responsibilities and Requirements are gone from the form. An office can be added inside the form. |
| Opportunities | Banner, title search, status and sort, cards with a menu. A published job reads "Active". |
| Find Talent / Saved Talent | Cover-first cards; Saved Talent defaults to full-width rows with the saved date. |
| Company Profile | No legal name, latest challenges or Preferences tab. Office address is edited in place. |

## Rules worth knowing
- **Responsibilities and requirements stay in the database.** The form no longer sends them, so editing an older job leaves its text alone, and candidates still see it.
- **Legal name is still required by the API.** Sign-up and onboarding send the company name. Saved legal names are not changed by the profile page.
- **Career visibility moved, not removed:** Settings → Career visibility is the only place to switch the public company page on or off.
- **"All statuses" names every status in the request**, because the API leaves archived jobs out by default.
- **Adding an office in Post a job must not reload the workspace:** that replaces the page and loses the job being written.
- `app/hiring.css` is company-only; `canvas.css` must stay identical in both workspaces.

## Approaches considered
- *One card per proof in Find Talent*: closest to Explore, but repeats builders and needs a new search endpoint. Not chosen.
- *Sharing the builder app's Astryx components with the portal*: the portal pages do not load that theme. The look is rebuilt with the portal's own styles.

## Sign-in and sign-up
- One frame for company sign-in, builder sign-in and sign-up: photo and floating cards on the left, form on the right, Builder / Company tabs. `auth-frame.tsx` and `auth-frame.css` have three identical copies; `proof-builder/tests/auth-shared.test.cjs` checks them.
- On sign-in the tabs are links, because the two sign-ins are separate apps. On sign-up they switch in place and replace the old "Account type" step.
- The photos are crops of the generated workplace images in `backend/prisma/demo/assets` (fictional people). They are CSS backgrounds shown from 1024px, so phones do not download them.
- No LinkedIn or Microsoft buttons: the API does not support them.
- A signed-out visit to `/company/...` used to show the sign-in form without its theme or styles. It now renders the same page as `/login`.
