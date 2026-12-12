# Proof Builder UI: match the new mockups

## Context
You supplied 9 mockups (in `Downloads`) and want the signed-in Proof Builder app (`proof-builder/`, port 5002) to look like them, checked in a real browser. The pages already work with real data. This is a visual rebuild of 7 pages and the sidebar, plus a small backend change so the cards can show details that are already stored.

**You decided**
- Home and My Proofs follow the icon-rail mockups: `new dashboard 1.png` and `proof builder 2.png`. `dashboard 1.png` and `my proof 2.png` are used only for the wide sidebar and top bar.
- The sidebar has both modes. The toggle switches slim rail ↔ wide labelled sidebar, and the choice is remembered.
- Send stored fields to the pages and skip what doesn't exist. No migration and no fake numbers.

**Success:** each page matches its mockup side by side at desktop width, works at 1024 and 390 px, and loses no current feature.

## Approaches considered
1. **Rebuild the 7 pages with Astryx components and a custom theme (chosen).** `proof-builder/.claude/CLAUDE.md` requires Astryx for UI work. It is installed, but no file uses it yet. Data loading and page logic stay as they are.
2. Restyle the existing CSS only: smaller, but goes against that project rule and adds to about 2,100 lines of hand-written CSS.
3. Move the whole app to Astryx: too large, and the proof editor, messages and login have no mockups.

## What will differ from the images (please check)
| In the image | What I'll build |
|---|---|
| Likes | Left out. Saved proofs show real views and saves |
| "Featured" job / challenge | Jobs: left out. Challenge banner shows the live challenge closing soonest, labelled "Closing soon" |
| Job duration ("3 months") | Closing date. The Duration filter becomes Experience level |
| Community Roles category | Left out (no such job type). Hackathons links to Challenges |
| "Showing 24 opportunities" | Number loaded so far, with "+" when there are more |
| Settings: Applications, Bookmarks | Left out (no settings exist). Two-factor sign-in, missing from the image, stays |
| Phone country picker | One phone field, because the number is stored as one value |
| Promo card in the sidebar | Left out (you removed it in November, and the mockups disagree). "Need help?" is included |
| Company logos and photos | Real uploaded images, with a neutral placeholder if none |

Home also loses "Continue working", the live-challenge cards and the profile-strength strip, as in the mockup. My Proofs, the dot on "Take a challenge" and the "Complete profile" shortcut cover them.

## Plan

### 0. Set up
- Branch `feat/builder-mockup-ui` from `origin/main` (the current branch is already merged). Keep your other uncommitted files untouched.
- Commit only `proof-builder/package.json` and its lockfile from the pending Astryx install. The Docker build needs both. Leave `company/` and `public/` alone.
- Save this design to `docs/superpowers/specs/2026-12-12-builder-mockup-ui-design.md` and copy the 7 target mockups to `reference_images/proof_builder/`.
- Start Docker Desktop (currently stopped) and the local demo, following `qa/README.md`. Take "before" screenshots.

### 1. Astryx foundation
- `app/globals.css`: put the `@layer reset, theme, base, astryx-base, astryx-theme, components, utilities;` line **above** the Tailwind import, then the Astryx imports. If it goes below, Astryx's reset silently overrides every utility class.
- Create a `proof-builder` theme with the Astryx theme editor (`--like neutral`), wire it with `astryx theme add`, and wrap the app in `<Theme>` in light mode only. Accent is about `#0062ff` (sampled from the mockups), with navy headings, pale-blue chips, and 12–20 px corners.
- Font: self-host Figtree (open licence), the closest match I know to the mockup lettering. Caveat, already in the app, covers the handwritten notes.
- Map the old colour variables to the theme inside the app shell only, so pages without mockups use the same blue. **Don't edit `canvas.css`**: a test requires it to be identical to the company app's copy.
- Run Astryx's foundation smoke test, then check that login, the proof editor and messages haven't shifted.

### 2. Backend: send stored fields (`backend/src/modules/`)
Write or update tests first.
- `opportunity/opportunity-public.mapper.ts`: add `description` and `headcount` to list items (both are already public on the detail page). Update the exact-fields test and `docs/api/opportunities.md`.
- `application/application.{repository,mapper,controller}.ts`: for builders, add job `type`, `workMode`, `location` and the company `logoUrl`. This needs `office` in the query and the file service for logo links. The company-side response must not change.
- `workspace/bookmarks.routes.ts`: add per-type `counts`, newest/oldest order, and card facts. Proofs: views, saves, created date. Jobs: type, work mode, location, openings, deadline. Challenges: dates, cover. Counts must use the same visibility rules as the list.
- Mirror the additions in `proof-builder/types/index.ts`. All changes only add fields, so deploy the backend first.

### 3. Shell (`components/layout/portal-shell.tsx`, `lib/navigation.ts`)
- Astryx `AppShell` + `SideNav`, with collapse controlled by the existing `readSidebarMode` / `writeSidebarMode`.
- **Slim:** toggle, round +, icons with tooltips; settings, bell and avatar below. Search bar on every page except Home and My Proofs.
- **Wide:** logo, labelled links, Need help, name and Sign out. Top bar with search, bell and name menu.
- Keep Explore, Messages and Profile in the menu, unread polling, sign-out errors, the skip link and the mobile drawer. The "Recent proofs" panel goes, since the wide sidebar replaces it.

### 4. Shared pieces (new `components/portal/ui/`)
`PageHero` (title with blue accent, artwork and handwritten-note slots), `CtaBanner`, `StatTile`, `RecordCard` (image, badges, chips, facts, actions), `FilterBar`, `StageTrack`. Artwork is original SVG in `public/art/`. `PageHero` replaces `Banner`, so Explore and Notifications pick up the new look too.

### 5. Pages, one at a time, each compared with its mockup before the next
Split the one-line components in `live-pages.tsx` into one file per page. Keep `useCollection`, `useBookmarks`, `State`, `More` and `ProofCardMenu`.

| Page | Mockup | Main points |
|---|---|---|
| Home | `new dashboard 1` | Gradient hero, search, 8 shortcuts (`builderShortcuts`), Explore proofs with category chips and 5 columns × 4 rows; reuses `ExploreCard` |
| My Proofs | `proof builder 2` | "Your work. Your proof." hero, search, status and sort, 4-column cards with the existing menu |
| Challenges | `challanges 4` | Tabs, Filter menu (domain, format), dark spotlight banner, Active and Upcoming sections, Notify me. Keep invitations, Joined and a Past section so nothing disappears |
| Opportunities | `oppurtunities 5` | Category cards, filters, row cards with logo, Apply Now, save |
| Applications | `my applications 6` | Count tiles, tabs, 5-step track dated from `stageEvents`. Keep My challenges; show Hired when there are any |
| Bookmarks | `bookmarks 7` | All / Opportunities / Saved Proofs / Challenges with counts, sort, row cards. Keep the `?saveProof=` prompt |
| Settings | `settings 8` | Section list with icons; Account page with one Save, three-field password row, instant visibility switches, Deactivate/Delete opening the existing type-to-confirm form. Email still changes through its verified flow |

Application grouping goes in a small tested helper, `lib/application-groups.ts`: In progress = Applied + Under review; Shortlisted = Shortlisted + Interview; Hired, Not selected and Withdrawn stand alone.

Every page keeps its loading, empty and error states, with skeletons reshaped to the new layouts. Detail pages, the proof editor, messages, profile and login keep their layout.

### 6. Clean up
Remove CSS and components nothing uses any more. Update browser tests that check the old shell, dashboard and settings (`canva-redesign`, `settings-profile`, `regression`, `skeleton`), keeping what each test protects.

## Verification
1. **Code checks:** lint, typecheck, test and build in `proof-builder`; lint, typecheck and test in `backend`; `npm test` in `company` (shared-file tests); `astryx doctor --built <dir>`.
2. **Playwright (`qa/`):** full suite, plus a new `builder-mockup.spec.mjs` covering:
   - sidebar toggle, saved choice and keyboard use
   - filters, tabs and counts; save/unsave; Notify me
   - settings save, and the delete dialog opening **without** confirming it
   - no sideways scrolling at 1440, 1024 and 390 px, and no accessibility violations
3. **Your Chrome (Claude in Chrome):** sign in to the local demo as `builder1@demo.test`, open all 7 pages in both sidebar modes at each mockup's width, compare side by side and fix differences. Repeat with `builder30@demo.test` for empty pages, and check the console for errors. If the extension isn't connected, I'll use Playwright and tell you.
4. **Report:** before/after screenshots per page and anything that still differs.

Commits stay local. I won't push, open a pull request or deploy until you ask.
