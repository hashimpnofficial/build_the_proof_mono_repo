# Canva-style Dashboard Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the builder (`proof-builder`, :5002) and company (`company`, :5005) workspaces one calm, Canva-like design: a rail sidebar that opens a side panel, a floating white content panel, a hero with search and round shortcuts, simple cards, and cleaner, accessible forms.

**Architecture:** Restyle in place. Each app gets an identical `app/canvas.css`, imported last, which holds the tokens and the shared shell/card/form rules. The decisions are pure helpers in `lib/` (sidebar preference, nav model, dashboard shortcuts), unit-tested with the repo's `node --test` + TypeScript-transpile pattern. React components only render what those helpers return. End-to-end checks live in the existing Playwright QA suite (`qa/`).

**Tech Stack:** Next.js (app router) + React, hand-written CSS (Tailwind v4 is present but barely used), lucide-react (builder), Phosphor via `company/lib/icons.ts` (company), node:test, Playwright + axe (`qa/`).

**Spec:** `docs/superpowers/specs/2026-11-20-canva-dashboard-redesign-design.md`

## Global Constraints

- No new npm dependencies in any app.
- Tokens (identical in both apps' `canvas.css`): `--bg #f7f9fc`, `--surface #fff`, `--border #e3e7ee`, `--border-strong #c9d1dc`, `--text #111827`, `--muted #556070`, `--primary #1a73e8`, `--primary-soft #e8f0fe`. Radius: cards 16, controls 10, main panel 20, pills 9999. Shadow-1 `0 1px 2px rgba(16,24,40,.06)`.
- Font: Inter in both apps (company stops using Geist).
- Sidebar preference: `localStorage` key `btp.sidebar`, values `"rail" | "open"`, default `"rail"`. Every storage access is wrapped in try/catch.
- Rail 76px (icon above a 12px label); side panel 248px; main panel inset 8px.
- Routes, API calls and capability/`canRecruit` gates do not change. "Dashboard" is relabelled "Home" (the route stays `/…/dashboard`).
- Sentence case for every label you touch.
- Keep these QA contracts: an `<aside>` for the sidebar (the `login()` helper waits for it), the `.sk` / `.sk-shell` skeleton classes with `aria-busy`, and the skeleton colour `rgb(236, 239, 243)`.
- Do not edit `public/` (marketing app) or `backend/`.
- Branch: `feat/canva-redesign`. Commit after each task, with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Storage blocked** (private window or blocked site data): `localStorage` throws, so the sidebar must still toggle and fall back to `"rail"`. Tested in Task 2 (`readSidebarMode` with a throwing storage).
2. **Company viewer, or company without the challenges / saved-talent / messages capabilities:** no "Post a job" create button and no gated nav items or shortcuts. Tested in Task 2 (`companyNav`) and Task 6 (`companyShortcuts`).
3. **New builder with no data** (`builder30@demo.test`): the numbers strip is hidden, the profile nudge is shown, and "Continue working" shows the single create tile. Tested in Task 5 (`showNumbers`) and the Task 8 e2e.
4. **Failed fetches** (profile strength or analytics error): no "Complete profile" shortcut and no strip, and the error text is shown instead of zeros. Tested in Task 5 (`showNumbers(null)`, `builderShortcuts` with `strength: null`).
5. **Long names/titles at 390px and keyboard use:** titles ellipsize with no horizontal overflow, the toggle and rail links get a visible focus ring, and Esc closes the mobile drawer. Tested in the Task 8 e2e.

---

### Task 0: Baseline environment and "before" screenshots

**Files:** none committed (screenshots go to the ignored `qa/test-results/screenshots`).

- [ ] **Step 1: Start the QA runtime** (from the repo root, Docker running):
  `node qa/init.mjs && node qa/runtime.mjs prepare && node qa/runtime.mjs start`, then `node scripts/demo-app.mjs proof-builder dev` and `node scripts/demo-app.mjs company dev` (background). Stop any process already on 5002/5005 first.
  Expected: `node qa/ready.mjs` exits 0.
- [ ] **Step 2: Capture "before" screenshots** at 1440 / 1024 / 390 of `/user/dashboard`, `/user/settings`, `/user/proofs/new` (as `builder1@demo.test`), `/user/dashboard` (as `builder30@demo.test`), `/company/dashboard`, `/company/opportunities/new` and `/company/settings` (as `orbit-commerce-owner@demo.test`). Use Claude in Chrome (user preference), signing in with `SEED_PASSWORD` from `backend/.env.demo`; never print it. Name the files `before-<page>-<width>.png`.

### Task 1: Shared design layer (`canvas.css`) and Inter in company

**Files:**
- Create: `proof-builder/app/canvas.css`, `company/app/canvas.css` (byte-identical)
- Create: `company/app/fonts.css` (copy of `proof-builder/app/fonts.css`, Inter faces only, with the Caveat faces dropped); copy the 7 Inter `.woff2` files referenced there and `OFL-Inter.txt` into `company/public/fonts/`
- Modify: `proof-builder/app/layout.tsx` (import `./canvas.css` last); `company/app/layout.tsx` (drop `localFont`/Geist, import `./fonts.css` first and `./canvas.css` last)
- Test: `proof-builder/tests/canvas-css.test.cjs`

**Interfaces:**
- Produces CSS custom properties: the Global Constraints tokens plus `--radius-card:16px; --radius-control:10px; --radius-panel:20px; --shadow-1; --shadow-2; --hero-gradient` (soft blue → pale cyan → white), and `--font-sans: Inter, system-ui, sans-serif` applied to `body`.
- Produces the class names later tasks use: `.app-frame`, `.app-panel`, `.rail`, `.rail-toggle`, `.rail-create`, `.rail-link`, `.rail-foot`, `.side-panel`, `.hero`, `.hero-title`, `.hero-search`, `.shortcuts`, `.shortcut`, `.shortcut-dot`, `.section-head`, `.tile-grid`, `.tile`, `.tile-thumb`, `.tile-title`, `.tile-meta`, `.stat-strip`, `.nudge`. Task 1 holds only tokens, base typography, `.btn*`, `.card`, and form rules. Each later task appends its own section to **both** copies of `canvas.css`.

- [ ] **Step 1: Write the failing test** `tests/canvas-css.test.cjs`:
  - `test('both apps ship the same canvas.css')`: reads `../app/canvas.css` and `../../company/app/canvas.css`, `assert.equal(a, b)`.
  - `test('tokens match the spec')`: for each of `--primary: #1a73e8`, `--bg: #f7f9fc`, `--border-strong: #c9d1dc`, `--text: #111827`, `--muted: #556070`, `assert.match(css, new RegExp(token))`.
  - `test('focus is visible and motion is respected')`: `assert.match(css, /:focus-visible/)` and `assert.match(css, /prefers-reduced-motion/)`.
- [ ] **Step 2: Run** `npm test --prefix proof-builder`. Expected: FAIL (ENOENT on `canvas.css`).
- [ ] **Step 3: Write `canvas.css`** (tokens, `body` bg/font, `.btn` with no `translateY` hover, `.btn-secondary`, `.btn-sm`, `.card`). Forms section:
  - `.field` gap 6px.
  - Labels: `.field > label`, `.field > span:first-child` and `.field-label` get 14px / 600 / `--text`.
  - `.input,.select,.textarea`: min-height 44px, 1px `--border-strong`, radius 10, darker border on hover; `:focus-visible` = primary border + `0 0 0 3px` soft ring; `[aria-invalid=true]` red border; `:disabled` grey.
  - Helper text `.field small, .field .subtle` 13px muted.
  - `input[type=file]::file-selector-button` styled like `.btn-secondary`.
  - A `prefers-reduced-motion` block that disables transitions.

  Then copy the file to company, create the company fonts, and update both layouts.
- [ ] **Step 4: Run** `npm test --prefix proof-builder`. Expected: PASS. Then run `npm run typecheck`, `npm run lint` and `npm run build` in both `proof-builder` and `company`. Expected: all pass.
- [ ] **Step 5: Commit** with the message `feat(ui): shared canvas.css design layer; Inter in company`.

### Task 2: Sidebar preference and nav model (pure helpers)

**Files:**
- Create: `proof-builder/lib/sidebar-pref.ts`, `company/lib/sidebar-pref.ts` (identical)
- Modify: `proof-builder/lib/navigation.ts`
- Create: `company/lib/navigation.ts` (moves the `links` array out of `company/components/layout/portal-shell.tsx`)
- Modify: `company/lib/icons.ts` (add `SidebarSimpleIcon as PanelLeft`, `QuestionIcon as HelpCircle` if missing)
- Test: `proof-builder/tests/sidebar-pref.test.cjs`, `proof-builder/tests/navigation.test.cjs`, `company/tests/navigation.test.cjs`

**Interfaces (produced):**
- `type SidebarMode = "rail" | "open"`
- `readSidebarMode(storage?: Pick<Storage,"getItem"> | null): SidebarMode`. It returns `"rail"` for a missing, unknown or throwing storage. Its default argument reads `globalThis.localStorage` inside a try block.
- `writeSidebarMode(mode: SidebarMode, storage?: Pick<Storage,"setItem"> | null): void`. It never throws.
- `SIDEBAR_KEY = "btp.sidebar"`
- Builder: `portalConfig` keeps `label`, `accent`, `base`. It gains `create: {label:"Create proof", path:"proofs/new", Icon}` and `nav: [label, path, Icon][]` = Home (`dashboard`), My proofs (`proofs`), Challenges, Opportunities, Applications (`applications`), Bookmarks, Messages. It also gains `footerNav` = `[["Settings","settings",Settings]]`. The old "Create Proof" item is removed.
- Company: `type NavItem = {label:string; path:string; icon:LucideIcon}` and `companyNav(caps: Record<string,boolean>, recruit: boolean): {create: NavItem|null; primary: NavItem[]; footer: NavItem[]}`.
  - `primary` = Home, Find talent, Opportunities, Challenges (`caps.challenges`), Applications, Saved talent (`caps.savedTalent`), Messages (`caps.messages && recruit`), Company profile.
  - `footer` = Settings.
  - `create` = Post a job (`opportunities/new`) when `recruit`, otherwise `null`.

- [ ] **Step 1: Write the failing tests.** Use the existing transpile pattern from `tests/keyboard.test.cjs`.
  - `readSidebarMode(null) === "rail"`.
  - `readSidebarMode({getItem:()=>"open"}) === "open"`.
  - `readSidebarMode({getItem:()=>"wide"}) === "rail"`.
  - `readSidebarMode({getItem(){throw new Error("blocked")}}) === "rail"`.
  - `writeSidebarMode("open",{setItem(){throw new Error()}})` does not throw.
  - `writeSidebarMode` calls `setItem("btp.sidebar","open")`.
  - Builder nav: `portalConfig.nav.map(n=>n[0])` deepEquals `["Home","My proofs","Challenges","Opportunities","Applications","Bookmarks","Messages"]`, no path equals `proofs/new`, and `portalConfig.create.path === "proofs/new"`.
  - Company: `companyNav({challenges:false,savedTalent:false,messages:true},false)` → `create === null`, and its labels exclude Challenges, Saved talent and Messages.
  - Company: `companyNav({challenges:true,savedTalent:true,messages:true},true)` includes all of them, and `create.label === "Post a job"`.
  - For company tests, map `@/lib/icons` imports to stub objects before evaluating the transpiled module.
- [ ] **Step 2: Run** `npm test` in both apps. Expected: FAIL (modules or exports missing).
- [ ] **Step 3: Implement the helpers.** Point `company/components/layout/portal-shell.tsx` at `companyNav` so behaviour is unchanged for now.
- [ ] **Step 4: Run** `npm test`, `npm run typecheck` and `npm run lint` in both apps. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(nav): sidebar preference + nav model helpers`.

### Task 3: Builder shell (rail, side panel, floating panel)

**Files:**
- Modify: `proof-builder/components/layout/portal-shell.tsx`
- Modify: `proof-builder/components/common/skeleton.tsx` (`ShellSkeleton` markup only)
- Modify: `proof-builder/app/globals.css` (delete `.sidebar-promo-*` and `.sidebar-help-*` rules)
- Modify: both `canvas.css` copies (shell section)

**Interfaces:**
- Consumes: `portalConfig`, `readSidebarMode`, `writeSidebarMode`.
- Produces this DOM contract, which the e2e test relies on:
  - `<div class="app-frame" data-sidebar="rail|open">` containing `<aside class="rail" aria-label="Proof Builder navigation">`, an optional `<nav class="side-panel" id="side-panel" aria-label="Workspace panel">`, and `<div class="app-panel">` holding the top bar and `<main id="main-content">`.
  - The toggle is `button.rail-toggle[aria-controls="side-panel"][aria-expanded]` with label "Open side panel" / "Close side panel".
  - The active link has `aria-current="page"`.

- [ ] **Step 1: Rewrite the shell render.**
  - The rail shows, top to bottom: the toggle, the `.rail-create` link (round "+" with the label "Create"), the `portalConfig.nav` links (icon above label), a spacer, then `.rail-foot` with Settings, the bell (existing unread polling, unchanged) and the avatar `<details>` menu. The menu contains Profile and settings, Help and support (`publicAppHref("/contact")`) and Sign out (existing logic).
  - The side panel has the full labelled nav and "Recent proofs": the first 6 of `useAppData().proofs` if that hook already exists in `lib/data.ts`, otherwise `apiClient('/proofs?limit=6&sort=updatedAt&order=desc')`. It ends with a "See all" link to `/user/proofs`.
  - The mode lives in state, initialised from `readSidebarMode()` inside `useEffect` (avoids a hydration mismatch). The toggle calls `writeSidebarMode`.
  - The top bar's search is hidden on `/user/dashboard` (the hero has search).
  - Below 1024px: the rail is hidden. The top bar shows the menu button, which opens the existing nav in a `<dialog className="mobile-nav-dialog">` (copy company's open/close/Esc pattern).
  - Remove the promo card and the help card.
- [ ] **Step 2: Add the shell CSS** to both `canvas.css` copies.
  - `.app-frame`: grid with columns `76px [248px when open] 1fr`, bg `--bg`.
  - `.app-panel`: bg `--surface`, radius `--radius-panel`, margin 8px 8px 8px 0, min-height calc(100vh - 16px).
  - `.rail-link` active: a 40×32 `--primary-soft` rounded square behind the icon, with the label in `--primary`.
  - Labels 12px.
  - The side panel transitions with transform, disabled under reduced motion.
- [ ] **Step 3: Restyle `ShellSkeleton`** into rail circles + a panel. Keep `Frame`, `.sk-shell`, `.sk` and the label text.
- [ ] **Step 4: Verify.** Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` in `proof-builder`; all must pass. Then, with the dev server running, sign in as `builder1@demo.test` in Chrome and check:
  - the toggle opens and closes the panel and survives a reload;
  - Tab reaches the toggle, the Create link and every rail link, with a visible ring;
  - at 390px the menu button opens the dialog and Esc closes it.
- [ ] **Step 5: Commit** with the message `feat(builder): Canva-style rail + side panel shell`.

### Task 4: Company shell

**Files:**
- Modify: `company/components/layout/portal-shell.tsx`
- Modify: `company/components/common/skeleton.tsx`
- Modify: `company/app/workspace.css` (delete `.sidebar-brand-panel*`)
- Modify: both `canvas.css` copies (company-only bits under `.company-workspace`, if any)

**Interfaces:**
- Consumes: `companyNav`, `readSidebarMode`/`writeSidebarMode`, the shell CSS classes from Task 3. Produces the same DOM contract as Task 3, with `aria-label="Company navigation"` on the `<aside>`.

- [ ] **Step 1: Rewrite the shell render** to match Task 3.
  - `create` comes from `companyNav(...)` and is hidden when `null`.
  - In rail mode the company switcher is only the avatar button. The panel shows the full switcher (the existing `<select>` and "Load more companies") above the labelled nav.
  - The panel's "Recent roles" list is the first 6 of `/companies/:id/opportunities?limit=6` if that endpoint is already used in `lib/workspace-api.ts`. Otherwise use `/companies/:id/dashboard-summary` `.recent`.
  - The notifications drawer, account menu and sign-out logic stay as they are.
  - Remove the "Hire. Build. Grow." panel and the sidebar Sign out.
- [ ] **Step 2: Restyle `ShellSkeleton`** the same way as in Task 3.
- [ ] **Step 3: Verify.** Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` in `company`; all must pass. In Chrome, sign in as `orbit-commerce-owner@demo.test`, then as `orbit-commerce-viewer@demo.test`. The viewer must have no Create button and no Messages link if `canRecruit` is false. Run the same toggle, keyboard and 390px checks as Task 3.
- [ ] **Step 4: Commit** with the message `feat(company): Canva-style rail + side panel shell`.

### Task 5: Builder dashboard home

**Files:**
- Create: `proof-builder/lib/dashboard.ts`
- Modify: `proof-builder/components/portal/live-pages.tsx` (`LiveDashboard`; add a `ProofTile` next to `ProofCard`)
- Modify: both `canvas.css` copies (hero, shortcuts, tiles, stat strip, nudge)
- Test: `proof-builder/tests/dashboard.test.cjs`

**Interfaces (produced):**
- `type Stats = {statusCounts: Record<string,number>; applications: number} | null`
- `showNumbers(stats: Stats): boolean` is false for `null` or when every value is 0.
- `numbers(stats: NonNullable<Stats>): {label:string; value:number}[]` returns Total proofs, Published (PUBLISHED + FEATURED), Applications and Drafts.
- `profileNudge(unmet: string[]): {label:string; href:string}[]` returns at most 3 items, using the existing label/href map currently inline at `live-pages.tsx:75-83`. Labels are sentence case, without the "+ " prefix.
- `builderShortcuts(o:{live:boolean; strength:number|null}): {key:string; label:string; href:string; tone:"blue"|"amber"|"green"|"red"|"violet"|"cyan"; live?:boolean}[]` returns keys `create`, `challenge`, `opportunities`, `companies`, `bookmarks`, then `profile` only when `strength !== null && strength < 100`.
  - `challenge` has `live: o.live`.
  - `companies.href` is the literal path `/company-directory`; the component wraps it with `publicAppHref`.

- [ ] **Step 1: Write the failing tests:**
  - `showNumbers(null) === false`.
  - `showNumbers({statusCounts:{},applications:0}) === false`.
  - `showNumbers({statusCounts:{DRAFT:1},applications:0}) === true`.
  - `numbers(...)` published sums PUBLISHED and FEATURED.
  - `profileNudge(["avatar","headline","bio_length","resume"]).length === 3`.
  - `profileNudge(["unknown"])` deepEquals `[]`.
  - `builderShortcuts({live:false,strength:null})` has no `profile` key.
  - `builderShortcuts({live:true,strength:40})` ends with `profile` and its `challenge.live === true`.
  - `builderShortcuts({live:false,strength:100})` has no `profile` key.
- [ ] **Step 2: Run** `npm test --prefix proof-builder`. Expected: FAIL.
- [ ] **Step 3: Implement `lib/dashboard.ts`, then rebuild `LiveDashboard`.** Keep its three existing fetches. Order:
  1. `<section class="hero">`: an `h1.hero-title` with "What will you create today, {first}?", a `form.hero-search` (a labelled search input; Enter with 2+ characters pushes `/user/opportunities?q=`), and `ul.shortcuts` from `builderShortcuts`.
  2. `.nudge` when `strength && strength.score < 100`: the text "Your profile is {n}% complete", a progress bar (`role="progressbar"` with `aria-valuenow`), the `profileNudge` chips, and a "Finish profile" link to `/user/settings`.
  3. `.section-head` "Continue working" + "See all" → `/user/proofs`, then `.tile-grid` of `ProofTile` for `data.proofs.slice(0,6)`, or the create tile when there are none. `ProofTile` shows the thumbnail in `.tile-thumb`, `.tile-title`, and a `.tile-meta` reading "{formatEnumLabel(status)} · edited {d MMM}".
  4. `.stat-strip` from `numbers()` when `showNumbers(stats)`.
  5. A "Live challenges" section with up to 3 cards when `liveNow.length`.

  Delete the inline-styled profile card, `.live-metrics`, `.live-actions` and the "Your proof workspace" eyebrow on this page only. `Banner` stays for other pages.
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` in `proof-builder`. Expected: PASS. In Chrome, compare `builder1@demo.test` and `builder30@demo.test` at 1440/1024/390 with the Canva reference.
- [ ] **Step 5: Commit** with the message `feat(builder): Canva-style dashboard home`.

### Task 6: Company dashboard home

**Files:**
- Create: `company/lib/dashboard.ts`
- Modify: `company/components/portal/dashboard-page.tsx`
- Modify: `company/components/portal/ui.tsx` (`PageBanner`: calmer styling only; `RibbonArt` no longer rendered by the dashboard)
- Test: `company/tests/dashboard.test.cjs`

**Interfaces (produced):**
- `type Change = {thisMonth:number; lastMonth:number}`
- `changeText(c: Change): string` returns "3 this month · same as last month", "3 this month · +2 vs last month" or "1 this month · −2 vs last month". The minus is U+2212, as today.
- `companyShortcuts(caps: Record<string,boolean>, recruit: boolean): {key:string; label:string; href:string; tone:string}[]` returns keys `job` (when recruit), `challenge` (when `caps.challenges && recruit`), `talent`, `applications`, `saved` (when `caps.savedTalent`) and `profile`.

- [ ] **Step 1: Write the failing tests** for each `changeText` branch, and for `companyShortcuts({challenges:true,savedTalent:false},false)` returning keys `["talent","applications","profile"]`.
- [ ] **Step 2: Run** `npm test --prefix company`. Expected: FAIL.
- [ ] **Step 3: Implement, then rebuild `DashboardPage`:**
  1. `.hero`: the title "Who will you hire next?", a muted line "Welcome back, {company}", a talent search (Enter → `/company/talent?q=`), and shortcuts from `companyShortcuts`.
  2. One `.stat-strip` link to `/company/applications` with the 4 numbers and `changeText` lines. Keep the existing `aria-label` wording.
  3. The existing "Recent opportunities" `Panel` / `Empty`, restyled by the CSS.

  Remove the `PageBanner large` and the 4 `ActionTile`s from this page.
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` in `company`. Expected: PASS. Check owner and viewer in Chrome at 3 widths.
- [ ] **Step 5: Commit** with the message `feat(company): Canva-style dashboard home`.

### Task 7: Form passes (proof editor, settings)

**Files:**
- Modify: `proof-builder/components/portal/proof-editor.tsx` (labels ~325-404, action bar ~715-764)
- Modify: `proof-builder/components/portal/settings-workspace.tsx`, `company/components/portal/settings-page.tsx`, `company/components/portal/phone-card.tsx`
- Modify: inline `style={{...}}` that fights the field styles in those files (e.g. `proof-editor.tsx:318-345`): replace with classes from `canvas.css`

- [ ] **Step 1: Proof editor copy.** Labels become "Project title", "Summary", "Proof type", "Your role", "Your contribution", "Client or context" and "Duration". Required fields keep `*` inside `<span aria-hidden="true" class="req">` and get the native `required` attribute. Placeholders become "e.g. Analytics dashboard for a fintech app", "One or two sentences: what you built and the problem it solved", "e.g. Lead engineer", "What you personally designed, built or delivered" and "e.g. Client, personal project, hackathon". Step headings drop the "Step N:" prefix, because the stepper already shows it.
- [ ] **Step 2: Proof editor action bar.**
  - Left side: an Exit button (ghost, keeping its existing handler/href).
  - Right side: Save draft (secondary), Previous (secondary, when step > 1), then Next (primary, when step < 5).
  - On step 5 the publish button ("Publish proof", sentence case) or "Save changes" is primary. On steps 1-4 it renders as `btn btn-secondary`.
  - Handlers and disabled logic stay unchanged.
- [ ] **Step 3: Settings.** Per-field save buttons ("Save name", "Save phone" and their company equivalents) become `btn btn-secondary btn-sm`, left-aligned under their field. Card titles use 18/600 via the `.settings-card h2` rule in `canvas.css`. The submit logic and disabled-until-changed behaviour stay unchanged.
- [ ] **Step 4: Verify.**
  - Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` in both apps; all must pass.
  - In Chrome, tab through `/user/settings` and `/user/proofs/new` and confirm the focus ring on every control.
  - Submit an empty title and confirm the existing error still appears under the field.
  - At 390px, confirm the action bar wraps without overflow.
- [ ] **Step 5: Commit** with the message `feat(forms): accessible field styles, sentence-case labels, clearer editor actions`.

### Task 8: End-to-end checks and "after" evidence

**Files:**
- Create: `qa/tests/canva-redesign.spec.mjs`
- Modify: existing specs only if a selector they use was removed (check `qa/tests/*.mjs` for `.live-metrics`, `.stats-grid`, `.action-tile`, `.sidebar-promo`; none were found while planning)

- [ ] **Step 1: Write the tests.** Use `login`, `ready` and `inspect` from `./helpers.mjs`.
  - `builder sidebar toggles, persists, and is keyboard reachable`:
    - log in as `builder1@demo.test`;
    - expect `.rail-toggle` to have `aria-expanded="false"`, click it, and expect `#side-panel` to be visible;
    - reload and expect `aria-expanded="true"`;
    - focus the toggle with Tab presses and expect a non-`none` `outline-style` on `:focus-visible`.
  - `storage blocked still renders rail`: `page.addInitScript` makes `localStorage.getItem` throw; after login, `.app-frame` has `data-sidebar="rail"`.
  - `empty builder sees nudge and no numbers`: log in as `builder30@demo.test`; `.stat-strip` has count 0, `.nudge` is visible, and the create tile is visible.
  - `company viewer has no create button`: log in as `orbit-commerce-viewer@demo.test`; `.rail-create` has count 0.
  - `mobile drawer closes on Escape`: viewport 390; click the menu button; the dialog is open; press Escape; the dialog is closed.
  - `dashboards and forms have no overflow at 390/1024/1440`: `inspect()` for the dashboards, settings and proof editor (the helper asserts overflow and saves `after-*` screenshots). Run an axe scan on both dashboards with zero violations, using the existing pattern in `routes.spec.mjs`.
- [ ] **Step 2: Run** with the runtime from Task 0 up and the apps built (`node scripts/demo-app.mjs proof-builder build`, `… company build`, then `node qa/apps.mjs start`): `npm run test:e2e --prefix qa -- canva-redesign`. Expected: all pass. If a test fails, fix the owning task's code, not the test.
- [ ] **Step 3: Full regression.** `npm run test:e2e --prefix qa`. Expected: the same pass/fail set as on `fix/qa-2026-11-03` before this branch, with no new failures.
- [ ] **Step 4: Commit** with the message `test(qa): Canva redesign e2e checks`. Report before/after screenshot paths to the user.
