# Company workspace design

## Direction
Recreate the supplied company_dashboard references as a working hiring application. Use a white and pale blue canvas, navy typography, a single blue action color, and muted semantic pastels. Preserve the four-dot Build The Proof mark and real company identity.

## System
- Self-hosted Geist variable font. Navy #10153b; secondary #596587; action #0066e8; canvas #f7faff; border #e1e9f4.
- Phosphor regular icons; filled icons for active navigation and key metrics.
- Desktop sidebar 240px; tablet rail 80px; mobile dialog drawer. Header 72px, 64px on mobile.
- Content max width 1440px, 32px desktop gutters, 16px mobile gutters.
- Cards 14px radius; controls 8px. Use small, diffuse shadows only.
- Typography and spacing establish hierarchy. Pastels identify application stages and action types.
- Respect reduced motion, visible keyboard focus and native dialog focus containment.

## Components and flows
The provider owns session and company selection. Pages fetch filtered resources separately. Four-step job/challenge editors include live previews. Application review and candidate review use drawers. Messages use a portable responsive list/thread component. Settings organize company information, credentials, preferences, team, offices, verification and public career visibility.

## Reference decisions
Retain the reference layout and palette while improving readable spacing, responsive grids and form hierarchy. Decorative banner ribbons use CSS; proof thumbnails, company media and candidate identity use real data. Never substitute demo records for failed or empty API responses.

## Inspiration availability
The 21st CLI was unavailable during implementation. The nine supplied references and existing brand were the visual source. No external theme or component publishing was performed.
