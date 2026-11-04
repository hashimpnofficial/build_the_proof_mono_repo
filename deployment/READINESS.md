# Production-readiness release

## Migration and compatibility

Keep one API replica. Apply `20261005120000_production_readiness` through the migration service before starting the new API. It adds sessions, outbox leases and indexes, revokes legacy refresh tokens, and advances credential versions. Announce a one-time sign-in requirement. Old API versions do not enforce session revocation: roll forward with a compatible fix, or restore a verified pre-release backup during maintenance. Rehearse the complete migration chain on a restored staging copy, including the earlier owner-publication compatibility changes.

Rate limits (global, login, refresh, password reset, password change, proof views) are held in memory by each API process. That is the other reason to keep one replica: several replicas would multiply every limit and each restart clears the counters. Move them to a shared store such as Redis before scaling out.

Caddy adds HSTS, nosniff, frame, referrer and permissions headers to the public, builder and company hosts, and a `Content-Security-Policy-Report-Only` header. Watch the browser console for violations (Google sign-in, S3 uploads, fonts) for about a week, then rename the header to `Content-Security-Policy` in `deployment/Caddyfile` and `Caddyfile.vps` to enforce it.

`WORKSPACE_ENABLED=true` controls capability responses. Startup/readiness independently verify required tables and columns. Liveness bypasses auth and rate limits. Existing Dockerfiles provide health checks for all applications.

Upload completion adds `url` and `expiresAt`; persist object IDs, not signed URLs. Refresh can return `409 REFRESH_IN_PROGRESS` with `Retry-After: 1` during a five-second rotation race. Clients retry at most three times. Login sessions have an absolute lifetime equal to refresh-token TTL; rotation does not extend them indefinitely. Logout revokes one session immediately; logout-all and password changes/resets revoke all sessions. Cookie-bearing auth requests require a trusted Origin or Referer; non-cookie body-token clients remain supported.

## Backup and recovery

On the deployment host install age, OpenSSH, and Docker Compose. Keep the age decryption identity off-server, with a protected recovery copy. Set `AGE_RECIPIENT`, `BACKUP_DIR`, and `BACKUP_DESTINATION` (restricted remote SSH directory), then schedule `bash scripts/backup.sh` daily. It streams a consistent custom-format pg_dump through encryption, writes a checksum, and transfers both off host. It never deletes older backups. Configure immutable retention at the destination for at least 30 daily backups; alert on failures and when the last successful remote backup is older than 26 hours.

Run `bash scripts/restore-check.sh` monthly and before releases with `RESTORE_ARCHIVE` and `AGE_IDENTITY`. It restores into a new PostgreSQL 16 container with networking disabled, checks core tables, and destroys only that container. Keep its log as release evidence. During an actual incident restore to a separate staging database first and compare counts/critical flows before changing production connections. Never run seeds, test cleanup, db push, or compose down -v against production.

Configure S3 encryption, versioning, off-account replication and retention separately: database backups cannot restore deleted file bytes.

## Monitoring

Collect stdout JSON with rotation. HTTP events include route template, status, request ID and duration; slow-query events include duration without SQL/parameters. Aggregate auth failure codes and email-backlog events. Do not collect cookies, request bodies, credentials or signed URLs.

Initial alerts: readiness failures for two minutes; unexpected 5xx above 1% for five minutes (minimum 100 requests); read-route p95 above 500 ms for ten minutes; any exhausted email; pending email older than five minutes; disk usage above 80%; repeated container restarts. Install these rules in the chosen provider; no monitoring-provider credentials are included here.

Email delivery is at least once. A worker commits a two-minute lease before SMTP and acknowledges only its own lease. Crashes after SMTP acceptance can duplicate delivery. Ten failures exhaust retries; stable Message-ID assists downstream deduplication. Reset/invite tokens and queued emails commit together.

## Verification and performance

Run `npm exec -- tsx scripts/benchmark-readiness.ts` from backend. It ignores supplied database URLs and owns a disposable container. Defaults: 10,000 builders, 100,000 proofs, 50 requests/second, 900 seconds. `BENCHMARK_SECONDS=10` is only a smoke check. The JSON report records hardware, achieved throughput, per-route p95/errors and EXPLAIN ANALYZE/BUFFERS. Targets: p95 below 500 ms, unexpected errors below 1%, no dropped scheduled work. The synthetic dataset has no uploaded bytes; measure storage/provider behavior separately in staging.

Release gates: full backend suite, frontend session tests, lint/type checks, actual builds, fresh production dependency audits, image builds, migration/restore drill, and staging tests for private/public/unlisted proofs, retained application evidence, cross-company denial, S3 CORS/download expiry, real SMTP/OAuth, simultaneous tabs and logout races. Do not describe synthetic local results as hosted-provider verification.
