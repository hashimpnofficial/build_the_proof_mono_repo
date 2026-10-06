# Local demo data

This setup uses a dedicated PostgreSQL database named `build_proof_demo` at **localhost:5453**. The hosted database and the existing PostgreSQL instance on 5433 are untouched. Demo commands refuse other database names and non-local hosts.

## Setup

From the `backend` directory, using PowerShell:

```powershell
if (!(Test-Path .env.demo)) { Copy-Item .env.demo.example .env.demo }
$env:SEED_PASSWORD = 'choose-a-local-demo-password'
docker compose -f docker-compose.demo.yml up -d
npm.cmd run demo:generate
npm.cmd run demo:migrate
npm.cmd run demo:seed
npm.cmd run demo:verify
npm.cmd run demo:start
```

An ignored `.env.demo` already exists in this workspace with a generated `SEED_PASSWORD`. Read that file to sign in. Changing `SEED_PASSWORD` does not overwrite existing account credentials; seeds preserve passwords and edits.

Start the apps from the workspace root in separate terminals:

```powershell
node scripts/demo-app.mjs public dev
node scripts/demo-app.mjs proof-builder dev
node scripts/demo-app.mjs company dev
```

For production-mode local previews, replace `dev` with `build`, then run the same command with `start`. The wrapper injects local API and cross-app URLs at build time without editing existing app environment files.

| App | URL |
| --- | --- |
| Public | http://localhost:5001 |
| Builder | http://localhost:5002 |
| Company | http://localhost:5005 |
| API | http://localhost:4000/api/v1 |

`demo:start` increases login and refresh limits only for the guarded local demo database in development. Production defaults remain unchanged.

## Accounts

All seeded accounts use the configured seed password at first creation.

| Account | Purpose |
| --- | --- |
| builder1@demo.test | Aisha Patel: lifecycle proofs, applications, bookmarks and messages |
| builder2@demo.test | Daniel Okafor: second builder and archived proof |
| builder30@demo.test | Samira Khan: genuine empty private account |
| orbit-commerce-owner@demo.test | Main company owner |
| orbit-commerce-recruiter@demo.test | Recruiting access |
| orbit-commerce-viewer@demo.test | Restricted company member |
| paperlane-studio-owner@demo.test | Published challenge and submission review |
| fieldnote-finance-owner@demo.test | Additional active company |
| canopy-works-owner@demo.test | Company with unpublished career page |

Other builders follow `builderN@demo.test` for N=1 through 30. Each company has owner, recruiter and viewer accounts. The ignored `.state/manifest.json` lists all accounts and owned record keys, without passwords.

## Dataset

- 30 builders: 24 public, four company-only, two private; one has no work or activity.
- 60 proofs: 42 published, six featured, 11 drafts and one archived. Legacy unfinished review states migrate to drafts.
- Four companies, three live career pages, four offices and 12 team members.
- 16 jobs: ten published, three drafts, two closed and one archived.
- 40 applications across the hiring pipeline, submitted proof snapshots, history and eight interviews.
- Eight challenges across lifecycle states, 16 submissions, evidence and completed winners.
- 24 saved talent records, 12 conversations and 72 messages.
- 18 saved proofs, 12 saved opportunities, six saved challenges and 24 notifications.
- **126 local PNG assets**: 60 proof covers, 12 evidence images, 30 illustrated avatars, four logos, four workplace covers, eight workplace gallery photos and eight challenge resources.

All people, organizations, projects and performance claims are fictional demo content. Publication and hiring states are fictional examples. Workplace photos are generated imagery. Project artwork, avatars and logos are authored locally. No remote image service is required to seed or display this dataset.

`assets/manifest.json` records dimensions, sizes and SHA-256 checksums. Storage objects are READY and backed by real files in ignored `.storage`, delivered through signed URLs. Existing owned-proof upload functionality also uses the backend storage flow.

## Repeated seeds and reset

`demo:seed` adds missing records, preserves edits and passwords, and repairs missing stored files. Stable IDs and an ignored ownership manifest prevent duplicate records. A natural-key collision with an unrelated record causes an explicit failure.

```powershell
npm.cmd run demo:reset -- --confirm-reset-demo
npm.cmd run demo:seed
```

Reset deletes only manifest-owned records and files. It refuses to cascade into additional records created after seeding, including new applications, messages or anonymous proof views. Export or remove those records explicitly before resetting; this protects activity from silent deletion. It does not remove the shared skill taxonomy or unrelated users.

## Checks

```powershell
npm.cmd run demo:verify
npm.cmd run demo:check-api
# Pristine demo only: exercises reset and reseeds the dataset.
npm.cmd run demo:check -- --confirm-reset-demo
```

`demo:verify` checks every registered record, stored/source checksums, image dimensions, READY proof evidence and actual view/bookmark metrics. Its counts describe seed-owned records; activity created through the app is additional.

`demo:check-api` requires a running local backend. It checks public visibility and pagination, portfolio owner isolation, signed images, bookmark idempotence, concurrent save/delete and pagination, role/ownership restrictions, private application notes, empty accounts and company lists. It restores its bookmark changes.

The lifecycle check was run successfully before interactive browser checks. It preserves an unrelated sentinel user across reset and confirms that external child records block reset.

## Browser evidence and API changes

See workspace `qa/demo/results.json`, `qa/demo/verify-browser.mjs` and screenshots. Playwright exercised real local APIs at 1440, 900 and 390 pixels. The application, challenge and messaging checks leave their new activity visible in the demo.

Implemented API additions and corrections:

- `GET /bookmarks`, `PUT /bookmarks/:type/:id`, `DELETE /bookmarks/:type/:id`, builder-only, for proof/opportunity/challenge saves.
- Additive `OpportunitySave` and `ChallengeSave` database tables.
- Proof and portfolio DTOs expose signed evidence/cover URLs; builder profiles expose avatar URLs.
- Public proof lists enforce active, public owners and eligible proof states. Portfolio lists filter by their owner.
- Own-proof and application lists return working cursors; bookmark metrics serialize concurrent changes.
- Signed local image GET responses allow display across local app ports.
- Express promise error handling initializes before route construction, so asynchronous authorization errors are returned safely.

Programs, courses, certificates and achievement systems are outside this demo scope.

## Verified local dataset on 6 October 2026

The local database was backed up and upgraded to the current publication, session, outbox and bookmark schema. The complete seed and API checks passed, including all 126 images. Existing edits and credentials were preserved, as was an additional application (41 total, 40 seed-owned). Reseeding backfills empty legacy snapshots only on the fictional seed-owned application attachments. Supabase remains unchanged by this demo operation, as requested.

A current-state hosted application backup and isolated rehearsal are recorded in [the incident record](../../../deployment/TEST-ISOLATION-INCIDENT.md). They do not establish recovery of prior data. Hosted upgrade/seed requires separate explicit approval; ordinary demo commands continue to require the local database.
