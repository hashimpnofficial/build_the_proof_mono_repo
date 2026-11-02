# Baseline visual QA - 2026-11-02 (Playwright MCP, merged monorepo, dev servers)

Accounts: builder1@demo.test (Aisha Patel), orbit-commerce-owner@demo.test. Viewports 1440x900 and 390x844.
Result: **no API 4xx/5xx on any of the 29 screens swept.** Screenshots are in this folder (B_*, C_*, PUB_*).

## Checks that pass
| ID | Result |
|---|---|
| P0-3 login / wrong-workspace guard | OK: builder session on :5005 shows "Wrong workspace" with a switch action |
| B1 dashboard | Loads (greeting, hero, profile strength, 4 metrics, recent proofs) |
| B8, B9, B10, B11, B12 | Load with real data |
| C1, C2, C3 (4 steps), C4 (4 steps), C9, C10, C11, C12, C13 | Load with real data |
| C4 linked-job dropdown | **Phase 1 fix verified**: lists Frontend engineer, Growth marketer, Financial analyst, Product designer |
| PUB home/proofs/builder/company/about/contact/login | OK; company page has Follow + Jobs(4)/Challenges(9) tabs |
| Company sidebar | Dashboard, Find Talent, Opportunities, Post a Job, Create Challenge, Applications, Saved Talent, Company Profile, Messages, Settings |

## Gaps confirmed against the PRD / workflow PDF
| ID | Observed |
|---|---|
| B1 | 3 of 5 quick actions (no Find Companies, no Profile Creation); "Live now" is a badge |
| B2 | Only a status filter: no sort, no card menu |
| B3 | 5-step wizard present. **Horizontal overflow at 390px** |
| B4 | Tabs: All / Live Now / Upcoming / Results / Saved-Joined (PRD: All/Live/Upcoming/Completed/Joined). **Overflow at 390px.** Word "demo" visible on page |
| B7 | Only a work-mode filter; no category tabs, sort or other filters |
| B9 | Tabs Job Applications / My Challenges; no summary counts or search |
| B10 | No tabs (All / Proof builders / Companies / Saved / Others) |
| B11 | Tabs Saved proofs / Opportunities / Challenges; no "All", no sort |
| B12 | One form; no 7 sections, no deactivate/delete |
| C2 | Filters: category, skill, experience only; sort Newest / Most viewed only |
| C5 | Tabs All / Draft / Upcoming / Live / Judging / Results (PRD: Completed). **Overflow at 390px** |
| C12 | Tabs All / Applicants / Saved (no Others) |
| C13 | Company info / Account and security / Notifications / Career visibility; no Social Links, no 2FA. Team/Billing correctly absent |
| PUB /companies | Copy contains the phrase "team member" (check wording) |

## New findings (not in the code audit)
1. Mobile horizontal overflow at 390px on /user/proofs/new, /user/challenges and /company/challenges.
2. "demo" appears in builder Challenges page copy.
3. Missing favicon (404) on all three apps.
4. Correction: the company sidebar already has Create Challenge, Saved Talent and Messages. Only the challenge *list* has no sidebar entry of its own.

## Fixes applied after the baseline (re-verified in the browser at 390px)
- Company /company/challenges: sideways scroll removed (tab row now scrolls inside itself; `.page-stack` grid column is `minmax(0,1fr)`).
- Builder /user/challenges and /user/proofs/new: sideways scroll removed (tab rows constrained; `.page-stack` is `width:100%; min-width:0`). Desktop width unchanged (1040px).
- Favicon added to all three apps (`app/icon.svg`).
- Correction: the "demo" text on builder Challenges comes from seeded challenge content, and "demo links"/"team members" in code are legitimate wording, not out-of-scope features.
- Method note: an early overflow reading for the builder pages was taken on the "Wrong workspace" screen (company cookie) and was discarded. The numbers above were re-measured with the builder signed in.

## Phase 2 items built and verified in the browser
| ID | Result |
|---|---|
| B2 My Proofs | Sort (latest/oldest updated, newest/oldest created), per-card menu (Continue draft / Edit, visibility Public-Unlisted-Private persisted and restored, Delete with confirmation, not confirmed in the test), `?edit=1` deep link opens the editor. No API errors |
| B1 Dashboard | 5 quick-action cards (Take a challenge leads and spans two columns, Create proof, Opportunities, Find companies, Profile creation), Live-now strip with real LIVE challenges, Create proof tile in Recent work. Empty state (builder30) shows only the tile. No overflow at 390px |
| Company directory | New `GET /public/companies` (name search, industry filter, cursor paging, live and unsuspended only) with an integration test; new page `/company-directory` on the public app (search, industry, empty state, error retry, links to company page). Fits at 390px |

| B12 Settings | Rebuilt as 7 sections (Account, Profile, Notifications, Privacy and visibility, Preferences, Connected accounts, Help and support) with `?section=` deep links. Verified with real saves that persist across reload and were restored afterwards: name, profile visibility/messages, notification email toggle. Danger-zone buttons stay disabled until the typed word and password are given. Backend: `PATCH /auth/me`, `POST /auth/deactivate` (reversible by signing in), `DELETE /auth/me` (anonymising), `signInMethods` on `/auth/me`; 5 new integration tests. No overflow at 390px. Email change is deliberately read-only (needs a verification flow). Deactivate/delete were tested through the API and tests, not clicked through in the browser |

## Not yet covered (needs data or journeys)
Cross-role journeys J1-J7, B5/B6 lifecycle states, C6/C7 flows, uploads, destructive actions (delete/withdraw), signup flow.

## Phase 3 and 4 status (code-level verification; browser pass pending because Playwright was disconnected)
| Area | What is built | How it was verified |
|---|---|---|
| Notifications | Builder told on stage change, rejection, shortlist; company told on challenge join and first submit; Notify Me alert when a challenge opens; 24h deadline reminder; deadline-extended notice; mark all read | Integration tests (workspace file, 16 tests) and live API calls; duplicate emails fixed in `notify()` |
| Challenge review (C6) | Shortlist / Reject / Clear buttons, status badges, filter (all, unreviewed, reviewed, shortlisted, not selected), sort by date, evaluation criteria shown in the review drawer | typecheck, lint, production build. Not clicked through in a browser |
| Challenge management (C5) | Tabs renamed (Completed), participants and days left on cards, Extend deadline, new Challenges sidebar link | same as above; extend endpoint covered by integration test |
| Create challenge (C4) / hire (C8) | Duration auto-calculated, hiring-intent toggle with job link, saved talent tag "From: [challenge]" | same as above |
| Builder challenges (B4/B5) | Notify Me uses the real interest API, participant counts, Notify Me on cards, Closing soon banner, Joined filter from real participation, own standing on detail | same as above; `/me/challenges` checked against seeded data |
| B7, B9, C3, C9 | Opportunities filters and cards, My Applications summary and tracker, 2,000-character job description, per-role stage counts | API checks plus typecheck, lint, build |

## Phase 4 finish and Phase 5 status (code-level verification; browser pass still pending)
| Area | What is built | How it was verified |
|---|---|---|
| Challenge results (C7) | Winner ranks must match the prize positions set in Create Challenge (dropdown in the UI, enforced by the API); submission status is now a real database enum | Integration test; migration applied in the test database |
| Submit (B6) | Submit needs every deliverable ticked; locked after the deadline on the client too | typecheck, lint, build |
| Find Talent (C2) | Filters for availability, profile type, education and max hourly rate; "Most relevant" sort; top-proof line; availability, type and rate chips; Message disabled when the builder turned messages off; Invite to apply | Integration tests for every filter and the response fields; UI typecheck, lint |
| Builder settings | Availability and expected hourly rate (companies see the rate, the public profile does not) | typecheck, lint |
| Dashboard (C1) | Stat cards link to Applications and show this month vs last month | Integration test comparing the summary before and after backdated records |
| Saved talent (C10) | Skill filter shows counts per skill for the saved list | Integration test, including a different company being refused |
| Company profile (C11) | Description limited to 500 characters (API and form), tagline in profile details, third tab renamed Preferences | Integration test for 500 ok / 501 rejected |
| Company settings (C13) | Name change, email notification channel (saving used to silently reset it to on), Social links section, deactivate and delete | typecheck, lint, build; the deactivate and delete API is covered by auth tests |

## Deliberately not built
- Two-factor authentication: it changes sign-in for both portals and should be built and tested as one feature.
- Company Edit view toggle in the profile preview.
- Submission drafts and an embedded five-step proof form on the challenge submit screen.
- Phone number for company accounts (the phone field exists only on builder profiles).
- Email change (needs a verification flow).

## Finishing pass and Phase 6 (2026-11-02, evening) - verified

Run against the isolated QA stack (fresh database, current seed) with real Chromium:

- Backend: full suite green (104 files; one stale DTO key-list test updated).
- Playwright: 18 specs, all pass after fixes - route sweep for public/builder/company at 1440/900/390 plus 360px, axe WCAG A/AA, media uploads, challenge submit/review, workflows, signup, and the new `qa/tests/regression.spec.mjs` (legal pages, company directory, out-of-scope word sweep, 390/360px overflow, settings, Post a Job).

Built in this pass: job category + education requirement (openings and deadline moved to the last step), company notifications page, company profile Edit/View toggle, company phone, email change with a confirmation link sent to the new address, private submission drafts, three-domain demo content (marketing, finance, programming), `/terms` and `/privacy` linked from the footer.

Real defects found by the specs and fixed:

- Challenge detail returned resources without filename or mime type (merge leftover), which broke the company cover picker.
- 360px overflow on builder Opportunities, Challenges and challenge detail.
- Axe: unlabeled filter selects, and low-contrast tracker labels, danger badges and metric-change text.
- Stale specs updated for the five-step proof wizard, new settings labels, review flow and removed Team page.

Still the owner's call: GitHub repo and push, DNS and VPS provisioning, SMTP provider, legal review of the terms and privacy drafts.
