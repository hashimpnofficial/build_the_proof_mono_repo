# Visual checks

These captures use browser-only fixtures. They are verification artifacts, not production demo data.

All nine pages were checked at 1440, 1024 and 390 pixels. Desktop and mobile captures are named after their route and viewport width. `workspace-browser.mjs` exports `checkWorkspace(page)` for a Playwright page connected to http://localhost:5005. It checks rendering, overflow, candidate review, job draft saving, message sending and mobile navigation.

Backend tests independently exercise real PostgreSQL in a disposable Docker container, including concurrent sends, company isolation, saved-profile privacy, proof ownership and challenge lifecycle.

Run the apps using their normal start scripts after building. Candidate app: 5002; company: 5005; public: 5001. Candidate submission and public career captures are also included.

Latest fresh Playwright run: see `playwright-verification.md` and `playwright-verification.json`. The expanded harness also checks application stage/notes, keyboard focus restoration, saved talent CSV/removal, notification preferences and challenge drafts.
