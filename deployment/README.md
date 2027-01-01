# Deployment and release procedure

To deploy, follow [DEPLOY-EC2.md](DEPLOY-EC2.md). The stack is one compose file (`compose.yml`) with one settings file on the server (`/etc/buildtheproof/app.env`, template `app.env.example`), set up by `bootstrap.sh`, released by `deploy.sh` and backed up by `backup.sh`.

See [READINESS.md](READINESS.md) for the session cutover and recovery procedure, and [VERIFICATION.md](VERIFICATION.md) for implementation evidence and remaining release gates.

This stack serves the existing public, builder, and company apps with the Express API, PostgreSQL, private S3-compatible storage, and SMTP. It does not deploy mentor, partner, or global administrator dashboards. Company team ADMIN remains supported.

## Configure

All settings go in `/etc/buildtheproof/app.env` (DEPLOY-EC2.md, step 9). Host names must sit under one registrable domain, and COOKIE_DOMAIN is their shared parent, because the login cookie is shared. Arbitrary unrelated domains would need a separate auth design.

Use a private bucket with public access blocked. Grant the API identity only object read/write/delete on the application prefix. Configure bucket CORS for the three exact HTTPS frontend origins, PUT/GET/HEAD, Content-Type headers, and ETag exposure. S3_ENDPOINT must be reachable by browsers as well as containers because upload/read URLs are signed directly. Configure encryption, versioning, retention, and an appropriate bucket policy. No public ACL is needed.

Configure SMTP_HOST, PORT, SECURE, credentials, FROM, and CONTACT_EMAIL. Port 465 normally uses SMTP_SECURE=true; port 587 uses false with STARTTLS. Verify sender-domain SPF/DKIM/DMARC with your mail provider. Password resets and invitations are queued in PostgreSQL and retried by the outbox worker. Delivery is at least once; a crash after SMTP acceptance can produce a duplicate. Failed messages stop after ten attempts: alert on undelivered rows with attempts >=10 and investigate SMTP errors before resetting attempts to zero. Do not export token-containing pending outbox bodies into ordinary logs.

Google sign-in is optional. Configure the Google client ID and secret in app.env; allow each frontend origin in the Google web client. Public environment values are compiled into Next.js builds, so changing hosts or the Google client ID requires rebuilding images.

## Release

Run `deployment/deploy.sh [sha]` on the server (GitHub Actions does this after CI on `main`). It builds every image first, then starts them: the migration service runs `prisma migrate deploy` before the API starts. Runtime containers run as the Node user. The `converter` container turns uploaded documents into page pictures and makes the small pictures on cards; it has no secrets and no internet access, and `bash converter/test.sh` checks it. The `website-camera` container takes pictures of the websites that proofs link to. It has no secrets either, and `website-proxy`, its only way out, refuses private addresses; `bash website-camera/test.sh` checks both. PostgreSQL and application ports are not exposed publicly. Caddy provisions HTTPS certificates.

Before upgrading an existing database, make a consistent pg_dump backup and verify restoration in a disposable database. The owner-publication migration archives old review and verification tables/status histories under the legacy schema, disables retired global administrator accounts, maps approved proofs to owner-published proofs, and returns unfinished review states to drafts. Company team roles are preserved. Review these mappings against staging data before release. Reverting this migration requires restoring a backup; old application versions cannot use the new schema safely.

Migrate existing Cloudinary objects using `node scripts/migrate-cloudinary-to-s3.mjs --source-bucket=<legacy-bucket>` from the backend directory. It inventories READY objects without changing data; add `--apply` to copy bytes, verify SHA-256, and update the existing object references. It also inventories and converts old Cloudinary image blocks that had no StorageObject row, attaching their private copies to their proof. Unsupported or changed legacy assets fail with their original source retained and require investigation. It is resumable because copied rows leave the source bucket filter and converted blocks gain object IDs. Run while uploads are paused after backup, using environment credentials for both providers. Migrate before turning off old URLs. Copying objects to S3 cannot revoke previously shared Cloudinary URLs: after validating the private copies and references, remove old public assets through the Cloudinary account with a separately reviewed inventory.

## Verify and operate

Check `https://<API_HOST>/health` and `/health/ready`, then register/onboard a builder and company, save a partial proof, upload evidence, publish, check public/unlisted/private access, apply with explicit snapshot consent, review evidence as the receiving company, and exercise password recovery and team invites using real SMTP. No email-verification gate is imposed on publication.

Run all repository CI checks before release. CI checks every app; the deploy job then builds and releases on the server. Take automated off-host database backups (`backup.sh` to S3) and rehearse recovery; filesystem snapshots of a running database are insufficient unless coordinated. Keep S3 versioned backups and record their retention independently of database backups. Detached READY evidence is retained so an application snapshot cannot lose its files. Review unreferenced objects and their retention policy periodically; automatic deletion currently covers stale PENDING/FAILED uploads only. Monitor readiness, HTTP errors/latency, database storage, container restarts, email backlog, and failed uploads. Logs go to stdout; compose rotates them (20 MB × 5 per container). The stock limiter is per process: run one API replica until a shared limiter is added for horizontal scaling. TRUST_PROXY=uniquelocal assumes only this private Docker network can reach the API; change it to your actual proxy trust boundary for another topology.

Do not use `docker compose down -v` on a deployed stack: it deletes persistent database and certificate volumes. Scale and tune database connections/resources after measuring traffic.
