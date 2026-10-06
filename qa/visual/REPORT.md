# Live browser QA ? 4 October 2026

Tested through Playwright MCP against the real API, disposable PostgreSQL, private local file storage, and a local SMTP catcher. No API fixtures or request mocks were used for these checks. Fictional accounts and assets only; no external email was sent.

## Final production route checks

All three Next.js production Docker builds passed compilation, lint, and type checks. The API ran its clean compiled build. The final route matrix contains **64 checks: 32 routes at 1440px and 390px**. All returned HTTP 200 with no horizontal document overflow or broken rendered images. No page exceptions occurred in the route pass; the final builder rerun recorded zero console errors and zero failed requests.

[Machine-readable route results](production-routes.json). Screenshots named `production-*.png` in this directory are the final production captures. Earlier screenshots under `../` include pre-fix development captures and are diagnostic evidence, not the final verdict.

| App | Routes at both widths |
| --- | --- |
| Public | Home, proof directory, proof detail, builder profile, companies, company profile, about, how it works, contact |
| Builder | Dashboard, proofs, new proof, challenges, opportunities, applications, bookmarks, messages, settings, notifications |
| Company | Dashboard, talent, opportunities, new opportunity, applications, saved talent, profile, messages, settings, offices, team, challenges, new challenge |

## Live interaction coverage

| Area | Observed result |
| --- | --- |
| Authentication and roles | Builder/company sign-in, sign-out, wrong-workspace recovery, and viewer recruiter restrictions passed. |
| Signup and onboarding | New builder and company accounts completed real setup; builder setup resumed after reload. New company reached an empty dashboard. |
| Invitations | Invite delivered through local SMTP; anonymous signup preserved its return URL; acceptance joined the existing company without an unwanted company-creation wizard. |
| Password recovery | Real reset email, reset form, new-password login and consumed-token rejection passed. Correct reset-specific error covered by the focused tests. |
| Draft and publication | Title-only draft persisted; incomplete publication rejected with 422; complete publication and edit persistence passed. |
| Visibility and evidence | PNG upload and shared Drive URL persisted. Unlisted proof rendered; private proof was unavailable publicly. Receiving company opened its signed private snapshot image. |
| Application consent | Private and draft proof selection required explicit consent. Application stored both snapshots. Later owner edits did not change the company snapshot. |
| Application review | Company changed stage, added an internal note and scheduled a video interview. Builder saw the interview but not the internal note. Withdrawal returned 204 and updated the UI without error after the fix. |
| Proof lifecycle | Archive and restore passed after reloading the complete detail response. Heading/text blocks persisted into the editor; deleting a disposable draft returned to the proof list. |
| Hiring opportunities | Four-step job creation, required fields, compensation, deadline, publication and builder application passed. |
| Challenges | Company created/published a challenge; builder submitted selected proof with consent; company reviewed, closed submissions, ranked a winner, completed and archived it. |
| Messaging | Company message arrived in the builder thread; builder reply persisted. |
| Talent | Search, save/unsave interaction, candidate drawer, CSV export and selected-candidate removal passed. Escape closed the drawer and restored focus to View Profile. |
| Company profile | Details, logo, cover, gallery and career text saved and survived reload; uploaded media rendered successfully. |
| Offices and settings | New office persisted; notification preference persisted after reload. |
| Builder profile | Headline edit persisted and PDF resume upload succeeded. Form labels were corrected and tested with label locators in the rebuilt container. |
| Contact | Submission persisted and reached the local SMTP catcher. |

## Defects corrected

- Home candidate links used a nonexistent singular builder route.
- Fake Google buttons, company signup routing and dead support links mismatched real flows.
- Builder account control lacked sign-out; wrong-workspace screens lacked a usable account-switch action.
- Private proofs offered a misleading public-page link and publication labels still suggested external review.
- Proof editor and company team table overflowed narrow screens.
- Invitation pages were intercepted by workspace onboarding; invited users were incorrectly asked to create another company.
- Password reset reuse showed an invitation-expired error.
- Archive/restore replaced full detail data with a record missing skills/evidence and crashed rendering.
- Withdrawal read JSON from a successful empty 204 response and displayed an error despite completing the action.
- Builder shared form labels were not associated with inputs; profile feedback lacked an announced status.
- Stale compiled output could make backend alias rewriting resolve obsolete files; builds now clean only their own generated dist directory. Docker now copies the required clean-build script too.
- Prisma transaction acquisition occasionally exceeded its two-second default during reloads. Increased the bounded acquisition window to ten seconds, preserving the five-second execution timeout and atomic token rotation. Subsequent final builder route reloads passed without failed requests; this is not a load-test certification.
- Demo seed used removed schema fields and an invalid application-stage index; updated it to the current schema.

## Automated validation

- Focused auth service, auth integration and error-handler tests: **3 files, 91 tests passed** after the final backend change. Log: [qa-visual-auth.txt](../../backend/qa-visual-auth.txt).
- Backend clean build, lint and type check passed. Final backend Docker build passed; its production dependency prune reported zero vulnerabilities. Container startup/readiness was checked with disposable local configuration, not hosted production providers.
- All three final frontend Docker builds passed, including the final builder rebuild with lifecycle and accessibility fixes.
- Earlier full backend suite: 1,325 passed, 20 skipped; see [existing full-suite log](../../backend/qa-verified-final.txt). That full suite predates the small fixes in this browser pass; it was not rerun in full here.

## Remaining release checks

This report does not certify every possible edge case or provider integration. Real Google OAuth, hosted S3 CORS/expiry, Cloudinary asset migration, external SMTP delivery/retry exhaustion, production domain/TLS/cookies, backup restoration, load testing, other browser engines, and manual screen-reader testing still require staging checks. Local storage and SMTP checks do not establish hosted provider correctness. Some action branches, including team role transfer, every opportunity terminal state, image content blocks, and all interview rescheduling/cancellation variants, were not individually exercised in this browser pass; retain their automated coverage and validate release-critical variants in staging.

No production database or cloud assets were changed.

## QA cleanup

Removed only the six named `btp-visual-*-20261004` containers. The recorded QA API process was checked separately. Existing Docker services were preserved. Screenshots, route results, test logs and fictional fixtures remain in the workspace; production images remain locally available. QA startup scripts contain local test credentials only.
