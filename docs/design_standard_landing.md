# Cardén — Landing Page Design Standard (v1.2)

Authoritative visual, typographic, component sizing, color, and composition reference for the Cardén public landing page (`/`) across **Mobile-First (`< 1024px`)** and **Desktop (`≥ 1024px`)**.

---

## 1. Aesthetic Direction & Anti-AI-Slop Rules
**Direction:** *Swiss Editorial × Tactile Card Craft*
- All page chrome (navbar, editorial index, pricing frames, FAQ, footer) stays **flat, quiet, and architectural** (`1px` hairlines, zero drop shadows).
- **Dimension, rich color, and soft physical shadow belong exclusively to the interactive Cardén Card Deck**, so the cards feel like real physical objects resting on a gallery pedestal.

### Strict "Never" Rules
1. **No marketing pill badges or announcement pills** (no glowing-dot capsules above headings, no `POPULER`/`PALING HEMAT` stickers on card corners).
2. **No double-boxing / nested pills** (never place a pill inside another pill).
3. **No generic 3-column icon-in-colored-circle feature card grids.**
4. **No redundant quota chips** duplicating items already listed in the pricing checklist.
5. **No decorative gradients, neon glows, blurred blobs, or fabricated social proof.**
6. **No technical jargon in marketing copy** (avoid over-branding `"3D"`, `"Portrait"`, `"Landscape"` — let the interactive deck speak for itself).

---

## 2. Color Architecture (90 / 8 / 2 Rule)

| Token | Hex | Usage & Contrast |
| :--- | :--- | :--- |
| `canvas` | `#FAFAFA` | Primary warm off-white page canvas |
| `surface` | `#FFFFFF` | Elevated flat sections & standard pricing card |
| `hairline` | `#E5E5E5` | `1px` architectural dividers & flat borders |
| `ink-primary` | `#111111` | Headings, prices, primary CTA fill (`>18:1` AAA) |
| `ink-secondary` | `#525252` | Body paragraphs & checklist copy (`>7:1` AAA) |
| `ink-muted` | `#737373` | Eyebrows, index numbers, strikethrough anchor (`≥4.7:1` AA) |
| `promo-light` | `#B91C1C` | Plain inline discount text on light surfaces (text only, no box) |
| `promo-dark` | `#34D399` | Plain inline discount/savings text on `#111111` dark surface |
| `hero-stage` | *Dynamic* | Inherits active top card's `stage_bg`, `canvas_dot`, `page_ink`, and `cta_bg` |

---

## 3. Typography Scale (2 Fonts Outside Cards)
Card-internal fonts remain strictly scoped inside Cardén cards. Landing page chrome uses **`Plus Jakarta Sans`** (clean, friendly, professional-casual geometric-humanist sans with strong bold headings) paired with **`JetBrains Mono`** (eyebrows, index numbers, URL slugs):

| Role | Font | Mobile (`< 1024px`) | Desktop (`≥ 1024px`) | Weight & Tracking |
| :--- | :--- | :---: | :---: | :--- |
| Brand Wordmark | `Plus Jakarta Sans` | `17px` | `18px` | `700` Bold, `-0.03em` |
| Hero `H1` | `Plus Jakarta Sans` | `34px` / `lh 1.08` | `50px` / `lh 1.06` | **`700` Bold**, `-0.035em`, max `14ch–16ch` |
| Section `H2` | `Plus Jakarta Sans` | `26px` / `lh 1.14` | `34px` / `lh 1.12` | **`700` Bold**, `-0.03em` |
| Item `H3` / Plan Name | `Plus Jakarta Sans` | `16px–18px` / `lh 1.30` | `17px–18px` / `lh 1.30` | `600` Semibold, `-0.015em` |
| Body / FAQ Copy | `Plus Jakarta Sans` | `15px` / `lh 1.65` | `15px` / `lh 1.65` | `400` Regular, max measure `46ch` |
| Nav & Secondary Links | `Plus Jakarta Sans` | `13px` / `lh 1.2` | `13px` / `lh 1.2` | `500` Medium, `0` |
| Primary CTA | `Plus Jakarta Sans` | `14px` / `lh 1.2` | `14px` / `lh 1.2` | `600` Semibold, `-0.01em` |
| Price Figure | `Plus Jakarta Sans` | `34px` `tabular-nums` | `40px` `tabular-nums` | **`700` Bold**, `-0.035em` |
| Eyebrow / Index / Slug | `JetBrains Mono` | `11px` / `12px` | `11px` / `12px` | `500` Medium, uppercase `+0.12em` (eyebrow) |

---

## 4. Component Sizing & Radii (4px/8px Grid)
- **Border Radius (Locked to 3 values):**
  - Buttons, inputs, segmented switches: **`8px`** (`rounded-lg`)
  - Architectural containers & pricing cards: **`12px`** (`rounded-xl`)
  - Small circular controls only (`36×36px` deck arrows, swatch dots): **`9999px`** (`rounded-full`)
- **Touch Targets (Mobile-First):**
  - Navbar height: **`56px`** (`h-14`), single-row, zero wrapping on `360px` viewports.
  - All primary/secondary CTA buttons & text inputs: **`min-h-[44px]`** (`w-full` on `< 640px`, auto on `sm+`).
  - Segmented switches (`Personal | Business`, `Bulanan | Tahunan`): **`36px`** height (`rounded-lg`).
  - FAQ accordion trigger rows: **`min-h-[56px]`** with crisp `1px` bottom hairline.

---

## 5. Layout Composition & 4-Section Page Architecture
- **Container:** `max-w-[1040px]`, horizontal padding `20px` (`px-5`) mobile / `32px` (`px-8`) desktop.
- **Vertical Rhythm:** `64px` (`py-16`) mobile / `96px` (`py-24`) desktop per section.

1. **Navbar (`56px`, sticky):** `Cardén` · `Harga` · `FAQ` · `Masuk` · `Mulai` (`8px` button).
2. **Section 1 — Hero Showcase (Linktree Claim-Link + Blinq Context Switch + Cardén Stacked Deck):**
   - Desktop asymmetric 12-col split: `5 cols` copy + claim-slug input (`carden.my.id/nama-anda` → `/register?slug=...`) | `7 cols` `Personal | Business` switch + Looped Stacked Card Deck + plain 1-line theme/tier caption (`● Paper Light · Gratis`).
   - Mobile: concise headline + claim input → switch + stacked deck directly accessible above/near the fold.
3. **Section 2 — Swiss Editorial Numbered Index (`01`, `02`, `03`):**
   - Desktop `4 cols` thesis heading + `8 cols` hairline-divided numbered rows (replaces generic 3-box icon grids).
4. **Section 3 — Architectural 2-Column Pricing (`#pricing`, Blinq/Linktree Pattern):**
   - Plain mono eyebrow + `H2` + `Bulanan | Tahunan` segmented toggle.
   - **2 balanced cards (`Free` vs `Premium`)** eliminating duplicated feature checklists between monthly & yearly plans; featured plan distinguished by pure `#111111` dark surface inversion, plain strikethrough anchor + inline discount text (`Hemat 66%` / `Hemat 64%`), zero pill badges, zero quota chips.
5. **Section 4 — Minimalist FAQ (`#faq`, 4 Real Questions) + 1-Row Footer:**
   - Desktop `4 cols` heading + `8 cols` hairline accordion addressing visitor friction (no app needed for recipient, free forever clarity, edit anytime, home-screen install) + clean single-row footer.
