# Build The Proof: production test findings (2026-11-03)

Status: **First pass (Phases 0-4, signed-out + signup/login/job form) and second pass (job publish, applications and pipeline, challenges, messaging, file uploads, notifications, cross-account IDOR checks) are complete. Cleanup is complete except two records that the product cannot delete (see section 6, BTP-QA-047).** Still not run: 2FA, password-reset and email-change mail delivery, Google sign-in, talent search / saved talent / CSV export, builder avatar and resume upload, mobile-width and accessibility sweeps, bookmarks.

Targets: `https://buildtheproof.in`, `https://builder.buildtheproof.in`, `https://company.buildtheproof.in`, API `https://api.buildtheproof.in/api/v1`.
Spec references: `docs/Build_The_Proof_Dashboard_Flow_Structure.pdf` (v1), `docs/Build_The_Proof_Dashboard_Flow_Structure_v2.docx` (v2).
Evidence tags: **Verified-live** = reproduced against production; **Code-only** = found in source, not yet reproduced live.

## Fix progress (branch `fix/qa-2026-11-03`, not yet merged or deployed)

Wave 1 (P1/P0) is implemented and verified locally; nothing has been pushed or released. "Verified" means a test that fails on the old code and passes on the fix, run against a real Postgres/MinIO where the bug lived there.

| Task | Findings | Commit | Verification |
|---|---|---|---|
| 1.1 | BTP-QA-045 builders get no stage/challenge notifications | `a80353f` | 3 route tests (2 failed before) |
| 1.2 | BTP-QA-046 internal review note published | `6dcb7bd` | 2 endpoint tests (failed before), builder typecheck |
| 1.3 | BTP-QA-002, 011 CORS 500, malformed JSON 500, HTML 404 | `9dcba91` | 5 server tests (3 failed before) |
| 1.4 | BTP-QA-001 missing security headers | `2049037` | Caddyfiles validated with the real Caddy image; deployment test fails on the old Caddyfile |
| 1.5 | BTP-QA-004 5-minute form wipe | `1c2ef4f` | unit tests for the identity helper; **live 6-minute browser re-test still needed after deploy** |
| 1.7 | BTP-QA-003 localhost/wrong hosts in bundles | `d3c152d` | production build fails without the API URL; `localhost` only left in Next's own polyfill |
| 1.10 | BTP-QA-048, 049 upload limit, non-owner 409 | `d7432ba` | MinIO test fails on the old driver; unit test fails on old service; 95 upload tests pass |
| 1.9 | BTP-QA-050 draft proofs attachable | `fc10887` | 5 service tests (2 failed before), 4 UI helper tests; BR-84 updated |
| 1.6 | BTP-QA-047, 041 company/owner deletion deadlock | `d957b29` | 6 real-Postgres tests incl. the original FK failure; **needs `prisma migrate deploy`** |
| 1.8 | BTP-QA-006 invite emails link to a 404 | `bf55ab2` | typecheck, lint, production build includes `/invite`; **needs a browser run after deploy** |

Wave 2 (P2) is implemented on the same branch, verified the same way:

| Task | Findings | Commit | Notes |
|---|---|---|---|
| 2.1 | BTP-QA-032, 013, 042, 033, 035, 036 | `9907352` | One shared password rule per app; username pattern valid under the `v` flag; accurate signup success text; CTAs go to `/signup` |
| 2.2 | BTP-QA-009, 010, 029 | `c9d0a13` | Real 404s, metadata, canonical/OG tags, `robots.txt`, `sitemap.xml`; builder/company `noindex` with per-page titles. Checked against the live API with a local server |
| 2.3 | BTP-QA-014, 015, 017, 037 | `daee29a` | Checklist and Publish button share one function; no pre-selected category; skill cap; no double publish; Private by default; delete confirmation; error styling; real onboarding errors |
| 2.4 | BTP-QA-012, 018 (partly), 021, 022, 025 (partly), 039, 040, 043 | `f64699d`, `27859c2` | See "not changed" below |
| 2.5 | BTP-QA-007, 008 | `cf4829f` | View/reset/change-password limiters, IP-only viewer key, Mailpit pinned, READINESS notes |

**Corrections to earlier findings (found while fixing):**
- **BTP-QA-032 was mis-diagnosed.** The API does not require 12 characters; it accepts 8 with a lowercase letter plus an uppercase letter, number or symbol. `Abcd1234` was rejected by the common-password list (`PASSWORD_TOO_WEAK`). The real defects were the vague message, hints that never mention the common-password rule, and builder settings enforcing 12. `docs/validation-rules.md` says 12-128 with no composition rules; the code never matched it. **Decision needed:** pick the policy (8 + composition as implemented, or 12 and no composition as designed).
- **BTP-QA-016 was partly wrong.** The server already fills each image block's `url` from its `objectId` (`backend/src/lib/media.ts:15-17`), so images do render. Only the duplicate in the evidence gallery was real, and is fixed.
- **BTP-QA-048:** the "25 MB limit" was the documented limit; the code had `100 * MB` per file. Corrected to 25 MB and bound to the declared size.

**Not changed in Wave 2 (still open):**
- BTP-QA-034 anonymous `/auth/refresh` 401 console noise: needs a shared marker cookie from the backend.
- BTP-QA-018 "Notify me" state on the challenge list (the list endpoint is public and does not say whether the builder is already subscribed).
- BTP-QA-025 `WORKSPACE_ENABLED` (still only changes the capabilities response) and reading the cookie domain from validated config.
- BTP-QA-044 "Switch here" link target (works; low value).
- BTP-QA-051 username retained after account deletion.
- BTP-QA-023 placeholder phone number, social links and the "thousands of builders" claim need real values from you.

Wave 3 (P3) is implemented on the same branch:

| Task | Findings | Commit | Notes |
|---|---|---|---|
| 3.1 | BTP-QA-026, 027, 028 | `da21730` | Corrupted ellipses and dashes fixed, `.editorconfig` added; dead code and Firebase leftovers removed after checking each was unreferenced |
| 3.2 | BTP-QA-019, 052 | `176c06d` | Duplicate `main`, skip-link target, keyboard-accessible card pickers (shared helper with tests), light skeleton |
| 3.3 | BTP-QA-023, 024 | `df71333` | Phone and social links come from config and are hidden when unset; "thousands of builders" claim removed; Caddy compression |
| 3.4 | BTP-QA-030 | `428f245` | `qa/smoke.mjs`: 25 read-only checks. Against production before these fixes it passes 8 and fails 17, one for each known issue |
| 3.5 | stale docs | `8d10805` | Lifecycle doc replaced with the real states; banners on rules, gaps, route map, verification; host note in AWS-SETUP |
| 3.6 | backlog | this commit | [`backlog-2026-11-03.md`](backlog-2026-11-03.md): 4 decisions, 13 follow-ups, 12 product features |

Everything not done is listed in the backlog file. Remaining open items from the findings: BTP-QA-034, 031, 025 (partly), 051, 018 (partly), 020, 053, 054 and the not-yet-tested areas.

**New finding BTP-QA-054 (P1, deployment config, needs a decision):** the repo's deployment files name the builder host `proof-builder.buildtheproof.in` (`.github/workflows/production.yml:35`, `deployment/aws/scripts/render-config.py:39-40` including `CORS_ORIGINS`, `build-release.sh:52`, `deploy.sh:89`, `generate-template.py:63`, `cloudformation.json:214`, `deployment/.env.example:3`, `AWS-SETUP.md`), but production actually serves the builder at `builder.buildtheproof.in` (that host has working CORS; the `proof-builder` host does not resolve). Production is therefore configured differently from what this repo would deploy. If a release is rendered from these scripts, the builder app's origin may be missing from `CORS_ORIGINS` and sign-in from the builder would break. Left untouched; confirm which host is real, then update all of these together.

Also noted while fixing: `backend/.env.example` had an uncommitted change before this work started; it was left out of every commit. `BTP-QA-031` (builder fetches the profile twice) was not changed in Task 1.5; it remains a P3.

## 1. Summary

| Area | Result |
|---|---|
| All 3 frontends + API reachable | Pass (200; HTTP→HTTPS 308; `/health` and `/health/ready` ok, Postgres ok) |
| Frontend security headers | **Fail** (none set) |
| SEO basics | **Fail** (no robots/sitemap/OG/canonical; client-rendered detail pages) |
| CORS | Partial (allowed origins fine; rejected origins return 500) |
| API error handling | Partial (malformed JSON → 500; unknown route → HTML) |
| Production data | **Empty** (no public proofs, opportunities, challenges or companies) |
| Logged-in flows | Not yet run |

Top risks: BTP-QA-001 (no security headers), 002 (CORS 500s), 003 (localhost URLs in prod bundle), 004 (5-minute reload wipes unsaved forms), 005 (empty production data / unresolved test-isolation incident).

## 2. Test matrix (Phase 1, run)

| ID | Test | Expected | Actual | Status |
|---|---|---|---|---|
| T-001 | GET `/` on 3 hosts | 200 | 200 (1.6-2.7 s) | Pass |
| T-002 | `http://buildtheproof.in` | redirect to https | 308 | Pass |
| T-003 | `www.buildtheproof.in`, `proof-builder.buildtheproof.in` | n/a | DNS does not resolve | Info (docs name the wrong builder host) |
| T-004 | Public routes `/proofs /companies /company-directory /how-it-works /about /contact /login /signup /terms /privacy` | 200 | 200 all (1.6-3.5 s) | Pass |
| T-005 | `/proofs/does-not-exist`, `/builders/nonexistent-user` | 404 | 200, generic title | **Fail** |
| T-006 | `/robots.txt`, `/sitemap.xml`, `/favicon.ico` | 200 | 404 all | **Fail** |
| T-007 | Security headers on frontends | HSTS, CSP, XFO, nosniff, Referrer-Policy | Absent; `X-Powered-By: Next.js` exposed | **Fail** |
| T-008 | og:/canonical tags on `/` | present | 0 found | **Fail** |
| T-009 | CORS preflight, 3 real origins | allowed | 204 + exact origin echoed | Pass |
| T-010 | CORS preflight, `evil.example.com` | 403/denied | **500** | **Fail** |
| T-011 | Prod bundle contains localhost URLs | none | `http://localhost:5003`, `:5004` in public + builder bundles | **Fail** |
| T-012 | POST malformed JSON to `/auth/login` | 400 | **500** INTERNAL_ERROR | **Fail** |
| T-013 | GET unknown `/api/v1/*` | JSON 404 | HTML "Cannot GET" | **Fail** |
| T-014 | Public API data (`proofs`, `opportunities`, `challenges`, `companies`) | seeded or real data | all `data: []` | Flag |
| T-015 | `/health`, `/health/ready` | ok | `{"status":"ok"}`, `{"status":"ok","postgres":"ok"}` | Pass |
| T-016 | `/invite` on builder and company | route exists (public signup links to it) | 404 | **Fail** |

### Phase 2-3 results so far (logged-in, QA builder `muhammedashique437+btp-qa-builder@gmail.com`, username `qa-builder-one`)

| ID | Test | Expected | Actual | Status |
|---|---|---|---|---|
| T-020 | Signup (builder) with 8-char password `Abcd1234` | Form and API agree | Form hint says "at least 8 characters"; client accepts; API `POST /auth/register` returns **422** "does not meet the minimum security requirements" | **Fail** (BTP-QA-032) |
| T-021 | Signup with 18-char password | Account created | 201, survey 200, onboarding 201 | Pass |
| T-022 | Signup success screen | Consistent with state | Says "Sign in with the email and password you just created", but a session already exists: builder `/login` redirected straight to `/user/dashboard` | **Fail** (BTP-QA-033) |
| T-023 | Console errors on anonymous page load | none | `POST /auth/refresh` -> 401 logged as a console error on every anonymous load | Flag (BTP-QA-034) |
| T-024 | Username input pattern | valid regex | Console: `Pattern attribute value [a-zA-Z0-9_-]+ is not a valid regular expression` (`/v` flag), so browser-side username validation is silently disabled | **Fail** (BTP-QA-035) |
| T-025 | Public header CTA "Create Your Proof" | goes to signup | links to `/login` (header on `/signup`) | **Fail** (BTP-QA-036) |
| T-026 | Proof editor defaults | private/neutral | Default visibility is **Public**; category pre-selected to "Marketing", so checklist shows 4/8 with only title, summary and contribution entered | Flag (BTP-QA-015, BTP-QA-037) |
| T-027 | Create draft via editor | 201 | `POST /proofs` 201, appears in My Proofs as Draft | Pass |
| T-028 | Private draft, signed-out access | denied | `GET /proofs/:id` 401; `GET /public/proofs/:id` 404; not in public list | Pass |
| T-029 | New builder public profile | opt-in | `GET /public/builders/qa-builder-one` returns headline, location, domain immediately (public by default) | Flag (BTP-QA-038) |

| T-030 | Company signup (4-step wizard) | account + company created | Completed; company workspace loads | Pass |
| T-031 | Protected API routes without a token (`auth/me`, `companies`, `notifications`, `conversations`, `bookmarks`, `applications`, `admin/reports`) | 401 | 401 on all | Pass |
| T-032 | Invalid body to `/auth/login` | 4xx with field errors, no stack | 422 with `fieldErrors` and `requestId`, no stack trace | Pass |
| T-033 | 3 bad-token POSTs to `/auth/reset-password` | dedicated limiter eventually | 422 x3, no 429 (only 3 tried, not load tested) | Inconclusive |
| T-040 | Company job form idle for >5 min | form keeps content | **Reset to blank step 1 after 319 s** | **Fail** (BTP-QA-004) |
| T-041 | Job form skills list | filtered to chosen category | all 21 skills shown regardless of category | Flag (BTP-QA-039) |

| T-050 | Delete account as sole company owner (UI, "DELETE" + password) | account deleted or clear path to transfer | Blocked: "Transfer ownership of your company before deleting your account"; no UI to transfer or delete the company | **Fail** (BTP-QA-041) |
| T-051 | `DELETE /companies/:id` as owner | company removed | 204; `GET /companies` then returns 0 | Pass |
| T-052 | Company settings after the company is deleted | settings still reachable | Redirects into "Create your company workspace" onboarding; Delete account unreachable | **Fail** (BTP-QA-041) |
| T-053 | Account delete via API (`DELETE /auth/me` with `confirmation:"DELETE"`, `currentPassword`) | 204, sessions revoked | 204; `POST /auth/refresh` then 401 (both accounts) | Pass |
| T-054 | Builder login with wrong password | generic error, no enumeration | "Invalid email or password." | Pass |
| T-055 | Builder login with correct credentials | dashboard | `/user/dashboard` | Pass |
| T-056 | Builder session on company app (`/company/dashboard`) | blocked | "Wrong workspace" screen with link back | Pass |
| T-057 | After cleanup: `/public/builders/qa-builder-one`, `/public/companies/qa-company-one`, proof by id | 404 | 404, 404, 404 | Pass |

### Second pass results (2026-11-03 18:20-18:35 UTC; 4 accounts: builder A/B, company A/B, all `[QA]`-named)

Most checks were API-driven with each account's bearer token (the same endpoints the apps call), with UI confirmation of the key outcomes.

| ID | Area | Test | Result |
|---|---|---|---|
| T-060 | Job | Publish draft with short description / no skills | 422 `OPPORTUNITY_INCOMPLETE` with structured `unmet` list | Pass |
| T-061 | Job | Add skills + description, publish | 200 `PUBLISHED`; appears in `/public/opportunities` and public detail; no internal fields in public payload | Pass |
| T-062 | Job | Company B edits/closes/lists company A's job; builder edits it | 403 on all four | Pass |
| T-063 | Applications | Apply with proof; apply twice; apply as company user; apply attaching someone else's proof | 201; 409 `APPLICATION_ALREADY_EXISTS`; 403; 422 `PROOF_NOT_ATTACHABLE` | Pass |
| T-064 | Applications | Read an application as company B / other builder / owner | 404 / 404 / 200 | Pass |
| T-065 | Pipeline | Skip APPLIED to HIRED; stale `expectedUpdatedAt`; reopen a rejected application | 409 `INVALID_TRANSITION`; 409 `CONCURRENT_MODIFICATION`; 409 `APPLICATION_TERMINAL` | Pass |
| T-066 | Pipeline | UNDER_REVIEW, SHORTLISTED, INTERVIEW, HIRED; reject with short vs full reason | all 200; short reason 422 | Pass |
| T-067 | Pipeline | Internal note and internal rejection reason visible to builder? | No (builder payload omits `internalNote`, `rejectionReason`; candidate message is shown) | Pass |
| T-068 | Pipeline | Builder or company B moves/annotates the application | 403 | Pass |
| T-069 | Interview | Schedule, edit duration, cancel (API) | 201 / 200 / 200; builder sees the link, not internal notes | Pass (UI has no edit/cancel, BTP-QA-020) |
| T-070 | Notifications | Builder notified of SHORTLISTED / INTERVIEW / HIRED / REJECTED, challenge shortlist and results | **None.** Builder A's list had only 2 "New hiring message" items; company side did get "New application" | **Fail** (BTP-QA-045; UI screenshot `builder-notifications-empty-after-hire.png`) |
| T-071 | Challenge | Publish incomplete brief; builder/company B publish or patch | 422 with clear message; 403 / 403 / 403 | Pass |
| T-072 | Challenge | Publish, join (twice), save draft, submit, submit without consent | LIVE; 200; 200; 200; 422 | Pass |
| T-073 | Challenge | Builders list submissions; company lists; announce before winners; winners before JUDGING; winner rank not in prizes | 403; 200 (no email leak); 409; 409; 422 | Pass |
| T-074 | Challenge | close, judge, winners, announce, complete | SUBMISSIONS_CLOSED, JUDGING, 200, RESULTS_ANNOUNCED, COMPLETED | Pass |
| T-075 | Challenge | Company "review note" set while shortlisting | Appears in `winners[].note` of `GET /public/challenges/:id` (anonymous) and `GET /challenges/:id` | **Fail** (BTP-QA-046) |
| T-076 | Messaging | Start conversation (company), reply (builder), duplicate `clientMessageId`, empty, 5001 chars | 200; 201; same message returned; 422; 422 | Pass |
| T-077 | Messaging | Attachment upload, send, builder sees it; other builder / anonymous fetch | works; 404 / 404 | Pass |
| T-078 | Messaging | Other builder or company B reads/sends in the conversation; builder or company B starts a conversation for company A | 404 / 404; 403 / 403 | Pass |
| T-079 | Messaging | HTML in message text | Stored as text (`<img onerror>`), React renders escaped (not rendered as markup in the app; not exercised in the UI) | Info |
| T-080 | Uploads | Valid 1x1 PNG | upload-url 201, PUT 200, complete 200 | Pass |
| T-081 | Uploads | Text bytes labelled PNG / PDF at exact declared size | complete 422 `FILE_CONTENT_MISMATCH` | Pass |
| T-082 | Uploads | Declared size differs from real size | complete 422 `FILE_SIZE_MISMATCH` | Pass |
| T-083 | Uploads | `.exe` and SVG MIME types | 422 `FILE_TYPE_NOT_ALLOWED` | Pass |
| T-084 | Uploads | Declared 30 MB (limit stated as 25 MB), then a real 26 MB PUT | upload-url **201**, storage PUT **200** (rejected later by content check only) | **Fail** (BTP-QA-048) |
| T-085 | Uploads | Declared 2 GB / 1 TB | 422 `PROOF_STORAGE_QUOTA_EXCEEDED` (per-proof quota works) | Pass |
| T-086 | Uploads | Other builder uploads to my proof | **409 `PROOF_NOT_EDITABLE`** instead of 404 | Flag (BTP-QA-049) |
| T-087 | Files | Unlisted-proof file URL: anonymous / other builder / owner | 404 / 404 / 200 | Pass |
| T-088 | Proofs | Attach a DRAFT that failed `PROOF_INCOMPLETE` to an application and a challenge submission | Both succeeded | Flag (BTP-QA-050) |
| T-089 | Account | Re-register username of a deleted account | `USERNAME_TAKEN` | Flag (BTP-QA-051) |
| T-090 | A11y | Company login page | Two `<main id="main-content">` elements | **Fail** (BTP-QA-052) |
| T-091 | Cleanup | Delete company that has applications | 422 `REFERENCED_ENTITY_NOT_FOUND`; owner account then blocked by `SOLE_COMPANY_OWNER` | **Fail** (BTP-QA-047) |

Screenshots: `qa/prod-run/2026-11-03/` in the monorepo (`builder-proof-editor-review.png`, `builder-notifications-empty-after-hire.png`; other screenshot calls timed out in the browser tool).

Pending: remaining builder flows (media, publish, apply, challenges, messages, settings/2FA), all company flows, cross-app flows, IDOR with a second pair of accounts, upload limits, cleanup. See plan phases 2-7.

## 3. Tasks

### P0 / P1

**BTP-QA-001 · Security · all frontends · Verified-live**
No HSTS, CSP, X-Frame-Options, Referrer-Policy, nosniff or Permissions-Policy on the 3 Next apps; `X-Powered-By` exposed. Caddy only does `reverse_proxy` (`deployment/Caddyfile:1-12`, `Caddyfile.vps`), and `next.config.mjs` has no `headers()` in builder/company/public.
Fix: add a `header` block in Caddy (or `headers()` in each `next.config.mjs`), set `poweredByHeader:false`.
Accept: `curl -I` on all 3 hosts shows the headers; apps still load (CSP tested).

**BTP-QA-002 · Bug · backend · Verified-live**
CORS-rejected origins return HTTP 500 and are reported to Sentry (`backend/src/server.ts:52-58`, callback throws a plain Error).
Fix: reject without throwing (callback `(null,false)`) or throw a typed 403.
Accept: preflight from an unlisted origin returns 403/no CORS headers, no Sentry event.

**BTP-QA-003 · Bug · public/builder/company · Verified-live**
Production bundles ship `http://localhost:5003/5004` fallbacks (mentor/partner), and builder falls back to `https://proof-builder.buildtheproof.in`, which does not resolve (`*/lib/role-apps.ts:11-13`). Also `NEXT_PUBLIC_API_URL` falls back to localhost (`lib/api/client.ts:4`).
Fix: remove dead mentor/partner entries; fail the build if required `NEXT_PUBLIC_*` are unset; correct builder host.
Accept: `grep localhost` over built chunks returns nothing.

**BTP-QA-004 · Bug · builder + company · Company: Verified-live (T-040); builder: Code-only**
Live repro (company, 2026-11-03): opened `/company/opportunities/new`, filled step 1, selected a skill and typed into Responsibilities on step 2, then left the page idle. After 319 s the form had reset to a blank step 1 (title, description, category, skill and responsibilities all lost; the earlier textarea node was no longer in the DOM). No user action was involved.
Profile re-fetch every 5 minutes replaces the profile object. Builder: `proof-builder/lib/data.ts:124-137` clears profile on any error and the shell shows an error screen (`portal-shell.tsx:39`). Company: `company/lib/workspace.tsx:72` effect re-runs, `portal-pages.tsx:23` shows a skeleton and unmounts the page, losing unsaved job/challenge/profile edits.
Fix: keep previous profile on refresh failure; stabilise the effect dependencies; don't unmount on background refresh.
Accept: a form left open >5 min (and with the network dropped) keeps its content.

**BTP-QA-005 · Data/Ops · backend · Flag (downgraded to P2)**
At the start of the run every public API was empty; at 17:59 UTC a real proof ("build the proof", not created by QA) appeared, so production is live and in use, just nearly empty (still no public opportunities, challenges or companies at the end of the run). `deployment/TEST-ISOLATION-INCIDENT.md` still says a hosted database was probably truncated and never recovered. Confirm whether prod is a fresh install; run the READINESS restore drill.
Accept: documented decision + verified backup/restore.

**BTP-QA-006 · Bug · public→company · Verified-live (404)**
Company invitees are sent to `/invite?...` which 404s on company and builder (`public/.../signup-wizard.tsx:49-58`).
Fix: build the invite-accept page or point to the right route; same for team-management UI (BTP-QA-020).

**BTP-QA-007 · Security · backend · Code-only**
Uncapped `POST /public/proofs/:slug/view` (TODO at `backend/src/modules/proof/proof-public.routes.ts:21-24`; user-agent in dedupe hash). Add rate limit.
No dedicated limiter on `/auth/reset-password` and `change-password` (`auth.routes.ts:90,74`).
Rate limits are in-memory (single replica only).

**BTP-QA-008 · Security · deployment · Code-only**
Mailpit served on `MAIL_HOST` with basic auth and unpinned `axllent/mailpit:latest` (`deployment/compose.vps.yml:27`). Presigned uploads have no size cap until `complete`.

### P2

| ID | Type | App | Issue | Evidence |
|---|---|---|---|---|
| BTP-QA-009 | SEO | public | No robots/sitemap/OG/canonical/`generateMetadata`; proof & builder pages are client-rendered so crawlers see a loading state; same `<title>` everywhere | T-006, T-008 |
| BTP-QA-010 | Bug | public | Soft 404s: nonexistent proof/builder returns 200 | T-005 |
| BTP-QA-011 | Bug | backend | Malformed JSON → 500; unknown route returns HTML | T-012, T-013 |
| BTP-QA-012 | Bug | public | `next` param passed as absolute URL, builder rejects it, user lands on `/user/dashboard` (`company-career.tsx:34-37` vs `proof-builder/app/login/page.tsx:13-14`) | Code-only |
| BTP-QA-013 | UX | builder | Password rule mismatch: reset 8 chars (`password-recovery.tsx:10`) vs settings 12 (`settings-workspace.tsx:182`) | Code-only |
| BTP-QA-014 | UX | builder | Onboarding shows `buildtheproof.com/p/` (should be `.in`, `onboarding-page.tsx:236`); real error ("username taken") swallowed (`:63`) | Code-only |
| BTP-QA-015 | Bug | builder | Proof editor: Challenge/Solution/Outcomes marked required but not checked (`proof-editor.tsx:136-142`); "up to 10 skills" not enforced (`:507`); category always pre-satisfied (`:56`); double publish possible (`:194-195`); file label/type fields apply only to links (`:559-585`) | Code-only |
| BTP-QA-016 | Bug | builder | Image blocks uploaded twice (also as evidence) and viewer relies on possibly-expired `block.url` (`block-editor.tsx:56`, `portal-pages.tsx:355`) | Code-only |
| BTP-QA-017 | UX | builder | Delete has no confirm on owner page (`portal-pages.tsx:204,262`); every 401 in settings reads "password not correct" (`settings-workspace.tsx:37`); errors shown in success styling (`portal-pages.tsx:407,610`) | Code-only |
| BTP-QA-018 | UX | builder | Top-bar search does nothing (`portal-shell.tsx:145`); "Notify me" ignores server state (`live-challenges.tsx:962`); `OpportunityDetail` swallows fetch errors (`portal-pages.tsx:440`) | Code-only |
| BTP-QA-019 | A11y | builder/public | Clickable `div`s not keyboard accessible (`onboarding-page.tsx:154`, `portal-pages.tsx:573`); career page `<main>` lacks `id="main-content"` so skip link breaks (`company-career.tsx:102-129`); loading skeleton uses dark colours on light theme (`common/index.tsx:71`) | Code-only |
| BTP-QA-020 | Feature gap | company | Team management UI missing (`createInvite`, `updateMemberRole`, `removeMember`, `transferOwnership` unused in `company/lib/data.ts`); no edit/cancel interview UI; offices page not in nav; no billing | Code-only |
| BTP-QA-021 | Bug | company | Onboarding swallows failed `/auth/onboarding` (`onboarding-page.tsx:101-108`); notification click/mark-all lack try/catch (`portal-shell.tsx:64`); `updateUserProfile` stub always throws (`lib/data.ts:134-136`) | Code-only |
| BTP-QA-022 | Bug | public | Links: "Browse companies" → `/companies` not `/company-directory`, and directory not in nav/footer (`company-career.tsx:103`); `/builders/` link when no username, `src=""` avatar (`public-pages.tsx:793,827`) | Code-only |
| BTP-QA-023 | Content | public | Placeholder phone `+919876543210` (`public-pages.tsx:2880,2922`); footer socials are bare domains (`public-shell.tsx:219-228`); unverified "thousands of builders" claim (`:1772`); `/how-it-works` and `/about` render the same content | Code-only |
| BTP-QA-024 | Perf | public | Pages take 1.6-3.5 s TTFB; talent search p95 502 ms vs 500 ms target (`deployment/VERIFICATION.md`) | Verified-live |
| BTP-QA-025 | Bug | backend | `WORKSPACE_ENABLED` gates nothing (`workspace.routes.ts:45-50`); audit-log controller not mounted; cookie domain read from `process.env` (`auth.controller.ts:27`); default `CONTACT_EMAIL` passes prod check (`config/env.ts:18,89`) | Code-only |

### Added during logged-in testing

| ID | Type | App | Issue | Evidence |
|---|---|---|---|---|
| BTP-QA-032 | Bug | public | Signup password rule mismatch: hint and client allow 8 chars, API requires more (12+ per `docs/validation-rules.md`); user only learns after submitting. Also differs from reset (8) and settings (12) | Verified-live (T-020) |
| BTP-QA-033 | UX | public | Signup success says to sign in, but user is already signed in via the refresh cookie; confusing and the "Go to your dashboard" link works without login | Verified-live (T-022) |
| BTP-QA-034 | Debt | all | Anonymous visits call `POST /auth/refresh` and log a 401 console error on every page; noisy for monitoring and users | Verified-live (T-023) |
| BTP-QA-035 | Bug | public | Signup username `pattern="[a-zA-Z0-9_-]+"` is an invalid regex under the `v` flag; no browser validation. Escape the hyphen (`[a-zA-Z0-9_\-]+`) | Verified-live (T-024) |
| BTP-QA-036 | UX | public | Header CTA "Create Your Proof" links to `/login`, not `/signup` | Verified-live (T-025) |
| BTP-QA-037 | UX | builder | New proof defaults to Public visibility; consider Private/Draft default so users do not publish by accident | Verified-live (T-026) |
| BTP-QA-038 | Privacy | builder/backend | A newly registered builder's public profile is readable at once (headline, location, domain) without an explicit opt-in step | Verified-live (T-029) |

| BTP-QA-039 | UX | company | Job form lists every skill regardless of the selected category (Programming shows Accounting, SEO, etc.) | Verified-live (T-041) |
| BTP-QA-040 | UX | company | Company onboarding name/legal name pre-filled with the person's name field, and there is no "company" uniqueness or verification step before posting jobs | Verified-live |

| BTP-QA-041 | Bug / UX (P1) | company | **Owner cannot leave the platform.** Deleting an account as sole company owner fails with "Transfer ownership of your company before deleting your account", but the company UI has no transfer-ownership, no team page and no delete-company control. Deleting the company by API (`DELETE /companies/:id`, 204) then drops the user into onboarding, where Settings (and its Delete account button) is unreachable, so deletion only works by calling the API directly | Verified-live (T-050..T-052) |
| BTP-QA-042 | UX | company | Password rules are stated three ways: signup "8 characters, letters/numbers/symbols", company settings "8 characters with a lowercase letter and an uppercase letter, number, or symbol", builder settings 12, API rejects 8-char `Abcd1234` at signup. Pick one rule and share one validator | Verified-live (extends BTP-QA-013/032) |
| BTP-QA-043 | Docs/UX | company | Company settings says changing the email "needs identity verification, which is not available yet", but the backend has `request-email-change` / `confirm-email-change` and the builder app implements it | Verified-live |
| BTP-QA-044 | UX | builder/company | Login "Sign up" and "Switch here" links go to `/company/dashboard` (not `/login`) for the company portal; a signed-out visitor sees the in-place login, but the link text implies a portal switch | Verified-live (minor) |

### Added in the second pass

**BTP-QA-045 · Bug (P1) · backend + builder · Verified-live (API and UI)**
Builders never see in-app notifications for application stage changes (shortlisted, interview, hired, not selected) or challenge shortlist/results. Cause: `notify()` stamps these rows with the company's `companyId` (`backend/src/modules/application/application.service.ts:141`, `workspace.routes.ts:322,474`, `workspace.notifications.ts:49`), but `GET /notifications` only returns rows with `companyId = null` or a company the user is a member of (`workspace.routes.ts:783`, also `read-all` at `:788`). Builders have no memberships, so those rows are filtered out. Unread count is wrong for the same reason. Emails are still queued. Message notifications (no `companyId`) work, which is why the page showed only "New hiring message".
Fix: store `companyId = null` for builder recipients, or have the list query skip the company filter for builders. Backfill existing rows.
Accept: after a stage change, the builder's `/notifications` and bell show it; add a regression test in `workspace.routes.test.ts`.

**BTP-QA-046 · Privacy (P1) · backend/company · Verified-live**
The company's private submission review note is published. The company UI labels the field "Internal review notes" (`company/components/portal/challenges-page.tsx:990`) and stores it as `reviewNote`, but `winners[].note` returns `reviewNote` on `GET /public/challenges/:id` (anonymous) and on `GET /challenges/:id` (`backend/src/modules/workspace/workspace.routes.ts:227` and `:417`), as soon as results are announced. Anyone can read what the company wrote about the winner.
Fix: stop returning `reviewNote`; add a separate, explicitly public winner message if wanted.
Accept: the string typed in "Internal review notes" never appears in any public or builder payload.

**BTP-QA-047 · Bug (P1) · backend/company · Verified-live (extends BTP-QA-041)**
A company that ever received an application can never be deleted, so its sole owner can never leave the platform. `Application.opportunityId` and `Application.builderId` are `onDelete: Restrict` (`schema.prisma:655,657`), builder account deletion is a soft delete (the row stays), and `DELETE /companies/:id` surfaces the foreign-key failure as the misleading `422 REFERENCED_ENTITY_NOT_FOUND "A referenced record does not exist."`. `deleteCompany` only checks for *active* applications (`company.service.ts:241-250`). Even with all applicants gone and the job and challenge archived, it still fails. Then `DELETE /auth/me` returns `409 SOLE_COMPANY_OWNER`. There is no transfer-ownership UI either (BTP-QA-041).
Fix: soft-delete/archive companies (anonymise instead of removing), map FK failures to a meaningful 409 (`COMPANY_HAS_HISTORY`), and ship the transfer-ownership/team UI.
Accept: an owner of a company with history can delete the company or transfer it, then delete their account.

**BTP-QA-048 · Security (P2) · backend · Verified-live (refines BTP-QA-008)**
The documented 25 MB per-file limit is not enforced when issuing the upload ticket or on the storage PUT: a 30 MB ticket was issued and a real 26 MB object was accepted by storage (it was only rejected afterwards, by the content check on my deliberately fake image). Only the per-proof quota (100 MB, `PROOF_STORAGE_QUOTA_EXCEEDED`) is enforced up front. Add a per-file cap at `upload-url` and a `content-length-range` condition on the presigned request.

**BTP-QA-049 · Security (P3) · backend · Verified-live**
Uploading to someone else's proof returns `409 PROOF_NOT_EDITABLE` while other cross-account reads return 404, which reveals that the proof exists and its state. Return 404 for non-owners.

**BTP-QA-050 · Bug (P2) · backend · Verified-live**
A DRAFT proof that fails the publish checklist (`PROOF_INCOMPLETE`: description under 50 chars) can still be attached to a job application (201) and used for a challenge submission (200), so companies can receive proofs that were never allowed to be published. Decide the rule; if attachments must be publishable, enforce it in `getAttachableProof`.

**BTP-QA-051 · UX (P3) · backend · Verified-live**
After account deletion the username stays reserved (`USERNAME_TAKEN` for a deleted user's username) while the public profile returns 404. Intended or not, say so in the delete dialog or free the name.

**BTP-QA-052 · A11y (P3) · company · Verified-live**
The company login page renders two `<main id="main-content">` elements (duplicate id, nested landmarks), which breaks the skip link target.

**BTP-QA-053 · Spec gap (P2) · both apps · Verified-live**
Pipeline stages implemented: Applied, Under review, Shortlisted, Interview, Hired, Rejected. The v2 spec requires Applied, Proof Review, Qualified, Shortlisted, Assessment, Interview, Offer, Hired. Qualified, Assessment and Offer are not built (so offer letters and joining are missing too). The company dashboard shows both "Shortlisted 0" and "1 this month", which mixes current and cumulative counts.

### P3 (debt / cleanup)

- BTP-QA-026 Garbled "…" renders as `?` in buttons: `"Loading proof?"` (`portal-pages.tsx:132`), `"Signing in?"` (`google-signin.tsx:12/13` in builder, company, public), `"Loading?"` (`public-pages.tsx:1752`); mojibake comments in `backend/src/index.ts:92,98,150`.
- BTP-QA-027 Dead code: `auth/onboarding-flow.tsx` (builder, has `console.error` and placeholder text), `saveEdits`/inline edit in `OwnerProofPage`, `ProofCard`/`ProgramCard`, `lib/navigation.ts` portalConfig (company), `backend/src/routes.ts`.
- BTP-QA-028 Firebase leftovers: `seed-firebase.mjs`, `firestore.indexes.json`, `firebaseUser` in `useAuthProfile`, `scripts/fix-imports.ts`; stray nested folders `proof-builder/proof-builder/node_modules` and `public/public/node_modules`.
- BTP-QA-029 Missing per-page `<title>` in company and builder; no `global-error.tsx` in builder; `.env.example` missing `NEXT_PUBLIC_MENTOR_APP_URL`/`PARTNER_APP_URL`.
- BTP-QA-030 Test gaps: builder/company have only 5 session-client unit tests; public has none; QA harness cannot target remote URLs (localhost hard-coded in `qa/tests/helpers.mjs:8`, `qa/ready.mjs`); company `qa/workspace-browser.mjs` not wired to `npm test`.
- BTP-QA-031 `useAuthProfile` runs in both shell and page so `/auth/me` and `/builder-profile` are fetched twice; `useAppData` never loads applications (`data.ts:170`).

## 4. Spec coverage matrix (v2 spec)

| Spec area | Builder | Company | Notes |
|---|---|---|---|
| Home / dashboard (overview, profile strength, recommended, activity, tasks) | Partial | Partial | No activity feed, no My Tasks, no career timeline |
| Proofs (list/create/draft/under review/verified/featured/archived/templates/analytics) | Partial | n/a | Owner-publication model; no mentor review, no templates UI, analytics summary only |
| Programs / Batches | Missing | n/a | No program/batch domain |
| Challenges | Built | Built | Certificates and leaderboard not verified |
| Career profile (public profile, passport, skills, resume, privacy) | Partial | n/a | No career passport or certificates |
| Applications / Opportunities | Built | Partial | Verified: no Qualified, Assessment or Offer stages and no offer-letter/joining pages (BTP-QA-053); interview edit/cancel exist in the API only |
| Talent search / pools | n/a | Partial | Saved talent only; no named pools, saved searches |
| Interviews | n/a | Partial | Schedule yes, edit/cancel/templates/feedback no |
| Community (mentors, sessions, consultations) | Missing | n/a | No mentor role |
| Company profile / team / branding / career page | n/a | Partial | Team UI missing |
| Billing & subscription | Missing | Missing | |
| Notifications / Settings / Messaging | Built | Built | Messaging is not the v2 "Unified Conversation Service" for mentors/partners |
| Platform Shell (global search, Cmd+K, activity feed, tasks, AI assistant, saved views) | Missing | Missing | Top-bar search is a non-functional stub |
| 8 shared services (Proof, Verification, Analytics, Notification, Search, Conversation, Certificate, Report) | Partial | Partial | Notification, Conversation, Proof exist; others missing |

Epic tasks (unbuilt): **EPIC-A** Mentor dashboard (+ verification engine, revenue/payouts); **EPIC-B** Partner dashboard (orgs, students, batches, programs, placements); **EPIC-C** Super Admin dashboard (users, approvals, audit viewer, revenue, moderation, system health; backend has `/admin/reports` only); **EPIC-D** Platform Shell; **EPIC-E** Certificate, Report/export, Analytics and Search shared services; **EPIC-F** Billing.
Cross-flows 3 (program/batch), 4 (revenue/payout), 5 (approval) are untestable.

Spec inconsistencies: v2 page counts disagree with itself (Company 70 vs 67, Mentor 65 vs 58, Super Admin 103 vs 112); the v1/v2 verification flow (mentor approves) conflicts with the implemented owner-publication model.

## 5. Stale docs

- `docs/known-gaps.md`: says 2FA not built and challenges/talent search out of scope; both exist.
- `docs/ui-route-map.md`: mock-era map of mentor/partner/admin apps that are not deployed.
- `docs/business-rules.md`, `docs/workflows/proof-lifecycle.md`: mentor-review workflow replaced by the `owner_publication` migration.
- `deployment/*`: builder host documented as `proof-builder.buildtheproof.in`; live is `builder.buildtheproof.in`.
- `deployment/VERIFICATION.md`: historical, describes an earlier revision.

## 6. Pending phases and cleanup log

- Still not run: 2FA enable/login/recovery, forgot-password and email-change mail delivery, signed-URL expiry timing, talent search / saved talent / CSV export, builder avatar and resume upload, bookmarks, Google sign-in, mobile-width and accessibility sweeps, builder-side `markRead` (my first call lacked the required `messageId`).
- Second-pass accounts (all `+btp-qa-*` plus-addressed inboxes of the same Gmail): builder A `qa-builder-alpha`, builder B `qa-builder-two`, company A `[QA] Company One` (`qa-company-one`), company B `[QA] Company Two`.
- Cleanup log, all done 2026-11-03 (verified by 404s/401s, T-053, T-057):
  - Builder account `muhammedashique437+btp-qa-builder@gmail.com` (username `qa-builder-one`): account deleted via `DELETE /auth/me`.
  - Proof `[QA] Test Proof Alpha` (`1eaf13f8-c4e3-4cbb-bd9e-63a483f45e47`, private draft): deleted via `DELETE /proofs/:id`.
  - Company `[QA] Company One` (`525adac9-7f41-453f-8c1a-e5a265513335`, slug `qa-company-one`): deleted via `DELETE /companies/:id`.
  - Company account `muhammedashique437+btp-qa-company@gmail.com`: deleted via `DELETE /auth/me`.
  - Second pass, deleted: builder A and B accounts (204), company B and its owner account (204), builder A's proof (cascaded with the account), the job (closed then archived, no longer public), the challenge (archived, public detail now 404).
  - **Residue that the product could not remove (needs a DB or admin clean-up):**
    - Company `[QA] Company One`, id `12952a13-dca8-441f-95ee-a15210b3e1b3`, slug `qa-company-one`. Not public: no career page, job archived, challenge archived, 404 on every public endpoint.
    - Its owner user `muhammedashique437+btp-qa-company@gmail.com`, id `a141f1db-9849-49ab-ad4a-4c4936e84e2b` (a delete attempt returns `SOLE_COMPANY_OWNER`; its password was rotated to a random value that was not recorded, use "Forgot password" on the `+btp-qa-company` inbox if access is needed).
    - Soft-deleted builder rows referenced by 2 applications and 1 challenge submission, 1 conversation with 3 messages (one with an attachment), 1 interview (cancelled), and `[QA]` notifications.
    - Cause: BTP-QA-047.
  - Emails sent to the plus-addressed inbox: signup mail for each account and queued stage-change/hiring emails (not inspected).
  - The 319 s idle test and all calls were made from one browser and IP; no rate limits were hit.
