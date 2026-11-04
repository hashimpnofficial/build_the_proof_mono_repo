# BuildTheProof: from a new EC2 instance to production

This runbook deploys the backend, public website, company app, proof builder,
PostgreSQL 16, and Caddy. Docker images go to **ECR**. Uploaded images and files
go to a **private S3 bucket**. A second S3 bucket holds release configuration and
encrypted database backups. Production builds run in GitHub Actions.

The supplied infrastructure and scripts are ready for validation and deployment;
reading this guide does not create AWS resources. Hosted acceptance checks below
must be completed after the first release. This is a fresh-database deployment.

## 1. Choose the server

Use these initial settings:

| Setting | Selection |
| --- | --- |
| AWS region | Mumbai, `ap-south-1` |
| EC2 instance | **`t3.large`** |
| CPU | **2 vCPUs** |
| Memory | **8 GiB RAM** |
| Purchase option | Linux On-Demand |
| Operating system | Canonical Ubuntu Server 24.04 LTS, x86_64 |
| CPU credits | Unlimited; monitor balance and surplus charges |
| System disk | 30 GiB encrypted gp3 |
| Data disk | 80 GiB encrypted gp3, retained separately from EC2 |
| Database | PostgreSQL 16 on the same server |
| Administration | AWS Systems Manager Session Manager |

This is an initial recommendation for the four app processes and PostgreSQL,
not a capacity guarantee. Use CI for builds. Measure memory, CPU credits, disk,
latency and database connections after launch. The template also allows
`t3.xlarge` (4 vCPUs / 16 GiB) if measurement shows additional capacity is needed.
Reassess the instance family if CPU usage is sustained rather than bursty.

Verify specs in [AWS T3 documentation](https://aws.amazon.com/ec2/instance-types/t3/).
Estimate **Mumbai** costs with the [AWS Pricing Calculator](https://calculator.aws/),
including EBS, public IPv4, S3, ECR, traffic, logs and possible CPU-credit charges.
The US East price on the T3 overview page is not a Mumbai estimate.

Production URLs:

| Service | URL |
| --- | --- |
| Public website | https://buildtheproof.in |
| Company | https://company.buildtheproof.in |
| Proof builder | https://proof-builder.buildtheproof.in |

> **Check before releasing:** production currently serves the Proof Builder at `https://builder.buildtheproof.in`, not the `proof-builder` host written here and in `render-config.py`, `build-release.sh`, `deploy.sh`, `generate-template.py`, `cloudformation.json`, `deployment/.env.example` and `.github/workflows/production.yml`. A release built from these files may not allow the real builder origin in `CORS_ORIGINS`. Confirm which host is correct and change them all together (finding BTP-QA-054).

| API | https://api.buildtheproof.in/api/v1 |

## 2. Prepare and publish the monorepo (your computer)

**If you received the prepared `buildtheproof-monorepo` folder, it already has
one root `.git` and all four app histories. Skip the importer commands, open that
folder, review it, and continue with Git identity/remote setup below.** The
original app `.git` directories remain in the original workspace. Do not run
the importer from inside the prepared monorepo.

Requirements: Git, Python 3.10+, a GitHub account, and a private GitHub repository.
The app repositories contain working changes. The importer retains their HEAD
histories and copies the current code without changing the originals.

From the original workspace in PowerShell:

```powershell
python scripts/create-monorepo.py
cd buildtheproof-monorepo
git status
git log --oneline -8
```

If an imported history contains a known environment-secret filename, the importer
stops. Review and sanitize that history before publishing. It also refuses an
existing destination; do not delete your source repositories to resolve that.

Review the imported files and run your repository secret scanner before pushing.
Do not include real `.env` files, `production-config.json`, AWS credentials,
private recovery keys, caches or dependencies. Root CI replaces standalone
nested workflows in the imported snapshot; each app retains its own lockfile.

Create a private GitHub repository named `buildtheproof`, then run:

```powershell
git config user.name "YOUR_GIT_NAME"
git config user.email "YOUR_GIT_EMAIL"
git remote add origin https://github.com/YOUR_GITHUB_OWNER/buildtheproof.git
git push -u origin main
```

The first workflow may fail at publishing because AWS repository variables are
not configured yet. Configure them in step 9, then rerun the workflow against
`main`. Pull requests perform validation and image builds without deploying.

## 3. Prepare the recovery key and launch inputs (your computer)

Download `age` and `age-keygen` for your operating system from the
[official age releases](https://github.com/FiloSottile/age/releases).

Generate the key **outside the codebase**:

```powershell
age-keygen.exe -o "$env:USERPROFILE/buildtheproof-recovery.key"
```

Record the displayed **public recipient**, which starts with `age1`. Keep the
private file offline with a protected recovery copy. Do not upload the private
identity to the production server or paste it into GitHub/CloudFormation.

Have these launch inputs ready:

- GitHub owner and repository name.
- Public `age1...` recipient.
- Alert email address.
- DNS access for `buildtheproof.in`.
- SMTP host, port, username/password, verified sender and contact address.
- Optional Google web-client credentials.

If this AWS account already has a GitHub OIDC provider, copy its ARN from
**IAM → Identity providers → token.actions.githubusercontent.com**. Otherwise
leave the template's existing-provider parameter empty.

## 4. Launch EC2 and infrastructure (AWS Console)

1. Sign in with an identity allowed to provision EC2, networking, IAM, ECR, S3,
   Systems Manager, SNS, CloudWatch and CloudFormation.
2. Select **Asia Pacific (Mumbai), ap-south-1**.
3. Open **CloudFormation → Create stack → With new resources**.
4. Choose **Upload a template file** and upload
   `deployment/aws/cloudformation.json` from the monorepo.
5. Name the stack **`buildtheproof-prod`**.
6. Enter `GitHubOwner`, `GitHubRepository`, `AlertEmail`, and `AgeRecipient`.
7. Keep `InstanceType=t3.large` and the supplied Ubuntu AMI parameter.
8. Enter `ExistingGitHubOidcProviderArn` only when that provider already exists.
9. Acknowledge creation of IAM resources and create the stack.
10. Wait for **CREATE_COMPLETE**. The bootstrap wait condition confirms host
    installation and disk mounting completed, not application deployment.

The template creates a dedicated VPC/public subnet, an instance role, EC2,
Elastic IP, data volume, seven ECR repositories, private uploads/operations
buckets, alarms and an email notification subscription. Only TCP 80/443 and
UDP 443 are inbound; SSH and app/database ports are not opened.

Confirm the SNS subscription using the email AWS sends you. Unconfirmed
subscriptions do not deliver alerts.

Copy these values from the stack's **Outputs**:

| Output | Used for |
| --- | --- |
| `InstanceId` | GitHub deployment target |
| `ElasticIp` | Four web DNS records |
| `DataVolumeId` | Persistent-storage recovery |
| `UploadsBucket` | App file storage |
| `OperationsBucket` | Releases and encrypted backups |
| `EcrRegistry` | GitHub image publication |
| `DeployRoleArn` | GitHub OIDC |
| `AlertTopicArn` | Operational notifications |

Do not provision a second copy with the same resource names. Retained buckets,
ECR repositories and volumes must be deliberately imported/reused during recovery.
See [CloudFormation stack creation](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cfn-console-create-stack.html).

## 5. Verify the new server (EC2 Session Manager)

Open **EC2 → Instances → buildtheproof-prod → Connect → Session Manager**.
Your administrator identity also needs permission to start an SSM session.

Run these commands in the **EC2 Linux terminal**:

```bash
sudo test -f /etc/buildtheproof/bootstrap.complete
sudo docker version
sudo docker compose version
aws --version
free -h
lsblk -f
df -h
sudo systemctl status buildtheproof-firewall.service --no-pager
```

Expected: Docker works, Compose is **2.33.1 or newer**, approximately 8 GiB memory
is available, and the 80-GiB data disk is mounted at `/srv/buildtheproof`.
The application service starts only after the first successful release.

The disk is matched by its EBS serial, not by an assumed NVMe device number.
Bootstrap refuses to format a volume with existing partitions/signatures.
Docker requires this mount before startup. PostgreSQL and Caddy use persistent
directories on it; Docker image layers are on the system disk.

If SSM is unavailable, check the attached instance profile, outbound HTTPS,
agent status, and `/var/log/cloud-init-output.log` through EC2 diagnostics.
If CloudFormation fails, inspect stack events before retrying; retained resources
may need reuse rather than another fresh stack.

## 6. Point the domains to EC2 (DNS provider)

Create or update these A records, using the **ElasticIp** output:

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | EC2 Elastic IP |
| A | `company` | EC2 Elastic IP |
| A | `proof-builder` | EC2 Elastic IP |
| A | `api` | EC2 Elastic IP |

Keep existing MX, SPF, DKIM and DMARC records. Identify conflicting web A/AAAA
records before changing them. If your DNS provider offers proxying, use DNS-only
for these records during initial certificate provisioning.

From **your computer**, verify all four names:

```powershell
Resolve-DnsName buildtheproof.in -Type A
Resolve-DnsName company.buildtheproof.in -Type A
Resolve-DnsName proof-builder.buildtheproof.in -Type A
Resolve-DnsName api.buildtheproof.in -Type A
```

Proceed when they resolve to the Elastic IP. Caddy requests real certificates
on first startup; HTTP/HTTPS must be reachable and any domain CAA records must
permit the configured ACME issuers.

## 7. Verify S3 and email (AWS Console / SMTP provider)

The uploads bucket is private, encrypted, versioned, and blocks public access.
Its CORS rule allows only:

```text
https://buildtheproof.in
https://company.buildtheproof.in
https://proof-builder.buildtheproof.in
```

It permits PUT/GET/HEAD, Content-Type and AWS upload headers, and exposes ETag.
The EC2 backend uses renewable role credentials. Browser uploads use presigned
URLs; the backend checks completion and authorization. Files remain private even
when the application authorizes an expiring public-proof download.

Do not change bucket permissions to public to fix a CORS or authorization error.
See [S3 CORS configuration](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ManageCorsUsing.html).

Configure the SMTP provider and verify SPF/DKIM/DMARC. Typical values are port
587 with `SMTP_SECURE=false` (STARTTLS), or 465 with `SMTP_SECURE=true`.
Production startup requires real SMTP configuration.

## 8. Store application secrets (AWS Console)

Use the structure in `deployment/aws/production-config.example.json`.
Prepare its values privately; do not commit the filled file.

Generate three separate random values on **your computer**:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run it once for the PostgreSQL password and separately for each JWT secret.
Access and refresh secrets must differ. Keep configuration values on one line.

Open **Systems Manager → Parameter Store → Create parameter**:

- Name: **`/buildtheproof/prod/config`**.
- Tier: **Standard**, provided the JSON is under 4 KiB.
- Type: **SecureString**.
- KMS key: the default **`alias/aws/ssm`**.
- Value: the completed JSON object from the example file.

Required keys: `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
`SMTP_HOST`, `SMTP_FROM`, and `CONTACT_EMAIL`. Fill SMTP authentication fields
as required by your provider. Leave Google values empty when OAuth is disabled.

Deployment generates raw Compose environment files with mode 0600. It preserves
literal `$`, quotes and backslashes and URL-encodes the database password.
It supplies the database hostname, production URLs, cookie domain
`.buildtheproof.in`, exact CORS origins, S3 bucket/region and proxy trust settings.
Do not put static AWS keys into this parameter.

For optional OAuth, register these authorized JavaScript origins:

```text
https://buildtheproof.in
https://company.buildtheproof.in
https://proof-builder.buildtheproof.in
```

Register this redirect URI:

```text
https://api.buildtheproof.in/api/v1/auth/google/callback
```

## 9. Configure automatic releases (GitHub)

Open the monorepo's **Settings → Secrets and variables → Actions → Variables**.
Create these **repository variables**, using CloudFormation outputs:

| Variable | Value |
| --- | --- |
| `AWS_DEPLOY_ROLE_ARN` | `DeployRoleArn` |
| `EC2_INSTANCE_ID` | `InstanceId` |
| `ECR_REGISTRY` | `EcrRegistry` |
| `OPERATIONS_BUCKET` | `OperationsBucket` |
| `GOOGLE_CLIENT_ID` | Optional public client ID; otherwise leave empty |

The region is fixed to Mumbai in this implementation. AWS account ID is included
in the ECR registry and role ARN; no separate AWS_ACCOUNT_ID variable is needed.

The Google ID must match the SSM configuration because it is compiled into the
frontend images. Deployment refuses inconsistent values. Changing a build-time
value requires a **new commit**, not republishing a previous SHA.

GitHub authenticates using OIDC. The role trust is restricted to this repository
and `refs/heads/main`. Do not create permanent AWS access-key secrets or add a
GitHub environment without adjusting the OIDC subject policy.
See [GitHub's AWS OIDC guide](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws).

Protect `main` with required checks for the infrastructure job, all four app-check
jobs, and the image-build job. Pull requests validate code and build images locally
in the runner. Successful `main` releases publish to ECR and deploy automatically.

## 10. Deploy the first release (GitHub Actions)

Open **Actions → Validate and deploy production → Run workflow → main**.

The workflow runs:

1. CloudFormation validation, deployment tests and ShellCheck.
2. Each app's lint, type checks, production build and dependency audit.
3. Existing backend integration tests using disposable Docker databases/storage,
   plus the company/builder tests.
4. Five application/migration image builds for linux/amd64.
5. PostgreSQL and Caddy image mirroring into ECR.
6. Publication under the commit SHA and a manifest of immutable image digests,
   migration hash and configuration checksums.
7. Upload of release configuration to S3; the manifest is uploaded last.
8. SSM invocation of the locked EC2 deployment script.

The EC2 script pulls images, retrieves secrets, validates configuration, starts
PostgreSQL, runs migrations once, and starts the apps/Caddy. Subsequent releases
pause app writes and take an encrypted backup before migrations. A changed
PostgreSQL password is refused because changing the container environment does
not rotate an existing database role password.

All seven container images are ECR digest-pinned in the manifest. Tagged releases
are retained for recovery. The workflow waits for container health and all four
HTTPS checks, takes a post-release backup, then records the active release.

An AWS SendCommand acknowledgment alone is not deployment success: the workflow
polls the actual command result. Review the job and **Systems Manager → Run Command**
output if it fails.

## 11. Verify production (your computer and browser)

In **PowerShell**, use `curl.exe`:

```powershell
curl.exe -fsS https://api.buildtheproof.in/health
curl.exe -fsS https://api.buildtheproof.in/health/ready
curl.exe -I https://buildtheproof.in
curl.exe -I https://company.buildtheproof.in
curl.exe -I https://proof-builder.buildtheproof.in
```

Expected: the API returns healthy JSON; frontend requests succeed or perform an
expected login redirect; all certificates are valid.

In the **EC2 terminal**, inspect the active release:

```bash
sudo bash -c 'cd /opt/buildtheproof/current && docker compose --env-file release.env -f compose.production.yml ps'
sudo bash -c 'cd /opt/buildtheproof/current && docker compose --env-file release.env -f compose.production.yml logs --tail 100 backend proxy'
sudo systemctl list-timers 'buildtheproof-*'
```

Complete the following browser checks before announcing launch:

- [ ] Register and sign in as a builder and company.
- [ ] Verify cross-domain redirects, cookies, refresh, logout and simultaneous tabs.
- [ ] Save a proof draft; upload an image and file to S3; reopen their authorized URLs.
- [ ] Publish a proof; verify public, unlisted and private access.
- [ ] Apply to a company and review the retained evidence as that company.
- [ ] Confirm unrelated users/companies cannot read private evidence.
- [ ] Test password recovery and team invitations with real delivered SMTP email.
- [ ] Test optional Google OAuth if configured.
- [ ] Confirm readiness and all frontend container health checks remain healthy.

## 12. Verify backups, monitoring and restart persistence

The first successful release takes an encrypted backup. Daily backups run around
02:00 UTC with a small randomized delay. S3 operations objects have 35-day
governance retention; backup lifecycle expiry is 40 days. Local staging copies are
removed after three days. The application role cannot bypass retention.

In the **EC2 terminal**:

```bash
sudo systemctl start buildtheproof-backup.service
sudo journalctl -u buildtheproof-backup.service --no-pager -n 30
sudo cat /srv/buildtheproof/last-backup-success
```

Verify the `.dump.age` and `.sha256` objects exist under the operations bucket's
`backups/` prefix. Schedule a monthly restore drill. Keep the private recovery key
off production: use a separate temporary Linux recovery machine with Docker, age,
jq and AWS CLI, authorized to read backups/releases and pull ECR images. Download
the archive, its checksum, the matching release manifest and restore script there.
Copy the private identity securely to that recovery machine only.

In the **recovery machine's Linux terminal**, from the downloaded files directory:

```bash
registry=$(jq -r .images.postgres manifest.json | cut -d/ -f1)
aws ecr get-login-password --region ap-south-1 | docker login --username AWS --password-stdin "$registry"
image=$(jq -r .images.postgres manifest.json)
docker pull "$image"
bash restore-check.sh YOUR_ARCHIVE.dump.age /path/to/private-recovery.key "$image"
```

The script restores with networking disabled and reports core table counts; it
never attaches production data volumes. Remove the recovery machine and its
temporary identity after the drill, keeping the protected offline recovery copy.

CloudWatch collects memory/disk metrics and container logs with 30-day retention.
A minute timer reports readiness, backup age, container restart count, exhausted
email count and pending-email age. Alarms notify the confirmed SNS email for
readiness, backup age >26 hours, exhausted email, pending email >5 minutes, repeated
restarts, disk >=80%, memory >=85%, EC2 status failures and CPU-credit issues.
Read-route latency and HTTP error-rate dashboards can be added using the existing
backend JSON logs after sufficient traffic is available.

After saving a real test record and file, reboot EC2 during an announced brief
interruption. Recheck HTTPS, sessions as appropriate, the database record, the
uploaded file, and certificates. The data volume must be mounted before Docker
starts. Do not announce production until a restore drill and reboot check pass.

## 13. Subsequent releases and recovery

Use pull requests into `main`. Successful changes automatically release the whole
application. CI and a host lock serialize deployment; brief interruptions are
expected while writes are paused and containers change.

Failed validation does not deploy. Failed migrations do not start the new apps.
If old/new migration hashes are identical, the failure handler can restore the
previous image set. If hashes differ, it stops apps and keeps
`/etc/buildtheproof/maintenance` in place instead of starting potentially incompatible
code. A reboot will not start the application service while this flag exists.

For a schema-compatible manual rollback, in the **EC2 terminal**:

```bash
sudo bash -c 'previous=$(readlink -f /opt/buildtheproof/previous); test -n "$previous"; test ! -e /etc/buildtheproof/maintenance; diff <(jq -r .schema_hash /opt/buildtheproof/current/manifest.json) <(jq -r .schema_hash "$previous/manifest.json"); bash "$previous/scripts/deploy.sh" "$(basename "$previous")"'
```

For a migration-changing failure:

1. Keep maintenance in place and inspect the migration and SSM output.
2. Verify the pre-release backup in an isolated database.
3. Choose a compatible fix, or restore the backup into a **separate new** data
   directory/database during maintenance. Never overwrite the only data copy.
4. Reconcile the database state and `_prisma_migrations`; do not blindly rerun or
   mark a failed migration complete.
5. Point the release at the verified database and run the matching application.
6. Remove maintenance only after schema compatibility is established, then repeat
   the live checks and take a new backup.

Retain the old EBS volume, S3 buckets and release manifest during infrastructure
recovery. An EC2 replacement must attach the retained data volume in the same AZ
and restore the recorded configuration/current-release metadata; do not run the
fresh-deployment sequence against an existing database without this recovery step.

Never run production demo seeds, `prisma db push`, or `docker compose down -v`.
Changing the database password requires an explicit role-password rotation and
matching configuration change. Ordinary SMTP/secret changes require a new commit
to create a new immutable release.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Stack bootstrap fails | Stack events, cloud-init log, outbound internet, expected EBS serial, existing OIDC provider |
| SSM cannot connect | Instance profile, agent, outbound HTTPS, administrator session permissions |
| GitHub AWS authentication fails | Exact owner/repository/main OIDC subject and deployment-role variable |
| ECR image publishing fails | Registry variable, repository existence, role policy; use a new SHA for changed build inputs |
| HTTPS fails | Four DNS records, conflicting AAAA/CAA records, Elastic IP, inbound 80/443, Caddy logs |
| Browser login fails | Exact origins, `.buildtheproof.in` cookie domain, HTTPS, frontend build URLs |
| S3 upload fails | Bucket CORS, required upload headers, backend role, metadata firewall and instance hop limit |
| Migration fails | Migration container logs, readiness schema checks, pre-release backup; keep maintenance |
| Email is not delivered | Provider credentials/sender verification, SMTP ports, outbox alarms; never log token-containing bodies |
| Disk fills | Both disks, CloudWatch alarms, retained releases/images; preserve current/previous manifests and database |

## Local validation commands

Run from the **monorepo root** on a machine with Python, Docker and ShellCheck:

```bash
python3 deployment/aws/generate-template.py --check
python3 -m unittest discover -s deployment/aws/tests -v
python3 deployment/aws/scripts/validate-compose.py
cfn-lint deployment/aws/cloudformation.json
shellcheck deployment/aws/scripts/*.sh
```

To regenerate the uploadable template after changing its generator/bootstrap:

```bash
python3 deployment/aws/generate-template.py
```

Run each app's lint/typecheck/build, backend/company/builder tests, and production
dependency audits. Backend tests discard inherited database URLs and require
disposable Docker dependencies. Treat local results separately from the required
real AWS/S3/SMTP/browser verification above.
