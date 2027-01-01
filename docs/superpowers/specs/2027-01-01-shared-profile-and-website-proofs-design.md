# Same builder profile everywhere, and websites shown inside proofs

Approved by the user on 2027-01-01.

## Context

**1. Profile.** A builder's profile should look the same to everyone. Checked on the live site on 2027-01-01 with the profile `hashim-pn`:

| Who is looking | Page | What they see today |
|---|---|---|
| The builder, and other builders | `builder…/user/profile`, `/user/builders/:username` | The good design: blue header, large photo, name, views/followers/following, four fact boxes, skills, Work and About tabs, 3-column picture grid |
| Anyone with the shared link | `buildtheproof.in/builders/:username` | An old design: small card, `@hashim-pn` instead of the name, "Loaded proofs", one proof per row, an almost empty About box |
| Companies | `company…/company/builders/:id` | A third design (seen in the code; the browser was signed in as a builder, so this page was not seen live) |

**2. Websites.** A pasted website link is only a row with an "Open" button. One live proof is nothing but a link to `workgrad.in`, so visitors see no work at all. The user chose **live site + picture backup**: the real website works inside the proof; if the site blocks that, a full-page picture shows instead.

Result: three PRs, in this order. Each merge goes live, so each is merged only on the user's word, one at a time.

Work in `buildtheproof-canvas`, each branch from fresh `origin/main` (6baba66). Before coding, save this design as `docs/superpowers/specs/2027-01-01-shared-profile-and-website-proofs-design.md`.

---

## PR 1: One profile design in all three apps

**Approach:** take the builder app's design out of its page into one shared component, copied into each app. The proof page already works this way (`proof-showcase.tsx`), and a test fails if the copies differ.

**Shared files, identical in `proof-builder`, `company`, `public`:**
- `components/builder-profile-view.tsx`: header, facts, skills, tabs, work grid, About, Achievements. Taken from `proof-builder/components/portal/builder-profile.tsx`.
- `lib/profile-view.ts`: already exists in the builder app (`profileFacts`, `profileTabs`). Move the availability labels it imports into it.
- `app/profile.css`: the `.sp-*` profile rules from `proof-builder/app/social.css`, plus `.wash-panel` and `.bleed`. It sets its own colours and text sizes on `.sp-profile`, because the public app has no `--text-*`, `--panel` or `--page-x` values and the company app's values differ.
- Add all three to `proof-builder/tests/showcase-copies.test.cjs`.

**Each app passes in only what differs:** the top-right buttons, notices, where a proof card links to, and how to load more.

| | Buttons at the top right | Extra |
|---|---|---|
| Builder (own) | Edit profile, Share profile | Prompts for empty facts, Drafts tab (unchanged) |
| Other builder | Follow, Message | unchanged |
| Shared link | Follow, Message (as a builder / as a company), Share | Follow and Message go to sign-in with the same links as the public proof page (`public-pages.tsx:1810-1821`) |
| Company | Save talent, Message | "Submitted proof snapshots" stays above the tabs when opened from an application |

**Calls made here:**
- The company's own "Featured" tab and count boxes go, because the builder's profile has neither.
- Email and phone, when the builder allows them, show in the About tab for everyone who can see them today.
- The owner's Work tab sorts by publish date, like the visitors' view, so the order matches too. Proofs that are not public still show only to the owner, with the "Not public" mark.

**Backend:** `GET /companies/:companyId/talent/:builderId/profile` (`backend/src/modules/workspace/portfolio.routes.ts:55`) returns the full public profile from the existing `getPublicProfile()` (`builder-portfolio.service.ts`), plus the fields it has now (`name`, `saved`, counts), which Hire and the proof page use. Visibility rules stay the same.

**Main files changed:** `proof-builder/components/portal/builder-profile.tsx`, `company/components/portal/builder-profile-page.tsx`, `BuilderPage` in `public/components/public/public-pages.tsx` (remove `RealProofCard` if nothing else uses it), `public/types/index.ts`, `portfolio-data.ts`. Remove the unused `.portfolio-*` and `.profile-work*` styles.

**Tests to update:** `qa/tests/` `portfolio-redesign`, `phone-grids`, `media`, `workflows`, `builder-profile`. New test: open one builder in all three apps and compare the name, facts, skills, tabs and proof order.

---

## PR 2: Website information and pictures (server only, nothing visible yet)

**New table `WebsitePreview`**, one row per address: `url` (unique), `title`, `canEmbed`, `status` (PENDING / READY / FAILED), `attempts`, picture key, width and height, `checkedAt`. The migration also adds a row for every website link already in a proof, so old proofs (`workgrad.in`) get this without being edited.

**New service `website-camera/`**, built like `converter/` (one job at a time, no secrets, read-only, memory limit, `test.mjs` + `test.sh`). It opens an address in Chromium and returns:
- the page title, and whether the site allows being shown inside another page (`X-Frame-Options`, CSP `frame-ancestors`);
- a full-page picture, 1280 px wide and at most 8,000 px tall, and a small top-of-page picture for cards.

A page that answers with an error, or takes too long, is FAILED and stays a plain link.

**Safety.** It opens addresses typed by strangers, and containers on this server can reach AWS's internal credentials address. So it is two containers:
- `website-camera` has no route to the internet of its own (internal network, like the converter);
- `website-proxy` is its only way out. It looks up each address, refuses private and internal ones (including `169.254.169.254`), and connects to the exact IP it checked.

**Backend:**
- `picture-job.ts` pattern for a website job: a queue in the database, 3 attempts, waits when the service is down.
- `POST /website-previews {url, refresh?}` for signed-in builders, with a rate limit: adds or reads a row. Saving a proof also adds rows for its links.
- `withProofMedia` (`backend/src/lib/media.ts`) adds `site: {title, canEmbed, status, picture}` to link blocks. That covers the builder, public and company views, and copies sent to companies.
- Card pictures: cover, then image, then document or video, and now the website's picture last. Three places choose it: `proofPicture()`, `withProofMedia`, `snapshot-thumbnail.ts`. Load rows in one query per list.
- Our own sites are never `canEmbed`, so a page of ours cannot run inside itself.

**Deployment:** `compose.yml`, the build list in `deploy.sh`, and the test jobs in `production.yml` (both `check` needs and a `website-camera` job). No new AWS resources. Check free memory and disk on the server before merging (8 GB RAM, 40 GB disk).

---

## PR 3: Show the website in the proof

**In the proof** (`proof-showcase.tsx`, all three copies): a new `WebsiteBlock` replaces the row for website links.

```
┌──────────────────────────────────────────────┐
│ ● ● ●   workgrad.in             Open website ↗│   always shows the real address
├──────────────────────────────────────────────┤
│                                              │
│          the real, working website           │   about 80% of the screen height
│             [ Explore this website ]         │
└──────────────────────────────────────────────┘
  Title and note, when the builder wrote them
```

- **Live:** an `<iframe>` that loads when it is scrolled near. On phones the site shows its own phone layout.
- **"Explore this website"** must be clicked first. Without it, scrolling down the proof would get stuck inside the website.
- **Limits on the site:** `sandbox` with scripts, forms and new tabs allowed, but no downloads and no moving our page elsewhere.
- **Picture backup:** same frame, showing the top of the picture, with "Show the whole page".
- **Not ready or failed:** the link row as it is today.
- YouTube, Vimeo and Loom links keep playing as they do now.

**In the editor** (`block-frame.tsx`, `use-proof-draft.ts`, `proof-canvas.ts`):
- Pasting a link shows "Getting the website ready…", then the same view visitors get. Reuse the document preview polling.
- A choice, **Show website / Show as link**, for sites whose picture is only a sign-in page (LinkedIn, private Drive files). Saved as an optional `display` field on the link block (`proof.schema.ts`).
- **Take a new picture**, for when the website has changed.
- Accept `workgrad.in` without `https://`, and rename the help text to mention websites and portfolios.

**Also:** add `https:` to `frame-src` in `deployment/Caddyfile`. That header only reports today, but would block every website once it is enforced.

---

## What this cannot do
- Sites that block framing (GitHub, Figma, LinkedIn, Framer's own site) are never live inside the proof, only a picture.
- A site behind a sign-in gives a picture of its sign-in page.
- A few sites refuse automated visitors. Those stay a link.

## Verification

**Each PR:** `npm test`, type check and lint in each changed app; backend tests run alone, not next to app builds (the laptop slows badly). The full browser suite runs on the PR, not on the laptop. Restore tracked files in `qa/test-results` before committing.

**PR 1:** run locally with the demo data. Open the same builder as the owner, another builder, a signed-out visitor and a company, at 1440 px and 375 px. Put the screenshots side by side and fix differences before opening the PR. Also check a company-only profile, a private one, one with no photo or proofs, and a profile opened from an application.

**PR 2:** `bash website-camera/test.sh` (on the PR if Docker is not running here):
- a normal site gives a title and a picture; a site with `X-Frame-Options: DENY` gives `canEmbed: false`;
- `169.254.169.254`, `localhost`, `10.x`, a name that points to a private address, and a redirect to one are all refused;
- the camera container cannot reach the internet without the proxy.

**PR 3:** locally: one site that can be shown, one that blocks it, one that fails, and a YouTube link; in the editor, the proof page in all three apps, and the cards; on desktop and phone widths. Check that the page scrolls past a website without getting stuck.

**After each merge:** check the real pages in the user's Chrome, including the live `workgrad.in` proof after PR 3. The company page needs the user to sign in there with a company account.
