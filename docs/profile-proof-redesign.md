# Reference-based builder profile and proof redesign

Implemented the company-facing pages using the user-supplied `Modern Talent Profile Dashboard.png` and `proof_page.png` references. This redesign uses the existing application components and icons. No 21st tools were used after the user's instruction to exclude them.

## Profile

`/company/builders/:builderId` now has a soft peach/blue hero, circular avatar, identity and introduction, three real count tiles, location/social links, and Save talent / Message actions. Proofs, Featured and About remain available. Wide, two-column desktop project cards replace the square grid, with titles, summaries, actual uploaded previews and evidence counts. Mobile uses a compact avatar/name row and a single project-card column. The Find Talent navigation item stays active on profile and proof routes.

## Proof

`/company/builders/:builderId/proofs/:proofId` replaces the profile's proof drawer with a full case-study page. It includes the builder identity sidebar, recorded dates/role/tools, project heading and skills, multi-image gallery, recorded outcomes, overview/goals and process notes. Share copies the authenticated review URL; Save talent and Message use the existing company APIs. Public portfolio links appear only for current proofs whose builder profile is PUBLIC.

The content comes from the actual proof payload. The numeric project metrics pictured in the references are not populated with invented values; uploaded screenshots retain their original visual content, and the result section displays the builder's stored outcomes. Missing optional fields do not create fake metrics or process steps.

Submitted application/challenge cards open the same case-study layout with a `snapshot=1` frontend flag and the original review parameters. The authorized context API supplies the submission snapshot; Back to profile retains those parameters. Current/private proof content cannot be substituted for an unrelated snapshot. Viewer accounts retain read-only controls.

## Verification and evidence

Company lint, type checking and production compilation passed. All five existing company session tests passed. The two new reference-layout scenarios verify direct navigation and reload, real project counts, clipboard sharing, keyboard gallery navigation/focus, snapshot navigation, unrelated proofs, viewer controls and company-only public-link visibility. The route sweep now includes 42 routes, including the new case-study page.

The final combined Playwright run passed all 12 scenarios in 2.7 minutes, with no skipped or flaky tests. All 42 audited routes (11 public, 14 builder and 17 company) had zero WCAG 2 A/AA axe violations, uncaught page errors or HTTP 5xx responses. The upload scenario verifies multiple images through builder, company and a separate public-review tab in the same browser context.

Screenshots were captured and visually inspected at desktop and mobile widths. The reference-specific sweep covers 1536, 900, 390 and 360px; the main route sweep retains 1440, 900, 390 and 360px checks. Visual review corrected the Message button hover contrast and the decorative hero's layering over mobile biography text.

- [Profile desktop](../qa/test-results/screenshots/redesign-profile-1536.png)
- [Profile mobile](../qa/test-results/screenshots/redesign-profile-390.png)
- [Proof desktop](../qa/test-results/screenshots/redesign-proof-1536.png)
- [Proof mobile](../qa/test-results/screenshots/redesign-proof-390.png)
- [Submitted snapshot mobile](../qa/test-results/screenshots/redesign-submitted-proof-390.png)

Use [qa/README.md](../qa/README.md) for local setup and rerun commands. Generated browser reports and screenshots are available in this checkout and as CI artifacts. Backend authorization and storage contracts are unchanged by this redesign; no migration or hosted deployment is required for these frontend changes.
