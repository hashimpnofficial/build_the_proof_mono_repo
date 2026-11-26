# Build The Proof

To deploy, follow [deployment/DEPLOY-EC2.md](deployment/DEPLOY-EC2.md): one EC2 instance running everything with Docker Compose (Postgres, the API, the three Next.js apps, Caddy HTTPS), private S3 uploads, Resend email, and automatic deploys from GitHub Actions after CI passes on `main`.

Four applications make up this workspace: `backend` (Express/Prisma/PostgreSQL, port 4000), `public` (Next.js, 5001), `proof-builder` (Next.js, 5002), and `company` (Next.js, 5005). Private S3 storage and an SMTP outbox support the API. Historical Firebase instructions are obsolete.

Use Node 22 and PostgreSQL 16. Run `npm ci` inside each repository, configure its example environment, then use `npm run dev`. See [deployment instructions](deployment/README.md) and [the readiness release guide](deployment/READINESS.md).

Run lint, typecheck, and real production builds in every repository. Run `npm test` in backend (Docker required for disposable integration databases) and in builder/company for browser session-client regressions. Run production dependency audits separately. Backend tests discard inherited DATABASE_URL and block non-loopback connections. Never point tests at an existing database.

Each application retains its own package lock. The root production workflow runs the checks and deploys `main` to EC2; original app repositories remain intact. Historical verification in deployment/VERIFICATION.md describes an earlier revision; saved audit files are not fresh verification. The readiness session migration deliberately requires one new sign-in for existing users.
