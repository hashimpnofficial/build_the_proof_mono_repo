# Sign-in and sign-up pages: design

**Why:** the signed-in Proof Builder got its new look in PR #11, but the pages people see first were still plain white cards. Targets are in `reference_images/auth/`.

## Scope
| Page | App | Source |
|---|---|---|
| Sign in | proof-builder | `builder-sign-in.png` |
| Sign in (choose a workspace) | public | `public-sign-in.png` |
| Sign up, all steps | public | `sign-up.png` (step 1); later steps use the same frame |
| Sign in | company | no mockup: navy version of the builder page |
| Forgot and reset password | proof-builder, company | no mockup: the same card, centred |

Only the look changes. Form logic, API calls, redirects and the backend are untouched. The email-confirmation and invite pages keep their current look.

## Decisions
- **Sample cards are decoration.** They cannot be clicked and are hidden from assistive tech. Names are made up and there are no growth figures or submission counts, so nobody mistakes them for real clients or results. People and buildings are original drawings.
- **No menu item is underlined** on the public sign-in page (the mockup underlines Explore, which is not the current page).
- **Sign-up highlight** starts on Proof Builder and follows the pointer and keyboard focus. One click still continues.
- **Errors use `role="alert"`**: Astryx `Banner` sets colour and icon only.
- **Selects and the date field stay native** so phones show their own pickers. They are drawn like the theme's text fields.

## Structure
- `btp-company` is the navy sibling of the `btp-builder` Astryx theme. In `public` and `company` the theme wraps only the `(auth)` route group, so no other page changes.
- `app/auth.css`, `components/auth/auth-layout.tsx` and `components/auth/password-recovery.tsx` are the same file in `proof-builder` and `company` (checked by `proof-builder/tests/auth-shared.test.cjs`). Each app supplies its name and icons in `auth-brand.tsx` and its sample cards in `auth-preview.tsx`.
- Covered by `qa/tests/auth-pages.spec.mjs`.
