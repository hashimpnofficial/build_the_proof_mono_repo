# Live demo verification

`results.json` records **270 passed browser assertions**, covering the company, builder and public apps plus empty accounts and cross-app mutations. Normal tests used real API responses with no route interception.

- Desktop 1440px, tablet 900px, phone 390px.
- 49 successful screenshots: images loaded, no document overflow, no unexpected failed requests or uncaught browser exceptions.
- Proof and public directory pagination, status filters, all three saved-item lists, proof save/remove persistence.
- Application with attached verified proof, challenge snapshot submission, builder message received by company, company reply and company submission visibility.
- Backend stopped for a genuine outage check: visible error/retry, zero fallback proof cards. Restart and retry restored 12 proof cards.
- Dedicated seed lifecycle check passed; real API visibility, authorization, pagination and concurrent bookmark checks passed.
- Public, proof-builder and company production builds passed. Backend typecheck and focused lint passed. Builder lint passed.
- 65 focused backend regression tests passed. The public build retains six pre-existing unused-code warnings.

Open the screenshots directly to inspect layouts. `verify-browser.mjs` exports a Playwright helper accepting `(page, password, stage, outputRoot)`. Stages are public, builder, company, empty and flows. The flows stage expects a fresh seeded account and creates real demo activity; it is not intended to run repeatedly on the same dataset.

Setup and accounts: `../../backend/prisma/demo/README.md`. Password remains in ignored `backend/.env.demo`.
