# Deploying Build The Proof to EC2

The whole platform runs on one AWS EC2 instance in Sydney (`ap-southeast-2`): the API, the three
Next.js apps, their Postgres database, and Caddy for HTTPS. This is the only deployment. Uploads go to a
private S3 bucket and email goes through Resend; both are outside the instance.

| Piece                       | Where                                               | Config in this repo                         |
| --------------------------- | --------------------------------------------------- | ------------------------------------------- |
| API (Express, Prisma)       | EC2 `m7i-flex.large`, Sydney, a container           | `backend/Dockerfile`, `deployment/compose.yml` |
| Migrations                  | a one-shot container before each API start          | `backend/Dockerfile` (`migrate` target)     |
| Public site, Builder, Company (Next.js) | the same instance, three containers     | `*/Dockerfile`, `deployment/compose.yml`    |
| Page and card pictures      | the same instance, a container without secrets or internet | `converter/`, `deployment/compose.yml` |
| Pictures of linked websites | the same instance, a container that reaches public addresses only, through its own proxy | `website-camera/`, `website-proxy/`, `deployment/compose.yml` |
| Postgres 16                 | the same instance, a container                      | `deployment/compose.yml`                    |
| HTTPS, routing              | Caddy on the same instance, automatic Let's Encrypt | `deployment/Caddyfile`                      |
| Uploads                     | private S3 bucket, same region, instance role       | step 6                                      |
| Email                       | Resend over SMTP                                    | `/etc/buildtheproof/app.env`                |
| Deploys                     | GitHub Actions after CI passes on `main`            | `.github/workflows/production.yml`          |
| Server setup, deploy, backup | shell scripts run on the instance                  | `bootstrap.sh`, `deploy.sh`, `backup.sh`    |

**Hosts.** All four sit under `buildtheproof.in`, because the login cookie (`refreshToken`) is set on
`.buildtheproof.in` and shared by the three apps:

| Host                        | Serves                                     |
| --------------------------- | ------------------------------------------ |
| `buildtheproof.in`          | public site                                |
| `builder.buildtheproof.in`  | Proof Builder portal                       |
| `company.buildtheproof.in`  | Company portal                             |
| `api.buildtheproof.in`      | API (`/api/v1/*`, `/health`, `/health/ready`) |

**How a request travels:** Caddy answers all four names on 80 and 443 and forwards each to its container
on the private Docker network. Postgres, the API and the apps are never reachable from outside. Uploads
skip the server: the API signs a URL and the browser PUTs the file straight to S3.

**What you take on:** a server. HTTPS, restarts, log rotation and OS security updates are set up by this
guide; you still own the AWS bill, the SSH keys, the backups and the instance.

All secrets live in one file on the instance, `/etc/buildtheproof/app.env`, and never in this repository.

## 1. Region and a budget alarm

1. AWS console → region selector (top right) → **Asia Pacific (Sydney) ap-southeast-2**.
2. **Billing and Cost Management → Budgets → Create budget** → *Monthly cost budget*, amount `20` USD,
   your email.
3. At list price an `m7i-flex.large` running all month is roughly USD 70–90 in Sydney, plus about USD 3.6
   for the public IPv4 address and USD 3–4 for a 40 GiB disk. Check **Billing → Credits** and AWS's
   pricing page for the current figure.

## 2. A key pair, for you to SSH in

1. **EC2 → Network & Security → Key Pairs → Create key pair**: name `buildtheproof-v2`, type **ED25519**,
   format **.pem**.
2. Move the downloaded `buildtheproof-v2.pem` to `C:\Users\<you>\.ssh\`.
3. OpenSSH on Windows refuses a key other accounts can read. In PowerShell:

   ```powershell
   icacls "$HOME\.ssh\buildtheproof-v2.pem" /inheritance:r /grant:r "$($env:USERNAME):R"
   ```

AWS cannot download it again. Keep a copy somewhere safe.

## 3. A security group (the firewall)

**EC2 → Security Groups → Create security group**: name `buildtheproof-v2-sg`, VPC = the default one.

| Type       | Port    | Source              | Why                                                     |
| ---------- | ------- | ------------------- | ------------------------------------------------------- |
| SSH        | 22      | Anywhere-IPv4       | You, and GitHub Actions (its runners have no fixed IP)  |
| HTTP       | 80      | Anywhere-IPv4, IPv6 | Let's Encrypt's certificate check, redirect to HTTPS    |
| HTTPS      | 443     | Anywhere-IPv4, IPv6 | The sites and the API                                   |
| Custom UDP | 443     | Anywhere-IPv4, IPv6 | HTTP/3                                                  |

Leave outbound as *All traffic*. **Never** open 4000, 3000 or 5432.

SSH open to the world is acceptable here: Ubuntu's AMI allows key login only, `bootstrap.sh` adds
fail2ban, and the key GitHub holds can run `deploy.sh` and nothing else.

## 4. Launch the instance

**EC2 → Instances → Launch instances**:

1. **Name**: `buildtheproof-v2`.
2. **AMI**: **Ubuntu Server 24.04 LTS (HVM), SSD Volume Type**, **64-bit (x86)**.
3. **Instance type**: `m7i-flex.large` (2 vCPU, 8 GiB). The three Next.js images build on this machine;
   do not go below 8 GiB.
4. **Key pair**: `buildtheproof-v2`.
5. **Network settings → Edit**: default VPC, **Auto-assign public IP: Enable**, **Select existing security
   group** → `buildtheproof-v2-sg`.
6. **Storage**: **40 GiB gp3**, encrypted. Images and build cache use about 17 GB.
7. **Advanced details**:
   - **IAM instance profile**: `buildtheproof-ec2-role` (create it in step 6 first, or attach it later via
     *Actions → Security → Modify IAM role*).
   - **Metadata version**: **V2 only (token required)**.
   - **Metadata response hop limit**: **2**. With the default 1, containers cannot reach the role's
     credentials and uploads fail with *Could not load credentials*.
8. **Launch instance**. Wait for **Running** and **2/2 checks passed**.

## 5. A fixed address (Elastic IP)

The DNS records need an address that never changes. This project already owns `13.238.90.54`.

1. **EC2 → Elastic IPs** → select `13.238.90.54` (or **Allocate** a new one).
2. **Actions → Associate Elastic IP address** → Instance `buildtheproof-v2` → tick **Allow this Elastic IP
   address to be reassociated** if it is attached to an older instance → **Associate**.

It is `<ELASTIC_IP>` everywhere below.

## 6. S3 buckets and the instance role

### 6.1 Uploads bucket

**S3 → Create bucket**, region **ap-southeast-2**:

| Setting                 | Value                                                |
| ----------------------- | ---------------------------------------------------- |
| Name                    | globally unique, e.g. `buildtheproof-uploads-<random>` |
| Block all public access | **On** (all four)                                    |
| Versioning              | Enable                                               |
| Default encryption      | SSE-S3                                               |

Bucket → **Permissions → CORS → Edit**. The browser uploads straight to S3, so the three sites must be
allowed:

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedOrigins": [
      "https://buildtheproof.in",
      "https://builder.buildtheproof.in",
      "https://company.buildtheproof.in"
    ],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

### 6.2 Backups bucket

A second private bucket, e.g. `buildtheproof-backups-<random>`, same settings, no CORS. Then
**Management → Create lifecycle rule** → *all objects* → **Expire current versions after 30 days** and
**Permanently delete noncurrent versions after 7 days**.

### 6.3 The role

1. **IAM → Policies → Create policy → JSON**, name `buildtheproof-s3`:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
         "Resource": "arn:aws:s3:::<UPLOADS_BUCKET>/*" },
       { "Effect": "Allow", "Action": ["s3:ListBucket"],
         "Resource": "arn:aws:s3:::<UPLOADS_BUCKET>" },
       { "Effect": "Allow", "Action": ["s3:PutObject", "s3:GetObject"],
         "Resource": "arn:aws:s3:::<BACKUPS_BUCKET>/*" },
       { "Effect": "Allow", "Action": ["s3:ListBucket"],
         "Resource": "arn:aws:s3:::<BACKUPS_BUCKET>" }
     ]
   }
   ```

2. **IAM → Roles → Create role** → *AWS service* → **EC2** → attach `buildtheproof-s3` → name
   `buildtheproof-ec2-role`.
3. Attach it to the instance (step 4.7), and check the hop limit is **2**.

No S3 keys exist anywhere: the API and `backup.sh` use the role.

## 7. The domains (Hostinger)

**hPanel → Domains → buildtheproof.in → DNS / Nameservers → DNS records**:

| Type | Name      | Points to      | TTL |
| ---- | --------- | -------------- | --- |
| A    | `@`       | `<ELASTIC_IP>` | 300 |
| A    | `api`     | `<ELASTIC_IP>` | 300 |
| A    | `builder` | `<ELASTIC_IP>` | 300 |
| A    | `company` | `<ELASTIC_IP>` | 300 |

- **Edit** an existing `@` record rather than adding a second one.
- **Delete** any `AAAA` record on `@`, `api`, `builder` or `company`: browsers prefer IPv6 and would go
  elsewhere. This instance is IPv4 only.
- Delete the old `mail` record (Mailpit is gone) and any `CAA` record that does not allow
  `letsencrypt.org`.
- Leave Resend's records (`resend._domainkey`, `send`, `_dmarc`) and the `khgmc*` records alone.

Check before going on, from PowerShell:

```powershell
nslookup buildtheproof.in 8.8.8.8
nslookup api.buildtheproof.in 8.8.8.8
nslookup builder.buildtheproof.in 8.8.8.8
nslookup company.buildtheproof.in 8.8.8.8
```

All four must print `<ELASTIC_IP>`. Caddy asks for certificates on first start, and Let's Encrypt
rate-limits failed attempts.

## 8. SSH in, clone, and bootstrap

1. From PowerShell:

   ```powershell
   ssh -i "$HOME\.ssh\buildtheproof-v2.pem" ubuntu@<ELASTIC_IP>
   ```

   (If this IP belonged to an older instance, first remove its line: `ssh-keygen -R <ELASTIC_IP>`.)

2. On the instance, make a key the instance uses to read the private repository:

   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/github -N "" -C "ec2 buildtheproof-v2"
   cat ~/.ssh/github.pub
   ```

3. GitHub → `hashimpnofficial/build_the_proof_mono_repo` → **Settings → Deploy keys → Add deploy key**:
   title `ec2 buildtheproof-v2`, paste the line, leave **Allow write access** unticked.

4. Back on the instance:

   ```bash
   cat >> ~/.ssh/config <<'EOF'
   Host github.com
     IdentityFile ~/.ssh/github
     IdentitiesOnly yes
   EOF
   chmod 600 ~/.ssh/config
   ssh-keyscan github.com >> ~/.ssh/known_hosts

   sudo mkdir -p /srv/buildtheproof && sudo chown ubuntu:ubuntu /srv/buildtheproof
   git clone git@github.com:hashimpnofficial/build_the_proof_mono_repo.git /srv/buildtheproof

   sudo bash /srv/buildtheproof/deployment/bootstrap.sh
   ```

   `bootstrap.sh` installs Docker and the compose plugin, adds 4 GB of swap, turns on automatic security
   updates and fail2ban, and creates `/etc/buildtheproof`. It is safe to run again.

5. `exit` and SSH in again so `ubuntu` picks up the `docker` group. `docker ps` must work without `sudo`.

## 9. The environment file

Generate it **on the instance**, so no secret passes through your machine or a chat. Set the two bucket
names first:

```bash
UPLOADS=buildtheproof-uploads-xxxx      # step 6.1
BACKUPS=buildtheproof-backups-xxxx      # step 6.2

sed \
  -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" \
  -e "s/^JWT_ACCESS_SECRET=.*/JWT_ACCESS_SECRET=$(openssl rand -hex 32)/" \
  -e "s/^JWT_REFRESH_SECRET=.*/JWT_REFRESH_SECRET=$(openssl rand -hex 32)/" \
  -e "s/^TWO_FACTOR_KEY=.*/TWO_FACTOR_KEY=$(openssl rand -hex 32)/" \
  -e "s/^GITHUB_TOKEN_KEY=.*/GITHUB_TOKEN_KEY=$(openssl rand -hex 32)/" \
  -e "s/^S3_BUCKET=.*/S3_BUCKET=$UPLOADS/" \
  -e "s/^BACKUP_BUCKET=.*/BACKUP_BUCKET=$BACKUPS/" \
  /srv/buildtheproof/deployment/app.env.example > /etc/buildtheproof/app.env
chmod 600 /etc/buildtheproof/app.env
nano /etc/buildtheproof/app.env
```

In `nano`, fill in what only you have:

| Variable                                   | Value                                                       |
| ------------------------------------------ | ----------------------------------------------------------- |
| `SMTP_PASSWORD`                            | the Resend API key (`re_...`), sending access               |
| `SMTP_FROM`, `CONTACT_EMAIL`               | addresses on the domain verified in Resend                  |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | the Google web client (optional; empty hides the button)    |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | the GitHub OAuth app (optional)                             |

Rules the API enforces at start-up (`backend/src/config/env.ts`): the two JWT secrets are 32+ characters
and different; production needs `SMTP_HOST`, `SMTP_FROM` and a real `CONTACT_EMAIL`. Compose fails with
`Set X` if a required host or bucket is missing.

- **Never change `TWO_FACTOR_KEY` or `GITHUB_TOKEN_KEY`** once users exist; they encrypt stored secrets.
- Changing `POSTGRES_PASSWORD` later does not change it inside the existing database.
- Keep a private copy of this file (a password manager). Losing it loses those keys.
- `NEXT_PUBLIC_*`, the host names and `GOOGLE_CLIENT_ID` are compiled into the web images: after changing
  them run `deploy.sh`, not just a restart.

Check the instance can use the bucket through the role:

```bash
docker run --rm amazon/aws-cli s3 ls "s3://$UPLOADS" --region ap-southeast-2
```

No error (empty output is fine) means the role and hop limit are right. *Unable to locate credentials*
means the role is not attached or the hop limit is 1; *AccessDenied* means the policy names the wrong
bucket.

## 10. First deploy, by hand

```bash
bash /srv/buildtheproof/deployment/deploy.sh
```

It checks out `origin/main`, builds the five images one at a time (10–20 minutes the first time), starts
Postgres, runs every migration into the empty database, seeds the reference data signup needs (skill
fields, skills, proof templates: `backend/prisma/seed-reference.ts`, safe on every deploy, no users),
starts the API, the three apps and Caddy, and
waits until `https://api.buildtheproof.in/health/ready` and `https://buildtheproof.in/` answer.

Check from your own machine:

```powershell
curl.exe https://api.buildtheproof.in/health/ready
curl.exe -I https://buildtheproof.in/
curl.exe -I https://builder.buildtheproof.in/
curl.exe -I https://company.buildtheproof.in/
```

The first must print `{"status":"ok","postgres":"ok"}`, the others `HTTP/1.1 200` or a redirect.

If it fails:

```bash
alias dc='docker compose --env-file /etc/buildtheproof/app.env -f /srv/buildtheproof/deployment/compose.yml'
dc ps
dc logs --tail 80 migrate backend proxy
```

## 11. Automatic deploys from GitHub Actions

After this, every push to `main` that passes CI deploys itself.

1. On **your machine**, make a key used only by GitHub:

   ```powershell
   ssh-keygen -t ed25519 -f "$HOME\.ssh\buildtheproof-actions" -N '""' -C "github-actions-deploy"
   Get-Content "$HOME\.ssh\buildtheproof-actions.pub"
   ```

2. On **the instance**, allow that key to run the deploy script and nothing else. One line, with the
   public key pasted at the end:

   ```bash
   echo 'command="bash /srv/buildtheproof/deployment/deploy.sh",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty ssh-ed25519 AAAA...paste... github-actions-deploy' >> ~/.ssh/authorized_keys
   ```

3. On **your machine**: `ssh-keyscan <ELASTIC_IP>` and copy the whole output.

4. GitHub → the repository → **Settings → Secrets and variables → Actions → New repository secret**:

   | Name              | Value                                               |
   | ----------------- | --------------------------------------------------- |
   | `EC2_HOST`        | `<ELASTIC_IP>`                                      |
   | `EC2_SSH_KEY`     | the whole of `buildtheproof-actions` (private key)  |
   | `EC2_KNOWN_HOSTS` | the whole output of `ssh-keyscan` from step 3       |

5. Delete the private key from your machine (`buildtheproof-actions`, not `.pub`).

How it runs: in `.github/workflows/production.yml`, the `deploy` job waits for `check` (lint, typecheck,
tests, build and audit for all four apps) and `deploy-config` (shellcheck and the compose file), then
SSHes in with the commit sha. The forced command hands it to `deploy.sh`, which deploys exactly that
commit and fails the job if the health checks do not pass. Pull requests run the checks only.

## 12. Point the outside services at the new site

1. **Resend**: the domain `buildtheproof.in` shows **Verified**. `SMTP_FROM` must use it.
2. **Google sign-in** (Google Cloud console → Clients → the web client): authorised JavaScript origins
   `https://buildtheproof.in`, `https://builder.buildtheproof.in`, `https://company.buildtheproof.in`;
   redirect URI `https://api.buildtheproof.in/api/v1/auth/google/callback`, matching
   `GOOGLE_CALLBACK_URL` exactly.
3. **GitHub OAuth app** (GitHub → Settings → Developer settings → OAuth Apps): callback URL
   `https://api.buildtheproof.in/api/v1/github/callback`. Generate a new client secret and put it only in
   `app.env`.

## 13. Backups

The database is the only thing on the instance that matters; uploads are already in S3, versioned.
`backup.sh` streams a `pg_dump` straight to the backups bucket using the role.

```bash
bash /srv/buildtheproof/deployment/backup.sh          # once by hand
docker run --rm amazon/aws-cli s3 ls "s3://$BACKUPS/db/" --region ap-southeast-2
```

Then schedule it nightly (`crontab -e`):

```
15 2 * * * bash /srv/buildtheproof/deployment/backup.sh >> /home/ubuntu/backup.log 2>&1
```

**Test a restore once**, before you rely on it:

```bash
KEY=db/build-proof-...dump        # a name from the listing above
docker run --rm amazon/aws-cli s3 cp "s3://$BACKUPS/$KEY" - --region ap-southeast-2 > /tmp/restore.dump
docker run -d --name restore-test -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine
sleep 8
docker exec -i restore-test pg_restore -U postgres -d postgres --no-owner --no-acl < /tmp/restore.dump
docker exec restore-test psql -U postgres -c 'select count(*) from users;'
docker rm -f restore-test && rm /tmp/restore.dump
```

As a second layer, turn on **EC2 → Lifecycle Manager** daily EBS snapshots with 7 days of retention.

## Day to day

All on the instance. Set the alias once (`echo "alias dc='...'" >> ~/.bashrc`):

```bash
alias dc='docker compose --env-file /etc/buildtheproof/app.env -f /srv/buildtheproof/deployment/compose.yml'
```

| Task                          | Command                                                 |
| ----------------------------- | ------------------------------------------------------- |
| What is running               | `dc ps`                                                 |
| Logs                          | `dc logs -f backend` (also `public`, `builder`, `company`, `proxy`, `postgres`) |
| Restart one service           | `dc restart backend`                                    |
| Apply an `app.env` change     | `bash /srv/buildtheproof/deployment/deploy.sh`          |
| Deploy one exact commit       | `bash /srv/buildtheproof/deployment/deploy.sh <sha>`    |
| Roll back                     | the same, with the previous good commit                 |
| Disk use                      | `df -h /` and `docker system df`                        |

Migrations run on every deploy and are forward-only: rolling code back past one leaves the newer schema
in place. Take a backup (`backup.sh`) before merging a migration that changes data. The next push to
`main` redeploys `main`, so fix forward after a rollback.

A deploy from GitHub is skipped when the live commit already includes it, so two merges close together
cannot leave the older one live. The run stays green and shows a warning. Re-running an old GitHub deploy
therefore does not roll back; use the command above.

### The database

| Task              | Command                                                        |
| ----------------- | -------------------------------------------------------------- |
| A `psql` prompt   | `dc exec postgres psql -U build_proof build_proof`             |
| Size              | `dc exec postgres psql -U build_proof build_proof -c '\l+'`    |

For a GUI client (DBeaver, TablePlus) on your machine, open a tunnel and leave the window running:

```powershell
ssh -i "$HOME\.ssh\buildtheproof-v2.pem" -N -L 5433:127.0.0.1:5432 ubuntu@<ELASTIC_IP>
```

then connect to `localhost:5433`, database and user `build_proof`, password `POSTGRES_PASSWORD`.

## Hard rules

- **Never run `dc down -v`** or `docker volume prune`. `-v` deletes the database and the certificates.
  `dc down` without it is safe.
- Never commit `app.env`, `.pem` files or keys, and never paste them into chat or tickets.
- Never run seeds, `prisma db push` or the backend test suite against this server
  (see `TEST-ISOLATION-INCIDENT.md`). Real accounts are created through `https://buildtheproof.in/signup`.
- Never edit tracked files on the server; `deploy.sh` checks out a commit over them.
- Run exactly one `backend` container: the rate limiter is in memory per process.

## Pre-launch checklist

- [ ] Instance `m7i-flex.large`, Ubuntu 24.04, 40 GiB, role attached, hop limit 2
- [ ] Security group 22, 80, 443, UDP 443 only; Elastic IP associated
- [ ] DNS: `@`, `api`, `builder`, `company` resolve to `<ELASTIC_IP>`; no AAAA/CAA problems
- [ ] Uploads bucket private with CORS; backups bucket with lifecycle; `aws s3 ls` from a container works
- [ ] `/etc/buildtheproof/app.env` filled, mode 600, private copy kept
- [ ] `deploy.sh` succeeded; `/health/ready` is OK; all three sites load with valid certificates
- [ ] Signed up as a builder and a company; uploaded an image; published a proof; checked visibility
- [ ] Password-reset email arrived through Resend
- [ ] Google and GitHub callbacks updated; GitHub client secret rotated
- [ ] GitHub secrets set; a push to `main` deployed itself
- [ ] `backup.sh` ran, the cron is installed, a restore was tested
- [ ] `sudo reboot` once, and everything came back by itself
