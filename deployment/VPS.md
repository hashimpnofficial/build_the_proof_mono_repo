# Deploying Build The Proof to a single VPS

One Ubuntu server runs everything with Docker Compose: PostgreSQL 16, the API, the three Next.js apps,
MinIO (private S3 storage for uploads), Mailpit (captures outgoing email) and Caddy (automatic HTTPS).
This replaces the AWS path in `AWS-SETUP.md`, which still works if you set the repo variable `DEPLOY_TARGET=aws`.

Files used: `compose.yml` (base) + `compose.vps.yml` (override), `Caddyfile.vps`, `.env`, `backend.env`.

What was verified before this guide was written: the `migrate` image applies every migration to an empty
database, the production backend image starts and answers `/health/ready` with the VPS environment, and
MinIO + the bucket init + Mailpit start from `compose.vps.yml`. The full 6-container stack with real DNS and
certificates has **not** been run yet; the first deploy on the server is that test.

## 1. Server

- Ubuntu 24.04 LTS, 2 vCPU, 4 GB RAM minimum (8 GB is comfortable because the three Next.js apps build on the box), 40 GB disk.
- Add swap before the first build: `sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile && echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab`
- Create a non-root user and install Docker:
  ```bash
  sudo adduser deploy && sudo usermod -aG sudo deploy
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker deploy
  sudo apt-get install -y ufw fail2ban git
  sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp && sudo ufw enable
  ```
- Only 22, 80 and 443 are open. Postgres, MinIO and Mailpit are never published to the internet.

## 2. DNS

Create A records pointing at the VPS IP. All hosts must be under **one registrable domain**
because the login cookie is shared through `COOKIE_DOMAIN`.

| Record | Purpose |
|---|---|
| `example.com` (and `www`) | public site |
| `builder.example.com` | Proof Builder portal |
| `company.example.com` | Company portal |
| `api.example.com` | API |
| `files.example.com` | S3 endpoint used by browsers for uploads and downloads |
| `mail.example.com` | Mailpit inbox (password protected) |

Wait until `dig +short api.example.com` returns the server IP before the first start, or Caddy will fail to get certificates.

## 3. Get the code and configure

```bash
sudo mkdir -p /srv/buildtheproof && sudo chown deploy:deploy /srv/buildtheproof
git clone <your-private-repo-url> /srv/buildtheproof
cd /srv/buildtheproof/deployment
cp .env.vps.example .env
cp backend.env.example backend.env
```

Edit `.env`: set the six hosts, `COOKIE_DOMAIN` (with a leading dot), and replace every `replace-me` using
`openssl rand -hex 24`. `POSTGRES_PASSWORD` must stay URL-safe.

Edit `backend.env`: only these need real values, because `compose.vps.yml` overrides the database, CORS,
cookie, storage and SMTP settings:

```
JWT_ACCESS_SECRET=<openssl rand -hex 32>
JWT_REFRESH_SECRET=<a different openssl rand -hex 32>
GOOGLE_CALLBACK_URL=https://api.example.com/api/v1/auth/google/callback
```

Both secrets must be at least 32 characters and different from each other. Leave `GOOGLE_CLIENT_ID/SECRET` empty to hide Google sign-in.

## 4. First start

```bash
cd /srv/buildtheproof/deployment
docker compose -f compose.yml -f compose.vps.yml up -d --build
docker compose -f compose.yml -f compose.vps.yml ps
curl https://api.example.com/health/ready      # {"status":"ok","postgres":"ok"}
```

The first build takes several minutes. Order of events: Postgres, then `migrate` (runs `prisma migrate deploy`), then
`minio` and `minio-init` (creates the private bucket), then `backend`, the apps and Caddy.

Convenience alias (add to `~/.bashrc`): `alias bp='docker compose -f /srv/buildtheproof/deployment/compose.yml -f /srv/buildtheproof/deployment/compose.vps.yml'`

Do **not** run the demo seed on this server. Create real accounts through `https://example.com/signup`.

## 5. Email

Until you configure SMTP, every email (password reset, notifications) is captured by Mailpit and nothing is delivered.
Read them at `https://mail.example.com` with the `MAIL_UI_AUTH` login.

Before real users arrive, set a provider in `.env` (Brevo, Resend, Amazon SES, your own SMTP), add SPF and DKIM
records for your domain at the provider, then `bp up -d backend`:

```
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=...
SMTP_PASSWORD=...
SMTP_FROM=Build The Proof <no-reply@example.com>
```

## 6. Updates

Manual: `cd /srv/buildtheproof && git pull && cd deployment && bp up -d --build --remove-orphans`.

Automatic: the `deploy-vps` job in `.github/workflows/production.yml` does the same on every push to `main`
after lint, typecheck, tests and builds pass. Add in GitHub: secrets `VPS_HOST`, `VPS_USER` (`deploy`),
`VPS_SSH_KEY` (a private key whose public half is in `/home/deploy/.ssh/authorized_keys`) and the variable `API_HOST`.
The job runs `git reset --hard origin/main` in `/srv/buildtheproof`, so never edit tracked files on the server;
`.env` and `backend.env` are git-ignored and safe.

`NEXT_PUBLIC_*` values are compiled into the three apps. If you change a host name, rebuild: `bp up -d --build`.

## 7. Backups

Two things hold data and both need an off-server copy:

1. **PostgreSQL**: `scripts/backup.sh` writes an age-encrypted `pg_dump` and copies it off-host over SSH.
   ```bash
   sudo apt-get install -y age
   age-keygen -o ~/backup-key.txt          # keep the private key OFF the server
   export AGE_RECIPIENT=age1...            # the public key printed above
   export BACKUP_DIR=/srv/backups BACKUP_DESTINATION=user@backup-host:/backups/buildproof
   ./scripts/backup.sh
   ```
   Cron nightly: `15 2 * * * cd /srv/buildtheproof/deployment && AGE_RECIPIENT=... BACKUP_DIR=... BACKUP_DESTINATION=... ./scripts/backup.sh`.
   Test a restore monthly with `scripts/restore-check.sh` (runs in a disposable container).
2. **Uploads (MinIO volume)**: mirror the bucket off-host, for example with rclone or
   `docker run --rm --network build-proof_default -v /srv/backups/uploads:/out minio/mc sh -c 'mc alias set s http://minio:9000 "$USER" "$PASS" && mc mirror --overwrite s/buildproof-private /out'`.

Never run `docker compose down -v` or `docker volume prune`: that deletes the database and all uploads.

## 8. Operating notes

- Run exactly one `backend` container. The API rate limiter is in memory per process.
- The API calls MinIO through `https://files.example.com`, so the server must be able to reach its own public IP (normal on most VPS providers).
- Logs: `bp logs -f backend`. Disk: `docker system df`. Restart one service: `bp restart backend`.
- If Caddy cannot issue certificates, check DNS and that ports 80 and 443 are open; see `bp logs proxy`.
- Mailpit keeps the last 500 messages. It is a stopgap, not a mail server.
- To go back to AWS later, set the repository variable `DEPLOY_TARGET=aws` and follow `AWS-SETUP.md`.
