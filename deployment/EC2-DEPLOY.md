# Deploying Build The Proof on AWS EC2 (single server, Docker Compose)

A complete, step-by-step guide: from allocating an Elastic IP to automatic deployments on every push to `main`.

This is the **simple single-server path**. One Ubuntu EC2 instance runs everything with Docker Compose:

| Container | Role |
|---|---|
| `postgres` | PostgreSQL 16 (data in a Docker volume) |
| `migrate` | one-shot `prisma migrate deploy` before the API starts |
| `backend` | Express API (port 4000, internal) |
| `public`, `builder`, `company` | the three Next.js apps (port 3000 each, internal) |
| *(AWS S3, outside the server)* | private bucket for uploads (MinIO is **not** used: its official images were removed from Docker Hub and Quay) |
| `mailpit` | captures outgoing email until you configure real SMTP (for example Resend) |
| `proxy` (Caddy) | HTTPS (automatic Let's Encrypt certificates) and routing |

Files used: `compose.yml` + `compose.vps.yml`, `Caddyfile.vps`, `.env`, `backend.env` (all in `deployment/`).

> The alternative CloudFormation / ECR / S3 path is described in `AWS-SETUP.md`. It is more complete but has the
> domain `buildtheproof.in` and region `ap-south-1` hard-coded. Use this guide for a first launch on any domain.

> **Honest status.** Lint, typecheck and production builds of all four apps pass. The full 6-container stack with real
> DNS and certificates has **not** been run end to end. Your first deploy is that test, so treat it as staging
> until the smoke tests in section 10 pass.

---

## Contents

1. [Prerequisites](#1-prerequisites)
2. [Launch the EC2 instance](#2-launch-the-ec2-instance)
3. [Allocate and attach an Elastic IP](#3-allocate-and-attach-an-elastic-ip)
4. [Configure DNS](#4-configure-dns)
5. [Prepare the server](#5-prepare-the-server)
6. [Give the server access to the repository](#6-give-the-server-access-to-the-repository)
   - [6A. Create the S3 bucket for uploads](#6a-create-the-s3-bucket-for-uploads)
7. [Configure the application](#7-configure-the-application)
8. [First start](#8-first-start)
9. [Real email (SMTP)](#9-real-email-smtp)
10. [Smoke tests](#10-smoke-tests)
11. [Automatic deployments (GitHub Actions)](#11-automatic-deployments-github-actions)
12. [Backups and restore](#12-backups-and-restore)
13. [Monitoring](#13-monitoring)
14. [Day-to-day operations](#14-day-to-day-operations)
15. [Troubleshooting](#15-troubleshooting)
16. [Hard rules](#16-hard-rules)
17. [Pre-launch checklist](#17-pre-launch-checklist)

---

## 1. Prerequisites

- An AWS account and permission to use EC2 (and Elastic IPs).
- A **domain name** you control. All hostnames must sit under **one registrable domain**, because the login cookie is
  shared via `COOKIE_DOMAIN`. Unrelated domains are not supported.
- The code in a **private GitHub repository** (here: `hashimpnofficial/build_the_proof_mono_repo`), pushed to `main`.
- A terminal with SSH (PowerShell, Git Bash, or WSL).
- Optional: an SMTP provider (Amazon SES, Brevo, Resend, ...) and a Google OAuth web client.

Throughout this guide `example.com` stands for your domain. Replace it everywhere.

Hostnames used:

| Hostname | Purpose |
|---|---|
| `example.com` | public website |
| `builder.example.com` | proof builder portal |
| `company.example.com` | company portal |
| `api.example.com` | API |
| `mail.example.com` | Mailpit inbox (password protected) |

---

## 2. Launch the EC2 instance

AWS Console, then **EC2 > Instances > Launch instances**.

| Setting | Value |
|---|---|
| Name | `buildtheproof-prod` |
| AMI | **Ubuntu Server 24.04 LTS**, 64-bit (x86) |
| Instance type | **`t3.large`** (2 vCPU, 8 GiB). The three Next.js images build on this box. Do not go below 4 GiB RAM. |
| Key pair | Create new (RSA, `.pem`). Download it and keep it safe. You cannot download it again. |
| Storage | **40 GiB gp3** root volume (increase to 60+ GiB if you expect many uploads), encrypted |

**Network settings > Create security group** `buildtheproof-sg` with these inbound rules only:

| Type | Protocol | Port | Source | Why |
|---|---|---|---|---|
| SSH | TCP | 22 | **My IP** (not 0.0.0.0/0) | administration |
| HTTP | TCP | 80 | 0.0.0.0/0 | certificate issuance + redirect to HTTPS |
| HTTPS | TCP | 443 | 0.0.0.0/0 | the sites |
| Custom UDP | UDP | 443 | 0.0.0.0/0 | HTTP/3 (Caddy publishes it) |

Postgres and Mailpit are never published. Do not open 4000, 5432 or 8025.

Click **Launch instance**.

> If your home IP changes, SSH will lock you out. Update the rule under **EC2 > Security Groups > Inbound rules**.
> For the GitHub Actions deploy in section 11, GitHub's runners must also reach port 22. See the note there.

---

## 3. Allocate and attach an Elastic IP

Without an Elastic IP, the public IP changes every time the instance stops and starts, and your DNS would break.

1. **EC2 > Network & Security > Elastic IPs > Allocate Elastic IP address**.
2. Keep the defaults (Amazon's pool of IPv4 addresses) and click **Allocate**.
3. Select the new address, then **Actions > Associate Elastic IP address**.
4. Resource type **Instance**, choose `buildtheproof-prod`, and click **Associate**.
5. Write down the address. Below it is `ELASTIC_IP`.

Notes:
- A public IPv4 address is billed hourly by AWS, whether or not it is attached. Release unused Elastic IPs.
- Keep this IP. Everything in the next step points at it.

---

## 4. Configure DNS

At your DNS provider (Route 53, Cloudflare, GoDaddy, ...), create **A records** pointing to `ELASTIC_IP`:

| Name | Type | Value |
|---|---|---|
| `example.com` (and `www` if wanted) | A | `ELASTIC_IP` |
| `builder` | A | `ELASTIC_IP` |
| `company` | A | `ELASTIC_IP` |
| `api` | A | `ELASTIC_IP` |
| `mail` | A | `ELASTIC_IP` |

If you use Cloudflare, set these records to **DNS only** (grey cloud) so Caddy can issue certificates.

### 4.1 Doing this in Hostinger (hPanel)

Your domain is registered at Hostinger, so create the records there. The domain can stay at Hostinger. Only the DNS
records change, and nothing needs to move to Route 53.

1. Log in to **hPanel > Domains > (your domain) > Manage**, then open **DNS / Nameservers > DNS records**.
2. Confirm the nameservers are Hostinger's own (`ns1.dns-parking.com` and `ns2.dns-parking.com`). If the domain
   points at other nameservers (Cloudflare and so on), edit the records there instead. Hostinger's DNS editor
   only works when Hostinger's nameservers are in use.
3. **Edit the existing root record.** Hostinger usually creates an `A` record for `@` pointing at its parking or
   hosting IP. Change its value to `ELASTIC_IP`. Do not add a second `@` A record next to it, because DNS would
   then answer with two IPs and half your visitors would reach the wrong server.
4. **Delete any `AAAA` record for `@` and `www`.** Hostinger often adds an IPv6 address. Browsers prefer IPv6, so
   leaving it would send visitors to Hostinger and break certificate issuance. This server uses IPv4 only.
5. Delete the default `www` CNAME if it points at Hostinger. The stack does not serve `www` (Caddy only answers
   the hosts in `.env`), so leave `www` out unless you also add a `www` block to `Caddyfile.vps`.
6. Add the other **A records**. In Hostinger's form, the *Name* field takes only the subdomain label, not the full name:

   | Type | Name | Points to | TTL |
   |---|---|---|---|
   | A | `@` | `ELASTIC_IP` | 300 |
   | A | `builder` | `ELASTIC_IP` | 300 |
   | A | `company` | `ELASTIC_IP` | 300 |
   | A | `api` | `ELASTIC_IP` | 300 |
   | A | `mail` | `ELASTIC_IP` | 300 |

   A low TTL (300 s) lets you correct mistakes quickly. You can raise it to 3600 once everything works.
7. **Check CAA records.** If the list contains a `CAA` record that does not allow `letsencrypt.org`, Caddy cannot
   get certificates. Delete it or add `0 issue "letsencrypt.org"`.
8. Remove any existing `A` or `CNAME` record on `api`, `files`, `mail`, `builder` or `company` that points
   elsewhere. Existing **MX/TXT** email records can stay, because they do not conflict with A records.
9. **Do not use Hostinger's website, parking, or "connect domain" features** for these names. They would override
   your DNS.

**If your domain is `buildtheproof.in`:** the repo defaults use `proof-builder.buildtheproof.in` for the builder
host (not `builder`). Either create an A record named `proof-builder` instead of `builder` and set
`BUILDER_HOST=proof-builder.buildtheproof.in` in `.env`, or keep `builder` everywhere. The names in DNS and in
`.env` must match exactly.

Verify before continuing (a new record can take minutes to hours to propagate):

```bash
dig +short api.example.com
dig +short mail.example.com
```

Both must print `ELASTIC_IP`. **If DNS is not correct when Caddy first starts, certificate issuance fails.** Caddy
retries, but Let's Encrypt rate-limits repeated failures, so wait for DNS first.

---

## 5. Prepare the server

Connect:

```bash
chmod 400 buildtheproof.pem        # Linux/macOS/WSL; on Windows, restrict the file to your user
ssh -i buildtheproof.pem ubuntu@ELASTIC_IP
```

Everything below runs on the server.

**5.1 Update and add swap** (protects the image builds from running out of memory):

```bash
sudo apt-get update && sudo apt-get -y upgrade
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

**5.2 Install Docker, Git and tools:**

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
sudo apt-get install -y git fail2ban age
newgrp docker                 # or log out and back in
docker version && docker compose version
```

**5.3 Optional hardening:**

```bash
sudo systemctl enable --now fail2ban
sudo apt-get install -y unattended-upgrades          # automatic security patches
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp && sudo ufw enable
```

(The security group already restricts ports. UFW is a second layer. Docker-published ports bypass UFW, which is
why the compose files publish only 80 and 443.)

**5.4 Create the app directory:**

```bash
sudo mkdir -p /srv/buildtheproof && sudo chown ubuntu:ubuntu /srv/buildtheproof
```

---

## 6. Give the server access to the repository

The repository is private, so the server needs read access. Use a **read-only deploy key**.

On the server:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/buildtheproof_deploy -C "ec2-deploy-key" -N ""
cat ~/.ssh/buildtheproof_deploy.pub
```

In GitHub: **repo > Settings > Deploy keys > Add deploy key**. Paste the public key, leave **Allow write access
unchecked**, and save.

Tell SSH to use it:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/buildtheproof_deploy
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
ssh -T git@github.com            # "Hi ...! You've successfully authenticated" is expected
```

Clone using the SSH URL (the automatic deploy later runs `git fetch origin main`, so the remote must work
non-interactively):

```bash
git clone git@github.com:hashimpnofficial/build_the_proof_mono_repo.git /srv/buildtheproof
cd /srv/buildtheproof/deployment
ls
```

---

## 6A. Create the S3 bucket for uploads

User uploads (images and files) are stored in a **private AWS S3 bucket**. The API creates presigned URLs and the
browser uploads straight to S3. The bucket is **not** created automatically, so create it before the first start.
Without it, `S3_BUCKET` in `.env` points at nothing and uploads fail.

> Why not MinIO? The repo's old setup pulled `minio/minio` from Docker Hub. MinIO no longer publishes official
> images there (nor on Quay), so `docker compose up` fails with `pull access denied for minio/minio`. This guide
> replaces it with S3.

**1. Create the bucket** (AWS Console > S3 > Create bucket):

| Setting | Value |
|---|---|
| Name | globally unique, for example `buildtheproof-uploads-7f3a9c` |
| Region | the **same region as the EC2 instance** (for example `ap-southeast-2`, Sydney) |
| Block all public access | **ON** (all four boxes) |
| Versioning | Enable (recommended) |
| Default encryption | SSE-S3 |

**2. Add CORS** (bucket > Permissions > Cross-origin resource sharing). Browsers upload directly to S3, so the
three site origins must be allowed:

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedOrigins": [
      "https://example.com",
      "https://builder.example.com",
      "https://company.example.com"
    ],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

**3. Give the server permission.** Choose one option.

*Option A (recommended): EC2 instance role, no keys stored anywhere.*

1. IAM > Policies > Create policy > JSON (replace `YOUR_BUCKET`):

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
         "Resource": "arn:aws:s3:::YOUR_BUCKET/*" },
       { "Effect": "Allow", "Action": ["s3:ListBucket"],
         "Resource": "arn:aws:s3:::YOUR_BUCKET" }
     ]
   }
   ```

   Name it `buildtheproof-s3-uploads`.
2. IAM > Roles > Create role > AWS service > **EC2** > attach that policy > name it `buildtheproof-ec2-role`.
3. EC2 > Instances > select the instance > **Actions > Security > Modify IAM role** > choose the role.
4. **Allow containers to reach the metadata service:** EC2 > Actions > Instance settings >
   **Modify instance metadata options** > set **Metadata response hop limit = 2**. With the default of 1, the
   Docker containers cannot fetch the role's credentials and uploads fail with "Could not load credentials".
5. Leave `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` **empty** in `.env`.
6. Test from the server (replace the bucket and region):

   ```bash
   docker run --rm amazon/aws-cli s3 ls s3://YOUR_BUCKET --region ap-southeast-2
   ```

   No error (empty output is fine) means containers can use the role.

*Option B: an IAM user with access keys.* IAM > Users > create a user with the same policy, create an access key,
and put `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` in `.env`. Keys are long-lived secrets, so prefer Option A.

---

## 7. Configure the application

Two ignored files hold all secrets. Never commit them.

```bash
cd /srv/buildtheproof/deployment
cp .env.vps.example .env
cp backend.env.example backend.env
```

Generate secrets (run each as needed):

```bash
openssl rand -hex 24     # passwords (URL-safe, no special characters)
openssl rand -hex 32     # JWT secrets and the 2FA key
```

### 7.1 `.env`

```bash
nano .env
```

```ini
PUBLIC_HOST=example.com
BUILDER_HOST=builder.example.com
COMPANY_HOST=company.example.com
API_HOST=api.example.com
MAIL_HOST=mail.example.com
COOKIE_DOMAIN=.example.com            # leading dot, shared parent domain

POSTGRES_PASSWORD=<openssl rand -hex 24>       # must stay URL-safe
S3_BUCKET=<the bucket you created in 6A>
S3_REGION=ap-southeast-2                       # the bucket's region
S3_ACCESS_KEY_ID=                              # empty = use the EC2 instance role (Option A)
S3_SECRET_ACCESS_KEY=
MAIL_UI_AUTH=admin:<openssl rand -hex 16>      # Mailpit login as user:password

CONTACT_EMAIL=contact@example.com
SMTP_FROM=Build The Proof <no-reply@example.com>
# SMTP_* left unset = Mailpit (see section 9 for real email)

GOOGLE_CLIENT_ID=                     # optional; empty hides Google sign-in
```

Replace **every** `replace-me`.

### 7.2 `backend.env`

`compose.vps.yml` and `compose.yml` override the database URL, CORS, proxy trust, cookie domain, storage and SMTP
settings. **Replace the whole file with just these lines** (delete the copied example contents, which hold
localhost placeholders and typos that are easy to leave behind):

```bash
nano backend.env
```

```ini
JWT_ACCESS_SECRET=<openssl rand -hex 32>
JWT_REFRESH_SECRET=<a DIFFERENT openssl rand -hex 32>
TWO_FACTOR_KEY=<another openssl rand -hex 32>
GOOGLE_CALLBACK_URL=https://api.example.com/api/v1/auth/google/callback
```

Rules:
- The two JWT secrets must be at least 32 characters and **different** (the API refuses to start otherwise).
- `TWO_FACTOR_KEY` encrypts users' authenticator secrets. **Set it once and never change it.** If you omit it, the
  access secret is used, and rotating that would force every enrolled user to re-enrol.
- Leave `GOOGLE_CLIENT_SECRET` empty unless you enable Google sign-in.
- Do not point `DATABASE_URL` anywhere. Compose supplies the in-stack database.

### 7.3 Make the commands shorter

```bash
echo "alias bp='docker compose -f /srv/buildtheproof/deployment/compose.yml -f /srv/buildtheproof/deployment/compose.vps.yml'" >> ~/.bashrc
source ~/.bashrc
```

All later commands use `bp`, short for the two-file compose command.

---

## 8. First start

```bash
cd /srv/buildtheproof/deployment
bp config --quiet            # prints nothing if every required variable is set
bp up -d --build             # first build takes several minutes
bp ps
```

Startup order: Postgres, then `migrate` (applies all Prisma migrations), then `backend`, the three apps, Mailpit and
Caddy. (The S3 bucket must already exist, see section 6A.)

Watch progress and errors:

```bash
bp logs -f migrate backend proxy
```

Verify:

```bash
curl https://api.example.com/health/ready
# {"status":"ok","postgres":"ok"}
```

Expected: `bp ps` shows `migrate` as **exited (0)** (it is a one-shot job) and everything else
**running/healthy**.

Do **not** run the demo seed here. Real accounts are created through `https://example.com/signup`.

---

## 9. Real email (SMTP)

Until SMTP is set, **no email is delivered**. Password resets, invitations and notifications are captured by
Mailpit at `https://mail.example.com` (sign in with `MAIL_UI_AUTH`). Configure a real provider before real users
arrive:

1. At your provider, verify your sending domain and add the **SPF** and **DKIM** DNS records (and DMARC).
2. Edit `.env`:

```ini
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_SECURE=false          # 587 uses STARTTLS; use true with port 465
SMTP_USER=...
SMTP_PASSWORD=...
SMTP_FROM=Build The Proof <no-reply@example.com>
```

3. Apply: `bp up -d backend`.
4. Test with a password reset to an address you control.

Delivery is at-least-once: emails go through a PostgreSQL outbox with retries. After 10 failed attempts a message
stops. Watch for stuck rows and read `bp logs backend` for SMTP errors.

### 9.1 Using Resend

1. Resend dashboard > **Domains > Add domain**. Use your domain (for example `example.com`).
2. Resend shows DNS records (DKIM TXT such as `resend._domainkey`, plus SPF TXT and MX on a `send` subdomain).
   Add them in **Hostinger > DNS records exactly as shown**, then click **Verify** in Resend. They do not conflict
   with the A records from section 4. A DMARC TXT record (`_dmarc`) is recommended.
3. Resend > **API Keys > Create API key** (sending access). Copy the `re_...` key once.
4. Put this in `.env`:

   ```ini
   SMTP_HOST=smtp.resend.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=resend
   SMTP_PASSWORD=re_xxxxxxxxxxxxxxxxxxxx
   SMTP_FROM=Build The Proof <no-reply@example.com>
   CONTACT_EMAIL=contact@example.com
   ```

   Port 465 uses implicit TLS, so `SMTP_SECURE=true`. For STARTTLS use port 587 with `SMTP_SECURE=false`.
   `SMTP_FROM` **must** use the domain you verified in Resend, or Resend rejects the message.
5. Apply with `bp up -d backend`, then trigger a password reset.

On a new Resend account you can only send to your own address until the domain is verified.

If you use Amazon SES instead, start in the SES sandbox, request production access, and use the SES SMTP credentials
(not your IAM keys).

---

## 10. Smoke tests

Run these before announcing the site:

1. `https://example.com` loads over HTTPS (valid certificate).
2. `https://api.example.com/health` and `/health/ready` return OK.
3. Sign up as a **builder** at `https://example.com/signup`, complete onboarding, log in at
   `https://builder.example.com`. A cookie on `.example.com` should be visible in browser dev tools.
4. Sign up as a **company**, log in at `https://company.example.com`.
5. Create a proof, **upload an image**, and view it. This exercises S3 CORS and presigned URLs
   (the browser uploads straight to `*.s3.<region>.amazonaws.com`). If the upload fails, check the browser console
   for a CORS error (fix the bucket CORS in 6A) and `bp logs backend` for credential or `AccessDenied` errors.
6. Publish a proof. Check public, unlisted and private visibility from a logged-out window.
7. Apply to an opportunity as a builder and review it as a company.
8. Trigger a password reset and confirm the email arrives (Mailpit or your real SMTP).
9. Reboot the instance (`sudo reboot`) and confirm everything returns on its own. Containers use
   `restart: unless-stopped`, and the Elastic IP keeps DNS valid.

---

## 11. Automatic deployments (GitHub Actions)

The workflow `.github/workflows/production.yml` already contains the job. On every push to `main` it:

1. Runs the **check** matrix (lint, typecheck, tests, build, dependency audit) for all four apps.
2. If checks pass, the `deploy-vps` job **SSHes to your server** and runs:
   `git fetch` then `git reset --hard origin/main`, then
   `docker compose -f compose.yml -f compose.vps.yml up -d --build --remove-orphans`, then `docker image prune -f`.
3. Polls `https://<API_HOST>/health/ready` for up to five minutes. The job fails if the API never becomes ready.

It is the default target. It is skipped only if the repository variable `DEPLOY_TARGET` is `aws` (the CloudFormation
path). Do **not** set `DEPLOY_TARGET` for this guide.

### 11.1 Create a dedicated deploy SSH key for GitHub Actions

On **your computer** (not the server):

```bash
ssh-keygen -t ed25519 -f gha_deploy_key -C "github-actions-deploy" -N ""
```

Install the **public** half on the server:

```bash
# on your computer
ssh -i buildtheproof.pem ubuntu@ELASTIC_IP "echo '$(cat gha_deploy_key.pub)' >> ~/.ssh/authorized_keys"
```

Keep `gha_deploy_key` (the **private** half) for the next step, and delete it from your computer afterwards.

### 11.2 Add the GitHub secrets and variable

GitHub: **repo > Settings > Secrets and variables > Actions**.

**Secrets** tab:

| Secret | Value |
|---|---|
| `VPS_HOST` | `ELASTIC_IP` (or `api.example.com`) |
| `VPS_USER` | `ubuntu` |
| `VPS_SSH_KEY` | the full contents of `gha_deploy_key`, including the `-----BEGIN/END-----` lines |

**Variables** tab:

| Variable | Value |
|---|---|
| `API_HOST` | `api.example.com` |
| `GOOGLE_CLIENT_ID` | optional, only if you use Google sign-in (used by CI builds) |

### 11.3 Port 22 and GitHub's runners

GitHub-hosted runners come from a large, changing set of IP addresses, so a security group rule limited to "My IP"
will block the deploy job. Pick one:

- **Simplest (less strict):** allow TCP 22 from `0.0.0.0/0` **only if** password login is off (it is by default on
  Ubuntu EC2) and fail2ban is running. Key-only SSH on a non-guessable key is acceptable for a small project.
- **Stricter:** keep 22 closed and run a **self-hosted runner** on the instance. Then use the `runs-on: self-hosted`
  pattern instead of SSH. This needs a workflow edit.
- **Alternative:** keep SSH locked to your IP and deploy manually with the commands in section 14.

### 11.4 Test it

Make a trivial commit to `main` (or use **Actions > Validate and deploy production > Run workflow**). In the Actions
tab confirm `check` (4 apps) then `deploy-vps` goes green, then run `bp ps` on the server.

### 11.5 Important behaviour

- The job runs `git reset --hard origin/main` in `/srv/buildtheproof`. **Never edit tracked files on the server.**
  `.env` and `backend.env` are git-ignored and safe.
- Every deploy rebuilds images on the server. Expect a 3 to 10 minute window. The apps restart one by one,
  so brief errors during that window are normal. There is no zero-downtime rollout in this setup.
- **Migrations run automatically** on each deploy through the `migrate` service. Take a backup before releasing a
  migration that changes data (see section 12).
- Pull requests only run checks. Only pushes to `main` deploy.
- `NEXT_PUBLIC_*` values are compiled into the three frontends. If you change a hostname, redeploy with `--build`.
- Run exactly one `backend` container. The rate limiter is in memory per process.

### 11.6 Roll back

```bash
cd /srv/buildtheproof
git log --oneline -5
git reset --hard <good-commit>
cd deployment && bp up -d --build --remove-orphans
```

Then fix forward on `main`, because the next push will redeploy `main`. If a migration already changed the schema,
**the old code may not work with it.** Restore from backup instead (section 12). Never `git push --force` `main` just
to roll back.

---

## 12. Backups and restore

Two things hold data. **Both need an off-server copy.** The EC2 disk is not a backup.

### 12.1 PostgreSQL (encrypted dumps)

Generate an `age` key pair on **your computer**. The private key must never live on the server:

```bash
age-keygen -o buildtheproof-recovery.key     # prints a public key starting with age1...
```

Prepare an off-host destination reachable by SSH/`scp` from the server (another server, or a small second VM).
The server's `ubuntu` user needs a key that works non-interactively for it. On the server, run the backup:

```bash
sudo mkdir -p /srv/backups && sudo chown ubuntu:ubuntu /srv/backups
cd /srv/buildtheproof/deployment
export AGE_RECIPIENT=age1...                                # the PUBLIC key
export BACKUP_DIR=/srv/backups
export BACKUP_DESTINATION=user@backup-host:/backups/buildproof/
bash scripts/backup.sh
```

The script streams `pg_dump` through `age`, writes a SHA-256 checksum, and `scp`s both off-host. It never deletes
old backups, so configure retention (at least 30 daily backups, ideally immutable) at the destination.

Schedule it nightly:

```bash
crontab -e
15 2 * * * cd /srv/buildtheproof/deployment && AGE_RECIPIENT=age1... BACKUP_DIR=/srv/backups BACKUP_DESTINATION=user@backup-host:/backups/buildproof/ bash scripts/backup.sh >> /var/log/buildproof-backup.log 2>&1
```

Alert if the newest remote backup is older than about 26 hours.

> Alternative for AWS-centric setups: copy the encrypted file to **S3** with a lifecycle rule and versioning
> (`aws s3 cp` with an instance role). The provided script uses `scp`, so this is an extra step you would add.

### 12.2 Restore drill (do it before launch, then monthly)

Run this on a machine with Docker, the encrypted archive, its `.sha256` and your private key:

```bash
RESTORE_ARCHIVE=/path/build-proof-2026....dump.age AGE_IDENTITY=./buildtheproof-recovery.key bash scripts/restore-check.sh
```

It restores into a throwaway Postgres 16 container with networking disabled, prints counts for users, proofs,
sessions and completed migrations, then removes the container. **A backup that has never been restored is not a
backup.**

For a real incident: restore into a **separate** staging database first, compare counts, and only then switch
production.

### 12.3 Uploads (S3 bucket)

The database backup does **not** contain uploaded files, but they live in S3, not on the server. S3 already stores
them durably across zones. Protect them against accidental deletion:

- Keep **bucket versioning** on (section 6A) and add a lifecycle rule to expire old non-current versions after
  30 to 90 days.
- For disaster recovery, enable **cross-region replication** to a second bucket, or periodically copy the bucket to
  another account.
- Never grant the server role more than Get/Put/Delete on this one bucket.

### 12.4 EBS snapshots (extra safety net)

Enable **Amazon Data Lifecycle Manager** (EC2 > Lifecycle Manager) for the instance's volume, for example daily with
7 to 14 days of retention. A snapshot of a running database is only crash-consistent, so treat it as a secondary
layer **in addition to** `pg_dump` backups.

---

## 13. Monitoring

Minimum viable setup:

- **Uptime check** on `https://api.example.com/health/ready` and `https://example.com` (UptimeRobot, Better Stack, or
  a Route 53 health check with an SNS email).
- **CloudWatch alarms** on the instance: `StatusCheckFailed`, `CPUUtilization`, and credit balance (T3 instances use
  CPU credits). Optionally install the CloudWatch agent for **memory and disk** metrics.
- **Disk:** alert above 80%. Check with `df -h` and `docker system df`.
- **Logs** are stdout JSON. Docker's default `json-file` driver grows without limit, so cap it:

  ```bash
  sudo tee /etc/docker/daemon.json <<'EOF'
  { "log-driver": "json-file", "log-opts": { "max-size": "20m", "max-file": "5" } }
  EOF
  sudo systemctl restart docker && cd /srv/buildtheproof/deployment && bp up -d
  ```

  (`daemon.json` log settings apply to containers created after the restart, so recreate them as shown.)
- Suggested alert rules: readiness failing for 2 minutes, 5xx above 1% for 5 minutes, repeated container restarts,
  stuck email outbox rows, disk above 80%.

---

## 14. Day-to-day operations

```bash
bp ps                       # status
bp logs -f backend          # follow logs (service names: backend, public, builder, company, proxy, postgres, mailpit)
bp restart backend          # restart one service
bp up -d --build            # rebuild and restart everything after a pull
docker system df            # disk used by images and volumes
docker image prune -f       # remove dangling images (the deploy job does this)
```

Manual update (same as the automatic deploy):

```bash
cd /srv/buildtheproof && git pull && cd deployment && bp up -d --build --remove-orphans
```

Rotate a secret: edit `.env` or `backend.env`, then `bp up -d`. Rotating `JWT_*` secrets signs everyone out.
**Do not rotate `TWO_FACTOR_KEY` or `POSTGRES_PASSWORD` casually.** Changing the database password in `.env` does not
change it inside the existing database volume.

Patch the OS: `sudo apt-get update && sudo apt-get -y upgrade`, then reboot in a quiet period.

Resize: stop the instance, change the type (for example to `t3.xlarge`), start it. The Elastic IP stays attached.
Check memory first with `free -h` and `docker stats`.

---

## 15. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Browser certificate error / site not reachable | DNS not pointing at `ELASTIC_IP`, or ports 80/443 blocked. Check `dig`, the security group, then `bp logs proxy`. |
| `bp config` says "Set X" | A required variable is missing in `.env`. |
| `backend` restarts repeatedly | `bp logs backend`. Usually identical or too-short JWT secrets, or a missing `SMTP_HOST`/`CONTACT_EMAIL`. |
| `migrate` fails | `bp logs migrate`. Usually a wrong `POSTGRES_PASSWORD` versus an existing volume. |
| Image build killed or OOM | Add swap (section 5.1) or use a bigger instance. Build one app at a time: `bp build public`. |
| `pull access denied for minio/minio` | You are on the old compose file. `git pull` to get the S3 version (MinIO images no longer exist). |
| Upload fails: CORS error in browser | The S3 bucket CORS (6A step 2) is missing or lists the wrong origins. |
| Upload fails: `AccessDenied` / "Could not load credentials" in `bp logs backend` | IAM role not attached, policy bucket name wrong, or metadata hop limit is still 1 (6A step 3, Option A, steps 3 and 4). |
| Upload fails: `NoSuchBucket` or redirect errors | `S3_BUCKET` or `S3_REGION` in `.env` does not match the real bucket and its region. |
| Login works on one app, not another | `COOKIE_DOMAIN` must be the shared parent with a leading dot (for example `.example.com`). |
| No emails arrive | You are still on Mailpit. See section 9. Check `bp logs backend` for SMTP errors. |
| Deploy job fails on SSH | Wrong `VPS_HOST`/`VPS_USER`/`VPS_SSH_KEY`, key not in `authorized_keys`, or port 22 closed to GitHub (11.3). |
| Deploy job: "API did not become ready" | The build probably failed on the server. SSH in, run `bp ps`, `bp logs backend`. |
| `git fetch` fails during deploy | The deploy key on the server (section 6) is missing or the remote is an https URL. |
| Disk full | `docker system df`, `docker image prune -af`. Never `docker volume prune` (it can delete your data). |

---

## 16. Hard rules

- **Never** run `docker compose down -v` or `docker volume prune` on this server. They delete the database,
  uploads and certificates.
- **Never** commit `.env`, `backend.env`, `.pem` files or keys.
- **Never** run seeds, `db push`, or test suites against production. The backend tests are destructive and need an
  isolated disposable database (see `TEST-ISOLATION-INCIDENT.md`).
- Do not edit tracked files on the server. Automatic deploys hard-reset them.
- Keep one `backend` container.
- Keep the `age` private key and the `.pem` key off the server and backed up elsewhere.

---

## 17. Pre-launch checklist

- [ ] Instance on Ubuntu 24.04, 8 GiB RAM, 40+ GiB disk, swap enabled
- [ ] Security group: 22 (restricted), 80, 443, UDP 443 only
- [ ] Elastic IP allocated and associated
- [ ] DNS A records for the five hosts (root, builder, company, api, mail) verified with `dig`
- [ ] S3 bucket created (private, CORS set), IAM role attached, hop limit 2, `aws s3 ls` test from a container passed
- [ ] Read-only deploy key on the server, repo cloned over SSH
- [ ] `.env` and `backend.env` filled with unique random secrets, `TWO_FACTOR_KEY` set
- [ ] `bp up -d --build` succeeded, `/health/ready` returns OK
- [ ] All smoke tests in section 10 pass (including an image upload)
- [ ] Real SMTP configured with SPF/DKIM and a password-reset email delivered
- [ ] GitHub secrets (`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`) and variable (`API_HOST`) set, a test deploy is green
- [ ] Nightly `pg_dump` backup running, off-host copy confirmed, **restore drill passed**
- [ ] Uploads mirrored off-host
- [ ] Uptime check, CloudWatch alarms and Docker log rotation configured
- [ ] Rebooted once and verified the stack recovers by itself
