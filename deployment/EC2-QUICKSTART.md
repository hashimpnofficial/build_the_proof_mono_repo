# Run Build The Proof on one EC2 instance (complete guide)

Everything runs on **one Ubuntu 24.04 EC2 instance** with Docker Compose. Uploads go to a **private S3 bucket**,
email goes through **Resend**, DNS is at **Hostinger**. No CI, ECR or CloudFormation is needed.

Values used below (change them if yours differ):

| Item | Value |
|---|---|
| Domain | `buildtheproof.in` |
| Hosts | `buildtheproof.in`, `builder.buildtheproof.in`, `company.buildtheproof.in`, `api.buildtheproof.in`, `mail.buildtheproof.in` |
| Elastic IP | `13.238.90.54` |
| AWS region | `ap-southeast-2` (Sydney). **Confirm in the EC2 console** and use the same region for S3. |
| Repo | `git@github.com:hashimpnofficial/build_the_proof_mono_repo.git` |

What runs on the server: PostgreSQL 16, the API, three Next.js apps (public, builder, company), Mailpit (fallback mail
sink) and Caddy (automatic HTTPS). S3 and Resend are external services.

> MinIO is **not** used. Its official Docker images no longer exist, so `docker compose up` fails with
> `pull access denied for minio/minio`. This guide uses S3.

---

## Part 1. AWS: instance, IP, firewall

1. **Launch** (EC2 > Launch instance): Ubuntu Server 24.04 LTS x86_64, **t3.large** (2 vCPU, 8 GiB), 40 GiB gp3,
   key pair `.pem`.
2. **Security group** inbound rules (nothing else):

   | Type | Port | Source |
   |---|---|---|
   | SSH | TCP 22 | My IP (update it if your internet connection changes, a wrong IP causes "Connection timed out") |
   | HTTP | TCP 80 | 0.0.0.0/0 |
   | HTTPS | TCP 443 | 0.0.0.0/0 |
   | Custom UDP | UDP 443 | 0.0.0.0/0 |

3. **Elastic IP:** EC2 > Elastic IPs > Allocate > Associate with the instance. Use this IP for DNS.

---

## Part 2. DNS (Hostinger)

hPanel > Domains > your domain > DNS records. Make sure the nameservers are Hostinger's.

| Type | Name | Points to | TTL |
|---|---|---|---|
| A | `@` | `13.238.90.54` | 300 |
| A | `builder` | `13.238.90.54` | 300 |
| A | `company` | `13.238.90.54` | 300 |
| A | `api` | `13.238.90.54` | 300 |
| A | `mail` | `13.238.90.54` | 300 |

- **Edit** the existing `@` record rather than adding a second one.
- **Delete** any `AAAA` record on `@`. Otherwise browsers go to Hostinger over IPv6.
- Delete any `CAA` record that does not allow `letsencrypt.org`.
- You do not need a `files` record.

Check from your PC: `nslookup api.buildtheproof.in 8.8.8.8` must show `13.238.90.54`.

---

## Part 3. Create the S3 bucket (uploads)

The app stores uploaded images and files here. The browser uploads directly to S3 using URLs the API signs, so the
bucket needs CORS and the server needs permission.

### 3.1 Create the bucket
AWS Console > **S3 > Create bucket**

| Setting | Value |
|---|---|
| Bucket name | globally unique, for example `buildtheproof-uploads-7f3a9c` (write it down) |
| AWS Region | `ap-southeast-2`, the **same region as the instance** |
| Object Ownership | ACLs disabled (default) |
| Block all public access | **ON**, all four boxes ticked |
| Bucket Versioning | Enable (recommended) |
| Default encryption | SSE-S3 |

### 3.2 Add CORS
Bucket > **Permissions > Cross-origin resource sharing (CORS) > Edit** and paste:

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

### 3.3 Let the server use the bucket (IAM role, no keys to store)
1. **IAM > Policies > Create policy > JSON.** Replace `YOUR_BUCKET`, name it `buildtheproof-s3-uploads`:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow",
         "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
         "Resource": "arn:aws:s3:::YOUR_BUCKET/*" },
       { "Effect": "Allow",
         "Action": ["s3:ListBucket"],
         "Resource": "arn:aws:s3:::YOUR_BUCKET" }
     ]
   }
   ```
2. **IAM > Roles > Create role** > trusted entity **AWS service > EC2** > attach `buildtheproof-s3-uploads` >
   name `buildtheproof-ec2-role`.
3. **EC2 > Instances** > select your instance > **Actions > Security > Modify IAM role** > choose
   `buildtheproof-ec2-role` > Update.
4. **EC2 > Actions > Instance settings > Modify instance metadata options** > set
   **Metadata response hop limit = 2** > Save. Without this the Docker containers cannot read the role's
   credentials and uploads fail with "Could not load credentials".

(Alternative: create an IAM user with the same policy and put its access keys in `.env` as `S3_ACCESS_KEY_ID` and
`S3_SECRET_ACCESS_KEY`. A role is safer because no secret is stored.)

---

## Part 4. Email with Resend

1. Resend > **Domains > Add domain** > `buildtheproof.in`.
2. Resend shows DNS records (DKIM TXT, SPF TXT, MX on a `send` subdomain). Add **exactly those** in Hostinger
   DNS records, then press **Verify** in Resend. They do not conflict with the A records above.
3. Resend > **API Keys > Create API key** (sending access). Copy the `re_...` key now, it is shown once.

---

## Part 5. Prepare the server

```bash
ssh -i "$HOME\.ssh\buildtheproof-ec2.pem" ubuntu@13.238.90.54     # from PowerShell on your PC
```

On the server:

```bash
# Updates + swap (the three Next.js images are built on this machine)
sudo apt-get update && sudo apt-get -y upgrade
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Docker, git, fail2ban
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
sudo apt-get install -y git fail2ban
sudo systemctl enable --now fail2ban
newgrp docker
docker compose version

# Firewall (the security group is the first layer; this is the second)
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp && sudo ufw enable

sudo mkdir -p /srv/buildtheproof && sudo chown ubuntu:ubuntu /srv/buildtheproof
```

### Get the code (private repo, read-only deploy key)

```bash
ssh-keygen -t ed25519 -f ~/.ssh/buildtheproof_deploy -C "ec2-deploy-key" -N ""
cat ~/.ssh/buildtheproof_deploy.pub
```

GitHub > repo > **Settings > Deploy keys > Add deploy key**, paste the public key, leave "Allow write access"
**unticked**. Then:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/buildtheproof_deploy
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
ssh -T git@github.com            # expect: "You've successfully authenticated"
git clone git@github.com:hashimpnofficial/build_the_proof_mono_repo.git /srv/buildtheproof
```

> **Important:** the S3 version of `compose.vps.yml` must be on GitHub before you clone or pull. From your PC, in the
> monorepo folder, commit and `git push` the changed files first. If you cloned earlier, run
> `cd /srv/buildtheproof && git pull` now. Confirm with `grep -c minio /srv/buildtheproof/deployment/compose.vps.yml`,
> which must print `0`.

---

## Part 6. Configure (generate secrets on the server, never in chat)

The commands below generate random secrets locally on the server and write both files. Set the two variables first.

```bash
cd /srv/buildtheproof/deployment

export BUCKET="buildtheproof-uploads-7f3a9c"     # <-- your real bucket name from Part 3
export RESEND_KEY="re_xxxxxxxxxxxxxxxx"          # <-- your Resend API key from Part 4

cat > .env <<EOF
PUBLIC_HOST=buildtheproof.in
BUILDER_HOST=builder.buildtheproof.in
COMPANY_HOST=company.buildtheproof.in
API_HOST=api.buildtheproof.in
MAIL_HOST=mail.buildtheproof.in
COOKIE_DOMAIN=.buildtheproof.in

POSTGRES_PASSWORD=$(openssl rand -hex 24)

S3_BUCKET=$BUCKET
S3_REGION=ap-southeast-2
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=

MAIL_UI_AUTH=admin:$(openssl rand -hex 12)

CONTACT_EMAIL=contact@buildtheproof.in
SMTP_FROM=Build The Proof <no-reply@buildtheproof.in>
SMTP_HOST=smtp.resend.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=resend
SMTP_PASSWORD=$RESEND_KEY

GOOGLE_CLIENT_ID=
EOF

cat > backend.env <<EOF
JWT_ACCESS_SECRET=$(openssl rand -hex 32)
JWT_REFRESH_SECRET=$(openssl rand -hex 32)
TWO_FACTOR_KEY=$(openssl rand -hex 32)
GOOGLE_CALLBACK_URL=https://api.buildtheproof.in/api/v1/auth/google/callback
EOF

chmod 600 .env backend.env
unset RESEND_KEY
```

Notes:
- `backend.env` is intentionally only four lines. `compose.yml` and `compose.vps.yml` supply the database URL, CORS,
  cookie domain, storage and email settings.
- **Never change `TWO_FACTOR_KEY` later** (it encrypts users' authenticator secrets). Back up `.env` and `backend.env`
  somewhere private, because losing them means losing those secrets.
- Keep the files out of git (they are ignored) and never paste them into chat or tickets.
- Read your Mailpit login later with `grep MAIL_UI_AUTH .env`.

### Check that the instance can use the bucket

```bash
docker run --rm amazon/aws-cli s3 ls "s3://$BUCKET" --region ap-southeast-2
```

No error (empty output is fine) means the IAM role and hop limit are right. `Unable to locate credentials` means
step 3.3 (role attach or hop limit 2) is missing. `AccessDenied` means the policy's bucket name is wrong.

---

## Part 7. Start

```bash
echo "alias bp='docker compose -f /srv/buildtheproof/deployment/compose.yml -f /srv/buildtheproof/deployment/compose.vps.yml'" >> ~/.bashrc
source ~/.bashrc

cd /srv/buildtheproof/deployment
bp config --quiet            # prints nothing when everything is set
bp up -d --build             # first build takes 5 to 15 minutes
bp ps
curl https://api.buildtheproof.in/health/ready      # {"status":"ok","postgres":"ok"}
```

Expected `bp ps`: `migrate` exited (0), all other services running. If something fails:

```bash
bp logs --tail 80 migrate backend proxy
```

| Symptom | Cause and fix |
|---|---|
| `pull access denied for minio/minio` | You are on the old compose file. `git pull` the S3 version. |
| Build killed / out of memory | Swap missing (Part 5). Build one at a time: `bp build public`, then `bp up -d`. |
| Browser certificate error | DNS not pointing at `13.238.90.54`, or port 80/443 closed in the security group. Check `bp logs proxy`. |
| `backend` restarting | `bp logs backend`. Usually identical JWT secrets or a bad `.env` value. |
| `migrate` fails | `bp logs migrate`. A wrong `POSTGRES_PASSWORD` against an old volume. |

---

## Part 8. Test it

1. `https://buildtheproof.in` loads with a valid certificate.
2. Sign up as a **builder** and a **company** (the builder portal is `https://builder.buildtheproof.in`, the company
   portal `https://company.buildtheproof.in`).
3. Create a proof and **upload an image**. Success proves S3, CORS and the role.
   - Browser console CORS error: fix the bucket CORS (3.2).
   - `bp logs backend` shows `AccessDenied` or credentials errors: fix 3.3.
4. Trigger a password reset. The email should arrive from Resend. If not: `bp logs backend`, and check the domain
   is **Verified** in Resend and `SMTP_FROM` uses `@buildtheproof.in`.
5. `sudo reboot`, wait two minutes, and confirm the site returns by itself.

Do not run the demo seed on this server.

---

## Part 9. Day-to-day

```bash
bp ps                         # status
bp logs -f backend            # logs (backend, public, builder, company, proxy, postgres, mailpit)
bp restart backend
cd /srv/buildtheproof && git pull && cd deployment && bp up -d --build --remove-orphans     # update
docker system df ; docker image prune -f                                                     # disk
```

Cap Docker logs so the disk does not fill:

```bash
sudo tee /etc/docker/daemon.json <<'EOF'
{ "log-driver": "json-file", "log-opts": { "max-size": "20m", "max-file": "5" } }
EOF
sudo systemctl restart docker && cd /srv/buildtheproof/deployment && bp up -d --force-recreate
```

If you change a hostname, rebuild with `bp up -d --build` (the `NEXT_PUBLIC_*` values are compiled into the apps).
Run exactly **one** backend container.

---

## Part 10. Backups (do this before real users)

The database is the only thing on the server that matters. Uploads are already in S3 (versioned).

```bash
# Nightly database dump kept on the server (7 days)
sudo mkdir -p /srv/backups && sudo chown ubuntu:ubuntu /srv/backups
( crontab -l 2>/dev/null; echo '15 2 * * * cd /srv/buildtheproof/deployment && docker compose -f compose.yml -f compose.vps.yml exec -T postgres pg_dump -U build_proof -d build_proof --format=custom --no-owner --no-acl > /srv/backups/bp-$(date +\%F).dump && find /srv/backups -name "bp-*.dump" -mtime +7 -delete' ) | crontab -
```

A dump on the same disk does not survive losing the instance. Also do at least one of these:
- Create a **second private bucket** (for example `buildtheproof-backups-7f3a9c`), extend the IAM policy with
  `s3:PutObject` on it, install the AWS CLI (`sudo snap install aws-cli --classic`) and copy dumps with
  `aws s3 cp /srv/backups/bp-$(date +%F).dump s3://buildtheproof-backups-7f3a9c/`.
- Turn on **EC2 > Lifecycle Manager** daily EBS snapshots (7 to 14 days).

**Test a restore once** into a throwaway container before you rely on it:

```bash
docker run -d --name restore-test --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine
sleep 8
cat /srv/backups/bp-YYYY-MM-DD.dump | docker exec -i restore-test pg_restore -U postgres -d postgres --no-owner --no-acl
docker exec restore-test psql -U postgres -c "select count(*) from users;"
docker rm -f restore-test
```

---

## Hard rules

- **Never** run `docker compose down -v` or `docker volume prune`. They delete the database and HTTPS certificates.
- **Never** commit `.env`, `backend.env`, or `.pem` files, and never paste their contents into chat.
- **Never** run seeds, `prisma db push` or the backend test suite against this server.
- Only ports 22 (your IP), 80, 443 and UDP 443 are open. Do not open 5432 or 4000.
- Keep your `.pem` key backed up outside the server.

## Checklist

- [ ] Instance, security group, Elastic IP
- [ ] DNS A records (root, builder, company, api, mail) resolve to `13.238.90.54`, no AAAA/CAA problems
- [ ] S3 bucket: private, CORS set, IAM role attached, hop limit 2, `aws s3 ls` test passed
- [ ] Resend domain verified, API key created
- [ ] Latest code (S3 compose) pulled on the server
- [ ] `.env` and `backend.env` generated on the server
- [ ] `bp up -d --build` done, `/health/ready` OK
- [ ] Signup, image upload and password-reset email all work
- [ ] Backups scheduled and a restore tested
