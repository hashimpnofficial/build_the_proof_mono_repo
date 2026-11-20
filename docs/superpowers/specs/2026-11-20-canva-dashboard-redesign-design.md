# Canva-style redesign: builder + company dashboards, sidebars, forms

## Context
The user wants both signed-in dashboards (proof-builder `/user/dashboard`, company `/company/dashboard`) to feel like Canva's home (`Downloads/www.canva.com_(Nest Hub Max).png`): calm, light, easy to scan, clear cards, a lighter sidebar. Pain points they named (all four): too many blocks to scan, sidebar too heavy, cards/colours hard to see, inconsistent look between the apps. They also asked for cleaner, more accessible **forms** (inputs, labels).

What I saw live (builder.buildtheproof.in, signed in) and in code:
- Builder home stacks 6 blocks: hero, inline-styled Profile Strength card (`live-pages.tsx:58-89`), 4 pastel stat tiles all "0", Live-now strip, 5 quick-link cards, recent work. Sidebar: 9 links + promo card + help card.
- Company home: big gradient banner + RibbonArt, 4 coloured stat cards, 4 tinted action tiles, recent opportunities. Sidebar: up to 11 links, company switcher, "Hire. Build. Grow." panel, Sign out.
- Forms: labels mix Title Case / sentence case and weights (`.field label` 13px/750 vs plain labels in settings), long placeholders, one Save button per field on Settings, proof editor shows Publish from step 1 and splits Next away from the other actions. Note: production looks a little behind local code (it still shows a raw "Choose File" input), so work targets local code.
- Two apps already differ: Inter + lucide + `#1a73e8` (builder) vs Geist + Phosphor + `#0066e8` (company).

**Decisions made by the user:** both dashboards, same design language · keep our blue (no Canva purple) · approach 1: restyle in place, no new libraries · sidebar = icon rail that expands to a labelled sidebar, choice remembered.

## Approaches considered
1. **Restyle in place (chosen).** Same design layer copied into each app's CSS, rebuild the two shells and two dashboard homes, restyle shared form classes. Lowest risk, fits separate-package/separate-lock repo.
2. Shared `packages/ui`: cleaner reuse, but changes build/deploy of two independently deployed apps.
3. Tailwind/shadcn rewrite: highest risk, touches every page.

## What the real Canva home does (studied live in the user's Chrome)
- **Page = tinted backdrop + one floating white panel.** Page bg is near-white tinted (`rgb(252,251,254)`); all content sits in a single white panel with large rounded corners, inset ~8px from the top/right edges, beside the rail.
- **Rail** ~72px: toggle icon at top, round "+ Create" button, then icon-over-label items (labels ~12px); active item = soft tinted rounded square behind the icon + coloured label. Bell + avatar pinned at the bottom.
- **The toggle does not widen the rail** — the rail stays, and a ~250px secondary panel slides out next to it with contextual content (Invite people, Recent designs list, "See all", Trash at bottom). The main panel shifts right.
- **Hero:** soft gradient band (teal → lavender) at the top of the panel; centered title 40px / weight 500 / letter-spacing −1px with gradient text; pill chips (Home / Templates, 32px tall, 1px tinted border, active one tinted); search box 800×64, white, soft shadow, rounded, 14px text; row of ~48px coloured circle shortcuts with 13px labels, last one "More".
- **Sections:** heading 24px / 600 left, "See all" link right. Cards: **no border, no shadow** — the thumbnail sits in a light-grey rounded tile; title (14px, 600, one line, ellipsis) and one meta line (13px muted) sit *below* the tile, outside it. 6 per row at 1536px.
- **Loading:** a skeleton that mirrors the exact layout (circles, bars) instead of a spinner.

## Design language (identical in both apps)
New file `app/canvas.css` in **each** app, imported last in `app/layout.tsx` so it overrides older rules. Contents mirror each other exactly.
- **Colour tokens** (on `:root`): `--bg #f6f7f9` page, `--surface #fff`, `--border #e3e7ee`, `--border-strong #c9d1dc` (inputs, ≥3:1), `--text #111827`, `--muted #556070` (≥4.5:1 on white), `--primary #1a73e8` in both apps (company's `#0066e8` unified — my call), `--primary-soft #e8f0fe`. Hero gradient: soft blue → pale cyan → white (our blue, Canva shape). Shortcut circles use the four logo colours (blue/amber/green/red) + violet/cyan already in globals — my call, keeps blue as brand while making shortcuts distinguishable.
- **Shape/elevation:** cards radius 16, controls 10, pills 9999; shadow-1 `0 1px 2px rgba(16,24,40,.06)`, hover shadow-2 + border darken. No nested cards, no tinted card backgrounds for data.
- **Type:** Inter in both apps (copy `proof-builder/public/fonts` Inter files + `fonts.css` into company; replace Geist — my call for consistency). Page title 28/600, section 20/600, body 15–16, meta 13 muted. Sentence case everywhere.
- **Icons:** keep each app's library (company's `lib/icons.ts` Phosphor re-export stays); just normalise sizes (20 nav, 24 shortcuts) and stop using `weight="fill"` on non-active items.

## Shell (sidebar + top bar), both apps
Files: `proof-builder/components/layout/portal-shell.tsx`, `proof-builder/lib/navigation.ts`, `company/components/layout/portal-shell.tsx`.
- **Layout like Canva:** tinted page bg (`#f7f9fc`, blue-tinted) + main content in one white panel, radius 20, 8px inset, beside the sidebar. Top bar lives inside the panel.
- **Rail that expands (user's choice), adjusted to how Canva actually does it — flag for the user at approval:** rail 76px always visible (icon above 12px label, active = soft-blue rounded square + blue label). The toggle (lucide `PanelLeft`) at the top opens a 248px panel *next to* the rail holding the full labelled nav plus "Recent proofs" (builder) / "Recent roles" (company), max 6, "See all". Choice stored in `localStorage` key `btp.sidebar` (`"rail" | "open"`), wrapped in try/catch; default `rail`. `aria-expanded` on the toggle, `aria-current="page"` on active link. If the user prefers the simpler "rail widens to labelled sidebar", same storage/toggle, panel content becomes just the labelled nav.
- Bell + avatar move to the bottom of the rail (Canva) — top bar keeps only search on non-dashboard pages; dashboard has search in the hero.
- **Create button at top** (Canva's "+ Create"): builder → "Create proof" (`/user/proofs/new`); company → "Post a job" (only if `canRecruit`). Remove the now-duplicate nav items ("Create Proof"; company "Post a Job" and "Create Challenge" — the latter stays reachable from Challenges + dashboard shortcut).
- **Nav lists.** Builder: Home, My proofs, Challenges, Opportunities, Applications, Bookmarks, Messages; Settings pinned at bottom. Company: Home, Find talent, Opportunities, Challenges*, Applications, Saved talent*, Messages*, Company profile; Settings at bottom (* existing capability gates kept unchanged). "Dashboard" label → "Home" (route unchanged — my call).
- **Removed:** builder promo card + help card, company "Hire. Build. Grow." panel and sidebar Sign out. "Help & support" and "Sign out" move into the avatar menu (company already has Sign out there). Company switcher stays at the top; avatar-only in rail mode.
- **Top bar:** 64px, inside the white panel, search stays (same behaviour) on every page except the dashboard home. Mobile <1024px: rail hidden, top bar shows menu + bell + avatar, nav opens as a drawer; builder adopts company's existing `<dialog>` pattern.
- **Loading:** replace `ShellSkeleton` / dashboard skeletons with layout-shaped skeletons (rail circles, hero bars, shortcut circles, card tiles) like Canva's.
- Delete the dead CSS for removed pieces (`globals.css:392-402` builder promo/help, `company/app/workspace.css:32-35`).

## Builder dashboard home (`LiveDashboard`, `proof-builder/components/portal/live-pages.tsx:45-96`)
Order, top to bottom:
1. **Hero band** (centered, soft blue→cyan gradient at top of panel): title 40/500, −1px tracking, blue gradient text: "What will you create today, {first name}?"; search box 800×64 white with soft shadow (Enter → opportunities search, as today); then a row of 48px round shortcut icons with 13px labels: Create proof · Take a challenge (small "Live" dot when `liveNow.length`) · Opportunities · Find companies · Bookmarks · Complete profile (only if strength < 100).
2. **Profile nudge** (only if score < 100): one slim row, "Your profile is 15% complete" + thin progress bar + up to 3 suggestion chips + "Finish profile" link. All inline styles replaced with classes.
3. **Continue working** (heading 24/600 + "See all" right): recent proofs as Canva-style cards (auto-fill grid, ~210px min → 5–6 per row on desktop, 2 on mobile): thumbnail inside a light-grey rounded tile with no border/shadow; below it, title (14/600, one line, ellipsis) and one meta line (13 muted: "Draft · edited 12 Nov"). Hover: tile darkens slightly + ring. Empty state = one "Create your first proof" tile.
4. **Your numbers**: one white strip with 4 numbers separated by dividers (Total, Published, Applications, Drafts). Hidden when every value is 0 — my call (zeros are noise for new users).
5. **Live challenges**: up to 3 simple cards + "See all" (replaces the Live-now strip), only when any are live.
Removed: the 5 quick-link cards (now shortcuts), the "Your proof workspace" eyebrow. Data fetching stays the same (`/proofs/analytics/summary`, `/public/challenges`, `getProfileStrength`).
Reuse: `ProofCard` gets a slimmer variant for the dashboard (keep the full one for My proofs); `StatusBadge` from `components/common`.

## Company dashboard home (`company/components/portal/dashboard-page.tsx`)
1. **Hero band** (same component styling): "Who will you hire next?" + "Welcome back, {company}" small line + talent search (→ `/company/talent?q=`) + shortcut circles: Post a job* · Create challenge* · Find talent · Applications · Saved talent* · Company profile (*existing `canRecruit` / capability gates).
2. **Hiring numbers**: one white strip — Applications, Shortlisted, Interviews, Hired with the "N this month · ±N vs last month" line; whole strip links to Applications. Single colour (no blue/green/violet/amber tiles).
3. **Recent opportunities**: keep `Panel` + rows, restyled to the new card; keep `Empty` state.
Removed: `PageBanner large` + RibbonArt here, the 4 `ActionTile`s. `PageBanner` itself stays for other pages but gets the calmer styling.

## Forms (global, both apps)
Restyle shared classes in `canvas.css` so every form improves at once:
- `.field` gap 6px; `.field label` 14px/600, `--text`, sentence case. Required: keep native `required`, show "*" as `aria-hidden` + muted; optional fields may say "(optional)".
- `.input/.select/.textarea`: 44px min, `--border-strong`, radius 10, hover border darker, focus = primary border + 3px soft ring (`:focus-visible`), `[aria-invalid=true]` red border, disabled grey. Placeholders `--muted`-lighter but ≥4.5:1 is not required for placeholders; keep them short.
- Helper text 13px muted under the field; errors 13px red under the field with `role="alert"`.
- `input[type=file]::file-selector-button` styled as a secondary button (fixes raw "Choose File" anywhere it appears).
- Buttons: one primary per section; `.btn` hover without translateY jump; consistent 10px radius.
Targeted copy/layout passes:
- `proof-builder/components/portal/proof-editor.tsx`: labels to sentence case ("Project title", "Summary", "Your role", …), shorter placeholders, action bar = left: Exit (ghost) · right: Save draft (secondary), Back, Next (primary); Publish becomes primary on the last step and stays available as secondary earlier (no behaviour change, just emphasis — my call).
- `proof-builder/components/portal/settings-workspace.tsx` and `company/components/portal/settings-page.tsx`: card titles 18/600, per-field Save buttons become small secondary buttons aligned under their field (same endpoints, no logic change).
- Login forms (`components/auth/login-form.tsx` in both): just inherit the new field styles.
- Company job editor / challenge editor / onboarding: inherit global styles; fix any inline styles that fight them.

## Out of scope
Other pages' layouts (My proofs, Opportunities, Talent, etc.) only change via shared tokens/cards/forms. No backend/API changes. No icon-library swap. Public marketing app untouched.

## Execution order
0. Save memory: user wants browser automation run through their own Chrome (Claude in Chrome extension) next time, not Playwright's separate browser. Write the short design spec to `docs/superpowers/specs/2026-11-20-canva-dashboard-redesign-design.md` (not committed unless asked).
1. Start demo stack: `backend`: `docker compose -f docker-compose.demo.yml up -d`, `npm run demo:generate`, `demo:migrate`, `demo:seed`, `demo:start`; apps via `node scripts/demo-app.mjs proof-builder dev` / `company dev`. Take **before** screenshots (1440 / 1024 / 390) of both dashboards, settings, proof editor, company job editor.
2. `canvas.css` + Inter in company + layout imports (both apps).
3. Shells (rail/expand, nav changes, removals, account menu, mobile drawer).
4. Builder dashboard home. 5. Company dashboard home.
6. Global form styles + proof editor / settings passes.
7. Remove dead CSS; lint/typecheck/build.

## Verification
- `npm run lint`, `npm run typecheck` (or `tsc --noEmit`), `npm run build`, `npm test` in **proof-builder** and **company**.
- Browser (Claude in Chrome per user preference, Playwright as fallback) against the local demo, signed in as `builder1@demo.test`, `builder30@demo.test` (empty account → empty states, hidden numbers strip) and `orbit-commerce-owner@demo.test` / `-viewer` (capability/recruit gates):
  - **after** screenshots at 1440 / 1024 / 390 next to the before set and the Canva reference;
  - sidebar toggle works, persists across reload, keyboard reachable, tooltips in rail mode; mobile drawer opens/closes with Esc;
  - no horizontal overflow (`document.documentElement.scrollWidth <= innerWidth`);
  - visible focus ring on every input/button by tabbing through settings + proof editor; error states still render under fields;
  - shortcuts and nav links land on the same routes as before; hidden items stay hidden for viewer roles.
