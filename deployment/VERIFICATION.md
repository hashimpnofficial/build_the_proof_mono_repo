# Production-readiness verification - 6 October 2026

> **Historical (superseded 2026-11-03).** This describes the 6 October 2026 revision. Saved audit files and results here are not fresh verification of what is deployed. See `docs/qa/production-test-findings-2026-11-03.md` for the current production findings and `qa/smoke.mjs` for a repeatable post-deploy check.

The implementation is available in the existing backend, builder, company, public, and deployment directories. Deployment and hosted-provider verification remain separate release steps.

## Implemented behavior

- Logout accepts an expired access token, revokes the refresh-token session, and clears the cookie after successful revocation. Access tokens include a session ID. Authentication reads active session, account status, credential version, current role, and memberships in one database statement on every authenticated request.
- Refresh rotation serializes with logout and password changes. Concurrent rotation returns a bounded retry response; replay revokes the affected session. Browser clients deduplicate refreshes and report failed logout with a retry action. Cookie-bearing auth requests validate the request origin.
- Google identities resolve by provider ID before email linking. Password changes recheck the verified password under a credential lock before writing.
- Media resolution batches missing objects and deduplicates signing within each request. Loaded object metadata can be signed directly. Upload completion returns the signed URL, avoiding the editor's full-proof refetch.
- Markdown accepts developer code and generic syntax; renderers continue to treat raw HTML as text. Talent search uses database aggregation, validates cursors, filters visibility, and avoids repeated proof searches per candidate.
- High-volume frontend lists load bounded pages with explicit pagination. Workspace responses cannot repopulate state after logout. Capability failures and session restoration failures offer retry instead of silently disabling features or remaining in a loading state.
- Password-reset and invite email records commit with their tokens. Email workers claim a lease before SMTP, recover expired leases, and acknowledge only their own claims.
- Readiness verifies the required schema. Structured request durations, slow-query durations, email backlog metrics, CI checks, encrypted backup scripts, and a disposable restore-check script are included.

## Evidence

- Backend type checking, lint, and production build passed after the final password-change fix. The performance harness is included in type checking.
- All three Next.js production builds and all four local runtime image builds passed. The backend image was rebuilt after the final auth fix.
- Builder and company session-client suites each passed all five tests.
- The full backend run passed 1,342 tests, with two failures and 20 skipped tests. The health test still expected an empty database to be ready, and the bootstrap test exposed an invalid-URL error without the variable name. Both were corrected; the focused rerun passed all 40 tests.
- Subsequent auth/outbox integration and auth unit tests passed 83 tests; workspace/media visibility and pagination checks passed 11 tests; database-isolation unit tests passed four tests. These runs exercised disposable local containers only.
- A fresh 6 October audit found newly catalogued proxy-addr and source-map-js advisories. The installed lockfiles now resolve the compatible patched releases: [proxy-addr 2.0.8](https://github.com/jshttp/proxy-addr/releases/tag/v2.0.8) and [source-map-js 1.2.2](https://github.com/7rulnik/source-map-js/releases/tag/v1.2.2). All four production dependency audits now report zero vulnerabilities. Post-patch middleware/server checks passed all 34 tests, including a forwarded-IP rate-limit bypass regression. All four patched runtime image builds passed; the images run as the Node user and include health checks.
- Both backup shell scripts passed Bash syntax checks. Encrypted remote transfer and restoration with the deployment's recovery key have not been exercised.

The [15-minute sustained report](../backend/qa-readiness-benchmark-sustained.json) passed: 45,000 requests at 50 requests/second, zero errors, zero dropped work, and no database errors. Per-route p95 was 123 ms for talent, 197 ms for talent search, 13 ms for the real auth profile service, and 9 ms for dashboard summary. EXPLAIN ANALYZE/BUFFERS for default and search queries is included in the JSON.

The dataset has 10,000 builders, 100,000 proofs, no uploaded media, and no applications. The harness raises the global rate-limit budget to measure API/query capacity and uses a single company owner. It does not validate hosted storage, large application dashboards, or production network latency. The sustained run preceded the final compatible transitive dependency patches; the post-patch 60-second smoke completed 3,000 requests at 50 requests/second with zero errors and no dropped work. Talent-search p95 was 502 ms, narrowly exceeding the 500 ms target. This short-run target miss is retained in [the patched smoke report](../backend/qa-readiness-benchmark-patched.json); the sustained result does not establish hosted performance.

## Release requirements

Apply the session/outbox/index migration only after a verified backup and staging rehearsal. It deliberately invalidates existing sessions and requires users to sign in once. Keep one API replica. Follow [READINESS.md](READINESS.md) for migration, monitoring, backup retention, and provider checks.

Real OAuth, SMTP, bucket CORS and download expiry, browser tabs, hosted migration/restore, monitoring alerts, and off-host backup transfer require deployment configuration and remain staging release gates. The full backend suite should be green for the exact release revision; the historical full-run log retains its two corrected failures.

The [test-isolation incident](TEST-ISOLATION-INCIDENT.md) remains unresolved. A prior test run may have executed destructive cleanup against the configured hosted Supabase database. A 6 October read-only count found zero users, proofs, builder profiles and applications, with eight companies remaining. No pre-incident comparison establishes the extent of affected existing data, and no recovery has been performed. Preserve provider logs and pre-incident backup/PITR history before any release or recovery cutover.

## Complete local demo ? 6 October

The user chose to keep Supabase unchanged and use the local demo. A read-only hosted application-schema backup was saved in ignored `backend/.backups`, restored in a disposable PostgreSQL 17 container, and used to rehearse the upgrade and complete seed. Automatic approval review rejected the hosted upgrade, and the user declined it. No hosted migrations or demo writes were executed. This backup captures the current state; it is not pre-incident recovery.

The original local demo was separately backed up, migrated, and reseeded without resetting it. Verification passed for 42 accounts, 30 builder profiles, 60 proofs, four companies, 16 opportunities, 40 seed-owned applications, eight challenges, 16 submissions, 12 conversations, 72 messages, saved items, notifications, and all 126 image checksums. Its additional application remains present (41 applications in total). Seed-owned legacy application attachments now have snapshots, evidence references and fictional demo consent; user-created attachments were not overwritten.

The local API smoke passed logins, publication/privacy filters, signed PNG delivery, ownership/role guards, private application-note filtering, empty-account behavior, and paginated bookmarks, talent and applications. Demo guard/reference-data unit tests passed all 18 tests; final backend type checking and lint passed. The demo runs against `localhost:5453/build_proof_demo`; frontend wrappers select the API at port 4000. See [demo setup and accounts](../backend/prisma/demo/README.md).
