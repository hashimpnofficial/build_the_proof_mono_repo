# Design, media and module QA — 7 October 2026

This report records the initial audit. The later user-reference redesign and its latest browser results are documented in [profile-proof-redesign.md](profile-proof-redesign.md); it replaces the original square-grid profile and proof drawer with wide project cards and a full case-study route.

Implemented the approved audit and repair plan across the public app, proof-builder portal, company portal and backend. Existing branding and navigation remain the basis of the interface. Company reviewers now have a dedicated Instagram-inspired builder portfolio with avatar, introduction, real counts, Proofs / Featured / About tabs and an image grid.

## Resolved findings

| Priority | Finding | Resolution | Verification |
| --- | --- | --- | --- |
| High | Company review did not provide a complete builder portfolio | Added `/company/builders/:id`, paginated portfolio APIs and links from talent, saved talent, applications, challenges and conversations | Browser review flows, responsive screenshots and pagination/visibility integration tests |
| High | Uploading multiple proof images lacked a complete editing and viewing flow | Multiple selection, per-file progress/errors/retry, captions, removal, ordering and chosen cover; uploaded images appear in owner, company and public views | Real two-image upload, injected completion failure, retry without duplicate evidence, publication and three-app gallery review |
| High | Challenge references lacked cover selection and reliable editor persistence | Multiple resource uploads, cover selection, reorder/remove and media metadata; draft retained across editor steps; cover appears in challenge listings/details | Browser creation, step changes, publication, consented submission and company snapshot review |
| High | Signed upload URLs and older snapshots lacked image classification metadata | Added MIME type, filename and size to media DTOs; resolve legacy snapshot metadata and signed URLs at read time | API checks and legacy/private snapshot integration regression |
| High | Evidence order accepted duplicate or foreign IDs | Validate the complete attached set and serialize edits on the proof row; preserve captions/order in submitted snapshots | Integration tests for duplicate, foreign, owner and snapshot cases |
| High | Concurrent company gallery updates could overwrite each other | Serialize completion and removal on the company row, preserve unrelated fields, retain the eight-image limit | Concurrent removal integration test and real multi-image gallery upload |
| High | Team page rendered an error instead of its members | Stop adding pagination parameters to non-paginated endpoints; specify limits only on paginated skill queries | Browser sweep asserts no section errors and the seeded owner is present |
| Medium | Profile imagery and readiness were incomplete | Builder avatar upload/removal, cropped avatars, real readiness score and actionable missing-item text; company gallery accepts multiple files | Upload/persistence browser checks and visual settings review |
| Medium | Gallery interaction and placement were incomplete | Center native dialogs, arrow-key navigation, Escape handling, focus restoration, reduced-motion support and signed image retry | Browser keyboard/focus/centering assertions and screenshot review |
| Medium | Mobile forms and long feedback caused overflow | Constrain grid/form children, wrap feedback badges and adapt profile header/grid to small screens | 390px screenshots and 360px document overflow assertions |
| Medium | Text contrast, control names and scroll regions failed accessibility checks | Correct muted/status colors; label icon controls, filters and role selectors; make record scroll regions keyboard accessible | Zero axe WCAG 2 A/AA violations on the 41-route sweep |
| Medium | Builder settings lacked heading hierarchy | Restore page and panel heading sizes/weights and clear spacing | Final mobile settings screenshot |
| Medium | Session refresh could be cancelled during navigation | Keep cookie rotation requests alive; retain existing refresh deduplication/logout protection | Both portal session suites and repeated authenticated browser navigation |
| Medium | Challenge publication feedback was incomplete | Show missing brief, skills, deliverables, criteria and timeline requirements before allowing publication | Successful real challenge publication and existing backend validation tests |

API behavior and payloads are documented in [portfolio-media.md](api/portfolio-media.md). Backend permission checks remain authoritative: current private portfolios are unavailable to company browsing, while consented application/challenge snapshots are restricted to their receiving company and permitted reviewers. Later proof edits do not rewrite submitted stories.

## Route and module coverage

| App | Swept routes | Modules |
| --- | --- | --- |
| Public | 11 | Home, proofs list/detail, builder profile, company list/career page, about, how it works, contact, login and signup |
| Proof builder | 14 | Dashboard, proofs list/create/detail, challenges list/detail, opportunities list/detail, applications list/detail, bookmarks, messages, notifications and settings |
| Company | 16 | Dashboard, talent, saved talent, builder portfolio, opportunities list/create/detail, applications, challenges list/create/detail, messages, profile/media, offices, team and settings |

Each of these 41 routes has screenshots at 1440×1000, 900×1000 and 390×844, plus a 360px overflow check. The sweep verifies loaded images, browser exceptions, server failures, accessibility and company section errors. Additional checks cover recovery/reset/invite screens, six empty builder sections, an unavailable route, unavailable/private profiles, viewer permissions and new-company empty state.

The workflow tests exercise actual API requests and uploaded image bytes: proof publication and review, challenge publication/submission/review, avatar/logo/gallery upload, application context links, private recruiter notes, two-way messages, and both builder and company registration/onboarding. Only the proof completion retry deliberately injects one HTTP 503.

Screenshots were visually reviewed for the company portfolio and review dialogs, uploaded challenge references, proof editor, builder settings, dashboards, messages, team, job creation, public proof directory and signup states. Automated image and overflow checks also cover the other swept pages. This is a recorded QA pass over these routes and scenarios, not a claim that every possible input or lifecycle combination is defect-free.

## Initial audit verification results

| Check | Result |
| --- | --- |
| Final Chromium Playwright suite | **10 passed**, 0 failed; 1.9 minutes |
| Route accessibility | **41 routes, 0 axe WCAG 2 A/AA violations** |
| Route runtime checks | No uncaught browser exceptions or HTTP 5xx responses |
| Full backend test run | **1,366 passed, 20 skipped**; 102 passing files and 4 skipped files |
| Follow-up backend regression run after final media/context changes | **15 passed**: 6 portfolio/media cases and 9 workspace cases |
| Builder and company session suites | **5 passed each** |
| Backend validation | Typecheck, lint and build passed |
| Frontend validation | All three production builds passed, including lint/type checking |
| 21st deterministic company UI review | 15 files reviewed; 0 errors, warnings or suggestions |
| Isolated API smoke check | Visibility, owner isolation, signed images, bookmarks, role guards, private notes, empty account and company pagination passed |
| Whitespace validation | `git diff --check` passed |

The full backend run preceded the last context/concurrency additions; the follow-up integration run covers those final changes. Skipped backend tests are existing disabled/conditional suites; they are not counted as passing. The final browser result uses the final rebuilt app packages.

## Browser evidence

- [Company builder portfolio, desktop](../qa/test-results/screenshots/company-builders-d3000000-0000-4000-8000-000000010000-1440.png)
- [Company portfolio gallery, mobile](../qa/test-results/screenshots/company-portfolio-gallery-390.png)
- [Multiple proof upload editor](../qa/test-results/screenshots/proof-multiple-editor-390.png)
- [Public uploaded proof gallery](../qa/test-results/screenshots/public-uploaded-proof-gallery-390.png)
- [Challenge image editor](../qa/test-results/screenshots/challenge-multiple-editor-390.png)
- [Builder challenge references and submission](../qa/test-results/screenshots/builder-challenge-uploaded-images-390.png)
- [Application portfolio context](../qa/test-results/screenshots/company-application-portfolio-390.png)
- [Builder avatar and settings](../qa/test-results/screenshots/builder-avatar-settings-390.png)
- [Company gallery uploads](../qa/test-results/screenshots/company-multiple-gallery-390.png)
- [Repaired team page](../qa/test-results/screenshots/company-team-390.png)

Open the generated [Playwright HTML report](../qa/playwright-report/index.html) for the final run. Machine-readable results and per-app accessibility results are in `qa/test-results`. Screenshots/reports are ignored generated files available in this checkout; CI uploads them as a seven-day artifact. A full-page modal screenshot includes document content below the viewport; its native dialog backdrop covers the actual viewport.

## Reproduce and release notes

See [qa/README.md](../qa/README.md) for setup and rerun commands. The new [browser QA workflow](../.github/workflows/browser-qa.yml) runs Chromium and API smoke checks on pull requests or manual dispatch. The hosted Linux workflow has not been run from this local session.

Testing uses the dedicated Docker Postgres database on `127.0.0.1:5454` and `.cache/qa-runtime/storage`. The original demo database on port 5453 and hosted services were not migrated or reseeded. Repeated QA runs retain fictional proofs, challenges, accounts and uploads in the isolated environment.

Migration `20261007070000_challenge_cover` adds nullable `company_challenges.coverObjectId` and has been applied to the isolated QA database. Deploy the migration through the normal release process before deploying the new backend. No hosted deployment was performed.

This Windows checkout uses dependency directory junctions. Next reports an EPERM warning while tracing those dependencies; the QA standalone launcher supplies a local junction and successfully runs the real standalone packages. Linux CI uses ordinary traced dependencies. External Google authentication, live email delivery and hosted storage credentials were not exercised in the local browser run; local uploads use the existing storage service and byte validation with the local driver.
