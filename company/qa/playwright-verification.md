# Playwright verification — 1 October 2026

## Final result

- Passed all nine company pages at 1440, 1024 and 390 pixels: 27 page checks.
- No horizontal document overflow, app error screen, JavaScript or console errors.
- No unexpected failed requests. Next.js prefetch requests cancelled by navigation are recorded separately in the JSON report.
- Refreshed 18 desktop/mobile screenshots in this directory. Visually inspected dashboard desktop, job editor mobile and talent mobile.
- Production build, lint and TypeScript checks passed after the fix.

## Interactions verified

1. Candidate profile drawer opens and closes.
2. Job draft saves with the MONTHLY salary period.
3. Message sends and appears in the conversation.
4. Mobile navigation opens and navigates to Find Talent.
5. Application stage and internal notes update.
6. Escape dismisses the application drawer and restores focus to Review candidate after table refresh.
7. Selected saved talent exports as CSV and can be removed.
8. Notification preferences send the selected value.
9. Four-step challenge editor saves a draft.

## Fix and test improvements

Application updates replace the table button during refresh. The drawer now restores focus using the replacement button's stable ID when the original element has been removed. Shared drawers also expose their title as an accessible dialog name.

Restarted the stale production server that served outdated JavaScript chunks. The reusable harness now detects the app error screen, captures fresh browser errors, cleans up its event listeners, and includes the additional workflows above.

## Scope

These checks run the actual production frontend with browser-only API fixtures. They verify rendering, browser interactions and request payloads; they do not establish live backend persistence, authorization or hosted database readiness. The hosted database was not modified. Candidate and public app checks from the earlier implementation were not repeated in this company verification run.

Harness: `workspace-browser.mjs`. Structured results: `playwright-verification.json`.
