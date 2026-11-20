# Build The Proof browser QA

The suite uses real API calls and actual image bytes against a dedicated local Postgres database and storage directory. The one injected 503 tests upload retry; ordinary route and workflow checks use the running backend.

## Prepare

Install dependencies in `backend`, `public`, `proof-builder`, `company`, and `qa` using `npm ci --prefix <app>`. Docker must be running. Install Chromium with `npx playwright install chromium` from `qa`.

From the repository root:

```sh
node qa/init.mjs
node qa/runtime.mjs prepare
node qa/runtime.mjs start
node scripts/demo-app.mjs public build
node scripts/demo-app.mjs proof-builder build
node scripts/demo-app.mjs company build
node qa/apps.mjs start
node qa/ready.mjs
npm run test:e2e --prefix qa
node qa/runtime.mjs check
```

The GitHub import specs (`qa/tests/github-import.spec.mjs`) need a stand-in for GitHub. Start it before the API and point the API at it, so the real OAuth redirect, token exchange and repository reads run end to end without credentials:

```sh
node qa/fixtures/github-stub.mjs &        # listens on 127.0.0.1:4010
GITHUB_CLIENT_ID=stub GITHUB_CLIENT_SECRET=stub GITHUB_API_URL=http://127.0.0.1:4010 GITHUB_OAUTH_URL=http://127.0.0.1:4010 node qa/runtime.mjs start
```

Without those variables the API reports GitHub import as not configured, "Create a proof" skips its start-from-GitHub chooser, and the GitHub specs fail. The session specs (`session-redirect.spec.mjs`) read and change session rows through `docker exec` into the QA Postgres container.

Use ports 4000, 5001, 5002 and 5005 only when free; stop an existing preview before starting another. `node qa/apps.mjs dev` runs development previews. `node qa/apps.mjs start public` restarts only a selected frontend after its build.

`qa/init.mjs` creates ignored fixture credentials only when `backend/.env.demo` is absent. No credentials are committed. The runtime forces local storage and the database at `127.0.0.1:5454/build_proof_demo` in the `buildproof-qa-20261007` Docker container. The original local demo database on 5453 remains separate. Uploaded QA bytes live under `.cache/qa-runtime/storage`; process IDs and logs are in that directory. Repeated browser runs deliberately retain their fictional records and uploads. API smoke checks distinguish seed records from additional QA-created proofs.

## Smoke test for a deployed environment

`qa/smoke.mjs` is a read-only check of a running site: it creates no accounts or data and needs no credentials, so it is safe against production and staging. It covers the problems found in the 2026-11-03 production QA run (`docs/qa/production-test-findings-2026-11-03.md`): security headers, `robots.txt` and `sitemap.xml`, real 404s, noindex on the workspaces, API error shapes and CORS, localhost addresses in shipped JavaScript, and the company invite page.

```sh
node qa/smoke.mjs
PUBLIC_URL=https://staging.example BUILDER_URL=... COMPANY_URL=... API_URL=... node qa/smoke.mjs
```

It exits with status 1 if any check fails, so it can run after a release in CI. The browser suite above cannot be pointed at a remote site: it seeds and logs in through a local database. To check signed-in flows on a deployed site, create `[QA]`-named accounts and remove them afterwards.

## Coverage and evidence

- Public, builder and company routes at 1440×1000, 900×1000 and 390×844; additional 360px overflow checks.
- Real image loading, document overflow, uncaught exceptions and HTTP 5xx checks.
- WCAG 2 A/AA axe scans on the route sweep, enforced as failures.
- Multiple proof images, interrupted completion retry, captions, chosen cover, keyboard lightbox navigation and focus restoration.
- Multiple challenge references, cover persistence across editor steps, publication, consented submission and company snapshot review.
- Builder avatar, company logo and multiple company gallery images.
- Application-to-portfolio links, private recruiter notes, viewer permissions, unavailable profiles and two-way messaging.
- Reference-based profile/case-study layouts at 1536, 900, 390 and 360px; direct URLs, clipboard sharing, snapshot navigation, company-only links and keyboard galleries.
- Builder and company registration, survey and onboarding, plus empty accounts and recovery/invite screens.

Reports: `qa/playwright-report/index.html`, `qa/test-results/results.json`, per-app accessibility JSON and screenshots under `qa/test-results/screenshots`. These are ignored artifacts. The GitHub Actions browser job uploads the reports for seven days.

The QA launcher runs the actual Next standalone server packages. On this Windows checkout, dependencies are directory junctions; the launcher creates a local standalone junction when Next's traced dependency symlink cannot be copied without Windows symlink privileges. Linux CI uses Next's normal traced dependencies.

For backend checks use `npm test --prefix backend` (disposable test databases), then the targeted `portfolio-media.test.ts` regressions after media changes. Both portal packages also have `npm test` session-client tests. See `docs/qa-design-media-report.md` for the findings and verification record.
