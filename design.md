# Universal UI/UX Design Guidelines

> A practical, technology-agnostic design standard for building clean, modern, accessible, responsive, and consistent web applications.
>
> Use this file as a default design reference for designers, developers, and AI coding agents unless a project-specific design system overrides it.

---

## 1. Core Design Principles

Every interface should prioritize:

1. **Clarity over decoration**
2. **Consistency over novelty**
3. **Usability over visual complexity**
4. **Hierarchy over density**
5. **Accessibility by default**
6. **Responsive behavior from the start**
7. **Fast perceived performance**
8. **Predictable interactions**
9. **Progressive disclosure instead of showing everything at once**
10. **Content-first design**

A user should understand:

- Where they are
- What they can do
- What is important
- What happens after an action
- How to recover from mistakes

Avoid visual elements that do not support comprehension, navigation, trust, or task completion.

---

# 2. Spacing System

Use a consistent spacing scale based on **4px increments**.

Recommended spacing tokens:

| Token | Value | Typical Use |
|---|---:|---|
| `space-1` | 4px | Icon gaps, very tight spacing |
| `space-2` | 8px | Small control gaps |
| `space-3` | 12px | Compact component padding |
| `space-4` | 16px | Default internal spacing |
| `space-5` | 20px | Medium spacing |
| `space-6` | 24px | Card padding, section gaps |
| `space-8` | 32px | Large component separation |
| `space-10` | 40px | Section spacing |
| `space-12` | 48px | Desktop section spacing |
| `space-16` | 64px | Major section spacing |
| `space-20` | 80px | Large landing page sections |
| `space-24` | 96px | Hero / major visual sections |

### Rules

- Prefer values from this scale instead of arbitrary values like `13px`, `27px`, or `43px`.
- Elements that belong together should be closer together.
- Separate unrelated groups with visibly larger spacing.
- Increase whitespace around important content.
- Do not solve clutter by shrinking text or controls.

---

# 3. Page Padding

Recommended horizontal page padding:

```css
mobile: 16px
large-mobile: 20px
tablet: 24px-32px
desktop: 32px-48px
large-desktop: 48px-64px
```

For marketing pages:

```css
mobile: 20px
tablet: 32px
desktop: 48px-64px
```

Avoid placing important content directly against viewport edges.

---

# 4. Container Width

For most websites:

```css
max-width: 1200px-1280px;
margin-inline: auto;
```

Recommended ranges:

| Content Type | Max Width |
|---|---:|
| Article / long-form text | 680-760px |
| Form | 480-640px |
| Dashboard content | 1200-1440px |
| Marketing page | 1200-1280px |
| Wide data interface | 1440-1600px when justified |

Do not stretch paragraphs across large desktop screens.

Ideal readable text line length:

**45-75 characters per line**

---

# 5. Vertical Section Spacing

For normal application screens:

```css
section gap: 32px-48px
```

For landing pages:

```css
mobile: 56px-72px
desktop: 80px-120px
```

Hero sections may use:

```css
padding-block: 96px-160px
```

depending on viewport and content.

Avoid giant empty sections unless whitespace intentionally creates emphasis.

---

# 6. Typography

The builder and company workspaces follow the Build The Proof Typography Guide v1.0. Sizes live in `app/typography.css` as tokens; use the token for the role and never type in a size.

- Headings: Plus Jakarta Sans, 600 (700 for the hero headline only)
- Everything else: Inter, 400, 500 or 600

| Role | Token | Weight | Mobile | Tablet (768px) | Desktop (1024px) | Line height |
|---|---|---|---|---|---|---|
| Hero headline (H1) | `--text-h1` | 700 | 28px | 36px | 42px | 1.15 |
| Hero subtitle | `--text-hero-sub` | 400 | 14px | 15px | 16px | 1.50 |
| Eyebrow | `--text-eyebrow` | 600 | 12px | 12px | 13px | 1.20 |
| Page title, section heading (H2) | `--text-h2` | 600 | 18px | 20px | 24px | 1.30 |
| Section subtitle | `--text-section-sub` | 400 | 13px | 14px | 14px | 1.45 |
| Card title (H3) | `--text-h3` | 600 | 15px | 16px | 16px | 1.35 |
| Body | `--text-body` | 400 | 13px | 14px | 14px | 1.50 |
| Card description | `--text-card-desc` | 400 | 12px | 13px | 13px | 1.45 |
| Card metadata, tags | `--text-meta` | 500 | 11px | 12px | 12px | 1.30 |
| Sidebar and drawer nav | `--text-nav` | 500 | 15px | 14px | 14px | 1.40 |
| Pills and buttons | `--text-pill` | 600 | 12px | 13px | 13px | 1.20 |
| Search and form inputs | `--text-input` | 400 | 16px | 14px | 14px | 1.40 |

Inputs stay at 16px on phones so iOS Safari does not zoom in on focus.

### Typography Rules

- Use sentence case for most UI text.
- Avoid ALL CAPS except short labels or badges.
- Do not use more than 2-3 font families.
- Prefer one primary typeface unless branding requires more.
- Maintain obvious contrast between heading levels.
- Avoid making every heading bold and oversized.
- Use muted text only for secondary information.

---

# 7. Visual Hierarchy

Each screen should have a clear hierarchy:

1. Page title / main task
2. Primary action
3. Main content
4. Supporting information
5. Secondary actions
6. Metadata

Never make every element visually equal.

Use hierarchy through:

- Size
- Weight
- Contrast
- Position
- Spacing
- Color
- Grouping

Use color sparingly. Do not rely on color alone to communicate importance.

---

# 8. Grid & Layout

Recommended desktop grid:

```text
12-column grid
24px gutters
```

Tablet:

```text
8-column grid
16-24px gutters
```

Mobile:

```text
4-column grid
16px gutters
```

Prefer:

- CSS Grid for page-level structure
- Flexbox for component alignment
- `gap` instead of manual margins between children

Avoid deeply nested layout wrappers unless necessary.

---

# 9. Responsive Breakpoints

Breakpoints should follow content needs, not specific devices.

Good starting points:

```css
sm: 640px
md: 768px
lg: 1024px
xl: 1280px
2xl: 1536px
```

Design mobile-first.

### Responsive Rules

- Stack columns before they become cramped.
- Never preserve desktop layout just by shrinking everything.
- Tables may scroll horizontally if restructuring is impractical.
- Navigation should simplify gracefully.
- Touch targets must remain large enough.
- Maintain readable line lengths.

---

# 10. Cards

Typical card styling:

```text
Padding: 20-24px
Radius: 12-16px
Border: subtle 1px
Shadow: very subtle or none
Internal gap: 16-24px
```

Cards should group related content.

Avoid:

- Cards inside cards inside cards
- Excessive shadows
- Every section being boxed
- Large empty cards for tiny amounts of content

Use cards only when grouping improves comprehension.

---

# 11. Border Radius

Recommended radius scale:

```text
Small controls: 6-8px
Inputs/buttons: 8-12px
Cards: 12-16px
Modals: 16-24px
Pills: 9999px
```

Keep corner treatment consistent.

Avoid mixing many unrelated radius values.

---

# 12. Borders

Use borders primarily for structure.

Typical:

```css
border: 1px solid rgba(...);
```

Borders should generally be subtle.

Use stronger borders for:

- Focus
- Validation errors
- Selected states
- High-emphasis dividers

Avoid heavy borders around every component.

---

# 13. Shadows

Prefer subtle elevation.

Suggested approach:

```text
Level 0: no shadow
Level 1: cards / small menus
Level 2: dropdowns / popovers
Level 3: dialogs / floating panels
```

A shadow should communicate depth, not decoration.

Avoid dark, large, blurry shadows around every card.

---

# 14. Buttons

Minimum button height:

```text
Mobile/touch: 44-48px
Desktop: 40-44px
```

Recommended padding:

```css
padding-inline: 16px-20px;
```

Common button hierarchy:

1. Primary
2. Secondary
3. Tertiary / ghost
4. Destructive

Only one primary action should visually dominate a section.

Buttons must have:

- Default state
- Hover state
- Active state
- Focus-visible state
- Disabled state
- Loading state where relevant

Do not use disabled styling when the action should instead explain why it is unavailable.

Button labels should describe the result:

Good:

```text
Create account
Save changes
Send invoice
Publish article
```

Weak:

```text
Submit
Proceed
Click here
OK
```

---

# 15. Touch Targets

Interactive targets should be at least:

```text
44 × 44px
```

Where possible.

Small icons may visually appear smaller but should have larger clickable areas.

Do not place destructive controls too close to frequent actions.

---

# 16. Forms

Form fields should usually be vertically stacked.

Recommended structure:

```text
Label
4-8px gap
Input
6-8px gap
Helper/error text
16-24px gap
Next field
```

Input height:

```text
44-48px
```

Recommended horizontal padding:

```text
12-16px
```

### Form Rules

- Always show labels.
- Do not rely only on placeholder text.
- Mark optional fields when helpful.
- Group related fields.
- Use correct input types.
- Validate near the affected field.
- Preserve entered data after validation errors.
- Explain format expectations before errors occur.
- Do not show red errors before the user interacts.
- Put errors directly below their field.
- Use a summary for long forms when appropriate.

---

# 17. Form Error Messages

Bad:

```text
Invalid input
Error
Required
```

Better:

```text
Enter a valid email address.
Password must contain at least 8 characters.
Enter a phone number including the country code.
```

Error messages should explain what the user needs to fix.

---

# 18. Navigation

Navigation must answer:

- Where am I?
- Where can I go?
- How do I return?

Use:

- Active states
- Clear labels
- Logical grouping
- Predictable order

Avoid hiding core navigation unnecessarily.

For dashboards:

```text
Sidebar width: approximately 240-280px
Collapsed: approximately 64-80px
```

Keep navigation labels short.

Use icons as support, not as replacements for unclear labels.

---

# 19. Header

Typical app header height:

```text
56-72px
```

Desktop marketing navigation:

```text
64-80px
```

Headers should contain only high-value controls.

Avoid overcrowding the header with secondary actions.

Sticky headers should not consume excessive vertical space.

---

# 20. Modals & Dialogs

Use modals for focused tasks that should temporarily interrupt the current screen.

Recommended width:

```text
Small: 400-480px
Medium: 560-640px
Large: 720-900px
```

Modal padding:

```text
24-32px
```

A modal usually contains:

```text
Title
Supporting description
Content
Actions
```

Action row:

```text
24-32px top gap
8-12px gap between actions
```

Avoid putting complex multi-page workflows inside small modals.

Use a dedicated page or drawer instead.

---

# 21. Drawers / Side Panels

Useful for:

- Editing contextually
- Detail inspection
- Filters
- Supporting tasks

Typical width:

```text
Desktop: 400-560px
```

Avoid drawers wider than necessary.

On small screens, drawers may become full-screen.

---

# 22. Tables

Use tables for structured comparison, not general layout.

Recommendations:

```text
Row height: 44-56px
Cell padding: 12-16px
Header weight: 500-600
```

Use:

- Sticky headers for long tables
- Sorting indicators
- Clear alignment
- Right alignment for numeric values where appropriate
- Empty states
- Responsive overflow when necessary

Avoid showing every possible column by default.

Prioritize the data users need most.

---

# 23. Lists

Use consistent list row height and alignment.

Each row should make the hierarchy obvious:

```text
Primary label
Secondary information
Optional metadata
Optional action
```

Do not overload every row with multiple visible buttons.

Use an overflow menu for rare actions.

---

# 24. Icons

Recommended UI icon sizes:

```text
16px: compact metadata
20px: standard UI
24px: prominent controls
```

Use one icon family.

Do not mix filled, outlined, and unrelated visual styles randomly.

Icons should not replace labels when their meaning is ambiguous.

---

# 25. Images & Media

Images should:

- Support the content
- Have correct aspect ratios
- Avoid distortion
- Use responsive sizing
- Reserve layout space to prevent layout shift
- Include useful alt text when meaningful

Common ratios:

```text
1:1
4:3
3:2
16:9
```

Do not crop important subjects accidentally.

Use optimized modern formats where supported.

---

# 26. Empty States

Never leave an unexplained blank screen.

A strong empty state may include:

```text
Short title
One-sentence explanation
Primary next action
Optional illustration
```

Example:

```text
No projects yet

Create your first project to start tracking work.

[Create project]
```

---

# 27. Loading States

Use loading feedback whenever an action takes noticeable time.

Preferred:

- Skeletons for content layouts
- Spinner for small localized actions
- Progress indicators for multi-step operations

Avoid:

- Entire-page spinners for small updates
- Replacing stable surrounding UI unnecessarily
- Fake progress that behaves unpredictably

Disable duplicate submission while an action is pending.

---

# 28. Success Feedback

Confirm important completed actions.

Examples:

```text
Changes saved
Payment received
Invitation sent
Project created
```

Use inline confirmation or toast notifications.

Do not use modal dialogs for trivial success messages.

---

# 29. Destructive Actions

Destructive actions should:

- Use clear wording
- Be visually distinct
- Require confirmation when damage is difficult to undo

Prefer:

```text
Delete project
Remove member
Cancel subscription
```

instead of:

```text
Yes
Confirm
Proceed
```

For serious destructive actions, explain the consequence.

Use undo when feasible.

---

# 30. Toast Notifications

Recommended:

```text
Width: 320-420px
Padding: 12-16px
Duration: 3-6 seconds
```

Persistent errors should remain visible until resolved or dismissed.

Do not use toasts for information the user must remember.

---

# 31. Color Usage

Define semantic colors:

```text
Primary
Secondary
Background
Surface
Text-primary
Text-secondary
Border
Success
Warning
Error
Info
```

Do not use raw color values throughout the application.

Use design tokens.

Example:

```css
--color-bg
--color-surface
--color-text
--color-muted
--color-border
--color-primary
--color-success
--color-warning
--color-danger
```

---

# 32. Contrast

Text must remain readable.

Target WCAG contrast:

```text
Normal text: at least 4.5:1
Large text: at least 3:1
UI boundaries / controls: approximately 3:1 where required
```

Do not use light gray text on white backgrounds for important information.

---

# 33. Accessibility

Every product should support:

- Keyboard navigation
- Visible focus states
- Semantic HTML
- Form labels
- Screen readers
- Sufficient contrast
- Reduced motion preferences
- Logical heading order
- Meaningful link text
- Accessible dialogs
- Accessible error states

Do not use `div` elements as buttons when semantic elements exist.

Prefer:

```html
<button>
<a>
<nav>
<header>
<main>
<section>
<form>
<label>
```

where appropriate.

---

# 34. Focus States

Never remove focus outlines without a replacement.

Use clear `:focus-visible` styles.

Example:

```css
outline: 2px solid var(--color-primary);
outline-offset: 2px;
```

Focus should always be visible for keyboard users.

---

# 35. Hover States

Hover should enhance an already understandable control.

Do not hide essential information behind hover.

Touch devices do not reliably support hover.

Hover transitions should be subtle:

```text
100-200ms
```

---

# 36. Motion & Animation

Motion should explain:

- Entry
- Exit
- Relationship
- State change
- Navigation
- Feedback

Recommended durations:

```text
Microinteraction: 100-180ms
Standard transition: 180-250ms
Panel/modal: 200-350ms
Large visual storytelling: 300-600ms
```

Recommended easing:

```css
cubic-bezier(0.2, 0.8, 0.2, 1)
```

Avoid animating everything.

Prefer animating:

```text
opacity
transform
```

Avoid expensive layout animation when unnecessary.

Respect:

```css
@media (prefers-reduced-motion: reduce)
```

---

# 37. Landing Page Structure

A strong landing page often follows:

```text
Navigation
Hero
Trust / credibility
Core benefits
Product / service demonstration
Key features
How it works
Use cases
Social proof
Comparison / differentiation
FAQ
Final CTA
Footer
```

Do not include sections simply to make the page longer.

Each section should answer a user question.

---

# 38. Hero Sections

Hero content should quickly explain:

1. What this is
2. Who it is for
3. Why it matters
4. What action to take

Typical content:

```text
Eyebrow
Strong H1
Supporting paragraph
Primary CTA
Optional secondary CTA
Visual / demo / video
Trust element
```

Recommended text width:

```text
520-680px
```

Keep hero messaging concise.

---

# 39. Dashboard Layout

A good dashboard should prioritize actionability.

Recommended order:

```text
Page title / context
Primary actions
Important KPIs
Alerts / exceptions
Primary data visualizations
Detailed tables
Secondary information
```

Do not fill the screen with metrics merely because data exists.

Show metrics that support decisions.

---

# 40. Dashboard Cards

For KPI cards:

```text
Label
Primary value
Change / comparison
Optional compact visualization
```

Avoid:

- Too many decorations
- Oversized icons
- Large gradients
- Multiple competing colors

The value should be the visual focus.

---

# 41. Charts

Charts should answer a specific question.

Use:

- Bar charts for comparison
- Line charts for trends
- Area charts sparingly
- Pie/donut charts only for small category sets
- Tables when exact values matter more than shape

Always provide:

- Labels
- Units
- Time ranges
- Tooltips where helpful

Avoid unnecessary 3D effects.

---

# 42. Content Density

Provide density appropriate to the task.

Marketing:

```text
More whitespace
Larger typography
More visual storytelling
```

Dashboards:

```text
Moderate density
Compact controls
Clear information grouping
```

Enterprise/data-heavy interfaces:

```text
Higher density
Strong alignment
Power-user affordances
```

Do not blindly apply one visual density everywhere.

---

# 43. Alignment

Align elements intentionally.

Prefer shared edges:

```text
Headings
Cards
Form fields
Buttons
Tables
Text blocks
```

Small alignment mistakes make interfaces feel unpolished.

Use consistent baselines and grids.

---

# 44. Text Alignment

Default:

```text
Left-align body text
```

Use center alignment mainly for:

- Short hero content
- Empty states
- Short promotional sections
- Simple confirmation states

Avoid centered long paragraphs.

---

# 45. Content Writing

UI copy should be:

- Direct
- Specific
- Human
- Concise
- Action-oriented

Avoid unnecessary technical wording.

Example:

Instead of:

```text
Authentication unsuccessful
```

Prefer:

```text
Email or password is incorrect.
```

Instead of:

```text
Operation completed successfully
```

Prefer:

```text
Changes saved.
```

---

# 46. Progressive Disclosure

Show advanced functionality only when needed.

Examples:

- Advanced filters behind a filter panel
- Rare actions in overflow menus
- Optional settings under expandable sections

Do not make beginners process expert-level complexity immediately.

---

# 47. Search

Search inputs should:

- Have a clear placeholder
- Provide feedback when searching
- Handle no-result states
- Allow clearing
- Preserve filters when appropriate

For large result sets, provide filtering and sorting.

---

# 48. Filters

Display active filters clearly.

Users should be able to:

- Understand applied filters
- Remove individual filters
- Clear all filters

Do not hide active filtering state.

---

# 49. Pagination

Use pagination when:

- Exact navigation matters
- Data sets are large
- Users revisit locations in result sets

Use infinite scroll when:

- Browsing is exploratory
- Exact position matters less

Do not use infinite scroll for workflows requiring comparison across distant items.

---

# 50. Breadcrumbs

Use breadcrumbs when hierarchy is deep.

Example:

```text
Projects / Website Redesign / Settings
```

Do not use breadcrumbs when the hierarchy has only one level.

---

# 51. Tabs

Use tabs for closely related views at the same hierarchy level.

Recommended:

```text
2-7 tabs
```

Avoid turning unrelated pages into tabs.

The active tab must be obvious.

---

# 52. Accordions

Use accordions for optional or secondary details.

Common use cases:

- FAQs
- Advanced configuration
- Long supporting explanations

Do not hide critical information inside collapsed sections.

---

# 53. Tooltips

Tooltips are appropriate for:

- Clarifying unfamiliar icons
- Explaining short technical terms
- Providing secondary hints

Do not put essential instructions only inside tooltips.

---

# 54. Dropdown Menus

Dropdowns should contain closely related actions.

Recommended item height:

```text
36-44px
```

Separate destructive actions when necessary.

Do not create extremely long menus when search or grouping would be better.

---

# 55. Mobile UX

On mobile:

- Prioritize the primary task
- Reduce non-essential chrome
- Stack layouts
- Use full-width controls when appropriate
- Maintain 44px+ touch targets
- Avoid tiny icon-only controls
- Keep sticky UI minimal
- Prevent horizontal overflow

Do not simply scale down the desktop UI.

---

# 56. Mobile Navigation

Common patterns:

- Bottom navigation for 3-5 high-frequency destinations
- Drawer/menu for broader navigation
- Compact header for secondary screens

Do not put 8-10 destinations into bottom navigation.

---

# 57. Sticky Elements

Use sticky positioning when it reduces effort:

- Navigation
- Table headers
- Important CTA
- Filter toolbar

Avoid excessive sticky elements.

The content area should still have enough usable screen height.

---

# 58. Z-Index System

Define layers rather than using arbitrary values.

Example:

```text
Base: 0
Sticky: 10
Dropdown: 20
Overlay: 30
Modal: 40
Toast: 50
```

Avoid values like:

```css
z-index: 999999;
```

unless solving a known integration constraint.

---

# 59. Design Tokens

Centralize reusable design values.

Recommended token categories:

```text
Colors
Spacing
Typography
Radius
Borders
Shadows
Breakpoints
Motion
Z-index
Container widths
```

Do not duplicate magic values throughout components.

---

# 60. Component Consistency

The same component should behave the same everywhere.

Examples:

- Same button variants
- Same input treatment
- Same card radius
- Same modal layout
- Same toast behavior
- Same table spacing

Avoid page-specific reinvention without a clear reason.

---

# 61. State Coverage

Every interactive component should consider:

```text
Default
Hover
Focus
Active
Selected
Disabled
Loading
Success
Error
Empty
```

Do not design only the perfect-data state.

---

# 62. Skeleton Screens

Skeletons should resemble actual content.

Use them for:

- Lists
- Cards
- Dashboard data
- Content pages

Avoid skeleton animations that are visually distracting.

---

# 63. Error Pages

Provide dedicated states for:

```text
404
403
500
Offline
Network failure
```

Each error should include:

- Clear explanation
- Recovery action
- Navigation option

Avoid technical stack traces in user-facing UI.

---

# 64. Authentication UX

Login forms should be simple.

Recommended:

```text
Email
Password
Forgot password
Sign in
Alternative provider if supported
Signup link
```

Do not overload login with onboarding questions.

Keep authentication and profile setup separate.

---

# 65. Onboarding UX

Good onboarding:

- Shows progress when multi-step
- Requests only necessary information
- Allows users to understand why data is required
- Saves progress
- Avoids unnecessary setup before value is visible

Whenever possible, allow users to experience product value early.

---

# 66. Multi-Step Forms

Use clear progress indicators.

Example:

```text
1. Account
2. Company
3. Preferences
4. Review
```

Allow navigation back without losing input.

Do not make users restart after an error.

---

# 67. Primary CTA Rules

A screen should typically have one obvious primary CTA.

Examples:

```text
Create project
Save changes
Send proposal
Checkout
```

Secondary actions should visually recede.

Avoid multiple equally prominent primary buttons.

---

# 68. Destructive CTA Placement

Do not place destructive actions next to frequent positive actions without separation.

Prefer:

```text
[Cancel] [Save changes]

...

Danger zone
[Delete account]
```

---

# 69. Footer

Marketing footer may include:

```text
Brand
Primary navigation
Product links
Company links
Legal links
Social links
Contact information
```

Do not make footers overwhelmingly large unless content volume justifies it.

---

# 70. Performance-Aware UX

Design decisions should support performance.

Prefer:

- Optimized images
- Lazy-loaded below-fold media
- Reserved image dimensions
- Reduced JavaScript where possible
- Skeletons over blank loading states
- Deferred non-critical animations

Avoid huge autoplay media that significantly harms load performance.

---

# 71. Perceived Performance

Make the interface feel fast by:

- Giving immediate feedback
- Using optimistic updates when safe
- Preserving layout stability
- Updating only affected areas
- Showing progress for long operations

A fast-looking interface improves perceived usability.

---

# 72. Dark Mode

If dark mode is supported:

- Do not simply invert colors
- Reduce extreme contrast
- Use dark gray surfaces rather than pure black everywhere
- Rebalance shadows and borders
- Check data visualization colors separately

All semantic states must remain distinguishable.

---

# 73. Localization

Design for text expansion.

Some translations may be 30-50% longer than English.

Avoid fixed-width labels where text cannot wrap.

Support:

- RTL layouts if relevant
- Locale-aware dates
- Locale-aware numbers
- Locale-aware currency

---

# 74. Date & Time UX

Use familiar, unambiguous formats.

Where confusion is possible, prefer:

```text
15 Sep 2026
September 15, 2026
```

instead of ambiguous numeric formats such as:

```text
09/10/26
```

Display timezone when it matters.

---

# 75. Data Formatting

Numbers should be easy to scan.

Examples:

```text
₹1,25,000
$24,500
18.4%
1,248 users
```

Keep decimal precision appropriate.

Do not display unnecessary decimal places.

---

# 76. Trust & Credibility

For transactional or sensitive products, emphasize:

- Security cues
- Transparent pricing
- Contact/support paths
- Policies
- Confirmation before irreversible actions
- Accurate status messaging

Never use deceptive UI patterns.

---

# 77. Avoid Dark Patterns

Never:

- Hide cancellation
- Preselect unwanted purchases
- Trick users into subscriptions
- Make decline actions intentionally confusing
- Use misleading button styling
- Create fake urgency
- Hide material fees
- Obscure privacy settings

Good UX improves informed decision-making.

---

# 78. Common UI Mistakes to Avoid

Avoid:

- Excessive gradients
- Excessive glassmorphism
- Excessive drop shadows
- Tiny text
- Low-contrast text
- Too many card containers
- Too many font sizes
- Too many button styles
- Random spacing
- Random border radii
- Over-animation
- Centering everything
- Icon-only navigation without clarity
- Giant empty areas
- Full-width paragraphs
- Excessive modals
- Long forms without grouping
- Hidden primary actions
- Unclear error messages
- Layout shift
- Horizontal scrolling on normal content
- Fixed heights that clip text
- Absolute positioning for standard layout
- Important functionality available only on hover

---

# 79. Recommended Default Component Measurements

Use these as a starting point, not rigid laws.

```text
Input height:              44-48px
Button height:             40-48px
Header height:             56-72px
Sidebar width:             240-280px
Sidebar collapsed:         64-80px
Card padding:              20-24px
Modal padding:             24-32px
Table row height:          44-56px
Icon size:                 16/20/24px
Standard radius:           8-12px
Card radius:               12-16px
Default component gap:     12-16px
Large content gap:         24-32px
Section gap app:           32-48px
Section gap marketing:     80-120px desktop
Page padding mobile:       16-20px
Page padding desktop:      32-64px
Readable text max width:   680-760px
Site max width:            1200-1280px
Touch target:              44x44px minimum
```

---

# 80. Recommended Spacing Relationships

Use relative hierarchy rather than identical gaps everywhere.

Example card:

```text
Card padding: 24px

Title → description: 8px
Description → content: 20px
Content items: 12-16px
Content → actions: 24px
Buttons: 8-12px apart
```

Example page:

```text
Page title → subtitle: 8px
Header block → controls: 24px
Controls → main content: 24-32px
Major sections: 40-48px
```

Example form:

```text
Label → input: 6-8px
Input → helper/error: 6-8px
Field → field: 20-24px
Form content → buttons: 28-32px
```

---

# 81. Design Review Checklist

Before marking a screen complete, verify:

### Layout

- [ ] Content aligns to a consistent grid.
- [ ] Page padding is consistent.
- [ ] Spacing uses defined tokens.
- [ ] Sections have clear separation.
- [ ] No accidental horizontal overflow.

### Typography

- [ ] Heading hierarchy is obvious.
- [ ] Body text is at least approximately 16px for primary content.
- [ ] Line lengths are readable.
- [ ] Muted text remains legible.
- [ ] Font weights are used consistently.

### Components

- [ ] Buttons follow a consistent hierarchy.
- [ ] Inputs have labels.
- [ ] Cards are not overused.
- [ ] Icons use one coherent style.
- [ ] Corner radius is consistent.

### Interaction

- [ ] Hover states exist where relevant.
- [ ] Focus-visible states are clear.
- [ ] Loading states exist.
- [ ] Empty states exist.
- [ ] Error states explain recovery.
- [ ] Success feedback exists where needed.

### Responsive

- [ ] Mobile layout is intentionally designed.
- [ ] Controls remain easy to tap.
- [ ] Text does not become too small.
- [ ] Tables and complex layouts degrade gracefully.
- [ ] Navigation remains usable.

### Accessibility

- [ ] Keyboard navigation works.
- [ ] Contrast is sufficient.
- [ ] Form controls are labeled.
- [ ] Dialogs are keyboard accessible.
- [ ] Semantic HTML is used.
- [ ] Motion reduction is supported.

### Content

- [ ] CTA labels are specific.
- [ ] Error text is understandable.
- [ ] No unnecessary jargon.
- [ ] Important information is not hidden.

---

# 82. AI / Developer Implementation Rules

When implementing UI from a prompt or specification:

1. Do not invent random spacing values.
2. Reuse existing project design tokens first.
3. Reuse existing components before creating new ones.
4. Maintain visual consistency across pages.
5. Do not redesign unrelated areas unless necessary.
6. Preserve existing brand colors unless explicitly asked to change them.
7. Prefer semantic HTML.
8. Build mobile-first.
9. Include loading, empty, error, hover, focus, and disabled states.
10. Avoid unnecessary dependencies.
11. Avoid fixed pixel dimensions when responsive sizing is more appropriate.
12. Do not use absolute positioning for ordinary page structure.
13. Do not introduce horizontal overflow.
14. Do not place excessive animations on business-critical screens.
15. Optimize images and media.
16. Use real content hierarchy rather than placeholder-like layouts.
17. Never sacrifice accessibility for visual effect.
18. Keep controls predictable.
19. Keep the primary task obvious.
20. Prioritize user comprehension over visual spectacle.

---

# 83. Recommended CSS Foundations

A useful global foundation:

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}

html {
  -webkit-text-size-adjust: 100%;
}

body {
  margin: 0;
  min-height: 100vh;
  font-size: 16px;
  line-height: 1.5;
  text-rendering: optimizeLegibility;
}

img,
picture,
video,
canvas,
svg {
  display: block;
  max-width: 100%;
}

button,
input,
textarea,
select {
  font: inherit;
}

button,
a,
input,
textarea,
select {
  -webkit-tap-highlight-color: transparent;
}

:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
```

---

# 84. Recommended UX Priority Order

When requirements conflict, prioritize in this order:

1. Accessibility
2. Task completion
3. Clarity
4. Consistency
5. Responsiveness
6. Performance
7. Visual hierarchy
8. Brand expression
9. Animation
10. Decorative detail

A beautiful interface that confuses users is not successful design.

---

# 85. Final Principle

The best UI usually feels simple because complexity has been carefully organized behind the scenes.

Every screen should make the next useful action obvious while minimizing cognitive load.

When uncertain:

- reduce clutter,
- strengthen hierarchy,
- increase meaningful whitespace,
- simplify wording,
- improve feedback,
- and make the interaction more predictable.
