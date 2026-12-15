# Typography system for the builder and company workspaces

Source: Build The Proof Typography Guide v1.0 (PDF, supplied 2026-12-15).

## What and why

Both workspaces mixed Figtree and Inter, about 40 hand-typed font sizes each, and weights from 300 to 850. The guide replaces that with two families (Plus Jakarta Sans for headings, Inter for the rest) and one responsive size per role.

## Decisions

- **Scope:** `proof-builder` and `company`. The public site is not changed.
- **Page titles:** plain page titles use the section heading size (18 / 20 / 24px). Only hero banners use H1 (28 / 36 / 42px).
- **Not named in the guide:** stat numbers use the H2 size in Inter 600; labels under sidebar icons use the metadata size; form labels use the body size at 500.
- **Exempt:** avatar initials and logo tiles (they scale with the picture), handwritten artwork notes, monospace security codes.
- **Sign-in page:** the 16% zoom on large windows is gone, because it scaled text off the guide.

## Approaches considered

1. **Shared tokens, replaced in place (chosen).** One source for every size, and no rules competing.
2. An override stylesheet on top of the old CSS. Faster, but it must out-rank hundreds of rules.
3. Theme settings only. Most company pages do not use theme components, so they would not change.

## How it fits together

- `app/typography.css` (same file in both apps): tokens, breakpoints at 768px and 1024px, defaults for plain elements.
- `themes/btp-*`: sizes are `var(--text-*, <desktop value>)`, so theme components follow the same breakpoints. Change them with the Astryx theme editor.
- Page CSS and inline styles use `var(--text-*)`.
- `proof-builder/tests/typography.test.cjs` fails on a hand-typed size, an off-guide weight, or copies that drift apart.
